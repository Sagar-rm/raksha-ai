import asyncio
from datetime import datetime, timezone
import logging

from fastapi import APIRouter, Query, HTTPException, Depends
from sqlalchemy.orm import Session
from typing import Optional

from database import get_db
from models.alert import Alert
from dependencies import require_user
from services.weather_service import get_weather, WeatherError
from services.flood_service import get_flood, FloodError
from services.earthquake_service import get_recent_earthquakes, EarthquakeError
from services.jeevan_service import calculate_jeevan_score
from utils.timestamp import utc_iso

logger = logging.getLogger(__name__)
router = APIRouter()

RISK_COLORS = {
    "critical": "#ff3b5c",
    "high": "#ff6b35",
    "moderate": "#f5a623",
    "low": "#2dd4f5",
}

# Named city reference coordinates (static geography, not live observations).
CITY_COORDS = {
    "guwahati": (26.14, 91.74), "delhi": (28.61, 77.21),
    "mumbai": (19.08, 72.88), "chennai": (13.08, 80.27),
    "kolkata": (22.57, 88.36), "bangalore": (12.97, 77.59),
    "bengaluru": (12.97, 77.59), "hyderabad": (17.38, 78.49),
    "pune": (18.52, 73.86), "patna": (25.61, 85.14),
    "bhubaneswar": (20.27, 85.84), "ahmedabad": (23.02, 72.57),
    "jaipur": (26.91, 75.79), "lucknow": (26.85, 80.95),
}


def _active_alerts(db: Session, lat: float, lng: float, include_any: bool = False) -> list[dict]:
    """Return active, non-expired, non-demo alerts as dicts for scoring/map."""
    now = datetime.now(timezone.utc)
    query = db.query(Alert).filter(Alert.status == "active", Alert.source != "demo")
    alerts = []
    for alert in query.all():
        expires = alert.expires_at
        if expires is not None:
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if expires <= now:
                continue
        if not include_any:
            # Active alerts anywhere contribute via distance filtering in the scorer.
            pass
        alerts.append({
            "id": alert.id,
            "disaster_type": alert.disaster_type,
            "severity": alert.severity,
            "location_name": alert.location_name,
            "lat": alert.lat,
            "lng": alert.lng,
            "source": alert.source,
            "onset_time": utc_iso(alert.onset_time),
        })
    return alerts


async def _build_score(lat: float, lng: float, db: Session) -> dict:
    weather = None
    flood = None
    earthquakes = []

    weather_result, flood_result, quake_result = await asyncio.gather(
        get_weather(lat, lng),
        get_flood(lat, lng),
        get_recent_earthquakes(lat=lat, lng=lng, radius_km=300),
        return_exceptions=True,
    )
    if not isinstance(weather_result, Exception):
        weather = weather_result
    else:
        logger.warning("Weather unavailable for Jeevan score: %s", weather_result)
    if not isinstance(flood_result, Exception):
        flood = flood_result
    else:
        logger.warning("Flood data unavailable for Jeevan score: %s", flood_result)
    if not isinstance(quake_result, Exception) and isinstance(quake_result, dict):
        earthquakes = quake_result.get("events") or []
    else:
        if isinstance(quake_result, Exception):
            logger.warning("Earthquake data unavailable for Jeevan score: %s", quake_result)

    try:
        alerts = _active_alerts(db, lat, lng)
    except Exception:
        alerts = None

    result = calculate_jeevan_score(
        weather=weather,
        flood=flood,
        earthquakes=earthquakes,
        alerts=alerts,
        lat=lat,
        lng=lng,
    )
    result["location"] = (weather or {}).get("location_name") or f"{lat:.4f}, {lng:.4f}"
    result["weather"] = weather
    result["flood"] = flood
    return result


@router.get("/score")
async def get_risk_score(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    current_user=Depends(require_user),
    db: Session = Depends(get_db),
):
    """Deterministic, explainable Jeevan risk score (0-100, higher = more risk).

    Requires authentication. Every input is a live provider/database read;
    unavailable inputs are reported explicitly and never replaced with mock data.
    """
    return await _build_score(lat, lng, db)


@router.get("/flood")
async def get_flood_endpoint(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    current_user=Depends(require_user),
):
    """Live river discharge forecast from the Open-Meteo Flood API."""
    try:
        return await get_flood(lat, lng)
    except FloodError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/weather")
async def get_weather_endpoint(
    lat: float = Query(..., ge=-90, le=90, description="Latitude"),
    lng: float = Query(..., ge=-180, le=180, description="Longitude"),
    current_user=Depends(require_user),
):
    """Current weather plus hourly and daily forecasts from Open-Meteo.

    Requires authentication. Returns live provider data (or disclosed
    cached/stale data) - never simulated or hardcoded weather values.
    """
    try:
        return await get_weather(lat=lat, lng=lng)
    except WeatherError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/map")
async def get_risk_map(
    current_user=Depends(require_user),
    db: Session = Depends(get_db),
):
    """Live risk markers derived from active, verified alerts.

    No simulated or randomized risk polygons are generated. If there are no
    active non-demo alerts, an empty list is returned.
    """
    now = datetime.now(timezone.utc)
    alerts = db.query(Alert).filter(Alert.status == "active", Alert.source != "demo").all()
    markers = []
    for alert in alerts:
        if alert.expires_at is not None:
            expires = alert.expires_at
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if expires <= now:
                continue
        if alert.lat is None or alert.lng is None:
            continue
        markers.append({
            "id": alert.id,
            "type": alert.disaster_type,
            "name": alert.location_name,
            "location_name": alert.location_name,
            "lat": alert.lat,
            "lng": alert.lng,
            "severity": alert.severity,
            "risk": {"critical": 90, "high": 70, "moderate": 45, "low": 20}.get(alert.severity, 20),
            "color": RISK_COLORS.get(alert.severity, "#2dd4f5"),
            "source": alert.source or "admin",
            "onset_time": utc_iso(alert.onset_time),
            "expires_at": utc_iso(alert.expires_at),
        })
    return markers


@router.get("/location")
async def get_risk_by_city(
    city: str = Query(...),
    current_user=Depends(require_user),
    db: Session = Depends(get_db),
):
    """Get a risk score for a named city. Unknown cities return 404."""
    coords = CITY_COORDS.get(city.lower().strip())
    if not coords:
        raise HTTPException(status_code=404, detail=f"Unknown city: {city}")
    return await _build_score(coords[0], coords[1], db)


@router.get("/earthquakes")
async def get_earthquakes(
    lat: Optional[float] = Query(None, ge=-90, le=90, description="User latitude"),
    lng: Optional[float] = Query(None, ge=-180, le=180, description="User longitude"),
    radius_km: float = Query(1000, ge=50, le=2000, description="Surrounding region radius in km"),
):
    """Fetch reported earthquakes from USGS for India and the user's surrounding region.

    Returns reported events with source, availability status, and last-fetched
    timestamp. Never returns fabricated events.
    """
    try:
        return await get_recent_earthquakes(lat=lat, lng=lng, radius_km=radius_km)
    except EarthquakeError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
