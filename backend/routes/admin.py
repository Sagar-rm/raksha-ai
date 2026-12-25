"""Admin routes: user & role management, audit logs, dashboard stats."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, field_serializer
from typing import Optional, List
from datetime import datetime, timezone

from database import get_db
from dependencies import require_admin
from models.user import User, rejected_ids
from models.responder_team import ResponderTeam
from models.audit_log import AuditLog
from services.sos_service import incident_counts
from models.alert import Alert
from models.shelter import Shelter
from pydantic import Field
from utils.timestamp import utc_iso

router = APIRouter(prefix="/api/admin", tags=["Admin"])


def _audit(db: Session, user: User, action: str, entity_type: str, entity_id: str, details: str):
    db.add(AuditLog(
        user_id=user.id if user else None,
        user_role=user.role if user else None,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        ip_address="admin",
    ))
    db.commit()


class UserOut(BaseModel):
    id: int
    phone: Optional[str] = None
    email: Optional[str] = None
    name: Optional[str] = None
    role: str
    is_active: bool
    is_approved: bool
    is_rejected: bool = False
    approved_by: Optional[int] = None
    approved_at: Optional[datetime] = None
    language: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True

    @field_serializer('approved_at', 'created_at', when_used='json')
    def serialize_dt(self, v: Optional[datetime], _info):
        return utc_iso(v)


class RoleUpdate(BaseModel):
    role: str


class AuditOut(BaseModel):
    id: int
    user_id: Optional[int] = None
    user_role: Optional[str] = None
    action: str
    entity_type: Optional[str] = None
    entity_id: Optional[str] = None
    details: Optional[str] = None
    created_at: str

    class Config:
        from_attributes = True


@router.get("/users", response_model=List[UserOut])
def list_users(current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Admin: list all users."""
    rejected = rejected_ids(db)
    users = db.query(User).order_by(User.created_at.desc()).all()
    for user in users:
        user.is_rejected = not user.is_approved and user.id in rejected
    return users


@router.get("/users/pending", response_model=List[UserOut])
def list_pending_responders(
    current_user: User = Depends(require_admin), db: Session = Depends(get_db)
):
    """Admin: list responders awaiting approval."""
    return (
        db.query(User)
        .filter(User.role == "responder", User.is_approved == False)  # noqa: E712
        .filter(~User.id.in_(rejected_ids(db)))
        .order_by(User.created_at.desc())
        .all()
    )


@router.put("/users/{user_id}/approve", response_model=UserOut)
def approve_responder(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin: approve a pending responder account."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role != "responder":
        raise HTTPException(status_code=400, detail="Only responder accounts can be approved")
    if user.is_approved:
        raise HTTPException(status_code=400, detail="Responder is already approved")
    if user.id in rejected_ids(db):
        raise HTTPException(status_code=409, detail="This application was rejected")
    user.is_approved = True
    user.is_active = True
    user.approved_by = current_user.id
    user.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)
    _audit(
        db,
        current_user,
        "responder_approve",
        "user",
        str(user_id),
        f"responder_id={user_id}, approver_id={current_user.id}",
    )
    return user


