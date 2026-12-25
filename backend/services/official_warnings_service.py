"""Ingest official NDMA SACHET Common Alerting Protocol (CAP) warnings.

The public SACHET All-India CAP feed is free and keyless. This module reads the
current listed CAP warnings, maps them into the existing Alert table, and never
fabricates alerts, coordinates or expiry times. Entries are deduplicated with a
`[SACHET:<identifier>]` marker stored in the description because the alerts
table has no separate external-id column.

No API key is needed. The feed is official public data from NDMA SACHET.
"""
import html
import logging
import math
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from urllib.parse import urljoin, urlparse

import httpx
from sqlalchemy.orm import Session

from models.alert import Alert
from models.audit_log import AuditLog

logger = logging.getLogger(__name__)

SOURCE = "NDMA SACHET"
DEFAULT_FEED_URL = "https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml"
CAP_URL_TEMPLATE = "https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier={identifier}"
DEFAULT_MAX_ITEMS = 8
DEFAULT_TIMEOUT_SECONDS = 20.0
MAX_POLYGON_BYTES = 5_000_000
MAX_DESCRIPTION_CHARS = 4000


class OfficialWarningsError(Exception):
    def __init__(self, message, status_code=502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


SEVERITY_MAP = {
    "minor": "low",
    "moderate": "moderate",
    "severe": "high",
    "extreme": "critical",
    "unknown": "low",
}

DISASTER_KEYWORDS = [
    ("flood", ("flood", "waterlogging", "inundation", "dam release")),
    ("cyclone", ("cyclone", "storm surge", "depression")),
    ("heatwave", ("heat wave", "heatwave", "heat stroke")),
    ("earthquake", ("earthquake", "tremor", "seismic")),
    ("landslide", ("landslide", "landslip", "mudslide")),
    ("storm", (
        "thunder", "storm", "squall", "wind", "gale", "hail", "lightning",
        "rain", "fog", "dust", "snow", "avalanche",
    )),
]


def _local(tag):
    return str(tag).split("}")[-1]


def _child(parent, name):
    for child in list(parent):
        if _local(child.tag) == name:
            return child
    return None


def _text(parent, name):
    if parent is None:
        return ""
    child = _child(parent, name)
    if child is None or child.text is None:
        return ""
    return " ".join(child.text.split())


def _children(parent, name):
    return [child for child in list(parent) if _local(child.tag) == name]


def parse_cap_time(value):
    """Parse a CAP ISO timestamp into a timezone-aware datetime, or None."""
    if not value:
        return None
    text = str(value).strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _to_db_time(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def parse_feed_items(feed_text):
    """Return unique warning identifiers in feed order (newest first)."""
    identifiers = []
    for match in re.finditer(r"FetchXMLFile\?identifier=(\d+)", feed_text or ""):
        identifier = match.group(1)
        if identifier not in identifiers:
            identifiers.append(identifier)
    return identifiers


def _valid_coord(lat, lng):
    return (
        isinstance(lat, (int, float)) and isinstance(lng, (int, float))
        and math.isfinite(lat) and math.isfinite(lng)
        and -90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0
    )


def _coord_from_circle(value):
    match = re.search(r"(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)", value or "")
    if not match:
        return None
    lat, lng = float(match.group(1)), float(match.group(2))
    return (lat, lng) if _valid_coord(lat, lng) else None


def _coord_from_polygon(value):
    """Return the bounding-box centre of a CAP 'lat,lng lat,lng ...' polygon."""
    min_lat = min_lng = float("inf")
    max_lat = max_lng = float("-inf")
    found = False
    for match in re.finditer(r"(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)", value or ""):
        lat, lng = float(match.group(1)), float(match.group(2))
        if not _valid_coord(lat, lng):
            continue
        found = True
        min_lat, max_lat = min(min_lat, lat), max(max_lat, lat)
        min_lng, max_lng = min(min_lng, lng), max(max_lng, lng)
    if not found:
        return None
    lat, lng = (min_lat + max_lat) / 2.0, (min_lng + max_lng) / 2.0
    return (lat, lng) if _valid_coord(lat, lng) else None


def classify_disaster_type(event, headline="", category=""):
    text = " ".join([event or "", headline or "", category or ""]).lower()
    for disaster_type, keywords in DISASTER_KEYWORDS:
        if any(keyword in text for keyword in keywords):
            return disaster_type
    return "other"


def map_severity(value):
    return SEVERITY_MAP.get(str(value or "").strip().lower(), "low")


def parse_cap(xml_bytes):
    """Parse one CAP 1.2 XML alert into a plain dictionary."""
    if isinstance(xml_bytes, str):
        xml_bytes = xml_bytes.encode("utf-8")
    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError as exc:
        raise ValueError("Invalid CAP XML") from exc
    if _local(root.tag) != "alert":
        raise ValueError("CAP document does not contain an alert element")

    identifier = _text(root, "identifier")
    if not identifier:
        raise ValueError("CAP alert has no identifier")

    infos = _children(root, "info")
    if not infos:
        raise ValueError("CAP alert has no info block")
    info = next(
        (item for item in infos if _text(item, "language").lower().startswith("en")),
        infos[0],
    )

    areas = _children(info, "area")
    area_desc = "; ".join(filter(None, [_text(area, "areaDesc") for area in areas]))
    polygons = []
    circles = []
    for area in areas:
        for element in _children(area, "polygon"):
            if element.text:
                polygons.append(element.text.strip())
        for element in _children(area, "circle"):
            if element.text:
                circles.append(element.text.strip())

    params = {}
    for parameter in _children(info, "parameter"):
        name = _text(parameter, "valueName")
        value = _text(parameter, "value")
        if name and value:
            params[name] = value

    event = _text(info, "event")
    headline = _text(info, "headline") or event or "Official warning"
    sent = parse_cap_time(_text(root, "sent"))
    effective = parse_cap_time(_text(info, "effective"))
    onset = parse_cap_time(_text(info, "onset")) or effective or sent
    expires = parse_cap_time(_text(info, "expires"))

    return {
        "identifier": identifier,
        "sender": _text(root, "sender"),
        "sent": sent,
        "msg_type": _text(root, "msgType") or "Alert",
        "status": _text(root, "status"),
        "language": _text(info, "language"),
        "category": _text(info, "category"),
        "event": event,
        "urgency": _text(info, "urgency"),
        "severity": _text(info, "severity"),
        "certainty": _text(info, "certainty"),
        "effective": effective,
        "onset": onset,
        "expires": expires,
        "headline": headline,
        "description": _text(info, "description"),
        "instruction": _text(info, "instruction"),
        "area_desc": area_desc,
        "polygons": polygons,
        "circles": circles,
        "polygon_url": params.get("Polygon URL"),
    }


def _allowed_polygon_url(url, feed_url):
    if not url:
        return None
    resolved = urljoin(feed_url, url)
    parsed = urlparse(resolved)
    feed_host = urlparse(feed_url).hostname
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return None
    if feed_host and parsed.hostname != feed_host:
        return None
    return resolved


def _safe_error(exc):
    if isinstance(exc, OfficialWarningsError):
        return exc.message
    if isinstance(exc, ValueError):
        return str(exc)[:160]
    if isinstance(exc, httpx.TimeoutException):
        return "Official warning request timed out."
    if isinstance(exc, httpx.HTTPError):
        return "Could not connect to an official warning endpoint."
    return "Could not process an official warning."


async def fetch_feed(client, feed_url):
    try:
        response = await client.get(feed_url)
    except httpx.TimeoutException:
        raise OfficialWarningsError("The official warning feed timed out. Try again later.", 504) from None
    except httpx.HTTPError:
        raise OfficialWarningsError("Could not connect to the official warning feed.") from None
    if response.status_code != 200:
        raise OfficialWarningsError(
            f"The official warning feed returned HTTP {response.status_code}.",
            503 if response.status_code >= 500 else 502,
        )
    return response.text


async def fetch_cap(client, identifier):
    url = CAP_URL_TEMPLATE.format(identifier=identifier)
    response = await client.get(url)
    if response.status_code != 200:
        raise ValueError(f"CAP download returned HTTP {response.status_code}")
    return response.content


async def fetch_polygon(client, url):
    chunks = []
    total = 0
    try:
        async with client.stream("GET", url) as response:
            if response.status_code != 200:
                return ""
            async for chunk in response.aiter_bytes():
                total += len(chunk)
                if total > MAX_POLYGON_BYTES:
                    logger.warning("Official warning polygon exceeded size limit")
                    return ""
                chunks.append(chunk)
    except httpx.HTTPError:
        return ""
    return b"".join(chunks).decode("utf-8", errors="replace")


async def extract_coordinates(client, cap, feed_url):
    for circle in cap.get("circles", []):
        coord = _coord_from_circle(circle)
        if coord:
            return coord
    for polygon in cap.get("polygons", []):
        coord = _coord_from_polygon(polygon)
        if coord:
            return coord
    polygon_url = _allowed_polygon_url(cap.get("polygon_url"), feed_url)
    if polygon_url:
        text = await fetch_polygon(client, polygon_url)
        if text:
            match = re.search(r"<[^>]*polygon[^>]*>(.*?)</[^>]*polygon>", text, re.S | re.I)
            body = match.group(1) if match else text
            coord = _coord_from_polygon(body)
            if coord:
                return coord
    return None


def build_description(cap):
    parts = [f"[SACHET:{cap['identifier']}]", cap["headline"]]
    if cap.get("description"):
        parts.append(cap["description"])
    if cap.get("instruction"):
        parts.append(f"Instruction: {cap['instruction']}")
    meta = ["Official CAP alert"]
    if cap.get("sender"):
        meta.append(f"Sender: {cap['sender']}")
    if cap.get("event"):
        meta.append(f"Event: {cap['event']}")
    meta.append(f"Severity: {cap.get('severity') or 'Unknown'}")
    if cap.get("urgency"):
        meta.append(f"Urgency: {cap['urgency']}")
    if cap.get("certainty"):
        meta.append(f"Certainty: {cap['certainty']}")
    if cap.get("area_desc"):
        meta.append(f"Area: {cap['area_desc']}")
    if cap.get("language"):
        meta.append(f"Language: {cap['language']}")
    parts.append(" · ".join(meta))
    return "\n\n".join(parts)[:MAX_DESCRIPTION_CHARS]


def build_location_name(cap):
    event = cap.get("event") or "Official warning"
    area = cap.get("area_desc") or ""
    name = f"{event} — {area}" if area else event
    return html.unescape(name)[:200]


def _audit(db, user, action, alert_id, details):
    db.add(AuditLog(
        user_id=getattr(user, "id", None),
        user_role=getattr(user, "role", None),
        action=action,
        entity_type="alert",
        entity_id=str(alert_id),
        details=(details or "")[:500],
        ip_address="official_feed",
    ))


def _marker(identifier):
    return f"[SACHET:{identifier}]"


def _find_existing(db, identifier):
    return (
        db.query(Alert)
        .filter(Alert.source == SOURCE, Alert.description.like(f"%{_marker(identifier)}%"))
        .first()
    )


async def sync_official_warnings(db: Session, user, max_items=None, feed_url=None):
    """Fetch current official CAP warnings and update the alerts table.

    Returns a record-free summary of counts. Existing rows are matched by their
    SACHET identifier marker. New alerts are only stored when a valid coordinate
    can be derived from the official CAP geometry.
    """
    configured_feed = feed_url or os.getenv("OFFICIAL_WARNINGS_FEED_URL", DEFAULT_FEED_URL)
    try:
        limit = int(max_items if max_items is not None else os.getenv("OFFICIAL_WARNINGS_MAX_ITEMS", DEFAULT_MAX_ITEMS))
    except (TypeError, ValueError):
        limit = DEFAULT_MAX_ITEMS
    limit = max(1, min(limit, 20))
    try:
        timeout = float(os.getenv("OFFICIAL_WARNINGS_TIMEOUT_SECONDS", str(DEFAULT_TIMEOUT_SECONDS)))
    except ValueError:
        timeout = DEFAULT_TIMEOUT_SECONDS

    now = datetime.now(timezone.utc)
    summary = {
        "source": SOURCE,
        "feed": configured_feed,
        "synced_at": now.isoformat(),
        "fetched": 0,
        "created": 0,
        "updated": 0,
        "resolved": 0,
        "expired": 0,
        "skipped_existing": 0,
        "skipped_expired": 0,
        "skipped_no_location": 0,
        "errors": [],
    }

    headers = {
        "User-Agent": "RakshaAI/1.0 (official warning ingestion)",
        "Accept": "application/xml,text/html;q=0.9,*/*;q=0.8",
    }
    try:
        async with httpx.AsyncClient(headers=headers, timeout=timeout, follow_redirects=False) as client:
            feed_text = await fetch_feed(client, configured_feed)
            identifiers = parse_feed_items(feed_text)[:limit]
            summary["fetched"] = len(identifiers)
            if not identifiers:
                summary["note"] = "No official warnings are currently listed in the feed."
                return summary

            for identifier in identifiers:
                try:
                    cap_bytes = await fetch_cap(client, identifier)
                    cap = parse_cap(cap_bytes)
                except Exception as exc:  # one malformed alert must not stop the sync
                    if len(summary["errors"]) < 5:
                        summary["errors"].append(f"{identifier}: {_safe_error(exc)}")
                    continue

                cap_identifier = cap["identifier"]
                existing = _find_existing(db, cap_identifier)
                try:
                    if cap["msg_type"].lower() == "cancel":
                        if existing and existing.status != "resolved":
                            existing.status = "resolved"
                            existing.resolved_at = _to_db_time(now)
                            _audit(db, user, "official_alert_resolve", existing.id,
                                   f"{SOURCE} {cap_identifier} cancelled by sender")
                            db.commit()
                            summary["resolved"] += 1
                        else:
                            summary["skipped_existing"] += 1
                        continue

                    if cap["expires"] is not None and cap["expires"] <= now:
                        if existing and existing.status == "active":
                            existing.status = "expired"
                            existing.resolved_at = _to_db_time(cap["expires"])
                            _audit(db, user, "official_alert_expire", existing.id,
                                   f"{SOURCE} {cap_identifier} expired")
                            db.commit()
                            summary["expired"] += 1
                        else:
                            summary["skipped_expired"] += 1
                        continue

                    severity = map_severity(cap.get("severity"))
                    disaster_type = classify_disaster_type(
                        cap.get("event", ""), cap.get("headline", ""), cap.get("category", "")
                    )
                    description = build_description(cap)
                    location_name = build_location_name(cap)
                    onset_time = _to_db_time(cap.get("onset") or cap.get("sent") or now) or _to_db_time(now)
                    expires_at = _to_db_time(cap.get("expires"))

                    if existing:
                        changed = False
                        for field, value in (
                            ("disaster_type", disaster_type),
                            ("severity", severity),
                            ("location_name", location_name),
                            ("onset_time", onset_time),
                            ("expires_at", expires_at),
                            ("description", description),
                            ("status", "active"),
                            ("resolved_at", None),
                        ):
                            if getattr(existing, field) != value:
                                setattr(existing, field, value)
                                changed = True
                        if changed:
                            _audit(db, user, "official_alert_update", existing.id,
                                   f"{SOURCE} {cap_identifier} {cap.get('event', '')} ({severity})")
                            db.commit()
                            summary["updated"] += 1
                        else:
                            summary["skipped_existing"] += 1
                        continue

                    coords = await extract_coordinates(client, cap, configured_feed)
                    if not coords:
                        summary["skipped_no_location"] += 1
                        continue
                    lat, lng = coords
                    alert = Alert(
                        disaster_type=disaster_type,
                        severity=severity,
                        location_name=location_name,
                        lat=lat,
                        lng=lng,
                        onset_time=onset_time,
                        expires_at=expires_at,
                        resolved_at=None,
                        description=description,
                        status="active",
                        source=SOURCE,
                        affected_population=None,
                    )
                    db.add(alert)
                    db.flush()
                    _audit(db, user, "official_alert_create", alert.id,
                           f"{SOURCE} {cap_identifier} {cap.get('event', '')} ({severity})")
                    db.commit()
                    summary["created"] += 1
                except Exception as exc:
                    db.rollback()
                    if len(summary["errors"]) < 5:
                        summary["errors"].append(f"{identifier}: {_safe_error(exc)}")
    except OfficialWarningsError:
        raise
    except httpx.HTTPError as exc:
        raise OfficialWarningsError(_safe_error(exc)) from None

    return summary
