"""Authenticated, record-free invalidations for open dashboards."""
import asyncio
import json

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from database import get_db
from dependencies import REQUIRE_AUTH, get_current_user, require_user
from models.audit_log import AuditLog
from models.sos_request import SOSRequest
from models.responder_team import ResponderTeam
from models.rescue_team import RescueTeam

router = APIRouter()


def snapshot(bind, credentials):
    # Short transactions: never hold a connection or ORM identity map while waiting.
    with Session(bind) as db:
        user = get_current_user(credentials, db)
        if not user:
            return None
        topics = ["alert", "shelter"]
        if user.role == "admin":
            topics += ["user", "rescue_team", "sos_request"]
        state = dict(db.query(AuditLog.entity_type, func.max(AuditLog.id))
                     .filter(AuditLog.entity_type.in_(topics)).group_by(AuditLog.entity_type).all())
        state["account"] = (user.name, user.email, user.phone, user.role, user.language, user.is_approved)
        if user.role == "citizen":
            state["sos_request"] = db.query(SOSRequest.id, SOSRequest.status, SOSRequest.assigned_team_id).filter_by(
                user_id=user.id).order_by(SOSRequest.id.desc()).limit(50).all()
        elif user.role == "responder" and user.is_approved:
            state["rescue_team"] = db.query(RescueTeam.id, RescueTeam.status, RescueTeam.current_task).join(
                ResponderTeam, ResponderTeam.team_id == RescueTeam.id).filter(
                ResponderTeam.responder_id == user.id, ResponderTeam.is_active == 1
            ).order_by(RescueTeam.id).all()
        return state


@router.get("/events")
def events(credentials=Depends(REQUIRE_AUTH), user=Depends(require_user), db: Session = Depends(get_db)):
    bind = db.get_bind()
    db.rollback()

    async def generate():
        previous = None
        while True:
            current = await run_in_threadpool(snapshot, bind, credentials)
            if current is None:
                yield 'data: {"type":"revoked"}\n\n'
                return
            changed = [] if previous is None else [
                k for k in current.keys() | previous.keys() if current.get(k) != previous.get(k)
            ]
            frame = {"type": "change" if changed else "heartbeat", "topics": changed}
            yield f"data: {json.dumps(frame)}\n\n"
            previous = current
            await asyncio.sleep(3)

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})
