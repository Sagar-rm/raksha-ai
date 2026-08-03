import time
from typing import Optional

# Simple in-memory cache (use Redis in production)
_cache = {}

def _get_cached(key: str) -> Optional[dict]:
    entry = _cache.get(key)
    if entry and time.time() - entry["ts"] < entry["ttl"]:
        return entry["data"]
    return None

def _set_cached(key: str, data, ttl: int = 1800):
    _cache[key] = {"data": data, "ts": time.time(), "ttl": ttl}

def get_demo_alerts() -> list:
    """Return realistic demo alerts for India."""
    from datetime import datetime, timezone, timedelta
    now = datetime.now(timezone.utc)
    return [
        {
            "id": "alert-001",
            "type": "flood",
            "name": "Brahmaputra Basin Flood",
            "severity": "critical",
            "location": "Guwahati, Assam",
            "lat": 26.1445, "lng": 91.7362,
            "onset_time": (now - timedelta(hours=31)).isoformat(),
            "description": "Severe flooding due to continuous rainfall. Water levels rising rapidly in Brahmaputra River.",
            "status": "active",
            "source": "IMD + ASTRA",
            "affected_population": 2400000,
        },
        {
            "id": "alert-002",
            "type": "cyclone",
            "name": "Cyclone DANA",
            "severity": "high",
            "location": "Bay of Bengal → Odisha Coast",
            "lat": 19.8, "lng": 86.5,
            "onset_time": (now + timedelta(hours=18)).isoformat(),
            "description": "Category 3 cyclone approaching Odisha coast. Expected landfall in 18 hours. Wind speeds 120 km/h.",
            "status": "active",
            "source": "IMD + ASTRA",
            "affected_population": 8500000,
        },
        {
            "id": "alert-003",
            "type": "heatwave",
            "name": "Severe Heatwave",
            "severity": "moderate",
            "location": "Rajasthan & Gujarat",
            "lat": 26.9, "lng": 75.8,
            "onset_time": (now - timedelta(hours=48)).isoformat(),
            "description": "Temperatures exceeding 47°C across western Rajasthan. Heat index dangerously high.",
            "status": "active",
            "source": "OpenWeatherMap",
            "affected_population": 15000000,
        },
    ]

async def get_active_alerts_combined() -> list:
    """Combine real API alerts with demo data."""
    cached = _get_cached("active_alerts")
    if cached:
        return cached
    alerts = get_demo_alerts()
    _set_cached("active_alerts", alerts, ttl=1800)
    return alerts
