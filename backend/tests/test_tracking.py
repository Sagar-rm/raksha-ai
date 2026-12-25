"""Location authorization, freshness, closure and offline route regressions."""
import asyncio
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from test_sos_lifecycle import api, claim, LOCATION
from models import User, ResponderTeam, RescueTeam
from routes import evacuate

GPS = "/api/rescue/location"
MEMBERS = "/api/rescue/team-locations"
TEAM = "/1/team"


def assign(api):
    claim(api)
    assert api(3, "/1/assign", {"team_id": 1}).status_code == 200


def test_only_consented_member_gps_for_assigned_open_incident(api):
    assign(api)
    with api.sessions.begin() as db:
        team = db.get(RescueTeam, 1)
        team.lat, team.lng, team.status = LOCATION["lat"], LOCATION["lng"], "active"
    assert api(1, TEAM).json()["team"]["lat"] is None
    assert api(1, MEMBERS).status_code == api(5, MEMBERS).status_code == 403
    assert api(2, TEAM).status_code == api(5, TEAM).status_code == 403
    assert api(1, GPS, LOCATION).status_code == api(5, GPS, LOCATION).status_code == 403
    for bad in [{"lat": 91}, {"lng": -181}, {"accuracy": -1}, {"recorded_at": "2000-01-01T00:00:00Z"}]:
        assert api(3, GPS, LOCATION | bad).status_code == 422
    assert api(3, GPS, LOCATION | {"start": False}).status_code == 409
    first = api(3, GPS, LOCATION | {"accuracy": 7}).json()
    assert first == api(3, GPS).json()
    assert first["accuracy"] == 7 and first["updated_at"].endswith("Z")
    assert api(4, MEMBERS).json() == [dict(first, responder_id=3, team_id=1)]
    for endpoint, uid in [(TEAM, 1), ("/api/rescue/teams/1", 4)]:
        data = api(uid, endpoint).json()
        data = data.get("team", data)
        for key in ("lat", "lng", "updated_at", "accuracy", "stale"):
            assert data[key] == first[key]
        assert "responder_id" not in data
    assert api(4, GPS, LOCATION | {"lat": 0}).status_code == 200
    assert api(1, TEAM).json()["team"]["lat"] == 0
    assert api(4, GPS, method="DELETE").json()["is_tracking"] is False
    assert api(1, TEAM).json()["team"]["lat"] == LOCATION["lat"]
    assert api(3, GPS, LOCATION | {"start": False}).json()["accuracy"] is None
    assert api(3, GPS, method="DELETE").status_code == 200
    assert api(1, TEAM).json()["team"]["lat"] is None
    assert api(4, MEMBERS).json() == []


def test_revoked_and_stale_gps_cannot_leak(api):
    assign(api)
    api(3, GPS, LOCATION)
    with api.sessions.begin() as db:
        db.get(User, 3).location_updated_at = datetime.now(timezone.utc) - timedelta(minutes=6)
    team = api(1, TEAM).json()["team"]
    assert team["stale"] and team["lat"] is team["lng"] is None
    assert api(4, MEMBERS).json()[0]["lat"] is None
    api(3, GPS, LOCATION)
    with api.sessions.begin() as db:
        db.get(User, 3).is_approved = False
    assert api(1, TEAM).json()["team"]["lat"] is None
    with api.sessions.begin() as db:
        db.get(User, 3).is_approved = True
    assert api(6, "/api/rescue/responder-teams/3/1", method="DELETE").status_code == 204
    assert api(3, GPS, LOCATION).status_code == 403
    assert api(3, TEAM).status_code == 403
    assert api(3, MEMBERS).json() == []
    assert api(1, TEAM).json()["team"]["lat"] is None
    with api.sessions.begin() as db:
        db.add(ResponderTeam(responder_id=3, team_id=2))
    assert api(3, GPS, LOCATION).status_code == 200
    assert api(4, MEMBERS).json() == []
    assert api(1, TEAM).json()["team"]["lat"] is None


@pytest.mark.parametrize("uid,status", [(1, "cancelled"), (3, "resolved"), (6, "failed")])
def test_terminal_transition_stops_tracking_and_blocks_late_writes(api, uid, status):
    assign(api)
    for member in (3, 4):
        assert api(member, GPS, LOCATION).status_code == 200
    assert api(uid, "/1/status", {"status": status}).status_code == 200
    for member in (3, 4):
        assert not api(member, GPS).json()["is_tracking"]
        assert api(member, GPS, LOCATION | {"start": False}).status_code == 409
    assert api(3, GPS, LOCATION).status_code == 200
    assert api(1, TEAM).json()["team"]["lat"] is None


def test_osrm_timeout_or_malformed_response_has_no_fake_route(monkeypatch):
    from fastapi import HTTPException

    async def timeout(*args, **kwargs):
        raise httpx.ReadTimeout("offline")

    async def invalid(*args, **kwargs):
        return httpx.Response(200, json={"code": "Ok", "routes": [{"geometry": {"coordinates": []}}]})

    for get in (timeout, invalid):
        monkeypatch.setattr(httpx.AsyncClient, "get", get)
        with pytest.raises(HTTPException) as exc:
            asyncio.run(evacuate.get_evacuation_route(60, 0, 60, 1, profile="driving"))
        assert exc.value.status_code == 503
        assert "unavailable" in exc.value.detail.lower()
        assert "straight-line" not in exc.value.detail.lower()


def test_route_block_endpoint_is_honestly_unimplemented():
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc:
        asyncio.run(evacuate.report_route_blocked("route-1", current_user=None))
    assert exc.value.status_code == 501
    assert "not supported" in exc.value.detail.lower()


def test_deactivation_and_older_reading_do_not_restore_consent(api):
    assign(api)
    recorded = api(3, GPS, LOCATION).json()
    older = datetime.fromisoformat(recorded["updated_at"]) - timedelta(seconds=10)
    assert api(3, GPS, dict(LOCATION, recorded_at=older.isoformat())).status_code == 409
    assert api(6, "/api/admin/users/3/active?is_active=false", method="PUT").status_code == 200
    assert api(3, GPS).status_code == 401
    assert api(6, "/api/admin/users/3/active?is_active=true", method="PUT").status_code == 200
    assert not api(3, GPS).json()["is_tracking"]
    assert api(1, TEAM).json()["team"]["lat"] is None


def test_tracking_sse_scopes_refresh_hints_without_coordinates(api, monkeypatch):
    from routes import sos
    assign(api)
    peer, unrelated, incident = (asyncio.Queue() for _ in range(3))
    monkeypatch.setattr(sos, "_queue_event_queues", {peer: 4, unrelated: 5})
    monkeypatch.setattr(sos, "_sos_event_queues", {1: [incident]})
    assert api(3, GPS, LOCATION).status_code == 200
    assert unrelated.empty()
    assert peer.get_nowait() == {"type": "team_location"}
    assert incident.get_nowait() == {"type": "team_location", "sos_id": "sos-1"}
