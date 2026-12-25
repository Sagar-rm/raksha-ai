from datetime import datetime, timezone
import asyncio
import math

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from typing import Optional, Literal
from sqlalchemy.orm import Session

from database import get_db
from dependencies import require_user
from models.alert import Alert
from models.shelter import Shelter
from models.sos_request import SOSRequest
from models.user import User
from services.gemini_service import vani_respond, generate, AIServiceError, GEMINI_MODEL, gemini_available, close_client
import logging

logger = logging.getLogger(__name__)
from services.weather_service import get_weather
from services.flood_service import get_flood
from services.earthquake_service import get_recent_earthquakes
from services.jeevan_service import calculate_jeevan_score
from services.sos_service import OPEN
from utils.rate_limiter import check_vani_rate_limit, RateLimiterUnavailable

router = APIRouter()


class Turn(BaseModel):
    role: Literal["assistant", "user"]
    text: str = Field(min_length=1, max_length=2000)


class VaniRequest(BaseModel):
    history: list[Turn] = Field(default_factory=list, max_length=6)
    message: str = Field(min_length=1, max_length=2000)
    language: str = Field(default="en", pattern=r"^[a-zA-Z-]{2,12}$")
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    # Kept only for backwards compatibility; ignored in favour of authoritative data.
    context: Optional[dict] = None


class RecommendRequest(BaseModel):
    type: Optional[str] = "general"
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    has_elderly: Optional[bool] = False
    family_size: Optional[int] = Field(default=1, ge=1, le=100)
    has_elderly_member: Optional[bool] = None


async def _enforce_rate_limit(http_request: Request, current_user: User, bucket: str, max_requests: int = 20, window_seconds: int = 60):
    client_ip = http_request.client.host if http_request and http_request.client else "unknown"
    identifier = f"{bucket}:user:{current_user.id}:ip:{client_ip}"
    try:
        allowed, _count, ttl = await check_vani_rate_limit(identifier, max_requests=max_requests, window_seconds=window_seconds)
    except RateLimiterUnavailable:
        raise HTTPException(
            status_code=503,
            detail="Rate limiting service unavailable. Please try again later.",
            headers={"Retry-After": "60"},
        )
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Too many AI requests. Try again in {ttl} seconds.",
            headers={"Retry-After": str(ttl)},
        )


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(min(1.0, a)))


def _active_alerts(db: Session) -> list[Alert]:
    now = datetime.now(timezone.utc)
    alerts = db.query(Alert).filter(Alert.status == "active", Alert.source != "demo").order_by(Alert.created_at.desc()).all()
    result = []
    for alert in alerts:
        if alert.expires_at is not None:
            expires = alert.expires_at
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if expires <= now:
                continue
        result.append(alert)
    return result


def _shelter_dict(shelter: Shelter, distance_km: float | None = None) -> dict:
    import json as _json
    try:
        facilities = _json.loads(shelter.facilities) if shelter.facilities else []
    except (TypeError, ValueError):
        facilities = []
    return {
        "id": shelter.id,
        "name": shelter.name,
        "address": shelter.address,
        "lat": shelter.lat,
        "lng": shelter.lng,
        "capacity": shelter.capacity,
        "occupancy": shelter.occupancy,
        "facilities": facilities,
        "status": shelter.status,
        "distance_km": round(distance_km, 2) if distance_km is not None else None,
    }


def _resolve_location(user: User, lat: Optional[float], lng: Optional[float]) -> tuple[Optional[float], Optional[float]]:
    if lat is not None and lng is not None:
        return float(lat), float(lng)
    if user.lat is not None and user.lng is not None:
        return float(user.lat), float(user.lng)
    return None, None


