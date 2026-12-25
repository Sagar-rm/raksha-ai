"""Earthquake service backed by the official USGS Earthquake API.

Feed: https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson
The feed is free and requires no API key.

The service:
  * fetches reported events from the last day from the USGS GeoJSON feed,
  * validates coordinates and provider response records,
  * filters events to India and the user's surrounding region,
  * computes distance from an optional user location,
  * returns source, availability status and last-fetched timestamp,
  * uses a bounded, TTL-based in-memory cache to avoid excessive requests,
  * serves explicitly labeled stale cache data if the provider fails,
  * never fabricates earthquakes or replaces an empty result with mock data.
"""

from __future__ import annotations

from collections import OrderedDict
from datetime import datetime, timezone
import math
from typing import Any

import httpx

USGS_FEED_URL = (
    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"
)
PROVIDER_NAME = "USGS Earthquake Hazards Program"
SOURCE = "USGS"
DATA_SOURCE = "usgs"
EVENT_WINDOW = "last_24_hours"

REQUEST_TIMEOUT_SECONDS = 15.0
CACHE_TTL_SECONDS = 300
CACHE_MAX_ENTRIES = 4
MAX_EVENTS = 100

DEFAULT_RADIUS_KM = 1000.0
MIN_RADIUS_KM = 50.0
MAX_RADIUS_KM = 2000.0

# India bounding box (mainland + nearby islands).
INDIA_BOUNDS = {
    "min_lat": 6.0,
    "max_lat": 38.0,
    "min_lng": 68.0,
    "max_lng": 98.0,
}


class EarthquakeError(Exception):
    """Raised when earthquake data cannot be obtained from the provider or cache."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _is_number(value: Any) -> bool:
    """True for finite int/float values (bool is rejected)."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    return math.isfinite(float(value))


def _ts_to_iso(epoch_seconds: float) -> str:
    return datetime.fromtimestamp(epoch_seconds, tz=timezone.utc).isoformat()


