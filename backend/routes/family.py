"""Family safety routes with authorization, consent-based location sharing,
one-family-per-user enforcement, persistent chat, and ownership transfer."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime, timezone

from database import get_db
from dependencies import require_user
from models.family_group import FamilyGroup, FamilyMember
from models.family_message import FamilyMessage
from models.user import User
from models.audit_log import AuditLog
from utils.rate_limiter import check_general_rate_limit
from utils.timestamp import utc_iso
from fastapi import Request
import random, string
import secrets

router = APIRouter(tags=["Family"])

VALID_STATUSES = {"safe", "at-risk", "sos"}

# Join codes use eight uppercase ASCII letters or digits.
JOIN_CODE_LENGTH = 8
JOIN_CODE_ALPHABET = string.ascii_uppercase + string.digits

# Rate limit: max 10 invalid join-code attempts per 5 minutes per user/IP
JOIN_CODE_RATE_LIMIT_MAX = 10
JOIN_CODE_RATE_LIMIT_WINDOW = 300


def _gen_code():
    return ''.join(secrets.choice(JOIN_CODE_ALPHABET) for _ in range(JOIN_CODE_LENGTH))


def _iso(dt):
    return utc_iso(dt)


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


def _get_user_group_membership(db, user_id):
    """Return the (group, member) tuple for the user's current family, or None."""
    member = db.query(FamilyMember).filter(FamilyMember.user_id == user_id).first()
    if not member:
        return None
    group = db.query(FamilyGroup).filter(FamilyGroup.id == member.group_id).first()
    if not group:
        return None
    return group, member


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
    share_location: Optional[bool] = None  # Frontend compatibility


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


class MessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


class MessageOut(BaseModel):
    id: int
    group_id: int
    sender_id: Optional[int] = None
    sender_name: str
    message: str
    created_at: Optional[str] = None

    class Config:
        from_attributes = True


class TransferOwnership(BaseModel):
    new_owner_user_id: int


# ---------------------------------------------------------------------------
# User's current family (setup vs group dashboard)
# ---------------------------------------------------------------------------


@router.get("/my")
def get_my_family(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Return the authenticated user's current family group, or None.

    Used by the frontend to decide whether to show Create/Join options
    or the family dashboard.
    """
    membership = _get_user_group_membership(db, current_user.id)
    if not membership:
        return {"group": None, "members": [], "is_member": False}
    group, member = membership
    members = db.query(FamilyMember).filter(FamilyMember.group_id == group.id).all()
    return {
        "group": {
            "id": group.id,
            "name": group.name,
            "join_code": group.join_code,
            "created_by": group.created_by,
            "created_at": _iso(group.created_at),
        },
        "member": {
            "id": member.id,
            "group_id": member.group_id,
            "user_id": member.user_id,
            "name": member.name,
            "status": member.status,
            "lat": member.lat,
            "lng": member.lng,
            "location_name": member.location_name,
            "last_checkin": _iso(member.last_checkin),
            "location_sharing_consent": bool(member.location_sharing_consent),
        },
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
        "is_member": True,
    }


# ---------------------------------------------------------------------------
# Create group
# ---------------------------------------------------------------------------


@router.post("/group", response_model=GroupOut, status_code=201)
def create_group(data: CreateGroup, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Create a family safety group. Creator is recorded as created_by.

    A user may belong to only one family at a time; duplicate creation is rejected.
    """
    # One-family-per-user enforcement
    if _get_user_group_membership(db, current_user.id):
        raise HTTPException(
            status_code=400,
            detail="You are already a member of a family group. Leave it before creating a new one.",
        )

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
        "members": [
            {
                "id": member.id,
                "group_id": member.group_id,
                "user_id": member.user_id,
                "name": member.name,
                "status": member.status,
                "lat": member.lat,
                "lng": member.lng,
                "location_name": member.location_name,
                "last_checkin": _iso(member.last_checkin),
                "location_sharing_consent": bool(member.location_sharing_consent),
            }
        ],
    }


# ---------------------------------------------------------------------------
# Join group (with rate-limited invalid code protection)
# ---------------------------------------------------------------------------


