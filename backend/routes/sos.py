"""SOS emergency request lifecycle routes."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional, List, Set
from datetime import datetime, timezone
import math
import asyncio
import json
import uuid

from database import get_db
from dependencies import REQUIRE_AUTH, get_current_user, require_user, require_approved_responder
from services.tracking import latest_fixes, location
from services.sos_service import (
    OPEN, CLOSED, TRANSITIONS, open_incidents, history_query, reserve_sqlite_writer, update_open,
)
from models.sos_request import SOSRequest
from models.rescue_team import RescueTeam
from models.responder_team import ResponderTeam
from models.user import User
from models.audit_log import AuditLog
from utils.timestamp import utc_iso

router = APIRouter(tags=["SOS"])

def require_sos_user(user: User = Depends(require_user)):
    if user.role != "citizen":
        require_approved_responder(user)
    return user


def _visible_incident(db, sos_id, user):
    incident = db.get(SOSRequest, sos_id)
    if not incident:
        raise HTTPException(404, "SOS not found")
    if user.role == "citizen" and incident.user_id != user.id:
        raise HTTPException(403, "Not authorized to view this SOS")
    if user.role == "responder" and incident.status in CLOSED:
        if not history_query(db, user).filter_by(id=sos_id).first():
            raise HTTPException(403, "This incident is outside your history")
    return incident


# Duplicate suppression window (seconds): a citizen cannot create another active SOS
# within this window from the same location.
DUPLICATE_WINDOW_SECONDS = 600


VALID_EMERGENCY_TYPES = {"medical", "fire", "flood", "earthquake", "crime", "other"}


class SOSCreate(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    message: Optional[str] = Field(default=None, max_length=500)
    emergency_type: Optional[str] = Field(default=None, pattern="^(medical|fire|flood|earthquake|crime|other)$")
    priority: Optional[int] = Field(default=None, ge=1, le=4)


class SOSLocationUpdate(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class SOSStatusUpdate(BaseModel):
    status: str = Field(pattern="^(" + "|".join(TRANSITIONS) + ")$")
    expected_status: Optional[str] = None
    failure_reason: Optional[str] = None


class SOSClaim(BaseModel):
    """Claim ownership of an SOS incident (atomic operation)."""
    pass  # No additional fields needed; responder identity comes from auth


class TeamAssignRequest(BaseModel):
    team_id: int


class SOSOut(BaseModel):
    id: str
    user_id: Optional[int] = None
    lat: float
    lng: float
    message: Optional[str] = None
    emergency_type: Optional[str] = None
    priority: Optional[int] = None
    status: str
    assigned_team_id: Optional[int] = None
    claimed_by: Optional[int] = None
    claimed_at: Optional[str] = None
    created_at: str
    resolved_at: Optional[str] = None
    cancelled_at: Optional[str] = None
    failure_reason: Optional[str] = None
    acknowledged_at: Optional[str] = None

    class Config:
        from_attributes = True


class TeamOut(BaseModel):
    id: int
    name: str
    agency: str
    members: int
    lat: Optional[float] = None
    lng: Optional[float] = None
    status: str
    current_task: Optional[str] = None

    class Config:
        from_attributes = True


def _audit(db, user, action, entity_id, details):
    db.add(AuditLog(
        user_id=user.id,
        user_role=user.role,
        action=action,
        entity_type="sos_request",
        entity_id=str(entity_id),
        details=details,
        ip_address="client",
    ))
    db.commit()


def _serialize(sos: SOSRequest) -> dict:
    return {
        "id": f"sos-{sos.id}",
        "user_id": sos.user_id,
        "lat": sos.lat,
        "lng": sos.lng,
        "message": sos.message,
        "emergency_type": sos.emergency_type,
        "priority": sos.priority,
        "status": sos.status,
        "assigned_team_id": sos.assigned_team_id,
        "claimed_by": getattr(sos, "claimed_by", None),
        "claimed_at": utc_iso(sos.claimed_at),
        "created_at": utc_iso(sos.created_at),
        "cancelled_at": utc_iso(sos.cancelled_at),
        "failure_reason": sos.failure_reason,
        "resolved_at": utc_iso(sos.resolved_at),
        "acknowledged_at": utc_iso(sos.acknowledged_at),
    }


def _get_responder_authorized_team_ids(responder_id: int, db: Session) -> List[int]:
    """Get team IDs the responder is authorized to operate."""
    return [rt.team_id for rt in db.query(ResponderTeam).filter(
        ResponderTeam.responder_id == responder_id,
        ResponderTeam.is_active == 1
    ).all()]


def _check_team_availability(team_id: int, db: Session) -> RescueTeam:
    """Check if team exists and is available for assignment."""
    team = db.query(RescueTeam).filter_by(id=team_id).with_for_update().first()
    if not team:
        raise HTTPException(status_code=404, detail="Rescue team not found")
    if team.status == "off-duty":
        raise HTTPException(status_code=400, detail="Cannot assign off-duty team")
    # Check if team is already assigned to an open SOS
    busy = db.query(SOSRequest).filter(
        SOSRequest.assigned_team_id == team_id,
        SOSRequest.status.in_(OPEN)
    ).first()
    if busy:
        raise HTTPException(
            status_code=409,
            detail=f"Team already assigned to active SOS (sos-{busy.id})"
        )
    return team


@router.post("", status_code=201)
async def create_sos(data: SOSCreate, current_user: User = Depends(require_sos_user), db: Session = Depends(get_db)):
    """Citizen submits an emergency SOS request.

    - Location is permission-based (from client; GPS captured on frontend).
    - Unique request ID generated by the backend.
    - Duplicate active submissions from same user/location are suppressed.
    - Never claims a rescue team has been dispatched.
    """
    # Serialize duplicate checks for a citizen, including concurrent creates.
    reserve_sqlite_writer(db)
    db.query(User.id).filter_by(id=current_user.id).with_for_update().one()
    now = datetime.now(timezone.utc)
    recent = db.query(SOSRequest).filter(
        SOSRequest.user_id == current_user.id,
        SOSRequest.status.in_(OPEN),
    ).all()
    for s in recent:
        if not s.created_at:
            continue
        created = s.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if (now - created).total_seconds() < DUPLICATE_WINDOW_SECONDS:
            dist = math.sqrt((s.lat - data.lat) ** 2 + (s.lng - data.lng) ** 2) * 111
            if dist < 1.0:  # within ~1 km
                raise HTTPException(
                    status_code=409,
                    detail={
                        "message": "An active SOS request already exists for your location.",
                        "existing_sos_id": f"sos-{s.id}",
                        "status": s.status,
                    },
                )

    sos = SOSRequest(
        user_id=current_user.id,
        lat=data.lat,
        lng=data.lng,
        message=data.message,
        emergency_type=data.emergency_type,
        priority=data.priority,
        status="active",
    )
    db.add(sos)
    db.flush()

    _audit(db, current_user, "sos_create", sos.id, f"lat={data.lat}, lng={data.lng}")
    _notify_queue_event("sos_created", {
        "type": "sos_created",
        "sos": _serialize(sos),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    return {
        "id": f"sos-{sos.id}",
        "status": "active",
        "message": "SOS received and recorded. Awaiting responder acknowledgment.",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "note": "No rescue team has been dispatched yet. A responder must acknowledge and assign this request.",
    }


@router.get("/active", response_model=List[SOSOut])
def list_active_sos(
    current_user: User = Depends(require_approved_responder),
    db: Session = Depends(get_db),
    # Filtering parameters
    emergency_type: Optional[str] = Query(None, pattern="^(medical|fire|flood|earthquake|crime|other)$"),
    priority: Optional[int] = Query(None, ge=1, le=4),
    status: Optional[str] = Query(None, pattern="^(" + "|".join(OPEN) + ")$"),
    # Distance filtering (requires responder location)
    user_lat: Optional[float] = Query(None, ge=-90, le=90),
    user_lng: Optional[float] = Query(None, ge=-180, le=180),
    radius_km: Optional[int] = Query(None, ge=1, le=500),
    # Sorting
    sort_by: Optional[str] = Query("created_at", pattern="^(created_at|priority|emergency_type)$"),
    sort_order: Optional[str] = Query("desc", pattern="^(asc|desc)$"),
):
    """Responder/Admin: view all active SOS requests (queue) with filtering and sorting."""
    query = open_incidents(db)
    
    # Apply filters
    if emergency_type:
        query = query.filter(SOSRequest.emergency_type == emergency_type)
    if priority:
        query = query.filter(SOSRequest.priority == priority)
    if status:
        query = query.filter(SOSRequest.status == status)
    
    # Apply distance filtering if location provided
    sos_list = query.all()
    if user_lat is not None and user_lng is not None and radius_km is not None:
        filtered = []
        for sos in sos_list:
            dist = math.sqrt((sos.lat - user_lat) ** 2 + (sos.lng - user_lng) ** 2) * 111
            if dist <= radius_km:
                filtered.append(sos)
        sos_list = filtered
    
    # Apply sorting
    reverse = sort_order == "desc"
    if sort_by == "priority":
        sos_list.sort(key=lambda s: s.priority or 5, reverse=reverse)
    elif sort_by == "emergency_type":
        sos_list.sort(key=lambda s: s.emergency_type or "", reverse=reverse)
    else:  # created_at
        sos_list.sort(key=lambda s: s.created_at or datetime.min, reverse=reverse)
    
    return [_serialize(s) for s in sos_list]


@router.get("/my", response_model=List[SOSOut])
def my_sos(
    current_user: User = Depends(require_sos_user),
    db: Session = Depends(get_db),
):
    """Citizen: view their own SOS requests and actual status."""
    sos_list = db.query(SOSRequest).filter(
        SOSRequest.user_id == current_user.id
    ).order_by(SOSRequest.created_at.desc(), SOSRequest.id.desc()).all()
    return [_serialize(s) for s in sos_list]


@router.get("/history", response_model=List[SOSOut])
def responder_sos_history(
    current_user: User = Depends(require_approved_responder),
    db: Session = Depends(get_db),
    status: Optional[str] = Query(None, pattern="^(" + "|".join(TRANSITIONS) + ")$"),
    emergency_type: Optional[str] = Query(None, pattern="^(medical|fire|flood|earthquake|crime|other)$"),
    priority: Optional[int] = Query(None, ge=1, le=4),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    closed_only: bool = False,
):
    """Responder/Admin: view incident history (all incidents they claimed or were assigned to)."""
    query = history_query(db, current_user)
    if closed_only:
        query = query.filter(SOSRequest.status.in_(CLOSED))
    if status:
        query = query.filter(SOSRequest.status == status)
    if emergency_type:
        query = query.filter(SOSRequest.emergency_type == emergency_type)
    if priority:
        query = query.filter(SOSRequest.priority == priority)
    
    sos_list = query.order_by(SOSRequest.created_at.desc(), SOSRequest.id.desc()).offset(offset).limit(limit).all()
    return [_serialize(s) for s in sos_list]


@router.get("/{sos_id}", response_model=SOSOut)
def get_sos(
    sos_id: int,
    current_user: User = Depends(require_sos_user),
    db: Session = Depends(get_db),
):
    sos = _visible_incident(db, sos_id, current_user)
    return _serialize(sos)


@router.get("/{sos_id}/team")
def get_sos_team(
    sos_id: int,
    current_user: User = Depends(require_sos_user),
    db: Session = Depends(get_db),
):
    """Citizen: get assigned team details for their SOS.
    Returns null if no team assigned yet.
    """
    sos = _visible_incident(db, sos_id, current_user)
    if not sos.assigned_team_id:
        return {"assigned": False, "team": None, "message": "No rescue team assigned yet."}
    if current_user.role == "responder" and sos.assigned_team_id not in _get_responder_authorized_team_ids(current_user.id, db):
        raise HTTPException(403, "Not a member of the assigned team")
    team = db.query(RescueTeam).filter(RescueTeam.id == sos.assigned_team_id).first()
    if not team:
        return {"assigned": True, "team": None, "message": "Team assigned but details unavailable."}
    fix = latest_fixes(db, [team.id]).get(team.id) if sos.status == "responding" else None
    return {
        "assigned": True,
        "team": {
            "id": team.id,
            "name": team.name,
            "agency": team.agency,
            "members": team.members,
            "status": team.status,
            "current_task": team.current_task,
            **location(fix),
        },
    }


@router.put("/{sos_id}/location")
async def update_sos_location(
    sos_id: int,
    data: SOSLocationUpdate,
    current_user: User = Depends(require_sos_user),
    db: Session = Depends(get_db),
):
    sos = _visible_incident(db, sos_id, current_user)
    if current_user.role == "responder" and sos.claimed_by != current_user.id:
        raise HTTPException(403, "Only the assigned responder can update this location")
    update_open(db, sos, lat=data.lat, lng=data.lng)
    _audit(db, current_user, "sos_location_update", sos_id, f"lat={data.lat}, lng={data.lng}")
    _notify_sos_event(sos_id, {
        "type": "location_update",
        "sos_id": f"sos-{sos.id}",
        "lat": sos.lat,
        "lng": sos.lng,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    return {"success": True}


def _claim(db, sos_id, user, *, acknowledge=False):
    sos = db.get(SOSRequest, sos_id)
    if not sos:
        raise HTTPException(404, "SOS not found")
    if sos.status not in OPEN:
        raise HTTPException(409, f"Incident already {sos.status}")
    if sos.claimed_by is not None and sos.claimed_by != user.id:
        claimant = db.get(User, sos.claimed_by)
        raise HTTPException(409, {
            "message": "Incident already claimed by another responder",
            "claimed_by": sos.claimed_by,
            "claimed_by_name": claimant.name if claimant else f"responder-{sos.claimed_by}",
            "claimed_at": utc_iso(sos.claimed_at),
            "current_status": sos.status,
        })
    if sos.claimed_by == user.id:
        if acknowledge and sos.status != "acknowledged":
            raise HTTPException(409, "Cannot acknowledge an incident after dispatch")
        return {"success": True, "status": sos.status, "claimed_by": user.id,
                "claimed_at": utc_iso(sos.claimed_at),
                "message": "Incident already claimed by you."}

    now = datetime.now(timezone.utc)
    update_open(db, sos, status="acknowledged", claimed_by=user.id, claimed_at=now,
                acknowledged_at=now, acknowledged_by=user.id)
    action = "sos_acknowledge" if acknowledge else "sos_claim"
    _audit(db, user, action, sos_id, f"responder={user.id}")
    kind = "acknowledged" if acknowledge else "claimed"
    event = {
        "sos_id": f"sos-{sos_id}", "status": "acknowledged",
        "claimed_by": user.id, "claimed_by_name": user.name, "claimed_at": now.isoformat(),
        "acknowledged_by": user.id, "acknowledged_by_name": user.name,
        "acknowledged_at": now.isoformat(), "timestamp": now.isoformat(),
    }
    _notify_queue_event(f"sos_{kind}", {"type": f"sos_{kind}", **event})
    _notify_sos_event(sos_id, {"type": kind, **event})
    return {"success": True, "status": "acknowledged", "claimed_by": user.id,
            "claimed_at": now.isoformat(), "message": "Incident claimed and acknowledged."}


@router.put("/{sos_id}/claim")
async def claim_sos(sos_id: int, current_user: User = Depends(require_approved_responder),
                    db: Session = Depends(get_db)):
    return _claim(db, sos_id, current_user)


@router.put("/{sos_id}/acknowledge")
async def acknowledge_sos(sos_id: int, current_user: User = Depends(require_approved_responder),
                          db: Session = Depends(get_db)):
    return _claim(db, sos_id, current_user, acknowledge=True)


@router.put("/{sos_id}/assign")
async def assign_sos(
    sos_id: int,
    data: TeamAssignRequest,
    current_user: User = Depends(require_approved_responder),
    db: Session = Depends(get_db),
):
    """Dispatch one available, authorized team to a claimed incident."""
    reserve_sqlite_writer(db)
    sos = db.get(SOSRequest, sos_id)
    if not sos:
        raise HTTPException(404, "SOS not found")
    if sos.status not in OPEN:
        raise HTTPException(409, f"Incident already {sos.status}")
    if sos.claimed_by is None:
        raise HTTPException(409, "Claim this incident before assigning a team")
    if sos.claimed_by != current_user.id:
        raise HTTPException(403, "Only the claimant can assign a team")
    if current_user.role != "admin" and data.team_id not in _get_responder_authorized_team_ids(current_user.id, db):
        raise HTTPException(403, "Not authorized to assign this team")
    team = _check_team_availability(data.team_id, db)
    update_open(db, sos, status="responding", assigned_team_id=team.id,
                dispatched_at=datetime.now(timezone.utc), dispatched_by=current_user.id)
    _audit(db, current_user, "sos_assign", sos_id, f"team={data.team_id}, responder={current_user.id}")
    
    # Emit team_assigned SSE event to citizen subscribers
    _notify_sos_event(sos_id, {
        "type": "team_assigned",
        "sos_id": f"sos-{sos.id}",
        "status": sos.status,
        "assigned_team_id": sos.assigned_team_id,
        "team": {
            "id": team.id,
            "name": team.name,
            "agency": team.agency,
            "members": team.members,
            "status": team.status,
        },
        "dispatched_at": utc_iso(sos.dispatched_at),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    
    # Also notify queue subscribers
    _notify_queue_event("sos_assigned", {
        "type": "sos_assigned",
        "sos_id": f"sos-{sos.id}",
        "assigned_team_id": data.team_id,
        "team_name": team.name,
        "dispatched_by": current_user.id,
        "dispatched_by_name": current_user.name,
        "dispatched_at": utc_iso(sos.dispatched_at),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    
    return {
        "success": True,
        "sos_id": f"sos-{sos.id}",
        "team_id": data.team_id,
        "status": "responding",
        "message": f"Team {team.name} assigned. Dispatch recorded.",
        "note": "Dispatch occurred only because an authorized responder assigned a team.",
    }


@router.put("/{sos_id}/status")
async def update_sos_status(
    sos_id: int,
    data: SOSStatusUpdate,
    current_user: User = Depends(require_sos_user),
    db: Session = Depends(get_db),
):
    """An owner can cancel. A claimant or admin can close an acknowledged response."""
    sos = _visible_incident(db, sos_id, current_user)
    if current_user.role == "citizen":
        if data.status != "cancelled":
            raise HTTPException(403, "Citizens may only cancel their own SOS")
    elif current_user.role != "admin" and sos.claimed_by != current_user.id:
        raise HTTPException(403, "Only the claimant can close this incident")
    if data.expected_status is not None and data.expected_status != sos.status:
        raise HTTPException(409, f"Incident is now {sos.status}. Review its current status before retrying.")
    if data.status not in CLOSED:
        raise HTTPException(409, "Use claim and team assignment to advance an open incident")
    changes = {"status": data.status}
    now = datetime.now(timezone.utc)
    if data.status in ("resolved", "cancelled"):
        changes["resolved_at"] = now
    if data.status == "cancelled":
        changes["cancelled_at"] = now
    if data.status == "failed":
        changes["failure_reason"] = data.failure_reason
    update_open(db, sos, **changes)
    # Revoke sharing in the same transaction, even when the owner cancels
    # while the responder is offline. Late watch uploads cannot opt back in.
    if sos.claimed_by or sos.assigned_team_id:
        members = db.query(ResponderTeam.responder_id).filter_by(
            team_id=sos.assigned_team_id, is_active=1)
        db.query(User).filter(
            (User.id == sos.claimed_by) | User.id.in_(members)
        ).update({"is_tracking": False}, synchronize_session=False)
    _audit(db, current_user, f"sos_{data.status}", sos_id, f"by={current_user.role}")
    
    # Emit event to subscribers
    _notify_sos_event(sos_id, {
        "type": "status_change",
        "sos_id": f"sos-{sos.id}",
        "status": sos.status,
        "assigned_team_id": sos.assigned_team_id,
        "acknowledged_at": utc_iso(sos.acknowledged_at),
        "resolved_at": utc_iso(sos.resolved_at),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    
    # Also notify queue
    _notify_queue_event("sos_status_change", {
        "type": "sos_status_change",
        "sos_id": f"sos-{sos.id}",
        "status": sos.status,
        "updated_by": current_user.id,
        "updated_by_name": current_user.name,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    
    return {"success": True, "status": sos.status, "message": f"SOS marked as {data.status}."}


# ============================================================
# SSE Event System
# ============================================================

# Per-SOS event queues (for citizen subscribers)
_sos_event_queues: dict[int, list[asyncio.Queue]] = {}

# Responder queue event subscribers (for incident queue updates)
_queue_event_queues: dict[asyncio.Queue, int] = {}
_queue_event_subscribers: Set[int] = set()  # Track responder IDs for debugging


def _notify_sos_event(sos_id: int, event_data: dict):
    """Notify all subscribers of a specific SOS event."""
    if sos_id in _sos_event_queues:
        for queue in _sos_event_queues[sos_id]:
            try:
                queue.put_nowait(event_data)
            except asyncio.QueueFull:
                pass


def notify_tracking(db, team_ids, revoked=None):
    """Invalidate authorized REST views. Never put GPS coordinates on a stream."""
    if not team_ids:
        return
    viewers = {uid for uid, in db.query(ResponderTeam.responder_id).filter(
        ResponderTeam.team_id.in_(team_ids), ResponderTeam.is_active == 1)}
    viewers.update(uid for uid, in db.query(User.id).filter_by(role="admin"))
    if revoked:
        viewers.add(revoked)
    _notify_queue_event("team_location", {"type": "team_location"}, viewers)
    for incident in open_incidents(db).filter(SOSRequest.assigned_team_id.in_(team_ids)):
        _notify_sos_event(incident.id, {"type": "team_location", "sos_id": f"sos-{incident.id}"})


def _notify_queue_event(event_type: str, event_data: dict, viewers=None):
    """Notify all responder queue subscribers."""
    for queue, uid in _queue_event_queues.items():
        if viewers is not None and uid not in viewers:
            continue
        try:
            queue.put_nowait(event_data)
        except asyncio.QueueFull:
            pass


async def _stream_updates(queue, credentials, bind, sos_id=None):
    # Dependencies authenticate at connection time. Recheck on each event and
    # heartbeat so expired/revoked sessions cannot keep receiving incident data.
    while True:
        try:
            event = await asyncio.wait_for(queue.get(), timeout=30.0)
        except asyncio.TimeoutError:
            event = {"type": "heartbeat", "timestamp": datetime.now(timezone.utc).isoformat()}
        with Session(bind) as session:
            user = get_current_user(credentials, session)
            if not user:
                return
            try:
                if sos_id is None:
                    require_approved_responder(user)
                else:
                    _visible_incident(session, sos_id, require_sos_user(user))
            except HTTPException:
                return
        yield f"data: {json.dumps(event)}\n\n"


# IMPORTANT: This route must be defined BEFORE /{sos_id}/events to avoid path conflict
@router.get("/queue/events")
async def responder_queue_events(
    credentials=Depends(REQUIRE_AUTH),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_responder),
):
    """Server-Sent Events endpoint for real-time incident queue updates (responder-only).

    Provides a stream of events for:
    - New SOS created (sos_created)
    - SOS claimed (sos_claimed)
    - SOS acknowledged (sos_acknowledged)
    - Team assigned (sos_assigned)
    - Status changes (sos_status_change)
    - Team status updates (team_status_change)
    """

    bind = db.get_bind()
    # Create a queue for this connection
    queue = asyncio.Queue(maxsize=200)
    _queue_event_queues[queue] = current_user.id
    _queue_event_subscribers.add(current_user.id)

    async def event_generator():
        try:
            # Send initial queue state
            with Session(bind) as session:
                sos_list = open_incidents(session).order_by(SOSRequest.created_at.desc(), SOSRequest.id.desc()).all()
                initial_data = {
                    "type": "queue_state",
                    "incidents": [_serialize(s) for s in sos_list],
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            yield f"data: {json.dumps(initial_data)}\n\n"

            async for frame in _stream_updates(queue, credentials, bind):
                yield frame
        finally:
            # Clean up queue
            _queue_event_queues.pop(queue, None)
            _queue_event_subscribers.discard(current_user.id)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/{sos_id}/events")
async def sos_events(
    sos_id: int,
    credentials=Depends(REQUIRE_AUTH),
    current_user: User = Depends(require_sos_user),
    db: Session = Depends(get_db),
):
    """Server-Sent Events endpoint for real-time SOS status updates (per-SOS).

    Citizens can only subscribe to their own SOS events.
    Approved operators use the same visibility rules as incident details.
    """

    sos = _visible_incident(db, sos_id, current_user)
    bind = db.get_bind()
    # Create a queue for this connection
    queue = asyncio.Queue(maxsize=100)
    if sos_id not in _sos_event_queues:
        _sos_event_queues[sos_id] = []
    _sos_event_queues[sos_id].append(queue)

    async def event_generator():
        try:
            # Send initial state
            initial_data = {
                "type": "state",
                "sos_id": f"sos-{sos.id}",
                "status": sos.status,
                "assigned_team_id": sos.assigned_team_id,
                "claimed_by": getattr(sos, "claimed_by", None),
                "claimed_at": utc_iso(sos.claimed_at),
                "acknowledged_at": utc_iso(sos.acknowledged_at),
                "resolved_at": utc_iso(sos.resolved_at),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            yield f"data: {json.dumps(initial_data)}\n\n"

            async for frame in _stream_updates(queue, credentials, bind, sos_id):
                yield frame
        finally:
            # Clean up queue
            if sos_id in _sos_event_queues:
                try:
                    _sos_event_queues[sos_id].remove(queue)
                except ValueError:
                    pass
                if not _sos_event_queues[sos_id]:
                    del _sos_event_queues[sos_id]

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