def _validate_query(lat: Any, lng: Any, radius_km: Any) -> tuple:
    """Validate optional location and radius inputs."""
    if (lat is None) != (lng is None):
        raise EarthquakeError(
            "Both lat and lng are required together", status_code=400
        )

    parsed_lat = None
    parsed_lng = None
    if lat is not None:
        try:
            parsed_lat = float(lat)
            parsed_lng = float(lng)
        except (TypeError, ValueError) as exc:
            raise EarthquakeError(
                "Latitude and longitude must be numeric", status_code=400
            ) from exc
        if not math.isfinite(parsed_lat) or not (-90.0 <= parsed_lat <= 90.0):
            raise EarthquakeError(
                f"Latitude {parsed_lat} out of range (-90 to 90)", status_code=400
            )
        if not math.isfinite(parsed_lng) or not (-180.0 <= parsed_lng <= 180.0):
            raise EarthquakeError(
                f"Longitude {parsed_lng} out of range (-180 to 180)", status_code=400
            )

    try:
        parsed_radius = float(radius_km)
    except (TypeError, ValueError) as exc:
        raise EarthquakeError("radius_km must be numeric", status_code=400) from exc
    if not math.isfinite(parsed_radius) or not (
        MIN_RADIUS_KM <= parsed_radius <= MAX_RADIUS_KM
    ):
        raise EarthquakeError(
            f"radius_km must be between {MIN_RADIUS_KM:g} and {MAX_RADIUS_KM:g}",
            status_code=400,
        )

    return parsed_lat, parsed_lng, parsed_radius


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in kilometres between two coordinates."""
    radius = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return radius * 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def _in_india(lat: float, lng: float) -> bool:
    return (
        INDIA_BOUNDS["min_lat"] <= lat <= INDIA_BOUNDS["max_lat"]
        and INDIA_BOUNDS["min_lng"] <= lng <= INDIA_BOUNDS["max_lng"]
    )


def _event_url(event_id: str, url: Any) -> str:
    if isinstance(url, str) and url.startswith(("http://", "https://")):
        return url
    return f"https://earthquake.usgs.gov/earthquakes/eventpage/{event_id}"


def _parse_feature(feature: Any) -> dict | None:
    """Validate one USGS GeoJSON feature and normalize it. Returns None if invalid."""
    if not isinstance(feature, dict):
        return None

    event_id = feature.get("id")
    if not isinstance(event_id, str) or not event_id.strip():
        return None
    event_id = event_id.strip()

    geometry = feature.get("geometry")
    if not isinstance(geometry, dict):
        return None
    coords = geometry.get("coordinates")
    if not isinstance(coords, (list, tuple)) or len(coords) < 3:
        return None

    lng, lat, depth = coords[0], coords[1], coords[2]
    if not (_is_number(lng) and _is_number(lat) and _is_number(depth)):
        return None
    lat = float(lat)
    lng = float(lng)
    depth = float(depth)
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
        return None
    if not (-10.0 <= depth <= 1000.0):
        return None

    props = feature.get("properties")
    if not isinstance(props, dict):
        return None

    magnitude = props.get("mag")
    time_ms = props.get("time")
    if not (_is_number(magnitude) and _is_number(time_ms)):
        return None
    try:
        event_time = datetime.fromtimestamp(
            float(time_ms) / 1000.0, tz=timezone.utc
        ).isoformat()
    except (ValueError, OverflowError, OSError):
        return None

    place = props.get("place")
    location = (
        place.strip() if isinstance(place, str) and place.strip() else "Location not reported"
    )

    return {
        "id": event_id,
        "magnitude": float(magnitude),
        "location": location,
        "lat": lat,
        "lng": lng,
        "depth_km": round(depth, 2),
        "time": event_time,
        "url": _event_url(event_id, props.get("url")),
    }


def _parse_geojson(payload: Any) -> list[dict]:
    """Validate a USGS GeoJSON payload and return normalized events."""
    if not isinstance(payload, dict):
        raise EarthquakeError("USGS returned a malformed response", status_code=502)
    features = payload.get("features")
    if not isinstance(features, list):
        raise EarthquakeError(
            "USGS response is missing a valid features list", status_code=502
        )

    events = []
    for feature in features:
        event = _parse_feature(feature)
        if event is not None:
            events.append(event)

    if features and not events:
        raise EarthquakeError(
            "USGS response contained no valid earthquake records", status_code=502
        )
    return events


async def _fetch_provider() -> list[dict]:
    """Fetch and normalize the USGS all-day feed."""
    try:
        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as client:
            resp = await client.get(USGS_FEED_URL)
            resp.raise_for_status()
            payload = resp.json()
    except httpx.TimeoutException as exc:
        raise EarthquakeError(
            f"USGS request timed out after {REQUEST_TIMEOUT_SECONDS:g}s",
            status_code=504,
        ) from exc
    except httpx.HTTPStatusError as exc:
        raise EarthquakeError(
            f"USGS API returned HTTP {exc.response.status_code}", status_code=502
        ) from exc
    except httpx.RequestError as exc:
        raise EarthquakeError(f"USGS request failed: {exc}", status_code=502) from exc
    except ValueError as exc:
        raise EarthquakeError("USGS returned malformed JSON", status_code=502) from exc

    return _parse_geojson(payload)


class EarthquakeCache:
    """Bounded, TTL-based in-memory cache for the normalized USGS feed."""

    def __init__(
        self,
        ttl_seconds: int = CACHE_TTL_SECONDS,
        max_entries: int = CACHE_MAX_ENTRIES,
    ):
        self.ttl_seconds = ttl_seconds
        self.max_entries = max_entries
        self._store: OrderedDict[str, dict] = OrderedDict()

    @staticmethod
    def _now() -> float:
        return datetime.now(tz=timezone.utc).timestamp()

    def get(self, key: str) -> dict | None:
        entry = self._store.get(key)
        if entry is None:
            return None
        age = self._now() - entry["fetched_at"]
        return {
            "events": entry["events"],
            "fetched_at": entry["fetched_at"],
            "age_seconds": age,
            "stale": age > self.ttl_seconds,
        }

    def set(self, key: str, events: list[dict]) -> float:
        now = self._now()
        if key in self._store:
            self._store.move_to_end(key)
        self._store[key] = {"events": events, "fetched_at": now}
        if len(self._store) > self.max_entries:
            self._store.popitem(last=False)
        return now

    def clear(self) -> None:
        self._store.clear()


_cache = EarthquakeCache()


def clear_cache() -> None:
    """Clear the earthquake cache (used by tests)."""
    _cache.clear()


def _filter_events(
    events: list[dict], lat: float | None, lng: float | None, radius_km: float
) -> list[dict]:
    """Keep events in India or within radius_km of the user's location."""
    filtered = []
    for event in events:
        distance = None
        if lat is not None and lng is not None:
            distance = round(
                _haversine_km(lat, lng, event["lat"], event["lng"]), 1
            )
        relevant = _in_india(event["lat"], event["lng"]) or (
            distance is not None and distance <= radius_km
        )
        if not relevant:
            continue
        item = dict(event)
        item["distance_km"] = distance
        filtered.append(item)

    filtered.sort(key=lambda item: (item["time"], item["id"]), reverse=True)
    return filtered[:MAX_EVENTS]


