from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from database import get_db
from models.shelter import Shelter
from services.claude_service import get_shelter_recommendation
from pydantic import BaseModel
from typing import Optional
import json, math, os
import httpx

router = APIRouter()

# OSRM configuration
OSRM_BASE_URL = os.getenv("OSRM_BASE_URL", "http://router.project-osrm.org")

def _dist(lat1, lng1, lat2, lng2):
    return math.sqrt((lat1 - lat2)**2 + (lng1 - lng2)**2) * 111

async def _fetch_osrm_route(from_lat: float, from_lng: float, to_lat: float, to_lng: float, profile: str = "foot"):
    """Fetch route from OSRM API."""
    url = f"{OSRM_BASE_URL}/route/v1/{profile}/{from_lng},{from_lat};{to_lng},{to_lat}"
    params = {
        "overview": "full",
        "geometries": "geojson",
        "steps": "true",
        "annotations": "distance,duration",
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(url, params=params)
            if resp.status_code != 200:
                return None
            data = resp.json()
            if data.get("code") != "Ok" or not data.get("routes"):
                return None
            route = data["routes"][0]
            return {
                "distance_km": round(route["distance"] / 1000, 1),
                "duration_min": round(route["duration"] / 60),
                "geometry": route["geometry"]["coordinates"],  # [lng, lat] pairs
            }
    except Exception as e:
        print(f"OSRM error: {e}")
        return None

@router.get("/route")
async def get_evacuation_route(
    from_lat: float = Query(..., ge=-90, le=90),
    from_lng: float = Query(..., ge=-180, le=180),
    to_lat: Optional[float] = Query(None, ge=-90, le=90),
    to_lng: Optional[float] = Query(None, ge=-180, le=180),
    disaster: str = "flood",
    profile: str = Query("foot", pattern="^(foot|driving|cycling)$"),
    db: Session = Depends(get_db),
):
    """Calculate evacuation route using OSRM road network.
    If to_lat/to_lng not provided, routes to nearest open shelter.
    """
    # Determine destination: nearest shelter if not specified
    if to_lat is None or to_lng is None:
        shelters = db.query(Shelter).filter(Shelter.status == "open").all()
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
        # Fallback: straight-line estimate with clear demo labeling
        straight_km = _dist(from_lat, from_lng, to_lat, to_lng)
        return {
            "id": "route-fallback",
            "source": "fallback-straight-line",
            "warning": "OSRM routing unavailable — showing straight-line estimate only",
            "distance_km": round(straight_km, 1),
            "walking_time_min": round(straight_km * 12),
            "vehicle_time_min": round(straight_km * 2),
            "path": [[from_lat, from_lng], [to_lat, to_lng]],
            "status": "unknown",
            "disaster_type": disaster,
            "destination": destination_name,
            "warnings": ["Route is estimated — verify with local authorities before evacuating"],
        }

    # Convert OSRM geometry [lng, lat] to [lat, lng] for frontend
    path = [[coord[1], coord[0]] for coord in route_data["geometry"]]

    return {
        "id": f"route-{int(from_lat*1000)}-{int(from_lng*1000)}",
        "source": "osrm",
        "distance_km": route_data["distance_km"],
        "walking_time_min": route_data["duration_min"] if profile == "foot" else round(route_data["duration_min"] / 3),
        "vehicle_time_min": route_data["duration_min"] if profile == "driving" else round(route_data["duration_min"] * 3),
        "path": path,
        "status": "clear",
        "disaster_type": disaster,
        "destination": destination_name,
        "profile": profile,
        "warnings": ["Verify road conditions with local authorities before evacuating"],
    }

@router.post("/route/{route_id}/block")
async def report_route_blocked(route_id: str):
    """Report a route segment as blocked — triggers recalculation.
    Note: This is a placeholder. Real implementation would store blocked segments
    and re-route avoiding them.
    """
    return {
        "success": True,
        "message": "Route block reported. Recalculate route to avoid blocked segments.",
        "alternate_available": True,
        "note": "Blocking reports are not yet persisted. Use 'Find Evacuation Route' again for alternate.",
    }

@router.get("/shelters")
async def get_nearby_shelters(lat: float, lng: float, db: Session = Depends(get_db)):
    """Get shelters near a location, sorted by distance."""
    shelters = db.query(Shelter).filter(Shelter.status == "open").all()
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
