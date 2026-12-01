"""End-to-end demo workflow against a running API (brief §9 steps 2–9).

Run: .venv\\Scripts\\python -m pytest tests -q   (server must be running on :8000)
Resets the demo data first.
"""

import http.cookiejar
import json
import os
import time
import urllib.error
import urllib.request
import uuid
from datetime import UTC, datetime, timedelta

import pytest

BASE = "http://127.0.0.1:8000"  # not "localhost": on Windows that tries IPv6 first and stalls ~2 s
DEMO_PASSWORD = "CrestOps-Demo-2026"
OP, SUP, TECH = "operator@crestops.demo", "supervisor@crestops.demo", "technician@crestops.demo"
ANON = ""

_openers: dict[str, urllib.request.OpenerDirector] = {}


def opener(email: str, password: str = DEMO_PASSWORD) -> urllib.request.OpenerDirector:
    """One cookie jar per account; signs in on first use."""
    if email not in _openers:
        o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        if email:
            req = urllib.request.Request(BASE + "/auth/login", method="POST", headers={"Content-Type": "application/json"},
                                         data=json.dumps({"email": email, "password": password}).encode())
            o.open(req, timeout=15).read()
        _openers[email] = o
    return _openers[email]


def call(method: str, path: str, body=None, user: str = OP, expect: int | None = None, via=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with (via or opener(user)).open(req, timeout=15) as r:
            status, payload = r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        status, payload = e.code, json.loads(e.read() or b"null")
    if expect is not None:
        assert status == expect, f"{method} {path} → {status} {payload}"
    return payload


def wait_for(predicate, timeout=90, every=1.0):
    end = time.time() + timeout
    while time.time() < end:
        v = predicate()
        if v:
            return v
        time.sleep(every)
    raise AssertionError("condition not met in time")


def test_full_demo_workflow():
    call("POST", "/sim/reset", user=SUP, expect=200)
    assert call("GET", "/models")[0]["schema"] == "IFC4"

    # 2. element → persistent asset
    els = call("GET", "/elements")
    inv = next(e for e in els if e["asset_id"] == "SOL-INV-001")
    assert inv["global_id"] == "3vB2YO$MX4xv5uCqZZG05x"
    assert any(e["asset_id"] is None for e in els), "spatial/representational elements stay unmapped"

    # 3–4. telemetry → threshold breach → alert (via the public ingestion endpoint)
    call("PATCH", "/sim", {"paused": True}, expect=200)
    call("POST", "/telemetry", [{"channel_id": "SOL-INV-001.temperature", "value": 71.4, "unit": "°C"}], expect=201)
    call("POST", "/telemetry", [{"channel_id": "SOL-INV-001.temperature", "value": 9.0, "unit": "kW"}], expect=422)
    alert = next(a for a in call("GET", "/alerts") if a["asset_id"] == "SOL-INV-001" and a["status"] == "open")
    assert alert["severity"] == "critical" and alert["trigger_value"] == 71.4
    state = next(s for s in call("GET", "/asset-states") if s["asset_id"] == "SOL-INV-001")
    assert state["condition"] == "alarm"

    call("POST", f"/alerts/{alert['alert_id']}/acknowledge", {"comment": "Dispatching technician"}, expect=200)
    call("POST", f"/alerts/{alert['alert_id']}/acknowledge", {"comment": "again"}, expect=409)

    # 5. human report — idempotent on client_report_id
    cid = f"test-{uuid.uuid4().hex[:8]}"
    report_in = {
        "client_report_id": cid, "asset_id": "SOL-INV-001", "type": "fault", "severity": "high",
        "title": "Unusual fan noise and hot exhaust", "description": "Loud bearing noise from cooling fan 2.",
        "observed_at": datetime.now(UTC).isoformat(), "attachments": [],
    }
    rep = call("POST", "/reports", report_in, expect=200)
    assert call("POST", "/reports", report_in, expect=200)["report_id"] == rep["report_id"]
    assert rep["status"] == "submitted" and rep["correlation_id"] == alert["correlation_id"]

    # 6. review — supervisor only, original preserved
    call("POST", f"/reports/{rep['report_id']}/reviews", {"decision": "verified", "comment": "ok"}, user=OP, expect=403)
    reviewed = call("POST", f"/reports/{rep['report_id']}/reviews", {"decision": "verified", "comment": "Confirmed on site"}, user=SUP, expect=200)
    assert reviewed["status"] == "verified" and reviewed["description"] == report_in["description"] and len(reviewed["reviews"]) == 1

    # 7. work order
    wo = call("POST", "/work-orders", {
        "asset_id": "SOL-INV-001", "title": "Replace cooling fan 2", "scope": "Replace fan, clean filter.",
        "priority": "high", "assignee": "Kemi Adeyemi", "due_date": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
        "source_report_id": rep["report_id"], "source_alert_id": alert["alert_id"],
    }, user=SUP, expect=201)
    assert wo["status"] == "assigned"
    call("PATCH", f"/work-orders/{wo['work_order_id']}", {"status": "closed"}, user=SUP, expect=409)
    call("PATCH", f"/work-orders/{wo['work_order_id']}", {"status": "in_progress"}, user=OP, expect=403)
    call("PATCH", f"/work-orders/{wo['work_order_id']}", {"status": "in_progress"}, user=TECH, expect=200)

    # 8. completion resolves linked records
    done = call("POST", f"/work-orders/{wo['work_order_id']}/complete", {
        "action_taken": "Replaced cooling fan 2; cleaned intake filter.", "parts_used": "Fan FN-120 x1",
        "labour_hours": 1.5, "result": "resolved", "attachments": [],
    }, user=TECH, expect=200)
    assert done["status"] == "completed" and done["completion"]["completed_by"] == "Kemi Adeyemi"
    assert next(a for a in call("GET", "/alerts") if a["alert_id"] == alert["alert_id"])["status"] == "resolved"
    assert next(r for r in call("GET", "/reports") if r["report_id"] == rep["report_id"])["status"] == "resolved"
    call("PATCH", f"/work-orders/{wo['work_order_id']}", {"status": "closed"}, user=TECH, expect=403)
    call("PATCH", f"/work-orders/{wo['work_order_id']}", {"status": "closed"}, user=SUP, expect=200)

    # 9. full timeline, in order, with machine + human sources
    types = [e["event_type"] for e in reversed(call("GET", "/events?asset_id=SOL-INV-001"))]
    expected = ["threshold_crossed", "alert_raised", "alert_acknowledged", "report_submitted", "report_reviewed",
                "work_order_created", "work_order_updated", "work_order_completed", "alert_resolved", "work_order_closed"]
    it = iter(types)
    assert all(t in it for t in expected), types
    call("PATCH", "/sim", {"paused": False}, expect=200)


def test_ifc_upload_process_publish(tmp_path):
    import subprocess
    import sys
    from pathlib import Path

    call("POST", "/sim/reset", user=SUP, expect=200)
    ifc = tmp_path / "plant.ifc"
    subprocess.run([sys.executable, str(Path(__file__).with_name("make_test_ifc.py")), str(ifc)], check=True, capture_output=True)

    boundary = uuid.uuid4().hex
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"plant.ifc\"\r\n"
        "Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + ifc.read_bytes() + f"\r\n--{boundary}--\r\n".encode()

    def upload(user: str):
        req = urllib.request.Request(BASE + "/models", data=body, method="POST", headers={
            "Content-Type": f"multipart/form-data; boundary={boundary}"})
        try:
            with opener(user).open(req, timeout=30) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, None

    assert upload(OP)[0] == 403
    status, rev = upload(SUP)
    assert status == 201 and rev["status"] == "processing" and rev["file_hash"].startswith("sha256:")
    rev = wait_for(lambda: next((m for m in call("GET", "/models") if m["revision_id"] == rev["revision_id"] and m["status"] != "processing"), None), timeout=60)
    assert rev["status"] == "ready" and rev["schema"] == "IFC4" and rev["has_geometry"]

    els = call("GET", f"/elements?revision_id={rev['revision_id']}")
    mapped = {e["asset_id"] for e in els if e["asset_id"]}
    assert mapped == {"SOL-INV-001", "SOL-INV-002", "TX-001", "BESS-001"}
    assert any(e["ifc_class"] == "IfcPump" and e["category"] == "component" and e["asset_id"] is None for e in els)

    call("POST", f"/models/{rev['revision_id']}/publish", user=OP, expect=403)
    call("POST", f"/models/{rev['revision_id']}/publish", user=SUP, expect=200)
    assert {e["global_id"] for e in call("GET", "/elements")} == {e["global_id"] for e in els}
    with opener(SUP).open(BASE + f"/models/{rev['revision_id']}/geometry", timeout=15) as r:
        assert r.read(4) == b"glTF"

    call("POST", "/models/rev-r0/publish", user=SUP, expect=200)  # back to the placeholder for the demo
    assert len(call("GET", "/elements")) == 13


def test_auth_team_and_assignment_rules():
    call("POST", "/sim/reset", user=SUP, expect=200)

    # signed out → 401 everywhere except /health and /auth
    anon = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    call("GET", "/assets", via=anon, expect=401)
    call("POST", "/auth/login", {"email": OP, "password": "wrong"}, via=anon, expect=401)
    me = call("GET", "/auth/me", user=OP, expect=200)
    assert me["role"] == "operator" and "password_hash" not in me

    # only the proprietor sees the staff list or manages accounts
    email = "qa-technician@crestops.demo"  # one reusable QA account (accounts survive demo resets)
    for who in (SUP, OP, TECH):
        call("GET", "/team", user=who, expect=403)
        call("POST", "/team", {"name": "QA Technician", "email": email, "role": "technician"}, user=who, expect=403)
    # everyone else gets only the assignment directory: technicians + supervisors, no account data
    directory = call("GET", "/users", user=OP, expect=200)
    assert directory and {u["role"] for u in directory} <= {"technician", "supervisor"}
    assert all(u.get("email") is None for u in directory)

    owner_password = os.environ.get("CRESTOPS_OWNER_PASSWORD")
    if not owner_password:
        pytest.skip("set CRESTOPS_OWNER_PASSWORD to run the account-management part")
    owner = opener("muiz@spatialcrestco.com", owner_password)
    existing = next((u for u in call("GET", "/team", via=owner) if u["email"] == email), None)
    if existing:
        call("PATCH", f"/team/{existing['user_id']}", {"active": True}, via=owner, expect=200)
        created = call("POST", f"/team/{existing['user_id']}/reset-password", via=owner, expect=200)
    else:
        created = call("POST", "/team", {"name": "QA Technician", "email": email, "role": "technician"}, via=owner, expect=201)
    temp = created["temporary_password"]
    assert created["user"]["must_change_password"] is True
    _openers.pop(email, None)

    # temporary password → forced change → access
    new_user = opener(email, temp)
    call("GET", "/assets", via=new_user, expect=403)
    call("POST", "/auth/change-password", {"current_password": temp, "new_password": email}, via=new_user, expect=422)
    call("POST", "/auth/change-password", {"current_password": temp, "new_password": "Turbine-Blade-42"}, via=new_user, expect=200)
    call("GET", "/assets", via=new_user, expect=200)

    # operators can dispatch work to technicians or supervisors, not to operators
    due = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    wo_in = {"asset_id": "TX-001", "title": "Check breather", "scope": "Inspect silica gel breather.", "priority": "low", "due_date": due}
    call("POST", "/work-orders", {**wo_in, "assignee": "Crest Specialist"}, user=OP, expect=422)
    wo = call("POST", "/work-orders", {**wo_in, "assignee": created["user"]["name"]}, user=OP, expect=201)
    assert wo["status"] == "assigned"

    # technicians act only on their own work orders
    call("PATCH", f"/work-orders/{wo['work_order_id']}", {"status": "in_progress"}, user=TECH, expect=403)
    call("PATCH", f"/work-orders/{wo['work_order_id']}", {"status": "in_progress"}, via=new_user, expect=200)

    # deactivation revokes sessions and blocks sign-in
    call("PATCH", f"/team/{created['user']['user_id']}", {"active": False}, via=owner, expect=200)
    call("GET", "/assets", via=new_user, expect=401)
    call("POST", "/auth/login", {"email": email, "password": "Turbine-Blade-42"}, via=anon, expect=401)


def test_simulator_fault_scenario():
    call("POST", "/sim/reset", user=SUP, expect=200)
    call("PATCH", "/sim", {"overheat": True, "paused": False}, expect=200)
    alert = wait_for(lambda: next((a for a in call("GET", "/alerts") if a["asset_id"] == "SOL-INV-001" and a["severity"] == "critical"), None), timeout=120)
    assert alert["trigger_value"] >= 70
    call("PATCH", "/sim", {"overheat": False}, expect=200)
