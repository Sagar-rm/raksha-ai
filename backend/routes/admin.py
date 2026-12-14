"""Admin routes: user & role management, audit logs, dashboard stats."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, field_serializer
from typing import Optional, List
from datetime import datetime, timezone

from database import get_db
from dependencies import require_admin
from models.user import User
from models.audit_log import AuditLog
from models.sos_request import SOSRequest
from models.alert import Alert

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
    approved_by: Optional[int] = None
    approved_at: Optional[datetime] = None
    language: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True

    @field_serializer('approved_at', 'created_at', when_used='json')
    def serialize_dt(self, v: Optional[datetime], _info):
        return v.isoformat() if v else None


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
    return db.query(User).order_by(User.created_at.desc()).all()


@router.get("/users/pending", response_model=List[UserOut])
def list_pending_responders(
    current_user: User = Depends(require_admin), db: Session = Depends(get_db)
):
    """Admin: list responders awaiting approval."""
    return (
        db.query(User)
        .filter(User.role == "responder", User.is_approved == False)  # noqa: E712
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
    user.is_active = False
    db.commit()
    db.refresh(user)
    _audit(
        db,
        current_user,
        "responder_reject",
        "user",
        str(user_id),
        f"responder_id={user_id}, approver_id={current_user.id}",
    )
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
    user.role = data.role
    db.commit()
    db.refresh(user)
    return user


@router.put("/users/{user_id}/active", response_model=UserOut)
def set_user_active(user_id: int, is_active: bool = Query(...), current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Admin: activate or deactivate a user."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_active = is_active
    db.commit()
    db.refresh(user)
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
            "created_at": l.created_at.isoformat() if l.created_at else None,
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
        "active_sos": db.query(SOSRequest).filter(SOSRequest.status == "active").count(),
        "responding_sos": db.query(SOSRequest).filter(SOSRequest.status == "responding").count(),
        "resolved_sos": db.query(SOSRequest).filter(SOSRequest.status == "resolved").count(),
        "cancelled_sos": db.query(SOSRequest).filter(SOSRequest.status == "cancelled").count(),
        "failed_sos": db.query(SOSRequest).filter(SOSRequest.status == "failed").count(),
        "alerts": db.query(Alert).count(),
    }
