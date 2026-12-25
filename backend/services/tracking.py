"""One source of GPS fixes for Rescue and the assigned citizen's SOS."""
from datetime import datetime, timedelta, timezone

from models.responder_team import ResponderTeam
from models.user import User

MAX_AGE = timedelta(minutes=5)


def location(user, *, private=False):
    stamp = user.location_updated_at if user else None
    if stamp and stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)  # SQLite stores naive UTC
    stale = bool(user and (not stamp or not timedelta(0) <= datetime.now(timezone.utc) - stamp < MAX_AGE))
    visible = user and (private or not stale)
    return {
        "lat": user.lat if visible else None,
        "lng": user.lng if visible else None,
        "accuracy": user.location_accuracy if visible else None,
        "updated_at": stamp.isoformat().replace("+00:00", "Z") if stamp else None,
        "is_tracking": bool(user and user.is_tracking),
        "stale": stale,
    }


def team_fixes(db, team_ids):
    """Most recent first. Never substitute the static rescue team seed coordinates."""
    return db.query(ResponderTeam.team_id, User).join(
        User, User.id == ResponderTeam.responder_id
    ).filter(
        ResponderTeam.team_id.in_(team_ids), ResponderTeam.is_active == 1,
        User.role == "responder", User.is_active.is_(True), User.is_approved.is_(True),
        User.is_tracking.is_(True), User.location_updated_at.isnot(None),
        User.lat.between(-90, 90), User.lng.between(-180, 180),
    ).order_by(User.location_updated_at.desc(), User.id)


def latest_fixes(db, team_ids):
    latest = {}
    for team_id, user in team_fixes(db, team_ids):
        latest.setdefault(team_id, user)
    return latest
