"""River flood monitoring backed by the Open-Meteo Flood API.

Open-Meteo Flood is free for non-commercial use and requires no API key:
https://open-meteo.com/en/docs/flood-api

The service:
  * accepts validated latitude/longitude,
  * fetches daily river discharge forecasts from Open-Meteo,
  * normalizes provider data to metric units (m3/s),
  * returns provider, forecast timestamps and fetch timestamp,
  * uses a bounded TTL cache and serves explicitly labeled stale data
    when the provider fails and a cached entry exists,
  * never fabricates river levels or discharge values.
"""

from __future__ import annotations

from collections import OrderedDict
from datetime import datetime, timezone
import math
from typing import Any

import httpx

FLOOD_BASE_URL = "https://flood-api.open-meteo.com/v1/flood"
PROVIDER_NAME = "Open-Meteo Flood"
PROVIDER_URL = FLOOD_BASE_URL
DATA_SOURCE = "open-meteo-flood"
UNITS = {"river_discharge": "m3/s"}

REQUEST_TIMEOUT_SECONDS = 15.0
CACHE_TTL_SECONDS = 900
CACHE_MAX_ENTRIES = 128
COORD_ROUND_DECIMALS = 3
FORECAST_DAYS = 7


class FloodError(Exception):
    """Raised when flood data cannot be obtained from the provider or cache."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(float(value))


def _validate_lat_lng(lat: Any, lng: Any) -> tuple[float, float]:
    try:
        lat_f = float(lat)
        lng_f = float(lng)
    except (TypeError, ValueError) as exc:
        raise FloodError("Latitude and longitude must be numeric", status_code=400) from exc
    if not math.isfinite(lat_f) or not (-90.0 <= lat_f <= 90.0):
        raise FloodError(f"Latitude {lat_f} out of range (-90 to 90)", status_code=400)
    if not math.isfinite(lng_f) or not (-180.0 <= lng_f <= 180.0):
        raise FloodError(f"Longitude {lng_f} out of range (-180 to 180)", status_code=400)
    return lat_f, lng_f


def _cache_key(lat: float, lng: float) -> str:
    return f"{round(lat, COORD_ROUND_DECIMALS):.{COORD_ROUND_DECIMALS}f}," \
           f"{round(lng, COORD_ROUND_DECIMALS):.{COORD_ROUND_DECIMALS}f}"


class FloodCache:
    def __init__(self, ttl_seconds: int = CACHE_TTL_SECONDS, max_entries: int = CACHE_MAX_ENTRIES):
        self.ttl_seconds = ttl_seconds
        self.max_entries = max_entries
        self._store: OrderedDict[str, dict] = OrderedDict()

    def _now(self) -> float:
        return datetime.now(tz=timezone.utc).timestamp()

    def get(self, key: str) -> dict | None:
        entry = self._store.get(key)
        if entry is None:
            return None
        age = self._now() - entry["fetched_at"]
        if age > self.ttl_seconds:
            self._store.pop(key, None)
            return {"data": entry["data"], "stale": True, "fetched_at": entry["fetched_at"], "age_seconds": age}
        return {"data": entry["data"], "stale": False, "fetched_at": entry["fetched_at"], "age_seconds": age}

    def set(self, key: str, data: dict) -> None:
        if key in self._store:
            self._store.move_to_end(key)
        self._store[key] = {"data": data, "fetched_at": self._now()}
        if len(self._store) > self.max_entries:
            self._store.popitem(last=False)

    def clear(self) -> None:
        self._store.clear()


_cache = FloodCache()


def _normalize(payload: dict, lat: float, lng: float) -> dict:
    daily = payload.get("daily")
    if not isinstance(daily, dict):
        raise FloodError("Open-Meteo Flood response missing daily section", status_code=502)
    times = daily.get("time") or []
    discharge = daily.get("river_discharge") or []
    mean = daily.get("river_discharge_mean") or []
    max_values = daily.get("river_discharge_max") or []
    min_values = daily.get("river_discharge_min") or []

    def at(arr, i):
        return arr[i] if arr and i < len(arr) else None

    forecast = []
    for i, day in enumerate(times[:FORECAST_DAYS]):
        value = at(discharge, i)
        forecast.append({
            "date": day,
            "discharge": value,
            "mean": at(mean, i),
            "max": at(max_values, i),
            "min": at(min_values, i),
        })

    valid = [point for point in forecast if _is_number(point.get("discharge"))]
    if not valid:
        raise FloodError("Open-Meteo Flood returned no river discharge values", status_code=502)

    latest = valid[0]
    # Trend compares the next forecast day to the current day where available.
    trend = "stable"
    if len(valid) >= 2:
        current_val = float(valid[0]["discharge"])
        next_val = float(valid[1]["discharge"])
        if next_val > current_val * 1.05:
            trend = "rising"
        elif next_val < current_val * 0.95:
            trend = "falling"

    max_discharge = max(float(p["discharge"]) for p in valid)
    mean_discharge = round(sum(float(p["discharge"]) for p in valid) / len(valid), 3)

    return {
        "provider": PROVIDER_NAME,
        "provider_url": PROVIDER_URL,
        "data_source": DATA_SOURCE,
        "units": UNITS,
        "location": {
            "latitude": payload.get("latitude", lat),
            "longitude": payload.get("longitude", lng),
            "timezone": payload.get("timezone"),
        },
        "current_discharge": float(latest["discharge"]),
        "current_time": latest["date"],
        "mean_discharge": mean_discharge,
        "max_discharge": max_discharge,
        "trend": trend,
        "forecast": forecast,
        "provider_data_time": latest["date"],
        "fetch_time": _iso_now(),
        "status": "available",
    }


async def _fetch_provider(lat: float, lng: float) -> dict:
    params = {
        "latitude": lat,
        "longitude": lng,
        "daily": "river_discharge,river_discharge_mean,river_discharge_max,river_discharge_min",
        "forecast_days": FORECAST_DAYS,
        "timezone": "auto",
    }
    try:
        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as client:
            resp = await client.get(FLOOD_BASE_URL, params=params)
            resp.raise_for_status()
            payload = resp.json()
    except httpx.TimeoutException as exc:
        raise FloodError(f"Open-Meteo Flood request timed out after {REQUEST_TIMEOUT_SECONDS}s", status_code=504) from exc
    except httpx.HTTPStatusError as exc:
        raise FloodError(f"Open-Meteo Flood API returned HTTP {exc.response.status_code}", status_code=502) from exc
    except httpx.RequestError as exc:
        raise FloodError(f"Open-Meteo Flood request failed: {exc}", status_code=502) from exc
    except ValueError as exc:
        raise FloodError("Open-Meteo Flood returned malformed JSON", status_code=502) from exc

    if not isinstance(payload, dict):
        raise FloodError("Open-Meteo Flood returned an unexpected response", status_code=502)
    return _normalize(payload, lat, lng)


async def get_flood(lat: float, lng: float) -> dict:
    """Get river discharge forecast for a validated location.

    Raises FloodError when neither fresh nor cached data is available.
    Stale cached data is returned with stale=True and status="stale".
    """
    lat_f, lng_f = _validate_lat_lng(lat, lng)
    key = _cache_key(lat_f, lng_f)
    cached = _cache.get(key)

    if cached is not None and not cached["stale"]:
        data = dict(cached["data"])
        data.update({
            "source": "cache",
            "cached": True,
            "stale": False,
            "status": "available",
        })
        return data

    try:
        data = await _fetch_provider(lat_f, lng_f)
    except FloodError:
        if cached is not None:
            data = dict(cached["data"])
            data.update({
                "source": "cache",
                "cached": True,
                "stale": True,
                "status": "stale",
                "stale_reason": "Provider request failed; showing cached flood data",
            })
            return data
        raise

    data = dict(data)
    data.update({"source": "open-meteo-flood", "cached": False, "stale": False, "status": "available"})
    _cache.set(key, {**data, "source": "cache", "cached": True, "stale": False, "status": "available"})
    return data
