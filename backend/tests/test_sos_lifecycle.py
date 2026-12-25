"""HTTP lifecycle regressions. Each case uses its own file and real independent sessions."""
import os
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("SECRET_KEY", "isolated-tests-only")
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
from database import Base, get_db
from models import User, SOSRequest, RescueTeam, ResponderTeam, AuditLog
from routes import sos, rescue, admin
from utils.security import create_access_token


@pytest.fixture
def api(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path}/incidents.db", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine)
    with sessions.begin() as db:
        for uid, role in enumerate(["citizen", "citizen", "responder", "responder", "responder", "admin"], 1):
            db.add(User(id=uid, name=f"User {uid}", role=role, is_active=True, is_approved=uid != 5))
        db.add_all([RescueTeam(id=i, name=f"Team {i}", agency="Test", status="standby") for i in (1, 2)])
        db.flush()
        db.add_all([ResponderTeam(responder_id=i, team_id=1) for i in (3, 4)])

    app = FastAPI()
    app.include_router(sos.router, prefix="/api/sos")
    app.include_router(rescue.router, prefix="/api/rescue")
    app.include_router(admin.router)

    def isolated_session():
        with sessions() as db:
            yield db

    app.dependency_overrides[get_db] = isolated_session

    def request(uid, path="", body=None, method=None):
        headers = {"Authorization": "Bearer " + create_access_token({"sub": str(uid)})}
        url = path if path.startswith("/api/") else "/api/sos" + path
        with TestClient(app) as client:
            return client.request(method or ("PUT" if body is not None else "GET"), url, headers=headers, json=body)

    request.sessions = sessions
    request.engine = engine
    yield request
    engine.dispose()


LOCATION = {"lat": 26.14, "lng": 91.74}


def create(api, citizen=1):
    result = api(citizen, body=LOCATION, method="POST")
    assert result.status_code == 201
    return result.json()["id"]


def claim(api):
    create(api)
    assert api(3, "/1/claim", {}).status_code == 200


def race(*operations):
    start = Barrier(len(operations), timeout=10)

    def run(operation):
        start.wait()
        return operation()

    with ThreadPoolExecutor(max_workers=len(operations)) as pool:
        return sorted(result.status_code for result in pool.map(run, operations))


def test_acknowledged_queue_duplicate_and_statistics(api):
    display_id = create(api)
    assert api(3, "/1/acknowledge", {}).status_code == 200
    for uid in (3, 4, 6):
        rows = api(uid, "/active?status=acknowledged").json()
        assert [(i["id"], i["claimed_by"]) for i in rows] == [(display_id, 3)]
    duplicate = api(1, body=LOCATION, method="POST")
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"]["existing_sos_id"] == display_id
    for uid, path in [(3, "/api/rescue/stats"), (6, "/api/admin/stats")]:
        stats = api(uid, path).json()
        assert stats["active_sos"] == stats["acknowledged_sos"] == 1
        assert stats["unclaimed_sos"] == stats["responding_sos"] == 0


def test_concurrent_creates_and_claims(api):
    submit = lambda: api(1, body=LOCATION, method="POST")
    assert race(submit, submit) == [201, 409]
    # Force both transactions to read the same unclaimed row before either writes.
    writers = Barrier(2, timeout=10)

    @event.listens_for(api.engine, "before_cursor_execute")
    def synchronize(_conn, _cursor, statement, *_args):
        if statement.startswith("UPDATE sos_requests"):
            writers.wait()

    assert race(lambda: api(3, "/1/claim", {}), lambda: api(4, "/1/claim", {})) == [200, 409]
    event.remove(api.engine, "before_cursor_execute", synchronize)
    with api.sessions() as db:
        row = db.get(SOSRequest, 1)
        assert row.status == "acknowledged" and row.claimed_by == row.acknowledged_by in (3, 4)
        assert db.query(AuditLog).filter_by(action="sos_claim").count() == 1
        assert api(row.claimed_by, "/1/claim", {}).status_code == 200


