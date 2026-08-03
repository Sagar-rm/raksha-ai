from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from database import get_db
from models.family_group import FamilyGroup, FamilyMember
from datetime import datetime
import random, string

router = APIRouter()

def _gen_code():
    return ''.join(random.choices(string.digits, k=6))

class CreateGroup(BaseModel):
    name: str
    creator_name: Optional[str] = None

class JoinGroup(BaseModel):
    code: str
    member_name: str

class CheckIn(BaseModel):
    group_id: int
    member_id: int
    status: str = "safe"
    lat: Optional[float] = None
    lng: Optional[float] = None
    location_name: Optional[str] = None

@router.post("/group")
def create_group(data: CreateGroup, db: Session = Depends(get_db)):
    code = _gen_code()
    # Ensure unique code
    while db.query(FamilyGroup).filter(FamilyGroup.join_code == code).first():
        code = _gen_code()
    group = FamilyGroup(name=data.name, join_code=code)
    db.add(group)
    db.commit()
    db.refresh(group)
    return {"id": group.id, "name": group.name, "join_code": group.join_code}

@router.post("/join")
def join_group(data: JoinGroup, db: Session = Depends(get_db)):
    group = db.query(FamilyGroup).filter(FamilyGroup.join_code == data.code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Invalid group code")
    member = FamilyMember(group_id=group.id, name=data.member_name, status="safe", last_checkin=datetime.now())
    db.add(member)
    db.commit()
    db.refresh(member)
    return {"success": True, "group_id": group.id, "group_name": group.name, "member_id": member.id}

@router.get("/group/{group_id}")
def get_group(group_id: int, db: Session = Depends(get_db)):
    group = db.query(FamilyGroup).filter(FamilyGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    members = db.query(FamilyMember).filter(FamilyMember.group_id == group_id).all()
    return {
        "id": group.id, "name": group.name, "join_code": group.join_code,
        "members": [{"id": m.id, "name": m.name, "status": m.status, "lat": m.lat, "lng": m.lng, "location_name": m.location_name, "last_checkin": m.last_checkin.isoformat() if m.last_checkin else None} for m in members],
    }

@router.post("/checkin")
def checkin(data: CheckIn, db: Session = Depends(get_db)):
    member = db.query(FamilyMember).filter(FamilyMember.id == data.member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found")
    member.status = data.status
    member.lat = data.lat
    member.lng = data.lng
    member.location_name = data.location_name
    member.last_checkin = datetime.now()
    db.commit()
    return {"success": True, "status": data.status}
