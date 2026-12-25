from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from database import get_db
from dependencies import require_user
from models.shelter import Shelter
from models.alert import Alert
from datetime import datetime, timezone
from sqlalchemy import or_
from typing import Optional
import json, math, os
import httpx
import time

router = APIRouter()

# OSRM configuration
OSRM_BASE_URL = os.getenv("OSRM_BASE_URL", "https://router.project-osrm.org")
# OSRM timeout in seconds (configurable via env)
OSRM_TIMEOUT_SECONDS = int(os.getenv("OSRM_TIMEOUT_SECONDS", "8"))
# Simple in-memory cache for routes (key: f"{from_lat},{from_lng},{to_lat},{to_lng},{profile}")
_osrm_cache = {}
OSRM_CACHE_TTL_SECONDS = int(os.getenv("OSRM_CACHE_TTL_SECONDS", "300"))  # 5 minutes default

def _dist(lat1, lng1, lat2, lng2):
    a = math.sin(math.radians(lat2 - lat1) / 2) ** 2
    a += math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, a)))

def _get_cache_key(from_lat: float, from_lng: float, to_lat: float, to_lng: float, profile: str) -> str:
    return f"{from_lat:.6f},{from_lng:.6f},{to_lat:.6f},{to_lng:.6f},{profile}"

async def _fetch_osrm_route(from_lat: float, from_lng: float, to_lat: float, to_lng: float, profile: str = "foot"):
    """Fetch route from OSRM API with caching."""
    cache_key = _get_cache_key(from_lat, from_lng, to_lat, to_lng, profile)
    
    # Check cache
    if cache_key in _osrm_cache:
        cached = _osrm_cache[cache_key]
        if time.time() - cached["timestamp"] < OSRM_CACHE_TTL_SECONDS:
            return cached["data"]
    
    url = f"{OSRM_BASE_URL}/route/v1/{profile}/{from_lng},{from_lat};{to_lng},{to_lat}"
    params = {
        "overview": "full",
        "geometries": "geojson",
        "steps": "true",
        "annotations": "distance,duration",
    }
    try:
        async with httpx.AsyncClient(timeout=OSRM_TIMEOUT_SECONDS) as client:
            resp = await client.get(url, params=params)
            if resp.status_code != 200:
                return None
            data = resp.json()
            if data.get("code") != "Ok" or not data.get("routes"):
                return None
            route = data["routes"][0]
            coords = route["geometry"]["coordinates"]
            if (len(coords) < 2 or not all(-180 <= x <= 180 and -90 <= y <= 90 for x, y in coords)
                    or not all(math.isfinite(n) and n >= 0 for n in (route["duration"], route["distance"]))):
                return None
            result = {
                "distance_km": round(route["distance"] / 1000, 3),
                "duration_min": math.ceil(route["duration"] / 60),
                "geometry": coords,  # [lng, lat] pairs
            }
            # Cache the result
            if len(_osrm_cache) >= 256:
                _osrm_cache.pop(next(iter(_osrm_cache)))
            _osrm_cache[cache_key] = {"data": result, "timestamp": time.time()}
            return result
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError, OverflowError):
        return None

