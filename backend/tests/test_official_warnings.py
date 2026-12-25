import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from database import Base, get_db
from models import User, Alert, AuditLog
from routes import alerts
from services import official_warnings_service as service
from utils.security import create_access_token


def cap_xml(identifier, *, event="Flood Warning", severity="Severe", msg_type="Alert",
            expires=None, include_circle=False, polygon_url=None):
    expires = expires or (datetime.now(timezone.utc) + timedelta(hours=3)).isoformat()
    circle = "<cap:circle>26.1,91.1 5</cap:circle>" if include_circle else ""
    parameter = (
        f"<cap:parameter><cap:valueName>Polygon URL</cap:valueName>"
        f"<cap:value>{polygon_url}</cap:value></cap:parameter>"
        if polygon_url else ""
    )
    return f"""<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
<cap:identifier>{identifier}</cap:identifier>
<cap:sender>IMD-Test</cap:sender>
<cap:sent>{datetime.now(timezone.utc).isoformat()}</cap:sent>
<cap:status>Actual</cap:status>
<cap:msgType>{msg_type}</cap:msgType>
<cap:scope>Public</cap:scope>
<cap:info>
  <cap:language>en-IN</cap:language>
  <cap:category>Met</cap:category>
  <cap:event>{event}</cap:event>
  <cap:urgency>Expected</cap:urgency>
  <cap:severity>{severity}</cap:severity>
  <cap:certainty>Likely</cap:certainty>
  <cap:onset>{datetime.now(timezone.utc).isoformat()}</cap:onset>
  <cap:expires>{expires}</cap:expires>
  <cap:headline>{event} in test area</cap:headline>
  <cap:description>Official test description.</cap:description>
  <cap:instruction>Follow official guidance.</cap:instruction>
  {parameter}
  <cap:area>
    <cap:areaDesc>Test district</cap:areaDesc>
    {circle}
  </cap:area>
</cap:info>
</cap:alert>"""


@pytest.fixture
def db(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path}/official.db")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    session.add_all([
        User(id=1, name="Admin", role="admin", is_active=True, is_approved=True, email="admin@test.local"),
        User(id=2, name="Citizen", role="citizen", is_active=True, is_approved=True, email="citizen@test.local"),
    ])
    session.commit()
    yield session
    session.close()
    engine.dispose()


def patch_feed(monkeypatch, caps, ids):
    async def fake_fetch_feed(client, feed_url):
        return "\n".join(
            f'<a href="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier={i}">item</a>'
            for i in ids
        )

    async def fake_fetch_cap(client, identifier):
        return caps[identifier].encode("utf-8")

    monkeypatch.setattr(service, "fetch_feed", fake_fetch_feed)
    monkeypatch.setattr(service, "fetch_cap", fake_fetch_cap)


def test_sync_creates_dedupes_and_updates_with_audit(db, monkeypatch):
    caps = {"1": cap_xml("IN-1_1", event="Flood Warning", severity="Severe", include_circle=True)}
    patch_feed(monkeypatch, caps, ["1"])
    admin = db.get(User, 1)

    first = asyncio.run(service.sync_official_warnings(db, admin, max_items=5))
    assert first["created"] == 1 and first["fetched"] == 1 and first["errors"] == []
    row = db.query(Alert).filter(Alert.source == service.SOURCE).one()
    assert row.disaster_type == "flood" and row.severity == "high"
    assert row.lat == pytest.approx(26.1) and row.lng == pytest.approx(91.1)
    assert row.status == "active"
    assert "[SACHET:IN-1_1]" in row.description
    assert "Official test description." in row.description
    assert db.query(AuditLog).filter_by(entity_type="alert", action="official_alert_create").count() == 1

    second = asyncio.run(service.sync_official_warnings(db, admin, max_items=5))
    assert second["created"] == 0 and second["skipped_existing"] == 1

    caps["1"] = cap_xml("IN-1_1", event="Cyclone Warning", severity="Extreme", include_circle=True)
    third = asyncio.run(service.sync_official_warnings(db, admin, max_items=5))
    assert third["updated"] == 1
    db.refresh(row)
    assert row.disaster_type == "cyclone" and row.severity == "critical"
    assert db.query(AuditLog).filter_by(entity_type="alert", action="official_alert_update").count() == 1


