"""Shared SOS lifecycle, visibility and conditional writes."""
from fastapi import HTTPException
from sqlalchemy import func

from models.responder_team import ResponderTeam
from models.sos_request import SOSRequest

# Only the claim/acknowledge and assignment handlers may advance to another open state.
TRANSITIONS = {
    "active": ("acknowledged", "cancelled"),
    "acknowledged": ("responding", "resolved", "failed", "cancelled"),
    "responding": ("resolved", "failed", "cancelled"),
    "resolved": (),
    "cancelled": (),
    "failed": (),
}
OPEN = tuple(state for state, targets in TRANSITIONS.items() if targets)
CLOSED = tuple(state for state in TRANSITIONS if state not in OPEN)


def open_incidents(db):
    return db.query(SOSRequest).filter(SOSRequest.status.in_(OPEN))


def get_active_sos(db):
    return open_incidents(db).all()


def history_query(db, user):
    query = db.query(SOSRequest)
    if user.role == "admin":
        return query
    teams = db.query(ResponderTeam.team_id).filter_by(responder_id=user.id, is_active=1)
    return query.filter((SOSRequest.claimed_by == user.id) | SOSRequest.assigned_team_id.in_(teams))


def incident_counts(db, user):
    # All approved operators see the open queue. Closed totals match authorized history.
    visible = history_query(db, user).with_entities(SOSRequest.id)
    counts = dict(db.query(SOSRequest.status, func.count(SOSRequest.id)).filter(
        SOSRequest.status.in_(OPEN) | SOSRequest.id.in_(visible)
    ).group_by(SOSRequest.status).all())
    return {
        "active_sos": sum(counts.get(state, 0) for state in OPEN),
        "unclaimed_sos": counts.get("active", 0),
        **{f"{state}_sos": counts.get(state, 0) for state in TRANSITIONS if state != "active"},
    }


def reserve_sqlite_writer(db):
    """Serialize multi-row checks (nearby duplicates and team availability) on SQLite."""
    if db.get_bind().dialect.name == "sqlite":
        connection = db.connection()
        if not connection.connection.driver_connection.in_transaction:
            connection.exec_driver_sql("BEGIN IMMEDIATE")


def update_open(db, incident, **changes):
    """Compare and set the snapshot used for authorization, in the caller's transaction."""
    state = incident.status
    if state not in OPEN:
        raise HTTPException(409, f"Incident is already {state}. Refresh to see its final status.")
    if "status" in changes and changes["status"] not in TRANSITIONS[state]:
        raise HTTPException(409, f"Cannot change {state} to {changes['status']}. Refresh the incident.")
    affected = db.query(SOSRequest).filter_by(
        id=incident.id, status=state, claimed_by=incident.claimed_by,
        assigned_team_id=incident.assigned_team_id,
    ).update(changes, synchronize_session=False)
    if affected != 1:
        raise HTTPException(409, "Incident changed during this request. Refresh before retrying.")
    db.refresh(incident)
