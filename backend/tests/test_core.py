import pytest
from concurrent.futures import ThreadPoolExecutor

VOTER = {"full_name": "John Doe", "admission_number": "TU/001/2026", "national_id": None}


def auth(c, u):
    return {"Authorization": f"Bearer {c.tokens[u]}"}


def reg_body(c, **kw):
    b = {"full_name": "John Doe", "institution_id": c.inst_id,
         "admission_number": "TU/001/2026", "sub_county_id": c.sub_id}
    b.update(kw)
    return b


def test_logins(client):
    assert client.post("/api/auth/login", json={"username": "admin_user", "password": "Passw0rd!123"}).status_code == 200
    assert client.post("/api/auth/login", json={"username": "admin_user", "password": "wrong"}).status_code == 401


def test_role_permissions(client):
    assert client.post("/api/admin/users", json={}, headers=auth(client, "clerk_user")).status_code in (401, 403, 422)
    assert client.get("/api/admin/stats", headers=auth(client, "clerk_user")).status_code == 403
    assert client.get("/api/admin/stats", headers=auth(client, "admin_user")).status_code == 200


def test_register_and_duplicate(client):
    r = client.post("/api/clerk/voters/register", json=reg_body(client), headers=auth(client, "clerk_user"))
    assert r.status_code == 201 and "message" in r.json()
    dup = client.post("/api/clerk/voters/register", json=reg_body(client, full_name="Jane Doe"),
                      headers=auth(client, "clerk2_user"))
    assert dup.status_code == 409
    assert "ALREADY REGISTERED" in dup.json()["message"]


def test_same_admission_different_institution_ok(client):
    r = client.post("/api/clerk/voters/register",
                    json=reg_body(client, institution_id=client.inst2_id, admission_number="TU/001/2026"),
                    headers=auth(client, "clerk_user"))
    assert r.status_code == 201  # different institution may reuse the admission number


def test_conflicting_identity_reference_flagged(client):
    r1 = client.post("/api/clerk/voters/register", json=reg_body(client, admission_number="ID/001", national_id="12345678"),
                     headers=auth(client, "clerk_user"))
    r2 = client.post("/api/clerk/voters/register", json=reg_body(client, admission_number="ID/002", national_id="12345678",
                                                                 full_name="Another Person"),
                     headers=auth(client, "clerk_user"))
    assert r2.status_code == 201
    assert r2.json()["verification_status"] == "PENDING REVIEW"


def test_approval_and_ballot_issuance(client):
    r = client.post("/api/clerk/voters/register", json=reg_body(client, admission_number="APP/001"),
                    headers=auth(client, "clerk_user"))
    vid = r.json()["id"]
    # Not approved yet -> cannot issue
    deny = client.post("/api/clerk/ballots/issue", json={"voter_id": vid}, headers=auth(client, "clerk_user"))
    assert deny.status_code == 403
    # Supervisor approves
    ok = client.post(f"/api/supervisor/review/{vid}", json={"decision": "APPROVED"},
                     headers=auth(client, "super_user"))
    assert ok.status_code == 200
    # Clerk issues
    issued = client.post("/api/clerk/ballots/issue", json={"voter_id": vid}, headers=auth(client, "clerk_user"))
    assert issued.status_code == 200 and "BALLOT ISSUED SUCCESSFULLY" in issued.json()["message"]
    # Second issuance blocked
    again = client.post("/api/clerk/ballots/issue", json={"voter_id": vid}, headers=auth(client, "clerk2_user"))
    assert again.status_code == 409
    assert "BALLOT ALREADY ISSUED" in again.json()["detail"]["message"]


def test_simultaneous_issuance_only_one_wins(client):
    r = client.post("/api/clerk/voters/register", json=reg_body(client, admission_number="SIM/001"),
                    headers=auth(client, "clerk_user"))
    vid = r.json()["id"]
    client.post(f"/api/supervisor/review/{vid}", json={"decision": "APPROVED"}, headers=auth(client, "super_user"))

    def issue(token):
        return TestClient_issue(client, token, vid)

    from fastapi.testclient import TestClient
    from app.main import app

    def attempt(t):
        with TestClient(app) as tc:
            return tc.post("/api/clerk/ballots/issue", json={"voter_id": vid},
                           headers={"Authorization": f"Bearer {t}"}).status_code

    with ThreadPoolExecutor(max_workers=2) as ex:
        results = list(ex.map(attempt, [client.tokens["clerk_user"], client.tokens["clerk2_user"]]))
    assert sorted(results) == [200, 409]  # exactly one succeeds


def TestClient_issue(client, token, vid):
    from fastapi.testclient import TestClient
    from app.main import app
    tc = TestClient(app)
    return tc.post("/api/clerk/ballots/issue", json={"voter_id": vid},
                   headers={"Authorization": f"Bearer {token}"})


def test_audit_log_created(client):
    logs = client.get("/api/admin/audit-logs", headers=auth(client, "admin_user")).json()
    actions = {l["action"] for l in logs}
    assert "VOTER_REGISTERED" in actions
    assert "BALLOT_ISSUED" in actions


def test_reports_generate(client):
    for fmt in ("pdf", "excel"):
        r = client.get(f"/api/reports/voter_register?format={fmt}", headers=auth(client, "super_user"))
        assert r.status_code == 200 and len(r.content) > 500
    r = client.get("/api/reports/summary", headers=auth(client, "clerk_user"))
    assert r.status_code == 403  # clerks cannot access reports


def test_unauthorised_access_blocked(client):
    assert client.get("/api/clerk/voters/search?q=jo").status_code == 401
    assert client.get("/api/supervisor/review-queue", headers=auth(client, "clerk_user")).status_code == 403


def test_shared_central_register(client):
    # Clerk A registers; Clerk B can find the record immediately (same DB)
    client.post("/api/clerk/voters/register", json=reg_body(client, admission_number="SHR/001"),
                headers=auth(client, "clerk_user"))
    found = client.get("/api/clerk/voters/search?q=SHR/001", headers=auth(client, "clerk2_user"))
    assert found.status_code == 200 and len(found.json()) == 1