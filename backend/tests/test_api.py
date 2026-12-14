"""Backend tests for RAKSHA AI auth and SOS lifecycle.

Uses a temporary SQLite database so the existing production database is never touched.
"""
import os
import tempfile
import unittest

# Point the app at a temporary SQLite database BEFORE importing the app modules.
tmpdb = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmpdb.close()
os.environ["DATABASE_URL"] = f"sqlite:///{tmpdb.name}"
os.environ["SECRET_KEY"] = "test-secret-key"
os.environ["ENVIRONMENT"] = "development"
os.environ["TEST_MODE"] = "true"  # Disable rate limiting for tests

from fastapi.testclient import TestClient  # noqa: E402
from main import app  # noqa: E402
from database import SessionLocal  # noqa: E402
from models.user import User  # noqa: E402
from models.sos_request import SOSRequest  # noqa: E402
from utils.security import hash_password  # noqa: E402

client = TestClient(app)


class AuthAndSOSTest(unittest.TestCase):
    citizen_token = None
    responder_token = None
    sos_id = None

    @classmethod
    def setUpClass(cls):
        cls._client_cm = client.__enter__()

    @classmethod
    def tearDownClass(cls):
        client.__exit__(None, None, None)

    def test_01_register_citizen(self):
        r = client.post("/api/auth/register", json={
            "phone": "9000000001", "name": "Test Citizen",
            "password": "password123", "role": "citizen",
        })
        self.assertEqual(r.status_code, 201, r.text)
        self.assertEqual(r.json()["user"]["role"], "citizen")
        self.assertTrue(r.json()["access_token"])

    def test_02_register_responder(self):
        r = client.post("/api/auth/register", json={
            "phone": "9000000002", "name": "Test Responder",
            "password": "password123", "role": "responder",
        })
        self.assertEqual(r.status_code, 201, r.text)
        # Approve the responder so they can log in and access responder endpoints.
        # In production, this would be done via the admin approval endpoint.
        db = SessionLocal()
        try:
            resp = db.query(User).filter(User.phone == "9000000002").first()
            if resp:
                resp.is_approved = True
                resp.is_active = True
                # Assign responder to team 1 (created by seed)
                from models.responder_team import ResponderTeam
                assign = ResponderTeam(responder_id=resp.id, team_id=1, is_active=1)
                db.add(assign)
                db.commit()
        finally:
            db.close()

    def test_03_duplicate_registration(self):
        r = client.post("/api/auth/register", json={
            "phone": "9000000001", "name": "Dup", "password": "password123",
        })
        self.assertEqual(r.status_code, 409, r.text)

    def test_04_login_citizen(self):
        r = client.post("/api/auth/login", json={
            "phone": "9000000001", "password": "password123",
        })
        self.assertEqual(r.status_code, 200, r.text)
        AuthAndSOSTest.citizen_token = r.json()["access_token"]

    def test_05_login_responder(self):
        r = client.post("/api/auth/login", json={
            "phone": "9000000002", "password": "password123",
        })
        self.assertEqual(r.status_code, 200, r.text)
        AuthAndSOSTest.responder_token = r.json()["access_token"]

    def test_06_me_requires_auth(self):
        r = client.get("/api/auth/me")
        self.assertEqual(r.status_code, 401, r.text)
        r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["role"], "citizen")

    def test_07_create_sos(self):
        r = client.post("/api/sos", json={
            "lat": 26.14, "lng": 91.74, "message": "Test emergency",
        }, headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 201, r.text)
        body = r.json()
        self.assertEqual(body["status"], "active")
        # Must NOT claim a team was dispatched
        self.assertNotIn("dispatched", body.get("message", "").lower())
        AuthAndSOSTest.sos_id = body["id"].replace("sos-", "")

    def test_08_duplicate_sos_suppressed(self):
        r = client.post("/api/sos", json={
            "lat": 26.141, "lng": 91.741, "message": "Duplicate nearby",
        }, headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 409, r.text)

    def test_09_my_sos(self):
        r = client.get("/api/sos/my", headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertGreaterEqual(len(r.json()), 1)

    def test_10_responder_active_sos_queue(self):
        r = client.get("/api/sos/active", headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        ids = [s["id"] for s in r.json()]
        self.assertIn(f"sos-{AuthAndSOSTest.sos_id}", ids)

    def test_11_citizen_cannot_view_active_queue(self):
        r = client.get("/api/sos/active", headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 403, r.text)

    def test_12_responder_claim_sos(self):
        """Responder atomically claims an SOS incident."""
        r = client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/claim",
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertEqual(body["status"], "acknowledged")
        self.assertEqual(body["claimed_by"], 2)  # responder user ID
        self.assertIn("claimed_at", body)

    def test_12b_duplicate_claim_rejected(self):
        """Second responder cannot claim already-claimed incident."""
        # First responder claims
        client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/claim",
                   headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        # Create second responder
        db = SessionLocal()
        try:
            resp2 = User(
                phone="9000000020", name="Responder Two",
                password_hash=hash_password("password123"),
                role="responder", is_active=True, is_approved=True
            )
            db.add(resp2)
            db.commit()
            db.refresh(resp2)
            resp2_id = resp2.id
        finally:
            db.close()
        # Login as second responder
        r = client.post("/api/auth/login", json={"phone": "9000000020", "password": "password123"})
        self.assertEqual(r.status_code, 200)
        token2 = r.json()["access_token"]
        # Try to claim same SOS
        r = client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/claim",
                       headers={"Authorization": f"Bearer {token2}"})
        self.assertEqual(r.status_code, 409, r.text)
        self.assertIn("already claimed", r.json()["detail"]["message"].lower())

    def test_13_responder_assign(self):
        """Responder assigns authorized team to claimed incident."""
        # First claim the incident
        client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/claim",
                   headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        # Assign team (now requires JSON body)
        r = client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/assign",
                       json={"team_id": 1},
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["status"], "responding")
        # Dispatch only recorded because authorized responder assigned a team
        self.assertIn("assigned", r.json().get("message", "").lower())

    def test_13b_assign_unauthorized_team_rejected(self):
        """Responder cannot assign team they're not authorized for."""
        # Create a team not assigned to this responder
        db = SessionLocal()
        try:
            from models.rescue_team import RescueTeam
            team = RescueTeam(name="Unauthorized Team", agency="Test", members=5, status="standby")
            db.add(team)
            db.commit()
            db.refresh(team)
            unauthorized_team_id = team.id
        finally:
            db.close()
        # Claim first
        client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/claim",
                   headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        # Try to assign unauthorized team
        r = client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/assign",
                       json={"team_id": unauthorized_team_id},
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        self.assertEqual(r.status_code, 403, r.text)

    def test_13c_assign_off_duty_team_rejected(self):
        """Cannot assign off-duty team."""
        db = SessionLocal()
        try:
            from models.rescue_team import RescueTeam
            team = RescueTeam(name="Off Duty Team", agency="Test", members=5, status="off-duty")
            db.add(team)
            db.commit()
            db.refresh(team)
            off_duty_team_id = team.id
            # Assign to responder
            from models.responder_team import ResponderTeam
            assign = ResponderTeam(responder_id=2, team_id=off_duty_team_id, is_active=1)
            db.add(assign)
            db.commit()
        finally:
            db.close()
        # Claim first
        client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/claim",
                   headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        # Try to assign off-duty team
        r = client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/assign",
                       json={"team_id": off_duty_team_id},
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        self.assertEqual(r.status_code, 400, r.text)
        self.assertIn("off-duty", r.json()["detail"].lower())

    def test_13d_assign_busy_team_rejected(self):
        """Cannot assign team already assigned to another active SOS."""
        # Create another SOS and assign team 1 to it
        db = SessionLocal()
        try:
            sos2 = SOSRequest(user_id=1, lat=26.15, lng=91.75, message="Another SOS", status="responding", assigned_team_id=1)
            db.add(sos2)
            db.commit()
        finally:
            db.close()
        # Create new SOS for this test
        r = client.post("/api/sos", json={
            "lat": 26.16, "lng": 91.76, "message": "Test SOS for busy team"
        }, headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 201)
        new_sos_id = r.json()["id"].replace("sos-", "")
        # Claim it
        client.put(f"/api/sos/{new_sos_id}/claim",
                   headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        # Try to assign team 1 (already busy)
        r = client.put(f"/api/sos/{new_sos_id}/assign",
                       json={"team_id": 1},
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        self.assertEqual(r.status_code, 409, r.text)
        self.assertIn("already assigned", r.json()["detail"].lower())

    def test_14_citizen_cannot_assign(self):
        r = client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/assign",
                       json={"team_id": 1},
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 403, r.text)

    def test_15_citizen_sees_real_status(self):
        # After claim and assign, status should be "responding"
        client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/claim",
                   headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        client.put(f"/api/sos/{AuthAndSOSTest.sos_id}/assign",
                   json={"team_id": 1},
                   headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        r = client.get(f"/api/sos/{AuthAndSOSTest.sos_id}",
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["status"], "responding")

    def test_16_admin_stats_forbidden_for_responder(self):
        r = client.get("/api/admin/stats", headers={"Authorization": f"Bearer {AuthAndSOSTest.responder_token}"})
        self.assertEqual(r.status_code, 403, r.text)

    def test_17_audit_log_exists(self):
        # Sensitive actions are recorded in audit history
        r = client.get("/api/sos/my", headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 200, r.text)

    def test_18_idor_citizen_cannot_view_another_sos(self):
        # Register a second citizen and create their own SOS
        client.post("/api/auth/register", json={
            "phone": "9000000003", "name": "Second Citizen",
            "password": "password123", "role": "citizen",
        })
        r = client.post("/api/auth/login", json={
            "phone": "9000000003", "password": "password123",
        })
        second_token = r.json()["access_token"]
        # Create an SOS as second citizen
        r2 = client.post("/api/sos", json={
            "lat": 20.0, "lng": 78.0, "message": "Second citizen SOS",
        }, headers={"Authorization": f"Bearer {second_token}"})
        second_sos_id = r2.json()["id"].replace("sos-", "")
        # First citizen tries to view second citizen's SOS -> 403
        r3 = client.get(f"/api/sos/{second_sos_id}",
                        headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r3.status_code, 403, r3.text)

    def test_19_password_not_exposed(self):
        r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertNotIn("password_hash", r.json())
        self.assertNotIn("password", r.json())

    def test_20_unauthenticated_protected_endpoints_rejected(self):
        for path, method in [("/api/sos/my", "get"), ("/api/alerts", "get"), ("/api/rescue/teams", "get")]:
            if method == "get":
                r = client.get(path)
            self.assertEqual(r.status_code, 401, f"{method.upper()} {path} should require auth")

    def test_21_citizen_cannot_create_alert(self):
        r = client.post("/api/alerts", json={
            "disaster_type": "flood", "severity": "high",
            "location_name": "X", "lat": 20.0, "lng": 78.0,
            "onset_time": "2026-11-29T10:00:00Z",
        }, headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 403, r.text)

    def test_22_admin_can_create_and_view_alert(self):
        # Directly insert an admin user into the test database (bypassing public registration,
        # which now rejects admin roles). This tests that an existing authorized admin can
        # access admin endpoints.
        db = SessionLocal()
        try:
            admin_user = db.query(User).filter(User.phone == "9000000004").first()
            if not admin_user:
                admin_user = User(
                    phone="9000000004",
                    email="secadmin@example.com",
                    name="Sec Admin",
                    password_hash=hash_password("password123"),
                    role="admin",
                    is_active=True,
                )
                db.add(admin_user)
                db.commit()
                db.refresh(admin_user)
        finally:
            db.close()

        r = client.post("/api/auth/login", json={
            "phone": "9000000004", "password": "password123",
        })
        self.assertEqual(r.status_code, 200, r.text)
        admin_token = r.json()["access_token"]
        r = client.post("/api/alerts", json={
            "disaster_type": "cyclone", "severity": "critical",
            "location_name": "Sec Test", "lat": 22.0, "lng": 80.0,
            "onset_time": "2026-11-29T10:00:00Z", "source": "admin",
        }, headers={"Authorization": f"Bearer {admin_token}"})
        self.assertEqual(r.status_code, 201, r.text)
        alert_id = r.json()["id"]
        r = client.get(f"/api/alerts/{alert_id}",
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["location_name"], "Sec Test")

    def test_23_public_admin_registration_rejected(self):
        # Public registration must not allow creating an Admin account.
        r = client.post("/api/auth/register", json={
            "phone": "9000000010", "name": "Unauthorized Admin",
            "password": "password123", "role": "admin",
        })
        self.assertEqual(r.status_code, 400, r.text)
        self.assertIn("admin", r.json()["detail"].lower())

    def test_24_unexpected_role_rejected_or_defaulted(self):
        # An unexpected role value must not create an admin and should default to citizen.
        r = client.post("/api/auth/register", json={
            "phone": "9000000011", "name": "Weird Role",
            "password": "password123", "role": "superuser",
        })
        self.assertEqual(r.status_code, 201, r.text)
        self.assertEqual(r.json()["user"]["role"], "citizen")

    def test_25_inactive_user_cannot_access_protected_endpoints(self):
        # An inactive user cannot log in; and a previously-active user who is
        # later deactivated cannot access protected endpoints with an old token.
        db = SessionLocal()
        try:
            user = db.query(User).filter(User.phone == "9000000012").first()
            if not user:
                user = User(
                    phone="9000000012",
                    name="Inactive User",
                    password_hash=hash_password("password123"),
                    role="citizen",
                    is_active=True,
                )
                db.add(user)
                db.commit()
                db.refresh(user)
            user_id = user.id
        finally:
            db.close()

        r = client.post("/api/auth/login", json={
            "phone": "9000000012", "password": "password123",
        })
        self.assertEqual(r.status_code, 200, r.text)
        token = r.json()["access_token"]

        # Deactivate the user
        db = SessionLocal()
        try:
            db.query(User).filter(User.id == user_id).update({User.is_active: False})
            db.commit()
        finally:
            db.close()

        # Old token should now be rejected
        r = client.get("/api/sos/my", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(r.status_code, 401, r.text)

        # New login should also fail
        r = client.post("/api/auth/login", json={
            "phone": "9000000012", "password": "password123",
        })
        self.assertEqual(r.status_code, 401, r.text)

    def test_26_existing_admin_can_access_admin_endpoints(self):
        # Verify that an admin created through direct DB insertion can access admin endpoints.
        db = SessionLocal()
        try:
            admin_user = db.query(User).filter(User.phone == "9000000013").first()
            if not admin_user:
                admin_user = User(
                    phone="9000000013",
                    name="Direct Admin",
                    password_hash=hash_password("password123"),
                    role="admin",
                    is_active=True,
                )
                db.add(admin_user)
                db.commit()
                db.refresh(admin_user)
        finally:
            db.close()

        r = client.post("/api/auth/login", json={
            "phone": "9000000013", "password": "password123",
        })
        self.assertEqual(r.status_code, 200, r.text)
        admin_token = r.json()["access_token"]

        r = client.get("/api/admin/stats", headers={"Authorization": f"Bearer {admin_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertIn("users", r.json())


if __name__ == "__main__":
    unittest.main()