@router.put("/users/{user_id}/reject", response_model=UserOut)
def reject_responder(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin: reject a pending responder account (deactivates it)."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role != "responder":
        raise HTTPException(status_code=400, detail="Only responder accounts can be rejected")
    if user.is_approved:
        raise HTTPException(status_code=400, detail="Responder is already approved; use deactivate instead")
    if user.id in rejected_ids(db):
        raise HTTPException(status_code=409, detail="Already rejected")
    user.is_active = False
    user.is_tracking = False
    _audit(
        db,
        current_user,
        "responder_reject",
        "user",
        str(user_id),
        f"responder_id={user_id}, approver_id={current_user.id}",
    )
    user.is_rejected = True
    return user


@router.get("/users/{user_id}", response_model=UserOut)
def get_user(user_id: int, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.put("/users/{user_id}/role", response_model=UserOut)
def update_user_role(user_id: int, data: RoleUpdate, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Admin: update a user's role."""
    if data.role not in ("citizen", "responder", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    old_role = user.role
    if user.id == current_user.id and old_role != data.role:
        raise HTTPException(status_code=400, detail="Cannot change your own role")
    if not user.is_approved:
        raise HTTPException(status_code=409, detail="Account is not approved")
    if user.role != data.role:
        user.is_tracking = False
        db.query(ResponderTeam).filter_by(responder_id=user.id).update({"is_active": 0})
    user.role = data.role
    db.commit()
    db.refresh(user)
    if old_role != data.role:
        _audit(db, current_user, "user_role_update", "user", str(user_id), f"{old_role}->{data.role}")
    return user


@router.put("/users/{user_id}/active", response_model=UserOut)
def set_user_active(user_id: int, is_active: bool = Query(...), current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Admin: activate or deactivate a user."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if current_user.id == user.id and not is_active:
        raise HTTPException(status_code=400, detail="Cannot deactivate yourself")
    if is_active and not user.is_approved:
        raise HTTPException(status_code=409, detail="Account is not approved")
    if not is_active:
        user.is_tracking = False
    user.is_active = is_active
    db.commit()
    db.refresh(user)
    _audit(db, current_user, "user_active_update", "user", str(user_id), f"is_active={is_active}")
    return user


@router.get("/audit", response_model=List[AuditOut])
def list_audit_logs(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    limit: int = Query(100, le=1000),
    offset: int = Query(0, ge=0),
):
    """Admin: view audit logs."""
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).offset(offset).limit(limit).all()
    result = []
    for l in logs:
        result.append({
            "id": l.id,
            "user_id": l.user_id,
            "user_role": l.user_role,
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": l.details,
            "created_at": utc_iso(l.created_at),
        })
    return result


@router.get("/stats")
def admin_stats(current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Admin operations dashboard stats."""
    return {
        "users": db.query(User).count(),
        "users_by_role": {
            r: db.query(User).filter(User.role == r).count() for r in ("citizen", "responder", "admin")
        },
        **incident_counts(db, current_user),
        "alerts": db.query(Alert).count(),
    }


class ShelterOut(BaseModel):
    id: int
    name: str
    address: str
    lat: float
    lng: float
    capacity: int
    occupancy: int
    facilities: Optional[str] = None
    contact: Optional[str] = None
    status: str
    agency: Optional[str] = None

    class Config:
        from_attributes = True


class ShelterUpdate(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(open|closed|full|maintenance)$")
    occupancy: Optional[int] = Field(default=None, ge=0)
    capacity: Optional[int] = Field(default=None, ge=0)
    contact: Optional[str] = None


@router.get("/shelters", response_model=List[ShelterOut])
def list_admin_shelters(current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Admin: list recorded shelters."""
    return db.query(Shelter).order_by(Shelter.id).all()


@router.put("/shelters/{shelter_id}", response_model=ShelterOut)
def update_shelter(
    shelter_id: int,
    data: ShelterUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin: update shelter operational status/occupancy."""
    shelter = db.query(Shelter).filter(Shelter.id == shelter_id).first()
    if not shelter:
        raise HTTPException(status_code=404, detail="Shelter not found")
    update = data.model_dump(exclude_unset=True)
    new_capacity = update.get("capacity", shelter.capacity)
    new_occupancy = update.get("occupancy", shelter.occupancy)
    if new_occupancy is not None and new_capacity is not None and new_occupancy > new_capacity:
        raise HTTPException(status_code=400, detail="Occupancy cannot exceed capacity")
    for key, value in update.items():
        setattr(shelter, key, value)
    db.commit()
    db.refresh(shelter)
    _audit(db, current_user, "shelter_update", "shelter", str(shelter_id), f"fields={sorted(update.keys())}")
    return shelter