def test_sync_expiry_cancel_and_missing_location(db, monkeypatch):
    admin = db.get(User, 1)
    past = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    caps = {"1": cap_xml("IN-1_1", expires=past, include_circle=True)}
    patch_feed(monkeypatch, caps, ["1"])
    result = asyncio.run(service.sync_official_warnings(db, admin, max_items=5))
    assert result["skipped_expired"] == 1 and result["created"] == 0
    assert db.query(Alert).count() == 0

    existing = Alert(
        disaster_type="storm", severity="moderate", location_name="Existing warning",
        lat=26.1, lng=91.1, onset_time=datetime.now(timezone.utc).replace(tzinfo=None),
        description="[SACHET:IN-2_2] old", status="active", source=service.SOURCE,
    )
    db.add(existing)
    db.commit()
    caps = {"2": cap_xml("IN-2_2", msg_type="Cancel")}
    patch_feed(monkeypatch, caps, ["2"])
    result = asyncio.run(service.sync_official_warnings(db, admin, max_items=5))
    assert result["resolved"] == 1
    db.refresh(existing)
    assert existing.status == "resolved"

    caps = {"3": cap_xml("IN-3_3")}
    patch_feed(monkeypatch, caps, ["3"])
    result = asyncio.run(service.sync_official_warnings(db, admin, max_items=5))
    assert result["skipped_no_location"] == 1 and result["created"] == 0


def test_sync_extracts_center_from_official_polygon(db, monkeypatch):
    admin = db.get(User, 1)
    polygon_url = "https://sachet.ndma.gov.in/cap_public_website/FetchPolygonXMLFile?identifier=4"
    caps = {"4": cap_xml("IN-4_4", event="Flood Advisory", polygon_url=polygon_url)}
    patch_feed(monkeypatch, caps, ["4"])

    async def fake_fetch_polygon(client, url):
        return "<alert><polygon>26.0,91.0 26.2,91.2</polygon></alert>"

    monkeypatch.setattr(service, "fetch_polygon", fake_fetch_polygon)
    result = asyncio.run(service.sync_official_warnings(db, admin, max_items=5))
    assert result["created"] == 1
    row = db.query(Alert).filter(Alert.source == service.SOURCE).one()
    assert row.lat == pytest.approx(26.1) and row.lng == pytest.approx(91.1)
    assert row.disaster_type == "flood"


def test_feed_failure_is_reported(monkeypatch, db):
    async def failing_feed(client, feed_url):
        raise service.OfficialWarningsError("The official warning feed returned HTTP 503.", 503)

    monkeypatch.setattr(service, "fetch_feed", failing_feed)
    with pytest.raises(service.OfficialWarningsError) as exc:
        asyncio.run(service.sync_official_warnings(db, db.get(User, 1), max_items=5))
    assert exc.value.status_code == 503 and "503" in exc.value.message


def test_sync_endpoint_is_admin_only(db, monkeypatch):
    caps = {"1": cap_xml("IN-1_1", include_circle=True)}
    patch_feed(monkeypatch, caps, ["1"])

    app = FastAPI()
    app.include_router(alerts.router, prefix="/api/alerts")

    def override_db():
        yield db

    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as client:
        citizen = {"Authorization": "Bearer " + create_access_token({"sub": "2", "role": "citizen"})}
        admin = {"Authorization": "Bearer " + create_access_token({"sub": "1", "role": "admin"})}
        assert client.post("/api/alerts/official/sync", headers=citizen).status_code == 403
        response = client.post("/api/alerts/official/sync", headers=admin)
        assert response.status_code == 200
        assert response.json()["created"] == 1
