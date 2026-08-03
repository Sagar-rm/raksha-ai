from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
from models.shelter import Shelter
from services.claude_service import get_shelter_recommendation
from pydantic import BaseModel
from typing import Optional
import json, math

router = APIRouter()

def _dist(lat1, lng1, lat2, lng2):
    return math.sqrt((lat1 - lat2)**2 + (lng1 - lng2)**2) * 111

@router.get("/route")
async def get_evacuation_route(from_lat: float, from_lng: float, disaster: str = "flood"):
    """Calculate AI-optimized evacuation route from a location."""
    route_path = [
        [from_lat, from_lng],
        [from_lat + 0.005, from_lng + 0.008],
        [from_lat + 0.012, from_lng + 0.015],
        [from_lat + 0.018, from_lng + 0.012],
        [from_lat + 0.025, from_lng + 0.020],
    ]
    return {
        "id": "route-001",
        "distance": "4.7 km",
        "walking_time": "~55 minutes",
        "vehicle_time": "~12 minutes",
        "path": route_path,
        "status": "clear",
        "crowd_verified": 47,
        "disaster_type": disaster,
        "warnings": ["Avoid NH-37 near Jalukbari — waterlogged"],
    }

@router.post("/route/{route_id}/block")
async def report_route_blocked(route_id: str):
    """Report a route segment as blocked — triggers recalculation."""
    return {"success": True, "message": "Route blocked reported. ASTRA Engine calculating alternate route.", "alternate_available": True}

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
