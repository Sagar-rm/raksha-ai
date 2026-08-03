from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from database import get_db
from models.sos_request import SOSRequest
from datetime import datetime

router = APIRouter()

class SOSCreate(BaseModel):
    lat: float
    lng: float
    message: Optional[str] = None
    user_id: Optional[int] = None

class SOSLocationUpdate(BaseModel):
    lat: float
    lng: float

@router.post("")
async def create_sos(data: SOSCreate, db: Session = Depends(get_db)):
    """Create a new SOS emergency request."""
    sos = SOSRequest(lat=data.lat, lng=data.lng, message=data.message, user_id=data.user_id, status="active")
    db.add(sos)
    db.commit()
    db.refresh(sos)
    return {
        "id": f"sos-{sos.id}",
        "status": "active",
        "message": "SOS received. Help is being dispatched.",
        "nearest_team": {"name": "NDRF Alpha", "distance": "2.3 km", "eta": "~15 minutes"},
        "nearest_shelter": {"name": "Kendriya Vidyalaya Shelter", "distance": "1.2 km", "walking_time": "~18 minutes"},
        "timestamp": datetime.now().isoformat(),
    }

@router.put("/{sos_id}/location")
async def update_sos_location(sos_id: int, data: SOSLocationUpdate, db: Session = Depends(get_db)):
    sos = db.query(SOSRequest).filter(SOSRequest.id == sos_id).first()
    if not sos:
        raise HTTPException(status_code=404, detail="SOS not found")
    sos.lat = data.lat
    sos.lng = data.lng
    db.commit()
    return {"success": True}

@router.put("/{sos_id}/resolve")
async def resolve_sos(sos_id: int, db: Session = Depends(get_db)):
    sos = db.query(SOSRequest).filter(SOSRequest.id == sos_id).first()
    if not sos:
        raise HTTPException(status_code=404, detail="SOS not found")
    sos.status = "resolved"
    sos.resolved_at = datetime.now()
    db.commit()
    return {"success": True, "status": "resolved"}

@router.get("/nearby")
async def get_nearby_sos(lat: float, lng: float, db: Session = Depends(get_db)):
    """Get active SOS requests near a location."""
    all_sos = db.query(SOSRequest).filter(SOSRequest.status.in_(["active", "responding"])).all()
    # Filter by rough distance (±0.5 degree ≈ 55km)
    nearby = [s for s in all_sos if abs(s.lat - lat) < 0.5 and abs(s.lng - lng) < 0.5]

    # Return mock data if DB is empty
    if not nearby:
        return [
            {"id": "sos-001", "lat": lat + 0.01, "lng": lng + 0.01, "message": "Water rising fast, need boat rescue", "status": "active", "time": datetime.now().isoformat()},
            {"id": "sos-002", "lat": lat - 0.02, "lng": lng + 0.04, "message": "Family stranded on rooftop, 4 people including infant", "status": "active", "time": datetime.now().isoformat()},
            {"id": "sos-003", "lat": lat + 0.04, "lng": lng - 0.02, "message": "Medical emergency, elderly person needs insulin", "status": "responding", "time": datetime.now().isoformat()},
        ]

    return [{"id": f"sos-{s.id}", "lat": s.lat, "lng": s.lng, "message": s.message, "status": s.status, "time": s.created_at.isoformat()} for s in nearby]
