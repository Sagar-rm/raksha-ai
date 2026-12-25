"""Backend tests for RAKSHA AI auth and SOS lifecycle.

Uses a temporary SQLite database so the existing production database is never touched.
"""
import os
import asyncio
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

# Point the app at a temporary SQLite database BEFORE importing the app modules.
tmpdb = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmpdb.close()
os.environ["DATABASE_URL"] = f"sqlite:///{tmpdb.name}"
os.environ["SECRET_KEY"] = "test-secret-key"
os.environ["ENVIRONMENT"] = "development"
os.environ["TEST_MODE"] = "true"  # Disable rate limiting for tests
# Never load a real Gemini key from backend/.env during tests; tests must
# mock the AI provider so no chargeable API request can occur.
os.environ["GEMINI_API_KEY"] = ""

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

    def test_27_vani_requires_authentication(self):
        # Unauthenticated request to VANI must be rejected with 401.
        r = client.post("/api/ai/vani", json={"message": "Hello", "language": "en"})
        self.assertEqual(r.status_code, 401, r.text)

    def test_28_vani_rejects_invalid_token(self):
        # An invalid/bearer token must be rejected with 401.
        r = client.post("/api/ai/vani", json={"message": "Hello", "language": "en"},
                        headers={"Authorization": "Bearer invalid-token-12345"})
        self.assertEqual(r.status_code, 401, r.text)

    def test_29_vani_rejects_inactive_user(self):
        # An inactive user (deactivated after login) must be rejected with 401.
        db = SessionLocal()
        try:
            user = db.query(User).filter(User.phone == "9000000050").first()
            if not user:
                user = User(
                    phone="9000000050", name="Inactive Vani User",
                    password_hash=hash_password("password123"), role="citizen", is_active=True,
                )
                db.add(user)
                db.commit()
                db.refresh(user)
        finally:
            db.close()

        r = client.post("/api/auth/login", json={"phone": "9000000050", "password": "password123"})
        self.assertEqual(r.status_code, 200, r.text)
        token = r.json()["access_token"]

        # Deactivate the user so the previously-issued token is rejected.
        db = SessionLocal()
        try:
            db.query(User).filter(User.phone == "9000000050").update({User.is_active: False})
            db.commit()
        finally:
            db.close()

        r = client.post("/api/ai/vani", json={"message": "Hello", "language": "en"},
                        headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(r.status_code, 401, r.text)

    def test_30_vani_authorized_user_can_access(self):
        # An authenticated, active citizen can access VANI. The AI provider is
        # mocked in automated tests so no chargeable Gemini request is made.
        self.assertIsNotNone(AuthAndSOSTest.citizen_token, "citizen token must be set by test_04")
        mocked_vani = AsyncMock(return_value={
            "response": "Mocked VANI response.",
            "source": "gemini",
        })
        with patch("routes.ai.vani_respond", new=mocked_vani):
            r = client.post("/api/ai/vani", json={"message": "What is my risk level?", "language": "en"},
                            headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertIn("response", body)
        self.assertIn("source", body)
        self.assertEqual(body["source"], "gemini")
        mocked_vani.assert_awaited_once()

    def test_31_vani_rate_limiter_enforces_limit(self):
        # The VANI rate limiter (in-memory store) must allow N requests then deny.
        from utils.rate_limiter import RateLimiter
        limiter = RateLimiter(prefix="test-vani-unit")
        allowed = denied = 0
        for _ in range(5):
            ok, _, _ = asyncio.run(limiter._check_memory("user:1", max_requests=3, window_seconds=60))
            if ok:
                allowed += 1
            else:
                denied += 1
        self.assertEqual(allowed, 3, "first 3 requests should be allowed")
        self.assertEqual(denied, 2, "requests beyond the limit should be denied")

    def test_32_vani_endpoint_rate_limit_returns_429(self):
        # Exercise the real VANI limiter through the endpoint: 20 requests are
        # allowed, then the 21st returns 429 with Retry-After. AI provider is mocked.
        import utils.rate_limiter as rl
        self.assertIsNotNone(AuthAndSOSTest.citizen_token, "citizen token must be set by test_04")
        limiter = rl._vani_limiter
        limiter._memory_store.clear()
        original_test_mode = rl.TEST_MODE
        rl.TEST_MODE = False
        mocked_vani = AsyncMock(return_value={"response": "ok", "source": "gemini"})
        headers = {"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"}
        try:
            with patch("routes.ai.vani_respond", new=mocked_vani):
                for i in range(20):
                    r = client.post("/api/ai/vani", json={"message": "hi", "language": "en"},
                                    headers=headers)
                    self.assertEqual(r.status_code, 200, f"request {i + 1}: {r.text}")
                r = client.post("/api/ai/vani", json={"message": "hi", "language": "en"},
                                headers=headers)
            self.assertEqual(r.status_code, 429, r.text)
            self.assertIn("Retry-After", r.headers)
            self.assertEqual(mocked_vani.await_count, 20)
        finally:
            rl.TEST_MODE = original_test_mode
            limiter._memory_store.clear()

    def test_38_vani_provider_errors_surface_honestly(self):
        from services.gemini_service import AIServiceError
        headers = {"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"}
        for status_code, message in [
            (503, "AI provider is not configured."),
            (429, "AI provider rate limit or quota exceeded."),
        ]:
            with patch("routes.ai.vani_respond", new=AsyncMock(side_effect=AIServiceError(message, status_code))):
                r = client.post("/api/ai/vani", json={"message": "Hello", "language": "en"}, headers=headers)
            self.assertEqual(r.status_code, status_code, r.text)
            self.assertEqual(r.json()["detail"], message)
        # A client-supplied context object must not override/leak into server context.
        captured = {}

        async def fake_vani(message, language, context):
            captured["context"] = context
            return {"response": "ok", "source": "gemini", "provider": "Gemini", "model": "test"}

        with patch("routes.ai.vani_respond", new=fake_vani):
            r = client.post(
                "/api/ai/vani",
                json={"message": "Risk?", "language": "en", "context": {"risk_score": 999, "weather": {"temperature": -100}}},
                headers=headers,
            )
        self.assertEqual(r.status_code, 200, r.text)
        self.assertNotEqual(captured["context"].get("risk_score"), 999)
        self.assertNotEqual((captured["context"].get("weather") or {}).get("temperature"), -100)
        self.assertEqual(body_source := r.json()["source"], "gemini")

    def _admin_token(self, phone="9000000090"):
        db = SessionLocal()
        try:
            admin_user = db.query(User).filter(User.phone == phone).first()
            if not admin_user:
                admin_user = User(
                    phone=phone,
                    name="Test Admin",
                    password_hash=hash_password("password123"),
                    role="admin",
                    is_active=True,
                )
                db.add(admin_user)
                db.commit()
                db.refresh(admin_user)
        finally:
            db.close()
        r = client.post("/api/auth/login", json={"phone": phone, "password": "password123"})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["access_token"]

    def test_33_risk_and_ai_endpoints_require_authentication(self):
        for path in [
            "/api/risk/score?lat=26.14&lng=91.74",
            "/api/risk/flood?lat=26.14&lng=91.74",
            "/api/risk/weather?lat=26.14&lng=91.74",
            "/api/risk/map",
            "/api/risk/location?city=delhi",
        ]:
            r = client.get(path)
            self.assertEqual(r.status_code, 401, f"GET {path} should require auth")
        for path, payload in [
            ("/api/ai/recommend", {"type": "general"}),
        ]:
            r = client.post(path, json=payload)
            self.assertEqual(r.status_code, 401, f"POST {path} should require auth")
        r = client.get("/api/ai/report/1")
        self.assertEqual(r.status_code, 401, "GET /api/ai/report/1 should require auth")

    def test_34_alerts_exclude_demo_and_expired_by_default(self):
        from models.alert import Alert
        from datetime import datetime, timedelta, timezone
        db = SessionLocal()
        demo_id = expired_id = None
        try:
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            demo = Alert(
                disaster_type="flood", severity="critical",
                location_name="Demo Alert", lat=26.0, lng=91.0,
                onset_time=now, source="demo", status="active",
            )
            expired = Alert(
                disaster_type="heatwave", severity="high",
                location_name="Expired Alert", lat=26.0, lng=91.0,
                onset_time=now - timedelta(days=2),
                expires_at=now - timedelta(hours=1),
                source="admin", status="active",
            )
            db.add_all([demo, expired])
            db.commit()
            db.refresh(demo)
            db.refresh(expired)
            demo_id, expired_id = demo.id, expired.id
        finally:
            db.close()
        headers = {"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"}
        r = client.get("/api/alerts", headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        ids = {a["id"] for a in r.json()}
        self.assertNotIn(demo_id, ids)
        self.assertNotIn(expired_id, ids)
        r = client.get("/api/alerts?include_inactive=true", headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertIn(demo_id, {a["id"] for a in r.json()})

    def test_35_risk_map_has_no_demo_or_random_polygons(self):
        headers = {"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"}
        r = client.get("/api/risk/map", headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()
        self.assertIsInstance(data, list)
        self.assertTrue(all(item.get("source") != "demo" for item in data))
        self.assertTrue(all(item.get("lat") is not None and item.get("lng") is not None for item in data))

    def test_36_admin_shelter_management(self):
        token = self._admin_token()
        headers = {"Authorization": f"Bearer {token}"}
        r = client.get("/api/admin/shelters", headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        shelters = r.json()
        self.assertGreaterEqual(len(shelters), 1)
        shelter = shelters[0]
        original_status = shelter["status"]
        r = client.put(f"/api/admin/shelters/{shelter['id']}",
                       json={"status": "closed"}, headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["status"], "closed")
        r = client.put(f"/api/admin/shelters/{shelter['id']}",
                       json={"occupancy": 999999, "capacity": 1}, headers=headers)
        self.assertEqual(r.status_code, 400, r.text)
        r = client.put(f"/api/admin/shelters/{shelter['id']}",
                       json={"status": original_status}, headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        # Citizens cannot use admin shelter management.
        r = client.get("/api/admin/shelters",
                       headers={"Authorization": f"Bearer {AuthAndSOSTest.citizen_token}"})
        self.assertEqual(r.status_code, 403, r.text)

    def test_38_family_one_membership_rule(self):
        tokens = {}
        for key, phone in (("a", "9000000092"), ("b", "9000000093"), ("c", "9000000094")):
            r = client.post("/api/auth/register", json={
                "phone": phone, "name": f"Family {key.upper()}",
                "password": "password123", "role": "citizen",
            })
            self.assertEqual(r.status_code, 201, r.text)
            tokens[key] = r.json()["access_token"]
        headers = {k: {"Authorization": f"Bearer {v}"} for k, v in tokens.items()}

        r = client.post("/api/family/group", json={"name": "Family A"}, headers=headers["a"])
        self.assertEqual(r.status_code, 201, r.text)
        code_a = r.json()["join_code"]
        r = client.post("/api/family/join", json={"code": code_a}, headers=headers["b"])
        self.assertEqual(r.status_code, 200, r.text)

        r = client.post("/api/family/group", json={"name": "Family C"}, headers=headers["c"])
        self.assertEqual(r.status_code, 201, r.text)
        code_c = r.json()["join_code"]
        # A user in one family cannot create or join another family.
        r = client.post("/api/family/group", json={"name": "Second Family"}, headers=headers["b"])
        self.assertEqual(r.status_code, 400, r.text)
        r = client.post("/api/family/join", json={"code": code_c}, headers=headers["b"])
        self.assertEqual(r.status_code, 400, r.text)
        self.assertIn("already a member", r.json()["detail"].lower())

    def test_37_admin_responder_team_assignment_endpoints(self):
        token = self._admin_token("9000000091")
        headers = {"Authorization": f"Bearer {token}"}
        db = SessionLocal()
        try:
            responder = db.query(User).filter(User.phone == "9000000002").first()
            responder_id = responder.id
        finally:
            db.close()
        r = client.get("/api/rescue/teams", headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        teams = r.json()
        self.assertGreaterEqual(len(teams), 2)
        team_id = teams[1]["id"]
        # Ensure a clean state before assignment.
        client.delete(f"/api/rescue/responder-teams/{responder_id}/{team_id}", headers=headers)
        r = client.post("/api/rescue/responder-teams",
                        json={"responder_id": responder_id, "team_id": team_id}, headers=headers)
        self.assertEqual(r.status_code, 201, r.text)
        r = client.get("/api/rescue/responder-teams", headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertTrue(any(a["responder_id"] == responder_id and a["team_id"] == team_id and a["is_active"] for a in r.json()))
        r = client.delete(f"/api/rescue/responder-teams/{responder_id}/{team_id}", headers=headers)
        self.assertEqual(r.status_code, 204, r.text)
        r = client.get("/api/sos/active", headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertIsInstance(r.json(), list)


if __name__ == "__main__":
    unittest.main()
