"""Rescue team routes (DB-backed) and responder coordination."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

from database import get_db
from dependencies import require_user, require_responder, require_admin, require_approved_responder
from models.rescue_team import RescueTeam
from models.responder_team import ResponderTeam
from models.sos_request import SOSRequest
from models.user import User
from models.audit_log import AuditLog
from routes.sos import _notify_queue_event

router = APIRouter(tags=["Rescue"])


class TeamOut(BaseModel):
    id: int
    name: str
    agency: Optional[str] = None
    members: int
    lat: Optional[float] = None
    lng: Optional[float] = None
    status: str
    current_task: Optional[str] = None

    class Config:
        from_attributes = True


class TeamStatusUpdate(BaseModel):
    status: str
    current_task: Optional[str] = None


class ResponderTeamAssign(BaseModel):
    responder_id: int
    team_id: int


class ResponderTeamOut(BaseModel):
    id: int
    responder_id: int
    team_id: int
    assigned_by: Optional[int] = None
    assigned_at: Optional[datetime] = None
    is_active: int

    class Config:
        from_attributes = True


VALID_TEAM_STATUSES = {"standby", "active", "en-route", "off-duty"}


def _audit(db, user, action, entity_id, details):
    db.add(AuditLog(
        user_id=user.id,
        user_role=user.role,
        action=action,
        entity_type="rescue_team",
        entity_id=str(entity_id),
        details=details,
        ip_address="client",
    ))
    db.commit()


def _get_authorized_team_ids(current_user: User, db: Session) -> List[int]:
    """Get team IDs the current user is authorized to operate."""
    if current_user.role == "admin":
        # Admins have access to all teams
        return [t.id for t in db.query(RescueTeam.id).all()]
    # Responders only get explicitly assigned teams
    return [rt.team_id for rt in db.query(ResponderTeam).filter(
        ResponderTeam.responder_id == current_user.id,
        ResponderTeam.is_active == 1
    ).all()]


def _check_team_authorization(current_user: User, team_id: int, db: Session) -> RescueTeam:
    """Verify user is authorized for the team and return the team."""
    team = db.query(RescueTeam).filter(RescueTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Rescue team not found")
    
    authorized_ids = _get_authorized_team_ids(current_user, db)
    if team_id not in authorized_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this rescue team"
        )
    return team


@router.get("/teams", response_model=List[TeamOut])
def get_teams(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """List rescue teams. Responders see only authorized teams; admins see all."""
    if current_user.role == "admin":
        teams = db.query(RescueTeam).all()
    else:
        authorized_ids = _get_authorized_team_ids(current_user, db)
        if not authorized_ids:
            return []
        teams = db.query(RescueTeam).filter(RescueTeam.id.in_(authorized_ids)).all()
    return teams


@router.get("/teams/{team_id}", response_model=TeamOut)
def get_team(team_id: int, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Get a specific rescue team (requires authorization for responders)."""
    return _check_team_authorization(current_user, team_id, db)


@router.put("/teams/{team_id}/status", response_model=TeamOut)
def update_team_status(
    team_id: int,
    data: TeamStatusUpdate,
    current_user: User = Depends(require_approved_responder),
    db: Session = Depends(get_db),
):
    """Responder/Admin: update a rescue team's status and task (authorized teams only)."""
    if data.status not in VALID_TEAM_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Allowed: {', '.join(VALID_TEAM_STATUSES)}")
    
    team = _check_team_authorization(current_user, team_id, db)
    
    # Prevent setting off-duty teams to active/en-route without explicit action
    if team.status == "off-duty" and data.status in ("active", "en-route"):
        raise HTTPException(
            status_code=400,
            detail="Cannot set off-duty team to active/en-route directly. Set to standby first."
        )
    
    old_status = team.status
    team.status = data.status
    team.current_task = data.current_task
    db.commit()
    _audit(db, current_user, "team_status_update", team_id, f"status={old_status}->{data.status}, task={data.current_task}")
    
    # Notify responder queue of team status change
    _notify_queue_event("team_status_change", {
        "type": "team_status_change",
        "team_id": team.id,
        "team_name": team.name,
        "old_status": old_status,
        "new_status": data.status,
        "current_task": data.current_task,
        "updated_by": current_user.id,
        "updated_by_name": current_user.name,
        "timestamp": datetime.now().isoformat(),
    })
    
    return team