def _build_response(
    events: list[dict],
    lat: float | None,
    lng: float | None,
    radius_km: float,
    *,
    cached: bool,
    stale: bool,
    fetched_at: float,
    stale_reason: str | None = None,
) -> dict:
    if stale:
        status = "stale"
    elif events:
        status = "available"
    else:
        status = "no_events"

    response = {
        "events": events,
        "count": len(events),
        "source": SOURCE,
        "provider": PROVIDER_NAME,
        "provider_url": USGS_FEED_URL,
        "data_source": DATA_SOURCE,
        "status": status,
        "available": True,
        "cached": cached,
        "stale": stale,
        "window": EVENT_WINDOW,
        "last_fetched_at": _ts_to_iso(fetched_at),
        "query": {
            "lat": lat,
            "lng": lng,
            "radius_km": radius_km if lat is not None else None,
        },
    }
    if stale_reason:
        response["stale_reason"] = stale_reason
    return response


async def get_recent_earthquakes(
    lat: float | None = None,
    lng: float | None = None,
    radius_km: float = DEFAULT_RADIUS_KM,
) -> dict:
    """Get USGS-reported earthquakes for India and the user's surrounding region.

    Raises EarthquakeError when the provider fails and no cached data exists.
    Expired cached data is returned explicitly labeled as stale on provider failure.
    """
    parsed_lat, parsed_lng, parsed_radius = _validate_query(lat, lng, radius_km)
    cache_key = "usgs:all_day"
    cached = _cache.get(cache_key)

    # Serve fresh cache without another provider request.
    if cached is not None and not cached["stale"]:
        events = _filter_events(
            cached["events"], parsed_lat, parsed_lng, parsed_radius
        )
        return _build_response(
            events,
            parsed_lat,
            parsed_lng,
            parsed_radius,
            cached=True,
            stale=False,
            fetched_at=cached["fetched_at"],
        )

    try:
        raw_events = await _fetch_provider()
    except EarthquakeError as exc:
        if cached is not None:
            events = _filter_events(
                cached["events"], parsed_lat, parsed_lng, parsed_radius
            )
            return _build_response(
                events,
                parsed_lat,
                parsed_lng,
                parsed_radius,
                cached=True,
                stale=True,
                fetched_at=cached["fetched_at"],
                stale_reason=exc.message,
            )
        raise

    fetched_at = _cache.set(cache_key, raw_events)
    events = _filter_events(raw_events, parsed_lat, parsed_lng, parsed_radius)
    return _build_response(
        events,
        parsed_lat,
        parsed_lng,
        parsed_radius,
        cached=False,
        stale=False,
        fetched_at=fetched_at,
    )
