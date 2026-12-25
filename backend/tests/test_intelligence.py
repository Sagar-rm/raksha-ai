"""Unit tests for live intelligence services: flood, Jeevan score, alert policy."""
import asyncio
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest

from services import flood_service
from services.flood_service import FloodError, get_flood
from services.jeevan_service import calculate_jeevan_score


FLOOD_PAYLOAD = {
    "latitude": 26.125,
    "longitude": 91.725,
    "timezone": "Asia/Kolkata",
    "daily": {
        "time": ["2026-12-25", "2026-12-26", "2026-12-27"],
        "river_discharge": [0.66, 0.80, 0.70],
        "river_discharge_mean": [0.66, 0.80, 0.70],
        "river_discharge_max": [0.66, 0.80, 0.70],
        "river_discharge_min": [0.66, 0.80, 0.70],
    },
}


def _weather(rain=0.0, wind=5.0, temp=25.0, next6h=None):
    return {
        "current": {"temperature": temp, "rain": rain, "wind_speed": wind},
        "temperature": temp,
        "rain": rain,
        "wind_speed": wind,
        "hourly": [{"precipitation": next6h or 0.0}] * 6,
        "location_name": "Test Location",
    }


def test_flood_normalizes_discharge_and_trend():
    flood_service._cache.clear()
    with patch.object(flood_service, "_fetch_provider", new=AsyncMock(return_value={
        **flood_service._normalize(FLOOD_PAYLOAD, 26.14, 91.74),
    })):
        data = asyncio.run(get_flood(26.14, 91.74))
    assert data["provider"] == "Open-Meteo Flood"
    assert data["current_discharge"] == 0.66
    assert data["max_discharge"] == 0.8
    assert data["trend"] == "rising"
    assert data["units"]["river_discharge"] == "m3/s"
    assert data["stale"] is False
    assert data["source"] == "open-meteo-flood"
    assert len(data["forecast"]) == 3
    flood_service._cache.clear()


def test_flood_uses_stale_cache_when_provider_fails():
    flood_service._cache.clear()
    normalized = flood_service._normalize(FLOOD_PAYLOAD, 26.14, 91.74)
    with patch.object(flood_service, "_fetch_provider", new=AsyncMock(return_value=normalized)):
        asyncio.run(get_flood(26.14, 91.74))
    # Force cache expiry and provider failure.
    for entry in flood_service._cache._store.values():
        entry["fetched_at"] -= flood_service.CACHE_TTL_SECONDS + 10
    with patch.object(flood_service, "_fetch_provider", new=AsyncMock(side_effect=FloodError("down"))):
        stale = asyncio.run(get_flood(26.14, 91.74))
    assert stale["stale"] is True
    assert stale["status"] == "stale"
    assert stale["current_discharge"] == 0.66
    flood_service._cache.clear()


def test_flood_error_without_cache_is_honest():
    flood_service._cache.clear()
    with patch.object(flood_service, "_fetch_provider", new=AsyncMock(side_effect=FloodError("provider down", 502))):
        with pytest.raises(FloodError) as exc:
            asyncio.run(get_flood(26.14, 91.74))
    assert exc.value.status_code == 502
    # Invalid coordinates are rejected before any provider call.
    with pytest.raises(FloodError) as exc:
        asyncio.run(get_flood(91.0, 91.74))
    assert exc.value.status_code == 400


def test_jeevan_score_unavailable_when_no_live_inputs():
    result = calculate_jeevan_score(weather=None, flood=None, earthquakes=None, alerts=None, lat=26.14, lng=91.74)
    assert result["available"] is False
    assert result["status"] == "unavailable"
    assert result["score"] is None
    assert result["level"] == "Unknown"
    assert set(result["missing_inputs"]) >= {"weather", "flood", "earthquakes", "alerts"}
    # Never returns a misleading low risk score without live inputs.
    assert result["score"] != 0


def test_jeevan_score_is_deterministic_and_explainable():
    weather = _weather(rain=0.0, wind=5.0, temp=25.0)
    flood = {
        "current_discharge": 0.66,
        "max_discharge": 0.8,
        "trend": "stable",
        "provider": "Open-Meteo Flood",
        "fetch_time": "2026-12-25T00:00:00+00:00",
        "stale": False,
    }
    a = calculate_jeevan_score(weather=weather, flood=flood, earthquakes=[], alerts=[], lat=26.14, lng=91.74)
    b = calculate_jeevan_score(weather=weather, flood=flood, earthquakes=[], alerts=[], lat=26.14, lng=91.74)
    assert a["available"] is True
    assert a["score"] == b["score"]
    assert 0 <= a["score"] <= 100
    assert a["level"] == "Low"
    assert "Open-Meteo Forecast" in a["sources"]
    assert "Open-Meteo Flood" in a["sources"]
    keys = {f["key"] for f in a["factors"]}
    assert {"rainfall", "wind", "heat", "flood", "earthquake", "alerts"} <= keys


def test_jeevan_score_increases_with_hazards_and_ignores_far_alerts():
    base = calculate_jeevan_score(
        weather=_weather(rain=0.0, wind=5.0, temp=25.0),
        flood={"current_discharge": 0.5, "max_discharge": 0.5, "trend": "stable"},
        earthquakes=[], alerts=[], lat=26.14, lng=91.74,
    )
    hazard = calculate_jeevan_score(
        weather=_weather(rain=60.0, wind=95.0, temp=46.0),
        flood={"current_discharge": 5000.0, "max_discharge": 9000.0, "trend": "rising"},
        earthquakes=[{"magnitude": 6.5, "lat": 26.14, "lng": 91.74, "distance_km": 10}],
        alerts=[{"id": 1, "severity": "critical", "lat": 26.14, "lng": 91.74}],
        lat=26.14, lng=91.74,
    )
    assert hazard["score"] > base["score"]
    assert hazard["score"] >= 80
    far_alert = calculate_jeevan_score(
        weather=_weather(), flood=None, earthquakes=[], alerts=[
            {"id": 2, "severity": "critical", "lat": 12.97, "lng": 77.59},
        ], lat=26.14, lng=91.74,
    )
    assert far_alert["factors"][-1]["points"] == 0
    assert far_alert["factors"][-1]["value"] == 0


def test_jeevan_score_reports_missing_inputs():
    result = calculate_jeevan_score(weather=_weather(), flood=None, earthquakes=None, alerts=None, lat=26.14, lng=91.74)
    assert result["available"] is True
    assert result["status"] == "partial"
    assert "flood" in result["missing_inputs"]
    assert "earthquakes" in result["missing_inputs"]
    assert "alerts" in result["missing_inputs"]
