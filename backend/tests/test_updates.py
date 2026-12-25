from test_sos_lifecycle import api
from fastapi.security import HTTPAuthorizationCredentials
from routes.updates import snapshot
from utils.security import create_access_token


def test_reject_is_persistent_and_activation_cannot_bypass_review(api):
    path = "/api/admin/users"
    assert [u["id"] for u in api(6, path + "/pending").json()] == [5]
    assert api(6, path + "/5/reject", {}).json()["is_rejected"]
    assert not api(6, path + "/pending").json()
    assert api(6, path + "/5/active?is_active=true", {}).status_code == 409
    assert api(6, path + "/5/approve", {}).status_code == 409
    assert api(6, "/api/rescue/responder-teams", {"responder_id": 5, "team_id": 1}, "POST").status_code == 409


def test_scoped_invalidation_and_role_revocation(api):
    def read(uid, role):
        token = create_access_token({"sub": str(uid), "role": role})
        return snapshot(api.engine, HTTPAuthorizationCredentials(scheme="Bearer", credentials=token))
    before = read(1, "citizen")
    assert "rescue_team" not in before and "user" not in before
    assert read(3, "responder")["rescue_team"]
    assert api(6, "/api/admin/users/3/role", {"role":"citizen"}).status_code == 200
    assert read(3, "responder") is None
    assert api(3, "/api/rescue/teams").status_code == 403
    assert before == read(1, "citizen")
    assert api(6, "/api/admin/users/1/active?is_active=false", {}).status_code == 200
    assert read(1, "citizen") is None