@router.post("/join")
async def join_group(
    request: Request,
    data: JoinGroup,
    current_user: User = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Join a family group via join code. Links membership to the authenticated user.

    Rate-limits invalid join-code attempts. Enforces one-family-per-user.
    """
    identifier = f"join:{current_user.id}"
    allowed, _count, _ttl = await check_general_rate_limit(
        identifier,
        max_requests=JOIN_CODE_RATE_LIMIT_MAX,
        window_seconds=JOIN_CODE_RATE_LIMIT_WINDOW,
    )
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many join attempts. Please try again later.",
        )

    group = db.query(FamilyGroup).filter(FamilyGroup.join_code == data.code).first()
    if not group:
        # Still count the failed attempt against the rate limit above.
        raise HTTPException(status_code=404, detail="Invalid group code")

    # One-family-per-user: reject if already in a *different* family
    existing_membership = _get_user_group_membership(db, current_user.id)
    if existing_membership:
        existing_group, _existing_member = existing_membership
        if existing_group.id == group.id:
            # Already a member of this group - idempotent
            return {
                "success": True,
                "group_id": group.id,
                "group_name": group.name,
                "member_id": _existing_member.id,
                "already_member": True,
            }
        raise HTTPException(
            status_code=400,
            detail="You are already a member of another family group. Leave it before joining a new one.",
        )

    # Prevent duplicate membership for the same user in this group
    existing = db.query(FamilyMember).filter(
        FamilyMember.group_id == group.id,
        FamilyMember.user_id == current_user.id,
    ).first()
    if existing:
        return {
            "success": True,
            "group_id": group.id,
            "group_name": group.name,
            "member_id": existing.id,
            "already_member": True,
        }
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


# ---------------------------------------------------------------------------
# Get group details (members only)
# ---------------------------------------------------------------------------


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


# ---------------------------------------------------------------------------
# Check-in (safety status + consent-based location sharing)
# ---------------------------------------------------------------------------


@router.post("/checkin")
def checkin(data: CheckIn, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Submit a member check-in. Only the linked user may check in for their record."""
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

    # Consent-based location sharing (accept both field names for compatibility)
    consent = data.location_sharing_consent if data.location_sharing_consent is not None else data.share_location
    has_coords = data.lat is not None and data.lng is not None
    if consent is False:
        # Explicit revocation: clear consent and stored coordinates.
        member.location_sharing_consent = 0
        member.lat = None
        member.lng = None
        member.location_name = None
    elif consent is True:
        member.location_sharing_consent = 1
        if has_coords:
            member.lat = data.lat
            member.lng = data.lng
            member.location_name = data.location_name
        else:
            # Consent recorded, but no coordinates were submitted this time;
            # do not retain stale coordinates.
            member.lat = None
            member.lng = None
            member.location_name = None
    elif has_coords:
        # Coordinates without explicit consent are never stored. If consent was
        # previously granted, keep the record consistent by not overwriting it.
        if not member.location_sharing_consent:
            member.lat = None
            member.lng = None
            member.location_name = None
    member.status = data.status
    member.last_checkin = datetime.now(timezone.utc)
    db.commit()
    _audit(db, current_user, "family_checkin", data.member_id, f"status={data.status}, location_shared={bool(consent)}")
    return {"success": True, "status": data.status, "location_shared": bool(member.location_sharing_consent and member.lat is not None)}


# ---------------------------------------------------------------------------
# Leave group
# ---------------------------------------------------------------------------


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


# ---------------------------------------------------------------------------
# Remove member (owner only)
# ---------------------------------------------------------------------------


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


# ---------------------------------------------------------------------------
# Transfer ownership (owner only)
# ---------------------------------------------------------------------------


@router.post("/group/{group_id}/transfer-ownership")
def transfer_ownership(
    group_id: int,
    data: TransferOwnership,
    current_user: User = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Transfer family group ownership to another member. Only the creator can transfer."""
    group = _get_group_or_404(db, group_id)
    if group.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Only the group creator can transfer ownership")

    new_owner = db.query(FamilyMember).filter(
        FamilyMember.user_id == data.new_owner_user_id,
        FamilyMember.group_id == group_id,
    ).first()
    if not new_owner or new_owner.user_id is None:
        raise HTTPException(status_code=404, detail="Member not found in this group")

    group.created_by = new_owner.user_id
    db.commit()
    _audit(db, current_user, "family_group_transfer", group_id, f"new_owner={new_owner.user_id}")
    return {"success": True, "message": "Ownership transferred", "new_owner_id": new_owner.user_id}


# ---------------------------------------------------------------------------
# Delete family (owner only, with confirmation enforced client-side)
# ---------------------------------------------------------------------------


@router.delete("/group/{group_id}")
def delete_group(
    group_id: int,
    current_user: User = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Delete a family group. Only the creator can delete, and only when no
    other members remain (they must leave or be removed first)."""
    group = _get_group_or_404(db, group_id)
    if group.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Only the group creator can delete the group")

    other_members = db.query(FamilyMember).filter(
        FamilyMember.group_id == group_id,
        FamilyMember.user_id != current_user.id,
    ).count()
    if other_members > 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete group while other members remain. Remove all members first.",
        )

    db.query(FamilyMember).filter(FamilyMember.group_id == group_id).delete()
    db.delete(group)
    db.commit()
    _audit(db, current_user, "family_group_delete", group_id, "group deleted by creator")
    return {"success": True, "message": "Family group deleted"}


# ---------------------------------------------------------------------------
# Family chat (persistent, multi-user, members-only)
# ---------------------------------------------------------------------------


@router.get("/group/{group_id}/messages", response_model=List[MessageOut])
def get_messages(
    group_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Fetch message history for a family group. Members only."""
    group = _get_group_or_404(db, group_id)
    if not _is_group_member(db, group_id, current_user.id):
        raise HTTPException(status_code=403, detail="Not a member of this family group")
    # Newest page first, then reverse so the returned page is chronological
    # (oldest -> newest) for display while always covering the latest messages.
    messages = (
        db.query(FamilyMessage)
        .filter(FamilyMessage.group_id == group_id)
        .order_by(FamilyMessage.created_at.desc(), FamilyMessage.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    messages.reverse()
    return [
        {
            "id": m.id,
            "group_id": m.group_id,
            "sender_id": m.sender_id,
            "sender_name": m.sender_name,
            "message": m.message,
            "created_at": _iso(m.created_at),
        }
        for m in messages
    ]


@router.post("/group/{group_id}/messages", response_model=MessageOut, status_code=201)
def send_message(
    group_id: int,
    data: MessageIn,
    current_user: User = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Send a chat message to a family group. Members only."""
    group = _get_group_or_404(db, group_id)
    if not _is_group_member(db, group_id, current_user.id):
        raise HTTPException(status_code=403, detail="Not a member of this family group")
    message = FamilyMessage(
        group_id=group_id,
        sender_id=current_user.id,
        sender_name=current_user.name or "Member",
        message=data.message,
    )
    db.add(message)
    db.commit()
    db.refresh(message)
    _audit(db, current_user, "family_message", group_id, f"message_id={message.id}")
    return {
        "id": message.id,
        "group_id": message.group_id,
        "sender_id": message.sender_id,
        "sender_name": message.sender_name,
        "message": message.message,
        "created_at": _iso(message.created_at),
    }
