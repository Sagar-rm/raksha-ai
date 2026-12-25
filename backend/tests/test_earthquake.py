"""Regression tests for the USGS earthquake service and endpoint.

External HTTP calls are mocked so tests need no network. An actual live USGS
connectivity check is performed separately (see STEP_02_LIVE_EARTHQUAKE_REPORT.md).
"""

import asyncio
import os
import tempfile
from datetime import datetime, timezone
from unittest.mock import AsyncMock, Mock, patch

# Point the app at a temporary SQLite database BEFORE importing the app.
tmpdb = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmpdb.close()
os.environ["DATABASE_URL"] = f"sqlite:///{tmpdb.name}"
os.environ["SECRET_KEY"] = "test-secret-key"
os.environ["ENVIRONMENT"] = "development"
os.environ["TEST_MODE"] = "true"
os.environ["GEMINI_API_KEY"] = ""

import unittest  # noqa: E402

import httpx  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from main import app  # noqa: E402
from services import earthquake_service as eq  # noqa: E402

client = TestClient(app)


def _ms(year, month, day, hour=0, minute=0):
    return int(
        datetime(year, month, day, hour, minute, tzinfo=timezone.utc).timestamp()
        * 1000
    )


def _feature(event_id, mag, place, lat, lng, depth, time_ms, url=None):
    return {
        "type": "Feature",
        "id": event_id,
        "properties": {
            "mag": mag,
            "place": place,
            "time": time_ms,
            "url": url
            or f"https://earthquake.usgs.gov/earthquakes/eventpage/{event_id}",
        },
        "geometry": {
            "type": "Point",
            "coordinates": [lng, lat, depth],
        },
    }


def _payload(*features):
    return {"type": "FeatureCollection", "features": list(features)}


def _mock_http(payload=None, status_code=200, error=None, json_error=False):
    response = Mock()
    response.status_code = status_code
    if status_code >= 400:
        response.raise_for_status = Mock(
            side_effect=httpx.HTTPStatusError(
                "provider error", request=Mock(), response=response
            )
        )
    else:
        response.raise_for_status = Mock()
    if json_error:
        response.json = Mock(side_effect=ValueError("bad json"))
    else:
        response.json = Mock(return_value=payload)

    async_client = AsyncMock()
    if error is not None:
        async_client.get = AsyncMock(side_effect=error)
    else:
        async_client.get = AsyncMock(return_value=response)

    context_manager = AsyncMock()
    context_manager.__aenter__ = AsyncMock(return_value=async_client)
    context_manager.__aexit__ = AsyncMock(return_value=False)
    return context_manager, async_client


class EarthquakeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._client_cm = client.__enter__()

    @classmethod
    def tearDownClass(cls):
        client.__exit__(None, None, None)

    def setUp(self):
        eq.clear_cache()

    def tearDown(self):
        eq.clear_cache()

    # ---- Helper payloads -------------------------------------------------

    def _standard_features(self):
        india = _feature(
            "us-india", 4.2, "Ladakh, India", 34.1, 77.6, 15,
            _ms(2026, 6, 15, 9, 0),
        )
        # Outside the India bounding box, about 960 km from Delhi.
        west = _feature(
            "us-west", 3.8, "Quetta region, Pakistan", 31.0, 67.5, 10,
            _ms(2026, 6, 15, 11, 0),
        )
        # Outside the India bounding box, about 740 km from Guwahati.
        east = _feature(
            "us-east", 2.9, "Yunnan, China", 25.0, 99.0, 22,
            _ms(2026, 6, 15, 8, 0),
        )
        far = _feature(
            "us-tokyo", 5.0, "Tokyo, Japan", 35.6, 139.7, 30,
            _ms(2026, 6, 15, 10, 0),
        )
        return india, west, east, far

    # ---- Live provider success -------------------------------------------

    def test_provider_success_normalizes_and_filters_events(self):
        india, west, east, far = self._standard_features()
        malformed = {
            "type": "Feature",
            "id": "bad-feature",
            "properties": {"mag": 4.0, "place": "Broken", "time": _ms(2026, 6, 15)},
            "geometry": {"type": "Point", "coordinates": ["bad", 10, 5]},
        }
        cm, _ = _mock_http(_payload(india, west, east, far, malformed))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            r = client.get(
                "/api/risk/earthquakes",
                params={"lat": 28.61, "lng": 77.21, "radius_km": 1000},
            )
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()

        self.assertEqual(data["source"], "USGS")
        self.assertEqual(data["provider"], "USGS Earthquake Hazards Program")
        self.assertEqual(data["data_source"], "usgs")
        self.assertEqual(data["status"], "available")
        self.assertTrue(data["available"])
        self.assertFalse(data["cached"])
        self.assertFalse(data["stale"])
        self.assertIsNotNone(data["last_fetched_at"])
        self.assertEqual(data["window"], "last_24_hours")
        self.assertEqual(data["query"], {"lat": 28.61, "lng": 77.21, "radius_km": 1000.0})

        ids = [e["id"] for e in data["events"]]
        # India + a nearby event outside India are kept; the far event is
        # excluded; the malformed feature is skipped.
        self.assertIn("us-india", ids)
        self.assertIn("us-west", ids)
        self.assertNotIn("us-east", ids)
        self.assertNotIn("us-tokyo", ids)
        self.assertNotIn("bad-feature", ids)
        # Most recent first.
        self.assertEqual(ids[0], "us-west")

        sample = next(e for e in data["events"] if e["id"] == "us-india")
        self.assertEqual(sample["magnitude"], 4.2)
        self.assertEqual(sample["location"], "Ladakh, India")
        self.assertEqual(sample["lat"], 34.1)
        self.assertEqual(sample["lng"], 77.6)
        self.assertEqual(sample["depth_km"], 15.0)
        self.assertEqual(sample["time"], "2026-06-15T09:00:00+00:00")
        self.assertEqual(
            sample["url"],
            "https://earthquake.usgs.gov/earthquakes/eventpage/us-india",
        )
        expected_distance = round(
            eq._haversine_km(28.61, 77.21, 34.1, 77.6), 1
        )
        self.assertEqual(sample["distance_km"], expected_distance)
        self.assertEqual(data["count"], len(data["events"]))

    def test_empty_results_return_no_events_not_mock_data(self):
        cm, _ = _mock_http(_payload())
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            r = client.get("/api/risk/earthquakes")
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()
        self.assertEqual(data["status"], "no_events")
        self.assertTrue(data["available"])
        self.assertEqual(data["events"], [])
        self.assertEqual(data["count"], 0)
        self.assertEqual(data["source"], "USGS")
        self.assertIsNotNone(data["last_fetched_at"])
        # No hardcoded fallback events may appear.
        self.assertFalse(hasattr(eq, "_mock_earthquakes"))

    def test_event_url_falls_back_to_official_event_page(self):
        feature = _feature(
            "us-no-url", 3.1, "Assam, India", 26.2, 92.0, 12,
            _ms(2026, 6, 15, 9, 0),
        )
        feature["properties"]["url"] = None
        cm, _ = _mock_http(_payload(feature))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            result = asyncio.run(eq.get_recent_earthquakes())
        self.assertEqual(
            result["events"][0]["url"],
            "https://earthquake.usgs.gov/earthquakes/eventpage/us-no-url",
        )

    # ---- Cache behavior ---------------------------------------------------

    def test_cache_serves_second_request_without_provider_call(self):
        india, *rest = self._standard_features()
        cm, async_client = _mock_http(_payload(india))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            r1 = client.get("/api/risk/earthquakes", params={"lat": 28.61, "lng": 77.21})
            r2 = client.get("/api/risk/earthquakes", params={"lat": 28.61, "lng": 77.21})
        self.assertEqual(r1.status_code, 200, r1.text)
        self.assertEqual(r2.status_code, 200, r2.text)
        d1, d2 = r1.json(), r2.json()
        self.assertFalse(d1["cached"])
        self.assertFalse(d1["stale"])
        self.assertTrue(d2["cached"])
        self.assertFalse(d2["stale"])
        self.assertEqual(d2["status"], "available")
        self.assertEqual(d1["last_fetched_at"], d2["last_fetched_at"])
        self.assertEqual(async_client.get.call_count, 1)
        self.assertEqual(d1["events"][0]["id"], d2["events"][0]["id"])

    def test_stale_cache_served_on_provider_timeout(self):
        india, *rest = self._standard_features()
        cm, _ = _mock_http(_payload(india))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            first = client.get("/api/risk/earthquakes", params={"lat": 28.61, "lng": 77.21})
        self.assertEqual(first.status_code, 200, first.text)

        # Expire the cache entry.
        eq._cache._store["usgs:all_day"]["fetched_at"] -= eq.CACHE_TTL_SECONDS + 10
        expected_last_fetched = eq._ts_to_iso(
            eq._cache._store["usgs:all_day"]["fetched_at"]
        )

        timeout_cm, _ = _mock_http(error=httpx.ReadTimeout("timed out"))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=timeout_cm):
            stale = client.get("/api/risk/earthquakes", params={"lat": 28.61, "lng": 77.21})
        self.assertEqual(stale.status_code, 200, stale.text)
        data = stale.json()
        self.assertTrue(data["stale"])
        self.assertTrue(data["cached"])
        self.assertEqual(data["status"], "stale")
        self.assertEqual(data["last_fetched_at"], expected_last_fetched)
        self.assertEqual(data["events"][0]["id"], "us-india")
        self.assertIn("timed out", data["stale_reason"].lower())

    def test_stale_cache_served_on_provider_http_error(self):
        india, *rest = self._standard_features()
        cm, _ = _mock_http(_payload(india))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            first = client.get("/api/risk/earthquakes")
        self.assertEqual(first.status_code, 200, first.text)
        eq._cache._store["usgs:all_day"]["fetched_at"] -= eq.CACHE_TTL_SECONDS + 10

        fail_cm, _ = _mock_http(payload={"error": "down"}, status_code=503)
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=fail_cm):
            stale = client.get("/api/risk/earthquakes")
        self.assertEqual(stale.status_code, 200, stale.text)
        data = stale.json()
        self.assertTrue(data["stale"])
        self.assertEqual(data["status"], "stale")
        self.assertEqual(data["events"][0]["id"], "us-india")
        self.assertIn("503", data["stale_reason"])

    def test_cache_is_bounded(self):
        cache = eq.EarthquakeCache(ttl_seconds=60, max_entries=2)
        cache.set("a", [])
        cache.set("b", [])
        cache.set("c", [])
        self.assertEqual(len(cache._store), 2)
        self.assertIsNone(cache.get("a"))
        self.assertIsNotNone(cache.get("b"))
        self.assertIsNotNone(cache.get("c"))

    # ---- Provider failures without cache ---------------------------------

    def test_provider_timeout_without_cache_returns_504(self):
        cm, _ = _mock_http(error=httpx.ReadTimeout("timed out"))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            r = client.get("/api/risk/earthquakes")
        self.assertEqual(r.status_code, 504, r.text)
        self.assertIn("timed out", r.json()["detail"].lower())

    def test_provider_request_error_without_cache_returns_502(self):
        cm, _ = _mock_http(error=httpx.ConnectError("connection refused"))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            r = client.get("/api/risk/earthquakes")
        self.assertEqual(r.status_code, 502, r.text)
        self.assertIn("failed", r.json()["detail"].lower())

    def test_provider_http_error_without_cache_returns_502(self):
        cm, _ = _mock_http(payload={}, status_code=500)
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            r = client.get("/api/risk/earthquakes")
        self.assertEqual(r.status_code, 502, r.text)
        self.assertIn("500", r.json()["detail"])

    def test_provider_malformed_json_returns_502(self):
        cm, _ = _mock_http(json_error=True)
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            r = client.get("/api/risk/earthquakes")
        self.assertEqual(r.status_code, 502, r.text)
        self.assertIn("malformed", r.json()["detail"].lower())

    def test_malformed_provider_response_returns_502(self):
        bad_payloads = [
            {"features": "not-a-list"},
            {"type": "FeatureCollection"},
            [],
            _payload({"id": "x", "properties": {}, "geometry": None}),
        ]
        for payload in bad_payloads:
            eq.clear_cache()
            cm, _ = _mock_http(payload)
            with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
                r = client.get("/api/risk/earthquakes")
            self.assertEqual(r.status_code, 502, f"payload={payload!r} -> {r.text}")

    # ---- Distance and location changes -----------------------------------

    def test_distance_calculation(self):
        # Delhi to Mumbai is roughly 1150 km.
        km = eq._haversine_km(28.6139, 77.2090, 19.0760, 72.8777)
        self.assertAlmostEqual(km, 1150, delta=30)
        self.assertEqual(eq._haversine_km(28.61, 77.21, 28.61, 77.21), 0.0)

    def test_location_changes_filter_and_distance(self):
        india, west, east, far = self._standard_features()
        cm, _ = _mock_http(_payload(india, west, east, far))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            delhi = client.get(
                "/api/risk/earthquakes",
                params={"lat": 28.61, "lng": 77.21, "radius_km": 1000},
            )
            guwahati = client.get(
                "/api/risk/earthquakes",
                params={"lat": 26.14, "lng": 91.74, "radius_km": 1000},
            )
        self.assertEqual(delhi.status_code, 200, delhi.text)
        self.assertEqual(guwahati.status_code, 200, guwahati.text)
        delhi_ids = {e["id"] for e in delhi.json()["events"]}
        guwahati_ids = {e["id"] for e in guwahati.json()["events"]}
        self.assertIn("us-west", delhi_ids)
        self.assertNotIn("us-west", guwahati_ids)
        self.assertIn("us-east", guwahati_ids)
        self.assertNotIn("us-east", delhi_ids)

        delhi_india = next(e for e in delhi.json()["events"] if e["id"] == "us-india")
        guwahati_india = next(e for e in guwahati.json()["events"] if e["id"] == "us-india")
        self.assertNotEqual(delhi_india["distance_km"], guwahati_india["distance_km"])
        self.assertGreater(delhi_india["distance_km"], 0)

        # Fresh cache is reused across location changes (no extra provider call).
        cm2, async_client2 = _mock_http(_payload(india))
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm2):
            second = client.get("/api/risk/earthquakes", params={"lat": 13.08, "lng": 80.27})
        self.assertEqual(second.status_code, 200)
        self.assertEqual(async_client2.get.call_count, 0)

    # ---- Input validation ------------------------------------------------

    def test_invalid_coordinates_rejected(self):
        cm, _ = _mock_http(_payload())
        with patch("services.earthquake_service.httpx.AsyncClient", return_value=cm):
            self.assertEqual(
                client.get("/api/risk/earthquakes", params={"lat": 91, "lng": 77}).status_code,
                422,
            )
            self.assertEqual(
                client.get("/api/risk/earthquakes", params={"lat": 28, "lng": 200}).status_code,
                422,
            )
            self.assertEqual(
                client.get("/api/risk/earthquakes", params={"lat": 28}).status_code,
                400,
            )
            self.assertEqual(
                client.get(
                    "/api/risk/earthquakes", params={"radius_km": 5000}
                ).status_code,
                422,
            )

    def test_service_validates_coordinates(self):
        with self.assertRaises(eq.EarthquakeError) as ctx:
            asyncio.run(eq.get_recent_earthquakes(lat="abc", lng=77))
        self.assertEqual(ctx.exception.status_code, 400)
        with self.assertRaises(eq.EarthquakeError):
            asyncio.run(eq.get_recent_earthquakes(lat=28, lng=77, radius_km=10))


if __name__ == "__main__":
    unittest.main()
