"""Weather service backed by the Open-Meteo Forecast API.

Open-Meteo is free for non-commercial use and requires no API key:
https://open-meteo.com/en/docs

The service:
  * accepts validated latitude/longitude,
  * fetches live weather (current, hourly, daily) from Open-Meteo,
  * normalizes the provider response to consistent metric units,
  * returns the data source plus provider and fetch timestamps,
  * handles network failures, timeouts and malformed responses,
  * uses a bounded, TTL-based in-memory cache to avoid excessive requests,
  * never fabricates weather data - missing/unavailable data is surfaced
    as an error rather than replaced with simulated values.
"""

from __future__ import annotations

from collections import OrderedDict
from datetime import datetime, timezone
from typing import Any

import httpx

OPEN_METEO_BASE_URL = "https://api.open-meteo.com/v1/forecast"

# --- Static reference configuration (permitted static data) --------------

# Cache bounds: 15 minute TTL, max 128 locations (~100 m cache-key granularity)
CACHE_TTL_SECONDS = 900
CACHE_MAX_ENTRIES = 128
COORD_ROUND_DECIMALS = 3
REQUEST_TIMEOUT_SECONDS = 20.0

# Consistent units returned to callers
UNITS = {
    "temperature": "celsius",
    "apparent_temperature": "celsius",
    "relative_humidity": "percent",
    "precipitation": "mm",
    "rain": "mm",
    "wind_speed": "km/h",
    "wind_direction": "degrees",
}

# WMO weather code interpretations (official Open-Meteo / WMO codes).
WEATHER_CODES: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow fall",
    73: "Moderate snow fall",
    75: "Heavy snow fall",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm (slight or moderate)",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}

# Weather icons for condition codes (static reference data).
WEATHER_ICONS: dict[int, str] = {
    0: "☀️", 1: "🌤️", 2: "⛅", 3: "☁️",
    45: "🌫️", 48: "🌫️",
    51: "🌧️", 53: "🌧️", 55: "🌧️", 56: "🌧️", 57: "🌧️",
    61: "🌧️", 63: "🌧️", 65: "🌧️", 66: "🌧️", 67: "🌧️",
    71: "🌨️", 73: "🌨️", 75: "🌨️", 77: "🌨️",
    80: "🌦️", 81: "🌦️", 82: "🌦️",
    85: "🌨️", 86: "🌨️",
    95: "⛈️", 96: "⛈️", 99: "⛈️",
}