@router.get("/stats")
def get_rescue_stats(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Rescue operation statistics (scoped to authorized teams for responders)."""
    if current_user.role == "admin":
        teams = db.query(RescueTeam).all()
    else:
        authorized_ids = _get_authorized_team_ids(current_user, db)
        teams = db.query(RescueTeam).filter(RescueTeam.id.in_(authorized_ids)).all() if authorized_ids else []
    
    active_sos = db.query(SOSRequest).filter(SOSRequest.status.in_(["active", "responding"])).count()
    return {
        "total_teams": len(teams),
        "teams_standby": sum(1 for t in teams if t.status == "standby"),
        "teams_active": sum(1 for t in teams if t.status == "active"),
        "teams_en_route": sum(1 for t in teams if t.status == "en-route"),
        "teams_off_duty": sum(1 for t in teams if t.status == "off-duty"),
        "active_sos": active_sos,
    }


# --- Admin-only responder-team management ---

@router.post("/responder-teams", response_model=ResponderTeamOut, status_code=status.HTTP_201_CREATED)
def assign_responder_to_team(
    data: ResponderTeamAssign,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin: assign a responder to a rescue team."""
    # Validate responder exists and is a responder
    responder = db.query(User).filter(User.id == data.responder_id, User.role == "responder").first()
    if not responder:
        raise HTTPException(status_code=404, detail="Responder not found")
    
    # Validate team exists
    team = db.query(RescueTeam).filter(RescueTeam.id == data.team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Rescue team not found")
    
    # Check if already assigned
    existing = db.query(ResponderTeam).filter(
        ResponderTeam.responder_id == data.responder_id,
        ResponderTeam.team_id == data.team_id
    ).first()
    if existing:
        if existing.is_active:
            raise HTTPException(status_code=409, detail="Responder already assigned to this team")
        # Reactivate if previously revoked
        existing.is_active = 1
        existing.assigned_by = current_user.id
        existing.assigned_at = datetime.now()
        db.commit()
        _audit(db, current_user, "responder_team_reactivate", data.team_id, f"responder={data.responder_id}")
        return existing
    
    assignment = ResponderTeam(
        responder_id=data.responder_id,
        team_id=data.team_id,
        assigned_by=current_user.id,
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    _audit(db, current_user, "responder_team_assign", data.team_id, f"responder={data.responder_id}")
    return assignment


@router.delete("/responder-teams/{responder_id}/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_responder_team(
    responder_id: int,
    team_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin: revoke a responder's access to a team."""
    assignment = db.query(ResponderTeam).filter(
        ResponderTeam.responder_id == responder_id,
        ResponderTeam.team_id == team_id
    ).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    
    assignment.is_active = 0
    db.commit()
    _audit(db, current_user, "responder_team_revoke", team_id, f"responder={responder_id}")
    return


@router.get("/responder-teams", response_model=List[ResponderTeamOut])
def list_responder_teams(
    responder_id: Optional[int] = Query(None),
    team_id: Optional[int] = Query(None),
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin: list responder-team assignments."""
    query = db.query(ResponderTeam)
    if responder_id:
        query = query.filter(ResponderTeam.responder_id == responder_id)
    if team_id:
        query = query.filter(ResponderTeam.team_id == team_id)
    return query.all()


@router.get("/my-teams", response_model=List[TeamOut])
def get_my_teams(current_user: User = Depends(require_approved_responder), db: Session = Depends(get_db)):
    """Responder: get teams they are authorized to operate."""
    authorized_ids = _get_authorized_team_ids(current_user, db)
    if not authorized_ids:
        return []
    teams = db.query(RescueTeam).filter(RescueTeam.id.in_(authorized_ids)).all()
    return teams