@router.get("/route")
async def get_evacuation_route(
    from_lat: float = Query(..., ge=-90, le=90),
    from_lng: float = Query(..., ge=-180, le=180),
    to_lat: Optional[float] = Query(None, ge=-90, le=90),
    to_lng: Optional[float] = Query(None, ge=-180, le=180),
    disaster: str = "flood",
    profile: str = Query("foot", pattern="^(foot|driving|cycling)$"),
    shelter_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user=Depends(require_user),
):
    """Calculate evacuation route using OSRM road network.
    If to_lat/to_lng not provided, routes to nearest open shelter.
    """
    # Determine destination: nearest shelter if not specified
    if (to_lat is None) != (to_lng is None) or (shelter_id is not None and to_lat is not None):
        raise HTTPException(status_code=422, detail="Specify a shelter or both destination coordinates")
    if to_lat is None:
        query = db.query(Shelter).filter(Shelter.status == "open", Shelter.occupancy < Shelter.capacity)
        if shelter_id is not None:
            query = query.filter(Shelter.id == shelter_id)
        shelters = query.all()
        if not shelters:
            raise HTTPException(status_code=404, detail="No open shelters found for routing")
        # Find nearest shelter
        nearest = min(shelters, key=lambda s: _dist(from_lat, from_lng, s.lat, s.lng))
        to_lat, to_lng = nearest.lat, nearest.lng
        destination_name = nearest.name
    else:
        destination_name = "Specified location"

    # Fetch route from OSRM
    route_data = await _fetch_osrm_route(from_lat, from_lng, to_lat, to_lng, profile)

    if not route_data:
        # Never fabricate a navigable route when the road-routing provider is
        # unavailable. Return an honest error instead of a straight-line path.
        raise HTTPException(
            status_code=503,
            detail="Road routing is currently unavailable. No route was generated; follow local authority guidance.",
        )

    # Convert OSRM geometry [lng, lat] to [lat, lng] for frontend
    path = [[coord[1], coord[0]] for coord in route_data["geometry"]]

    warnings = ["Verify road conditions with local authorities before evacuating."]
    # Hazard-aware routing: warn when an active alert affects the start or
    # destination area. Only real administrator / official alerts are used;
    # this is an advisory, never a guarantee that the route is safe.
    try:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        hazard_alerts = db.query(Alert).filter(
            Alert.status == "active", Alert.source != "demo",
            or_(Alert.expires_at.is_(None), Alert.expires_at > now),
        ).all()
        for alert in hazard_alerts:
            if alert.lat is None or alert.lng is None:
                continue
            for label, lat, lng in (("start", from_lat, from_lng), ("destination", to_lat, to_lng)):
                if _dist(lat, lng, alert.lat, alert.lng) <= 20.0:
                    warnings.append(
                        f"Active {alert.severity} {alert.disaster_type} alert near {label} "
                        f"({alert.location_name}). Treat the route as unverified and follow local authority guidance."
                    )
                    break
    except Exception:
        warnings.append("Unable to load nearby alerts.")

    return {
        "id": f"route-{int(from_lat*1000)}-{int(from_lng*1000)}",
        "source": "osrm",
        "distance_km": route_data["distance_km"],
        "duration_min": route_data["duration_min"],
        "walking_time_min": route_data["duration_min"] if profile == "foot" else None,
        "vehicle_time_min": route_data["duration_min"] if profile == "driving" else None,
        "path": path,
        "status": "unknown",
        "disaster_type": disaster,
        "destination": destination_name,
        "profile": profile,
        "warnings": warnings,
    }

@router.post("/route/{route_id}/block")
async def report_route_blocked(route_id: str, current_user=Depends(require_user)):
    """Route-block reporting is not implemented yet.

    Returns an honest 501 instead of pretending a block was stored or that an
    alternate route exists.
    """
    raise HTTPException(
        status_code=501,
        detail="Route blocking reports are not supported yet. No block was recorded.",
    )

@router.get("/shelters")
async def get_nearby_shelters(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    db: Session = Depends(get_db),
    current_user=Depends(require_user),
):
    """Get shelters near a location, sorted by distance."""
    shelters = db.query(Shelter).filter(Shelter.status == "open", Shelter.occupancy < Shelter.capacity).all()
    result = []
    for s in shelters:
        dist = _dist(lat, lng, s.lat, s.lng)
        result.append({
            "id": s.id, "name": s.name, "address": s.address,
            "lat": s.lat, "lng": s.lng,
            "capacity": s.capacity, "occupancy": s.occupancy,
            "facilities": json.loads(s.facilities) if s.facilities else [],
            "contact": s.contact, "status": s.status,
            "distance_km": round(dist, 1),
            "walking_time_min": round(dist * 12),
        })
    result.sort(key=lambda x: x["distance_km"])
    return result[:10]
