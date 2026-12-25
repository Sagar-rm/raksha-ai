"""UTC timestamp helpers for consistent serialization and parsing.

All timestamps stored in the database are naive datetimes representing UTC
(see ``tracking.py`` note: "SQLite stores naive UTC").  When these values are
returned to the frontend they must be serialised as timezone-aware ISO 8601
with a ``Z`` suffix so the browser interprets them as UTC regardless of the
client's local timezone.  Without the ``Z`` suffix a browser in Asia/Kolkata
(UTC+5:30) interprets a stored UTC instant as local time, which makes a
just-created record appear roughly ``5 hours 30 minutes`` in the past.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional


def utc_iso(dt: Optional[datetime]) -> Optional[str]:
    """Serialise a datetime as a UTC ISO 8601 string with a ``Z`` suffix.

    Naive datetimes are assumed to be UTC (the database convention) and are
    marked with ``Z``.  Timezone-aware datetimes are converted to UTC before
    serialisation.
    """
    if dt is None:
        return None
    if dt.tzinfo is None:
        # Naive datetime: treat as UTC per database convention.
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.isoformat().replace("+00:00", "Z")


def parse_utc_iso(value: Optional[str]) -> Optional[datetime]:
    """Parse an ISO 8601 timestamp, treating naive values as UTC.

    Returns ``None`` for missing or unparseable values so callers can degrade
    gracefully instead of surfacing bogus relative times.
    """
    if not value:
        return None
    try:
        text = str(value).strip()
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        dt = datetime.fromisoformat(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def utc_now() -> datetime:
    """Return the current time as a timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)