async def _build_authoritative_context(user: User, db: Session, lat: Optional[float], lng: Optional[float]) -> dict:
    context: dict = {
        "location": None,
        "risk_score": None,
        "risk_level": "Unknown",
        "primary_risk": "unknown",
        "weather": None,
        "flood": None,
        "nearest_shelter": None,
        "active_alerts": [],
        "active_sos": None,
        "sources": [],
        "missing_inputs": [],
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

    # User's own open SOS (authoritative DB read)
    try:
        open_sos = (
            db.query(SOSRequest)
            .filter(SOSRequest.user_id == user.id, SOSRequest.status.in_(list(OPEN)))
            .order_by(SOSRequest.created_at.desc())
            .first()
        )
        if open_sos:
            context["active_sos"] = {"id": f"sos-{open_sos.id}", "status": open_sos.status}
    except Exception:
        pass

    alerts_loaded = False
    try:
        db_alerts = _active_alerts(db)
        alerts_loaded = True
        context["active_alerts"] = [
            {
                "id": a.id,
                "disaster_type": a.disaster_type,
                "severity": a.severity,
                "location_name": a.location_name,
                "lat": a.lat,
                "lng": a.lng,
                "source": a.source,
            }
            for a in db_alerts
        ]
    except Exception:
        context["missing_inputs"].append("alerts")

    if lat is None or lng is None:
        context["missing_inputs"].append("location")
        return context

    context["location"] = f"{lat:.4f}, {lng:.4f}"
    weather_result, flood_result, quake_result = await asyncio.gather(
        get_weather(lat, lng),
        get_flood(lat, lng),
        get_recent_earthquakes(lat=lat, lng=lng, radius_km=300),
        return_exceptions=True,
    )
    weather = None if isinstance(weather_result, Exception) else weather_result
    flood = None if isinstance(flood_result, Exception) else flood_result
    earthquakes = []
    if not isinstance(quake_result, Exception) and isinstance(quake_result, dict):
        earthquakes = quake_result.get("events") or []

    context["earthquakes"] = [e for e in earthquakes if e.get("distance_km") is not None and e["distance_km"] <= 300]
    if weather:
        context["weather"] = {
            "temperature": weather.get("temperature"),
            "apparent_temperature": weather.get("apparent_temperature"),
            "relative_humidity": weather.get("relative_humidity"),
            "rain": weather.get("rain"),
            "wind_speed": weather.get("wind_speed"),
            "description": weather.get("description"),
            "source": weather.get("provider"),
            "fetch_time": weather.get("fetch_time"),
            "stale": weather.get("stale"),
        }
    if flood:
        context["flood"] = {
            "current_discharge": flood.get("current_discharge"),
            "max_discharge": flood.get("max_discharge"),
            "trend": flood.get("trend"),
            "source": flood.get("provider"),
            "fetch_time": flood.get("fetch_time"),
            "stale": flood.get("stale"),
        }

    score = calculate_jeevan_score(
        weather=weather,
        flood=flood,
        earthquakes=earthquakes if not isinstance(quake_result, Exception) else None,
        alerts=context["active_alerts"] if alerts_loaded else None,
        lat=lat,
        lng=lng,
    )
    context["risk_score"] = score.get("score")
    context["risk_level"] = score.get("level", "Unknown")
    context["primary_risk"] = score.get("primary_risk", "unknown")
    context["sources"] = score.get("sources", [])
    for item in score.get("missing_inputs", []):
        if item not in context["missing_inputs"]:
            context["missing_inputs"].append(item)

    # Nearest recorded open shelter (DB static directory)
    try:
        shelters = db.query(Shelter).filter(Shelter.status == "open", Shelter.occupancy < Shelter.capacity).all()
        if shelters:
            nearest = min(
                shelters,
                key=lambda s: _haversine_km(lat, lng, s.lat, s.lng) if s.lat is not None and s.lng is not None else float("inf"),
            )
            if nearest.lat is not None and nearest.lng is not None:
                context["nearest_shelter"] = _shelter_dict(nearest, _haversine_km(lat, lng, nearest.lat, nearest.lng))
    except Exception:
        pass

    return context


@router.post("/vani")
async def vani_chat(
    request: VaniRequest,
    current_user: User = Depends(require_user),
    http_request: Request = None,
    db: Session = Depends(get_db),
):
    """VANI multilingual AI assistant. Requires authentication.

    Context is built server-side from live backend data; client-supplied
    context is not trusted.
    """
    await _enforce_rate_limit(http_request, current_user, "vani", max_requests=20, window_seconds=60)
    lat, lng = _resolve_location(current_user, request.lat, request.lng)
    context = await _build_authoritative_context(current_user, db, lat, lng)
    context["history"] = [turn.model_dump() for turn in request.history]
    try:
        result = await vani_respond(request.message, request.language, context)
    except AIServiceError as exc:
        logger.error("VANI Gemini error (status=%s): %s", exc.status_code, exc.message)
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
    return {
        "response": result.get("response", ""),
        "language": request.language,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "source": result.get("source", "unknown"),
        "provider": result.get("provider", "Google Gemini"),
        "model": result.get("model", GEMINI_MODEL),
        "offline": result.get("offline", False),
        "gemini_error": result.get("gemini_error"),
        "context": {
            "location": context["location"],
            "risk_score": context["risk_score"],
            "risk_level": context["risk_level"],
            "primary_risk": context["primary_risk"],
            "sources": context["sources"],
            "missing_inputs": context["missing_inputs"],
            "nearest_shelter": bool(context["nearest_shelter"]),
            "active_alerts": len(context["active_alerts"]),
            "generated_at": context["generated_at"],
        },
    }


@router.post("/recommend")
async def get_recommendation(
    request: RecommendRequest,
    current_user: User = Depends(require_user),
    http_request: Request = None,
    db: Session = Depends(get_db),
):
    """Rank shelters locally; ask Gemini to explain the recorded option."""
    await _enforce_rate_limit(http_request, current_user, "recommend", max_requests=30, window_seconds=60)
    lat, lng = _resolve_location(current_user, request.lat, request.lng)

    if request.type == "shelter":
        if lat is None or lng is None:
            raise HTTPException(status_code=400, detail="Location is required to recommend a shelter")
        shelters = db.query(Shelter).filter(Shelter.status == "open", Shelter.occupancy < Shelter.capacity).all()
        if not shelters:
            raise HTTPException(status_code=404, detail="No open shelters are recorded")
        has_elderly = bool(request.has_elderly or request.has_elderly_member)

        def score_shelter(shelter: Shelter) -> tuple[float, dict]:
            distance = _haversine_km(lat, lng, shelter.lat, shelter.lng)
            info = _shelter_dict(shelter, distance)
            facilities = {str(f).lower() for f in info["facilities"]}
            available = max(0, (shelter.capacity or 0) - (shelter.occupancy or 0))
            penalty = 0.0
            reasons = [f"{info['distance_km']} km away"]
            if has_elderly and ("medical" in facilities or "wheelchair" in facilities):
                penalty -= 3.0
                reasons.append("has medical/wheelchair facilities")
            if available <= 0:
                penalty += 5.0
                reasons.append("reported at capacity")
            elif available < (request.family_size or 1):
                penalty += 2.0
                reasons.append("limited reported space")
            else:
                reasons.append(f"{available} reported spaces")
            info["available_spaces"] = available
            info["reason"] = "; ".join(reasons)
            return distance + penalty, info

        scored = [score_shelter(s) for s in shelters]
        scored.sort(key=lambda item: item[0])
        best = scored[0][1]
        best["distance"] = f"{best['distance_km']} km" if best["distance_km"] is not None else None
        try:
            reason = await generate("Explain this recorded shelter option and what to verify before travel.",
                                    current_user.language or "en", {"nearest_shelter": best})
        except AIServiceError as exc:
            logger.error("Shelter recommendation Gemini error: %s", exc.message)
            reason = "AI explanation unavailable. Verify shelter details with local authorities before travelling."
        return {
            "shelter": best,
            "shelter_name": best["name"],
            "reason": reason,
            "confidence": None,
            "data_source": "shelters table (recorded directory)",
            "source": "offline",
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

    context = await _build_authoritative_context(current_user, db, lat, lng)
    score = context.get("risk_score")
    level = context.get("risk_level", "Unknown")
    try:
        recommendation = await generate("Recommend practical safety steps for the recorded conditions.",
                                        current_user.language or "en", context)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
    return {
        "recommendation": recommendation,
        "confidence": None,
        "risk_score": score,
        "risk_level": level,
        "primary_risk": context.get("primary_risk"),
        "data_sources": context.get("sources", []),
        "missing_inputs": context.get("missing_inputs", []),
        "source": "gemini",
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/report/{alert_id}")
async def get_ai_report(
    alert_id: str,
    current_user: User = Depends(require_user),
    http_request: Request = None,
    db: Session = Depends(get_db),
):
    """Generate an AI situation report for a stored alert using live context."""
    await _enforce_rate_limit(http_request, current_user, "report", max_requests=20, window_seconds=60)
    try:
        alert_id_int = int(alert_id)
    except (TypeError, ValueError):
        raise HTTPException(status_code=404, detail="Alert not found")
    alert = db.query(Alert).filter(Alert.id == alert_id_int).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    if alert not in _active_alerts(db):
        raise HTTPException(status_code=404, detail="Active alert not found")
    context = await _build_authoritative_context(current_user, db, alert.lat, alert.lng)
    context["active_alerts"] = [a for a in context["active_alerts"] if a["id"] == alert.id]
    try:
        report = await generate("Summarize this administrator alert and give safety steps. Alert text: "
                                + (alert.description or "")[:1500], current_user.language or "en", context)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
    return {
        "alert_id": str(alert.id), "report": report,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "confidence": None, "data_sources": context["sources"],
        "source": "gemini", "provider": "Google Gemini", "model": GEMINI_MODEL,
        "missing_inputs": context["missing_inputs"],
    }


@router.get("/status")
async def ai_status():
    """Lightweight AI provider status probe (no auth required).

    Used by the frontend to render the AI Online / Offline Assistance badge
    and to decide whether to probe for recovery.
    """
    try:
        probe = await gemini_available()
        return {
            "ai_available": probe["available"],
            "provider": "Google Gemini" if probe["available"] else "Raksha Offline Assistance",
            "model": GEMINI_MODEL if probe["available"] else "offline-kb-v1",
            "reason": probe["reason"],
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as exc:
        logger.error("AI status probe failed: %s", exc)
        return {
            "ai_available": False,
            "provider": "Raksha Offline Assistance",
            "model": "offline-kb-v1",
            "reason": "status probe error",
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }


@router.post("/recover")
async def ai_recover():
    """Re-probe Gemini availability (auto-recover trigger). No auth required."""
    try:
        probe = await gemini_available()
        return {
            "ai_available": probe["available"],
            "provider": "Google Gemini" if probe["available"] else "Raksha Offline Assistance",
            "model": GEMINI_MODEL if probe["available"] else "offline-kb-v1",
            "reason": probe["reason"],
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as exc:
        logger.error("AI recover probe failed: %s", exc)
        return {
            "ai_available": False,
            "provider": "Raksha Offline Assistance",
            "model": "offline-kb-v1",
            "reason": "recover probe error",
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }
