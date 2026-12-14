"""Family safety routes with authorization and consent-based location sharing."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime, timezone

from database import get_db
from dependencies import require_user
from models.family_group import FamilyGroup, FamilyMember
from models.user import User
from models.audit_log import AuditLog
import random, string
import secrets

router = APIRouter(tags=["Family"])

VALID_STATUSES = {"safe", "at-risk", "sos"}

# Join code: 8 alphanumeric chars = 62^8 ≈ 218 trillion combinations
JOIN_CODE_LENGTH = 8
JOIN_CODE_ALPHABET = string.ascii_uppercase + string.digits

def _gen_code():
    return ''.join(secrets.choice(JOIN_CODE_ALPHABET) for _ in range(JOIN_CODE_LENGTH))


def _iso(dt):
    return dt.isoformat() if dt else None


def _audit(db, user, action, entity_id, details):
    db.add(AuditLog(
        user_id=user.id,
        user_role=user.role,
        action=action,
        entity_type="family",
        entity_id=str(entity_id),
        details=details,
        ip_address="client",
    ))
    db.commit()


def _get_group_or_404(db, group_id):
    group = db.query(FamilyGroup).filter(FamilyGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    return group


def _is_group_member(db, group_id, user_id):
    return db.query(FamilyMember).filter(
        FamilyMember.group_id == group_id,
        FamilyMember.user_id == user_id,
    ).first() is not None


class CreateGroup(BaseModel):
    name: str = Field(min_length=2, max_length=100)


class JoinGroup(BaseModel):
    code: str
    member_name: Optional[str] = None


class CheckIn(BaseModel):
    group_id: int
    member_id: int
    status: str = Field(default="safe", pattern="^(safe|at-risk|sos)$")
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    location_name: Optional[str] = None
    location_sharing_consent: Optional[bool] = None


class MemberOut(BaseModel):
    id: int
    group_id: int
    user_id: Optional[int] = None
    name: Optional[str] = None
    status: str
    lat: Optional[float] = None
    lng: Optional[float] = None
    location_name: Optional[str] = None
    last_checkin: Optional[str] = None
    location_sharing_consent: bool = False

    class Config:
        from_attributes = True


class GroupOut(BaseModel):
    id: int
    name: str
    join_code: str
    created_by: Optional[int] = None
    created_at: Optional[str] = None
    members: List[MemberOut] = []

    class Config:
        from_attributes = True


@router.post("/group", response_model=GroupOut, status_code=201)
def create_group(data: CreateGroup, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Create a family safety group. Creator is recorded as created_by."""
    code = _gen_code()
    while db.query(FamilyGroup).filter(FamilyGroup.join_code == code).first():
        code = _gen_code()
    group = FamilyGroup(name=data.name, join_code=code, created_by=current_user.id)
    db.add(group)
    db.commit()
    db.refresh(group)
    # Auto-add creator as a member
    member = FamilyMember(
        group_id=group.id,
        user_id=current_user.id,
        name=current_user.name or data.name,
        status="safe",
        last_checkin=datetime.now(timezone.utc),
        location_sharing_consent=0,
    )
    db.add(member)
    db.commit()
    _audit(db, current_user, "family_group_create", group.id, f"name={data.name}")
    return {
        "id": group.id,
        "name": group.name,
        "join_code": group.join_code,
        "created_by": group.created_by,
        "created_at": _iso(group.created_at),
        "members": [],
    }


@router.post("/join")
def join_group(data: JoinGroup, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Join a family group via join code. Links membership to the authenticated user."""
    group = db.query(FamilyGroup).filter(FamilyGroup.join_code == data.code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Invalid group code")
    # Prevent duplicate membership for the same user
    existing = db.query(FamilyMember).filter(
        FamilyMember.group_id == group.id,
        FamilyMember.user_id == current_user.id,
    ).first()
    if existing:
        return {"success": True, "group_id": group.id, "group_name": group.name, "member_id": existing.id, "already_member": True}
    member = FamilyMember(
        group_id=group.id,
        user_id=current_user.id,
        name=data.member_name or current_user.name or "Member",
        status="safe",
        last_checkin=datetime.now(timezone.utc),
        location_sharing_consent=0,
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    _audit(db, current_user, "family_group_join", group.id, f"member={member.id}")
    return {"success": True, "group_id": group.id, "group_name": group.name, "member_id": member.id}


@router.get("/group/{group_id}", response_model=GroupOut)
def get_group(group_id: int, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Get group details. Only members of the group may view it."""
    group = _get_group_or_404(db, group_id)
    if not _is_group_member(db, group_id, current_user.id):
        raise HTTPException(status_code=403, detail="Not a member of this family group")
    members = db.query(FamilyMember).filter(FamilyMember.group_id == group_id).all()
    return {
        "id": group.id,
        "name": group.name,
        "join_code": group.join_code,
        "created_by": group.created_by,
        "created_at": _iso(group.created_at),
        "members": [
            {
                "id": m.id,
                "group_id": m.group_id,
                "user_id": m.user_id,
                "name": m.name,
                "status": m.status,
                "lat": m.lat,
                "lng": m.lng,
                "location_name": m.location_name,
                "last_checkin": _iso(m.last_checkin),
                "location_sharing_consent": bool(m.location_sharing_consent),
            }
            for m in members
        ],
    }


@router.post("/checkin")
def checkin(data: CheckIn, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Submit a member check-in. Only the member's owner may update their own record."""
    member = db.query(FamilyMember).filter(FamilyMember.id == data.member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found")
    # Authorization: only the user linked to this member may check in
    if member.user_id is not None and member.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to check in for this member")
    # Group membership check
    if not _is_group_member(db, data.group_id, current_user.id):
        raise HTTPException(status_code=403, detail="Not a member of this group")
    if data.group_id != member.group_id:
        raise HTTPException(status_code=400, detail="Member does not belong to this group")

    # Consent-based location sharing
    if data.lat is not None and data.lng is not None:
        if data.location_sharing_consent is True:
            member.location_sharing_consent = 1
            member.lat = data.lat
            member.lng = data.lng
            member.location_name = data.location_name
        else:
            # Location provided but not consented: do not store location
            member.lat = None
            member.lng = None
            member.location_name = None
    member.status = data.status
    member.last_checkin = datetime.now(timezone.utc)
    db.commit()
    _audit(db, current_user, "family_checkin", data.member_id, f"status={data.status}, location_shared={bool(data.location_sharing_consent)}")
    return {"success": True, "status": data.status, "location_shared": bool(member.location_sharing_consent and member.lat is not None)}


@router.post("/group/{group_id}/leave")
def leave_group(group_id: int, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Leave a family group. Creator cannot leave if they are the only admin; they must delete the group."""
    group = _get_group_or_404(db, group_id)
    member = db.query(FamilyMember).filter(
        FamilyMember.group_id == group_id,
        FamilyMember.user_id == current_user.id,
    ).first()
    if not member:
        raise HTTPException(status_code=404, detail="You are not a member of this group")

    # Check if user is the group creator
    is_creator = group.created_by == current_user.id

    if is_creator:
        # Count other members
        other_members = db.query(FamilyMember).filter(
            FamilyMember.group_id == group_id,
            FamilyMember.user_id != current_user.id,
        ).count()
        if other_members > 0:
            raise HTTPException(
                status_code=400,
                detail="As the group creator, you cannot leave while other members remain. Transfer ownership or remove all members first."
            )
        # Creator is the only member - delete the group entirely
        db.query(FamilyMember).filter(FamilyMember.group_id == group_id).delete()
        db.delete(group)
        db.commit()
        _audit(db, current_user, "family_group_delete", group_id, "creator left and deleted group")
        return {"success": True, "message": "Group deleted (you were the only member)"}
    else:
        # Regular member leaves
        db.delete(member)
        db.commit()
        _audit(db, current_user, "family_group_leave", group_id, f"member={member.id}")
        return {"success": True, "message": "Left the group successfully"}


@router.delete("/group/{group_id}/member/{member_id}")
def remove_member(
    group_id: int,
    member_id: int,
    current_user: User = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Remove a member from the group. Only the group creator can remove other members."""
    group = _get_group_or_404(db, group_id)

    # Only creator can remove members
    if group.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Only the group creator can remove members")

    member = db.query(FamilyMember).filter(
        FamilyMember.id == member_id,
        FamilyMember.group_id == group_id,
    ).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found in this group")

    # Cannot remove yourself (use leave endpoint)
    if member.user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Use the leave endpoint to remove yourself")

    db.delete(member)
    db.commit()
    _audit(db, current_user, "family_member_remove", group_id, f"removed_member={member_id}")
    return {"success": True, "message": "Member removed from group"}
