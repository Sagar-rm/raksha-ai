from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel
from database import get_db
from services.claude_service import optimize_team_assignments
from services.sos_service import get_active_sos

router = APIRouter()

class AssignTeam(BaseModel):
    sos_id: int

DEMO_TEAMS = [
    {"id": "team-001", "name": "NDRF Alpha", "agency": "NDRF", "members": 25, "lat": 26.18, "lng": 91.72, "status": "active", "task": "Rescuing stranded families in Kamrup district"},
    {"id": "team-002", "name": "NDRF Bravo", "agency": "NDRF", "members": 30, "lat": 26.10, "lng": 91.80, "status": "en-route", "task": "Moving towards Sonitpur flood zone"},
    {"id": "team-003", "name": "SDRF Unit 4", "agency": "SDRF Assam", "members": 18, "lat": 26.20, "lng": 91.65, "status": "active", "task": "Distributing relief supplies at Zone B"},
    {"id": "team-004", "name": "IAF Rescue Wing", "agency": "Indian Air Force", "members": 12, "lat": 19.85, "lng": 86.40, "status": "standby", "task": "On standby for cyclone response"},
    {"id": "team-005", "name": "Navy Flood Relief", "agency": "Indian Navy", "members": 40, "lat": 26.05, "lng": 91.90, "status": "active", "task": "Boat rescue operations in Morigaon"},
]

@router.get("/teams")
async def get_teams():
    """Get all rescue teams and their positions."""
    return DEMO_TEAMS

@router.post("/teams/{team_id}/assign")
async def assign_team(team_id: str, data: AssignTeam):
    """Assign a rescue team to an SOS request."""
    return {"success": True, "team_id": team_id, "sos_id": data.sos_id, "status": "assigned"}

@router.get("/optimize")
async def optimize_assignments():
    """Use Claude AI to suggest optimal team assignments."""
    demo_sos = [
        {"id": "sos-001", "lat": 26.15, "lng": 91.74, "message": "3 families stranded"},
        {"id": "sos-002", "lat": 26.17, "lng": 91.72, "message": "Medical emergency"},
        {"id": "sos-003", "lat": 19.81, "lng": 86.50, "message": "Cyclone shelter needed"},
    ]
    result = await optimize_team_assignments(demo_sos, DEMO_TEAMS)
    return result
