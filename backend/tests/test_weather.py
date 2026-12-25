"""Regression tests for the Open-Meteo weather service.

Tests use FastAPI's TestClient and mock httpx so no external network is
required. A live connectivity check is performed separately (see report).
"""

import os
import tempfile
from unittest.mock import AsyncMock, patch

# Point the app at a temporary SQLite database BEFORE importing the app.
tmpdb = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmpdb.close()
os.environ["DATABASE_URL"] = f"sqlite:///{tmpdb.name}"
os.environ["SECRET_KEY"] = "test-secret-key"
os.environ["ENVIRONMENT"] = "development"
os.environ["TEST_MODE"] = "true"

import unittest  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402
from main import app  # noqa: E402
from database import SessionLocal  # noqa: E402
from models.user import User  # noqa: E402
from utils.security import hash_password  # noqa: E402

client = TestClient(app)

OPEN_METEO_PAYLOAD = {
    "latitude": 28.61,
    "longitude": 77.21,
    "timezone": "Asia/Kolkata",
    "elevation": 217.0,
    "current_units": {
        "time": "iso8601", "temperature_2m": "°C", "relative_humidity_2m": "%",
        "apparent_temperature": "°C", "precipitation": "mm", "rain": "mm",
        "weather_code": "wmo code", "wind_speed_10m": "km/h",
        "wind_direction_10m": "°", "cloud_cover": "%",
    },
    "current": {
        "time": "2026-12-16T00:15", "interval": 900,
        "temperature_2m": 18.5, "relative_humidity_2m": 47,
        "apparent_temperature": 17.0, "precipitation": 0.0, "rain": 0.0,
        "weather_code": 0, "wind_speed_10m": 5.1, "wind_direction_10m": 107,
        "cloud_cover": 12,
    },
    "hourly_units": {"time": "iso8601", "temperature_2m": "°C"},
    "hourly": {
        "time": [f"2026-12-16T{h:02d}:00" for h in range(25)],
        "temperature_2m": [18.0 + i for i in range(25)],
        "relative_humidity_2m": [50] * 25,
        "precipitation": [0.0] * 25,
        "rain": [0.0] * 25,
        "weather_code": [0] * 25,
        "wind_speed_10m": [5.0] * 25,
        "wind_direction_10m": [100.0] * 25,
    },
    "daily_units": {"time": "iso8601"},
    "daily": {
        "time": [f"2026-12-{16 + i}" for i in range(7)],
        "weather_code": [0, 1, 2, 3, 61, 63, 65],
        "temperature_2m_max": [20.0] * 7,
        "temperature_2m_min": [10.0] * 7,
        "precipitation_sum": [0.0, 0.0, 0.0, 0.0, 2.0, 5.0, 10.0],
        "rain_sum": [0.0, 0.0, 0.0, 0.0, 2.0, 5.0, 10.0],
    },
}


def _mock_client(payloads=None, get_side_effect=None, status_code=200):
    """Build an AsyncClient mock whose .get returns a mock response.

    ``payloads`` maps a latitude (as str) to a JSON payload; the latitude is
    read from the request params so different locations return different data.
    The provider latitude is echoed back in the payload.
    """
    import httpx
    from unittest.mock import Mock

    default = OPEN_METEO_PAYLOAD
    payloads = dict(payloads or {"default": default})

    def _payload_for(lat):
        payload = dict(payloads.get(str(lat), payloads.get("default", default)))
        payload["latitude"] = float(lat)
        cur = dict(payload.get("current", default["current"]))
        payload["current"] = cur
        return payload

    def _make_response(payload):
        response = Mock()
        response.status_code = status_code
        response.raise_for_status = Mock()
        if status_code >= 400:
            response.raise_for_status = Mock(
                side_effect=lambda: (_ for _ in ()).throw(
                    httpx.HTTPStatusError("boom", request=Mock(), response=response)
                )
            )
        response.json = Mock(return_value=payload)
        return response

    async def _get(url, params=None, **kwargs):
        lat = (params or {}).get("latitude", "default")
        return _make_response(_payload_for(lat))

    client_mock = AsyncMock()
    if get_side_effect is not None:
        client_mock.get = AsyncMock(side_effect=get_side_effect)
    else:
        client_mock.get = AsyncMock(side_effect=_get)
    cm = AsyncMock()
    cm.__aenter__ = AsyncMock(return_value=client_mock)
    cm.__aexit__ = AsyncMock(return_value=False)
    return cm


