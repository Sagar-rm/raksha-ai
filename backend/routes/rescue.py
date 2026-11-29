"""Rescue team routes (DB-backed) and responder coordination."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

from database import get_db
from dependencies import require_user, require_responder, require_admin, require_approved_responder
from models.rescue_team import RescueTeam
from models.sos_request import SOSRequest
from models.user import User
from models.audit_log import AuditLog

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


@router.get("/teams", response_model=List[TeamOut])
def get_teams(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """List rescue teams and their positions (any authenticated user)."""
    teams = db.query(RescueTeam).all()
    return teams


@router.get("/teams/{team_id}", response_model=TeamOut)
def get_team(team_id: int, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    team = db.query(RescueTeam).filter(RescueTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Rescue team not found")
    return team


@router.put("/teams/{team_id}/status", response_model=TeamOut)
def update_team_status(
    team_id: int,
    data: TeamStatusUpdate,
    current_user: User = Depends(require_approved_responder),
    db: Session = Depends(get_db),
):
    """Responder/Admin: update a rescue team's status and task."""
    if data.status not in VALID_TEAM_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Allowed: {', '.join(VALID_TEAM_STATUSES)}")
    team = db.query(RescueTeam).filter(RescueTeam.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Rescue team not found")
    team.status = data.status
    team.current_task = data.current_task
    db.commit()
    _audit(db, current_user, "team_status_update", team_id, f"status={data.status}, task={data.current_task}")
    return team


@router.get("/stats")
def get_rescue_stats(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Rescue operation statistics."""
    teams = db.query(RescueTeam).all()
    active_sos = db.query(SOSRequest).filter(SOSRequest.status.in_(["active", "responding"])).count()
    return {
        "total_teams": len(teams),
        "teams_standby": sum(1 for t in teams if t.status == "standby"),
        "teams_active": sum(1 for t in teams if t.status == "active"),
        "teams_en_route": sum(1 for t in teams if t.status == "en-route"),
        "teams_off_duty": sum(1 for t in teams if t.status == "off-duty"),
        "active_sos": active_sos,
    }