class WeatherError(Exception):
    """Raised when weather data cannot be obtained from the provider or cache."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _validate_lat_lng(lat: float, lng: float) -> None:
    """Reject coordinates outside the valid geographic range."""
    try:
        lat = float(lat)
        lng = float(lng)
    except (TypeError, ValueError) as exc:
        raise WeatherError("Latitude and longitude must be numeric", status_code=400) from exc
    if not (-90.0 <= lat <= 90.0):
        raise WeatherError(f"Latitude {lat} out of range (-90 to 90)", status_code=400)
    if not (-180.0 <= lng <= 180.0):
        raise WeatherError(f"Longitude {lng} out of range (-180 to 180)", status_code=400)


def _cache_key(lat: float, lng: float) -> str:
    """Round coordinates to ~100 m granularity so nearby lookups share cache entries."""
    return f"{round(float(lat), COORD_ROUND_DECIMALS):.{COORD_ROUND_DECIMALS}f}," \
           f"{round(float(lng), COORD_ROUND_DECIMALS):.{COORD_ROUND_DECIMALS}f}"


class WeatherCache:
    """Bounded, TTL-based in-memory cache (no external infrastructure)."""

    def __init__(self, ttl_seconds: int = CACHE_TTL_SECONDS,
                 max_entries: int = CACHE_MAX_ENTRIES):
        self.ttl_seconds = ttl_seconds
        self.max_entries = max_entries
        self._store: OrderedDict[str, dict] = OrderedDict()

    def _now(self) -> float:
        return datetime.now(tz=timezone.utc).timestamp()

    def get(self, key: str) -> dict | None:
        """Return cached entry, or None.

        A dict with ``stale: True`` is returned when the entry exists but has
        expired, so callers can serve stale data while a refresh is attempted.
        """
        entry = self._store.get(key)
        if entry is None:
            return None
        age = self._now() - entry["fetched_at"]
        if age > self.ttl_seconds:
            self._store.pop(key, None)
            return {
                "data": entry["data"],
                "stale": True,
                "fetched_at": entry["fetched_at"],
                "age_seconds": age,
            }
        return {
            "data": entry["data"],
            "stale": False,
            "fetched_at": entry["fetched_at"],
            "age_seconds": age,
        }

    def set(self, key: str, data: dict) -> None:
        if key in self._store:
            self._store.move_to_end(key)
        self._store[key] = {"data": data, "fetched_at": self._now()}
        if len(self._store) > self.max_entries:
            self._store.popitem(last=False)

    def clear(self) -> None:
        self._store.clear()


_cache = WeatherCache()


def _get_at(array: list[Any] | None, index: int) -> Any:
    """Safely index a provider array; returns None when missing."""
    if not array or index < 0 or index >= len(array):
        return None
    return array[index]


def _description_for_code(code: int | None) -> str | None:
    if code is None:
        return None
    return WEATHER_CODES.get(int(code), "Unknown weather condition")


def _icon_for_code(code: int | None) -> str | None:
    if code is None:
        return None
    return WEATHER_ICONS.get(int(code), "☁️")


def _attach_flat_fields(data: dict, lat: float, lng: float) -> None:
    """Add backward-compatible flat aliases consumed by existing callers."""
    current = data.get("current", {}) or {}
    code = current.get("weather_code")
    data["temperature"] = current.get("temperature")
    data["apparent_temperature"] = current.get("apparent_temperature")
    data["humidity"] = current.get("relative_humidity")
    data["precipitation"] = current.get("precipitation")
    data["rain"] = current.get("rain")
    data["rainfall_1h"] = current.get("rain")
    data["weather_code"] = code
    data["wind_speed"] = current.get("wind_speed")
    data["wind_direction"] = current.get("wind_direction")
    data["clouds"] = current.get("cloud_cover")
    data["cloud_cover"] = current.get("cloud_cover")
    data["description"] = _description_for_code(code)
    data["weather_icon"] = _icon_for_code(code)
    data["location_name"] = f"{lat:.4f}, {lng:.4f}"
    data["latitude"] = lat
    data["longitude"] = lng


async def _fetch_provider(lat: float, lng: float) -> dict:
    """Call the Open-Meteo Forecast API and normalize the response."""
    params = {
        "latitude": lat,
        "longitude": lng,
        "current": (
            "temperature_2m,relative_humidity_2m,apparent_temperature,"
            "precipitation,rain,weather_code,wind_speed_10m,wind_direction_10m,cloud_cover"
        ),
        "hourly": (
            "temperature_2m,relative_humidity_2m,precipitation,rain,"
            "weather_code,wind_speed_10m,wind_direction_10m"
        ),
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum",
        # Request the next 24 hours starting from the current hour so past
        # hours never appear in the forecast window.
        "forecast_hours": 24,
        "timezone": "auto",
    }
    try:
        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as client:
            resp = await client.get(OPEN_METEO_BASE_URL, params=params)
            resp.raise_for_status()
            payload = resp.json()
    except httpx.TimeoutException as exc:
        raise WeatherError(
            f"Open-Meteo request timed out after {REQUEST_TIMEOUT_SECONDS}s", status_code=504
        ) from exc
    except httpx.HTTPStatusError as exc:
        raise WeatherError(
            f"Open-Meteo API returned HTTP {exc.response.status_code}", status_code=502
        ) from exc
    except httpx.RequestError as exc:
        raise WeatherError(f"Open-Meteo request failed: {exc}", status_code=502) from exc
    except ValueError as exc:
        raise WeatherError("Open-Meteo returned malformed JSON", status_code=502) from exc

    current = payload.get("current")
    hourly = payload.get("hourly")
    daily = payload.get("daily")
    if not isinstance(current, dict) or not isinstance(hourly, dict) or not isinstance(daily, dict):
        raise WeatherError("Open-Meteo response missing required sections", status_code=502)

    return {
        "provider": "Open-Meteo",
        "provider_url": OPEN_METEO_BASE_URL,
        "data_source": "open-meteo",
        "units": UNITS,
        "location": {
            "latitude": payload.get("latitude"),
            "longitude": payload.get("longitude"),
            "timezone": payload.get("timezone"),
            "elevation": payload.get("elevation"),
        },
        "provider_data_time": current.get("time"),
        "fetch_time": _iso_now(),
        "current": {
            "time": current.get("time"),
            "temperature": current.get("temperature_2m"),
            "apparent_temperature": current.get("apparent_temperature"),
            "relative_humidity": current.get("relative_humidity_2m"),
            "precipitation": current.get("precipitation"),
            "rain": current.get("rain"),
            "weather_code": current.get("weather_code"),
            "wind_speed": current.get("wind_speed_10m"),
            "wind_direction": current.get("wind_direction_10m"),
            "cloud_cover": current.get("cloud_cover"),
        },
        "hourly": _normalize_hourly(hourly, current.get("time")),
        "daily": _normalize_daily(daily),
    }


def _normalize_hourly(hourly: dict, current_time: str | None = None) -> list[dict]:
    """Next 24 hourly forecast points starting from the current provider hour."""
    times = hourly.get("time") or []
    start = 0
    if current_time and times:
        try:
            current_dt = datetime.fromisoformat(current_time).replace(minute=0, second=0, microsecond=0)
            for i, t in enumerate(times):
                hour_dt = datetime.fromisoformat(t).replace(minute=0, second=0, microsecond=0)
                if hour_dt >= current_dt:
                    start = i
                    break
            else:
                start = len(times)
        except (TypeError, ValueError):
            start = 0
    end = min(len(times), start + 24)
    out = []
    for i in range(start, end):
        out.append({
            "time": times[i],
            "temperature": _get_at(hourly.get("temperature_2m"), i),
            "relative_humidity": _get_at(hourly.get("relative_humidity_2m"), i),
            "precipitation": _get_at(hourly.get("precipitation"), i),
            "rain": _get_at(hourly.get("rain"), i),
            "weather_code": _get_at(hourly.get("weather_code"), i),
            "wind_speed": _get_at(hourly.get("wind_speed_10m"), i),
            "wind_direction": _get_at(hourly.get("wind_direction_10m"), i),
        })
    return out


def _normalize_daily(daily: dict) -> list[dict]:
    """Next 7 daily forecast points from the provider's daily arrays."""
    times = daily.get("time") or []
    count = min(len(times), 7)
    out = []
    for i in range(count):
        out.append({
            "date": times[i],
            "weather_code": _get_at(daily.get("weather_code"), i),
            "temperature_max": _get_at(daily.get("temperature_2m_max"), i),
            "temperature_min": _get_at(daily.get("temperature_2m_min"), i),
            "precipitation_sum": _get_at(daily.get("precipitation_sum"), i),
            "rain_sum": _get_at(daily.get("rain_sum"), i),
        })
    return out