def test_cancel_vs_assign(api):
    claim(api)
    assert race(
        lambda: api(1, "/1/status", {"status": "cancelled", "expected_status": "acknowledged"}),
        lambda: api(3, "/1/assign", {"team_id": 1}),
    ) == [200, 409]
    row = api(1, "/1").json()
    assert (row["status"], row["assigned_team_id"]) in [("cancelled", None), ("responding", 1)]
    with api.sessions() as db:
        assert db.query(AuditLog).filter(AuditLog.action.in_(["sos_assign", "sos_cancelled"])).count() == 1


def test_cancel_vs_resolution(api):
    claim(api)
    assert race(lambda: api(1, "/1/status", {"status": "cancelled"}),
                lambda: api(3, "/1/status", {"status": "resolved"})) == [200, 409]
    assert api(1, "/1").json()["status"] in ("cancelled", "resolved")


def test_simultaneous_dispatch_cannot_double_book(api):
    claim(api)
    create(api, 2)
    assert api(4, "/2/claim", {}).status_code == 200
    assert race(lambda: api(3, "/1/assign", {"team_id": 1}),
                lambda: api(4, "/2/assign", {"team_id": 1})) == [200, 409]
    assert sorted(row["status"] for row in api(3, "/active").json()) == ["acknowledged", "responding"]


@pytest.mark.parametrize("terminal", ["resolved", "cancelled", "failed"])
def test_terminal_immutable_and_visible_in_history(api, terminal):
    claim(api)
    assert api(1 if terminal == "cancelled" else 3, "/1/status", {"status": terminal}).status_code == 200
    original = api(1, "/1").json()
    for target in ("active", "acknowledged", "responding", "cancelled", "resolved", "failed"):
        assert api(3, "/1/status", {"status": target}).status_code == 409
    for path, body in [("claim", {}), ("acknowledge", {}), ("assign", {"team_id": 1}), ("location", LOCATION)]:
        assert api(3, "/1/" + path, body).status_code == 409
    assert api(1, "/1/status", {"status": "cancelled"}).status_code == 409
    assert api(3, "/active").json() == []
    assert api(3, "/history?closed_only=true").json() == [original]
    assert api(1, "/my").json() == [original]
    assert api(3, "/api/rescue/stats").json()[terminal + "_sos"] == 1
    assert create(api) != original["id"]


def test_approval_and_citizen_ownership(api):
    create(api)
    for path, data in [("/1", None), ("/1/team", None), ("/1/events", None), ("/1/location", LOCATION),
                       ("/1/status", {"status": "cancelled"}), ("/1/assign", {"team_id": 1}),
                       ("/1/claim", {}), ("/1/acknowledge", {}), ("/active", None),
                       ("/history", None), ("/api/rescue/stats", None)]:
        for uid in (2, 5):
            assert api(uid, path, data).status_code == 403
    assert api(5, body=LOCATION, method="POST").status_code == 403
    assert api(1, "/1/status", {"status": "resolved"}).status_code == 403
    assert api(1, "/1").json()["status"] == "active"


def test_dispatch_requires_claim_and_current_membership(api):
    create(api)
    assert api(3, "/1/assign", {"team_id": 1}).status_code == 409
    assert api(3, "/1/status", {"status": "resolved"}).status_code == 403
    assert api(3, "/1/claim", {}).status_code == 200
    assert api(3, "/1/status", {"status": "responding"}).status_code == 409
    assert api(4, "/1/assign", {"team_id": 1}).status_code == 403
    assert api(4, "/1/status", {"status": "resolved"}).status_code == 403
    assert api(4, "/1/location", LOCATION).status_code == 403
    assert api(3, "/1/assign", {"team_id": 2}).status_code == 403
    assert api(3, "/1/assign", {"team_id": 1}).status_code == 200
    assert api(1, "/1/status", {"status": "cancelled", "expected_status": "acknowledged"}).status_code == 409
    assert api(3, "/1/status", {"status": "resolved"}).status_code == 200
    assert len(api(4, "/history").json()) == 1
    with api.sessions.begin() as db:
        db.query(ResponderTeam).filter_by(responder_id=4).update({"is_active": 0})
    assert api(4, "/history").json() == []
    assert api(4, "/1").status_code == 403
    assert api(4, "/api/rescue/stats").json()["resolved_sos"] == 0