class WeatherTest(unittest.TestCase):
    citizen_token = None

    @classmethod
    def setUpClass(cls):
        cls._client_cm = client.__enter__()
        # Register and login a citizen so authenticated endpoints can be called.
        client.post("/api/auth/register", json={
            "phone": "9000000101", "name": "Weather Tester",
            "password": "password123", "role": "citizen",
        })
        r = client.post("/api/auth/login", json={
            "phone": "9000000101", "password": "password123",
        })
        cls.citizen_token = r.json()["access_token"]

    @classmethod
    def tearDownClass(cls):
        client.__exit__(None, None, None)

    def _auth(self):
        return {"Authorization": f"Bearer {self.citizen_token}"}

    def test_valid_location_returns_live_structure(self):
        with patch("services.weather_service.httpx.AsyncClient", return_value=_mock_client()):
            r = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21}, headers=self._auth())
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()
        self.assertEqual(data["source"], "open-meteo")
        self.assertEqual(data["provider"], "Open-Meteo")
        self.assertEqual(data["data_source"], "open-meteo")
        self.assertEqual(data["cached"], False)
        self.assertEqual(data["stale"], False)
        self.assertIsNotNone(data["provider_data_time"])
        self.assertIsNotNone(data["fetch_time"])
        self.assertEqual(data["units"]["temperature"], "celsius")
        self.assertEqual(data["units"]["wind_speed"], "km/h")
        cur = data["current"]
        self.assertEqual(cur["temperature"], 18.5)
        self.assertEqual(cur["apparent_temperature"], 17.0)
        self.assertEqual(cur["relative_humidity"], 47)
        self.assertEqual(cur["precipitation"], 0.0)
        self.assertEqual(cur["rain"], 0.0)
        self.assertEqual(cur["weather_code"], 0)
        self.assertEqual(cur["wind_speed"], 5.1)
        self.assertEqual(cur["wind_direction"], 107)
        self.assertEqual(data["description"], "Clear sky")
        self.assertEqual(data["weather_icon"], "☀️")
        # Backward-compatible flat aliases consumed by existing callers.
        self.assertEqual(data["humidity"], 47)
        self.assertEqual(data["rainfall_1h"], 0.0)
        self.assertEqual(data["wind_speed"], 5.1)
        self.assertEqual(data["location_name"], "28.6100, 77.2100")
        # Provider location detail (timezone/elevation) retained.
        self.assertEqual(data["location"]["latitude"], 28.61)
        self.assertEqual(data["location"]["timezone"], "Asia/Kolkata")
        # Hourly (next 24) and daily (next 7).
        self.assertEqual(len(data["hourly"]), 24)
        self.assertEqual(len(data["daily"]), 7)
        self.assertEqual(data["daily"][0]["date"], "2026-12-16")
        self.assertIsNotNone(data["daily"][0]["temperature_max"])

    def test_different_locations_return_different_data(self):
        delhi = dict(OPEN_METEO_PAYLOAD)
        guwahati = dict(OPEN_METEO_PAYLOAD)
        with patch("services.weather_service.httpx.AsyncClient",
                   return_value=_mock_client(payloads={"28.61": delhi, "26.14": guwahati})):
            r1 = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21}, headers=self._auth())
            r2 = client.get("/api/risk/weather", params={"lat": 26.14, "lng": 91.74}, headers=self._auth())
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.json()["location"]["latitude"], 28.61)
        self.assertEqual(r2.json()["location"]["latitude"], 26.14)
        self.assertNotEqual(r1.json()["location"], r2.json()["location"])

    def test_invalid_coordinates_rejected(self):
        with patch("services.weather_service.httpx.AsyncClient", return_value=_mock_client()):
            for params in [{"lat": 91, "lng": 77}, {"lat": 28, "lng": 200},
                           {"lat": "abc", "lng": 77}]:
                r = client.get("/api/risk/weather", params=params, headers=self._auth())
                self.assertIn(r.status_code, (400, 422), f"{params} -> {r.status_code}")

    def test_unauthenticated_request_rejected(self):
        with patch("services.weather_service.httpx.AsyncClient", return_value=_mock_client()):
            r = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21})
        self.assertEqual(r.status_code, 401, r.text)

    def test_cache_serves_second_request_without_provider_call(self):
        mock_cm = _mock_client()
        with patch("services.weather_service.httpx.AsyncClient", return_value=mock_cm):
            r1 = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21}, headers=self._auth())
            r2 = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21}, headers=self._auth())
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.json()["source"], "open-meteo")
        self.assertEqual(r2.json()["source"], "cache")
        self.assertEqual(r2.json()["cached"], True)
        self.assertEqual(r2.json()["stale"], False)
        # Provider was fetched only once despite two requests.
        self.assertEqual(mock_cm.__aenter__.return_value.get.call_count, 1)

    def test_stale_cache_served_when_provider_fails(self):
        import time
        import services.weather_service as ws
        # Successful first call populates the cache.
        with patch("services.weather_service.httpx.AsyncClient", return_value=_mock_client()):
            r1 = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21}, headers=self._auth())
        self.assertEqual(r1.status_code, 200)
        # Expire the cache entry by backdating its fetch time beyond the TTL.
        key = "28.610,77.210"
        entry = ws._cache._store.get(key)
        self.assertIsNotNone(entry, "cache entry should exist after first fetch")
        entry["fetched_at"] = time.time() - ws._cache.ttl_seconds - 1
        failing = _mock_client(get_side_effect=__import__("httpx").TimeoutException("timeout"))
        with patch("services.weather_service.httpx.AsyncClient", return_value=failing):
            r2 = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21}, headers=self._auth())
        self.assertEqual(r2.status_code, 200, r2.text)
        data = r2.json()
        self.assertEqual(data["source"], "cache")
        self.assertEqual(data["cached"], True)
        self.assertEqual(data["stale"], True)
        self.assertEqual(data["current"]["temperature"], 18.5)

    def test_provider_failure_without_cache_returns_error(self):
        import services.weather_service as ws
        ws._cache.clear()
        failing = _mock_client(get_side_effect=__import__("httpx").RequestError("network down"))
        with patch("services.weather_service.httpx.AsyncClient", return_value=failing):
            r = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21}, headers=self._auth())
        self.assertEqual(r.status_code, 502, r.text)
        self.assertIn("network down", r.json()["detail"].lower())

    def test_malformed_provider_response_returns_error(self):
        import services.weather_service as ws
        ws._cache.clear()
        bad = _mock_client(payloads={"default": {"not": "weather"}})
        with patch("services.weather_service.httpx.AsyncClient", return_value=bad):
            r = client.get("/api/risk/weather", params={"lat": 28.61, "lng": 77.21}, headers=self._auth())
        self.assertEqual(r.status_code, 502, r.text)


if __name__ == "__main__":
    unittest.main()