async def get_weather(lat: float, lng: float) -> dict:
    """Get current weather and forecasts for a validated location.

    Returns a dict with provider data, cache/stale flags and timestamps.
    Raises WeatherError only when no data is available at all (provider
    failed and no cache entry exists) - stale cache is surfaced explicitly
    rather than fabricating data.
    """
    _validate_lat_lng(lat, lng)
    lat = float(lat)
    lng = float(lng)
    key = _cache_key(lat, lng)

    cached = _cache.get(key)

    # Serve fresh cache without hitting the provider (avoids excessive requests).
    if cached is not None and not cached["stale"]:
        data = dict(cached["data"])
        data["source"] = "cache"
        data["cached"] = True
        data["stale"] = False
        _attach_flat_fields(data, lat, lng)
        return data

    # Cache missing or expired: fetch live data from the provider.
    try:
        data = await _fetch_provider(lat, lng)
    except WeatherError:
        if cached is not None:
            # Expired cache and provider failed: disclose stale data, do not
            # replace it with fabricated values.
            data = dict(cached["data"])
            data["source"] = "cache"
            data["cached"] = True
            data["stale"] = True
            _attach_flat_fields(data, lat, lng)
            return data
        raise

    data["source"] = "open-meteo"
    data["cached"] = False
    data["stale"] = False
    data = dict(data)
    _attach_flat_fields(data, lat, lng)
    _cache.set(key, {**data, "source": "cache", "cached": True, "stale": False})
    return data
