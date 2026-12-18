"""Roles, individual student context and context-based content CRUD (the Phase 2 correction)."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app import context, progress
from app.main import app
from tools.init_db import DEMO_USERS, add_user

ADMIN_PIN, TEACHER_PIN = "2468", "1357"


@pytest.fixture
def db(tmp_path):
    url = f"sqlite:///{tmp_path / 'test.db'}"
    progress.configure(url)
    with Session(progress.engine()) as s:
        for u in DEMO_USERS:
            add_user(s, *u)
        s.commit()
    context.TOKENS.clear()
    yield url
    progress.configure(f"sqlite:///{tmp_path / 'other.db'}")


@pytest.fixture
def client(db):
    return TestClient(app)


def login(client, user_id, pin):
    r = client.post("/api/auth/login", json={"userId": user_id, "pin": pin})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture
def teacher(client):
    return login(client, "MM-TCH1", TEACHER_PIN)


@pytest.fixture
def admin(client):
    return login(client, "MM-ADM1", ADMIN_PIN)


QUESTION = {"subject": "shapes", "level": "easy", "prompt": "Which shape has 3 sides?", "choices": ["Triangle", "Square", "Circle"], "answer": "Triangle"}


def test_wrong_pin_and_missing_token_are_refused(client):
    assert client.post("/api/auth/login", json={"userId": "MM-TCH1", "pin": "0000"}).status_code == 401
    assert client.post("/api/auth/login", json={"userId": "MM-STDA", "pin": "1357"}).status_code == 401  # students cannot sign in
    assert client.get("/api/content").status_code == 401
    assert client.post("/api/content", json=QUESTION).status_code == 401


def test_teacher_cannot_use_admin_endpoints(client, teacher):
    assert client.post("/api/users", json={"name": "X", "role": "student", "consent": True}, headers=teacher).status_code == 403
    assert client.put("/api/settings", json={"allowGuest": False, "schoolName": "S"}, headers=teacher).status_code == 403


def test_students_have_different_default_contexts(client):
    a, b = client.get("/api/context/MM-STDA").json(), client.get("/api/context/MM-STDB").json()
    assert (a["role"], a["preferences"]["theme"], a["teacherName"]) == ("student", "mint", "Demo Teacher")
    assert b["preferences"]["theme"] == "sun"
    assert a["subjects"] == ["math", "words", "science", "shapes"] and a["questions"] == []
    assert client.get("/api/context/MM-ZZZZ").status_code == 404


def test_content_validation(client, teacher):
    bad = {**QUESTION, "answer": "Hexagon"}
    assert client.post("/api/content", json=bad, headers=teacher).status_code == 422
    assert client.post("/api/content", json={**QUESTION, "choices": ["Triangle"]}, headers=teacher).status_code == 422
    assert client.post("/api/content", json={**QUESTION, "choices": ["Triangle", "Triangle"]}, headers=teacher).status_code == 422


def test_full_context_crud_scenario_persists_across_restart(client, teacher, db):
    # 1-2. teacher creates a question
    q = client.post("/api/content", json=QUESTION, headers=teacher).json()
    # 3. assign it to Student A
    a_assign = client.post("/api/assignments", json={"studentId": "MM-STDA", "contentId": q["id"]}, headers=teacher).json()
    assert a_assign["subject"] == "shapes"
    # 4. different content for Student B: maths at Hard
    client.post("/api/assignments", json={"studentId": "MM-STDB", "subject": "math", "level": "hard"}, headers=teacher)
    # 5-8. each student receives their own content
    a = client.get("/api/context/MM-STDA").json()
    b = client.get("/api/context/MM-STDB").json()
    assert a["subjects"] == ["shapes"] and [x["prompt"] for x in a["questions"]] == ["Which shape has 3 sides?"]
    assert a["questions"][0]["id"] == f"t{q['id']}"
    assert b["subjects"] == ["math"] and b["levels"] == {"math": "hard"} and b["questions"] == []
    # 9-11. update Student A's question; B is unaffected
    upd = {**QUESTION, "prompt": "Which shape has 4 equal sides?", "choices": ["Square", "Triangle"], "answer": "Square"}
    assert client.put(f"/api/content/{q['id']}", json=upd, headers=teacher).status_code == 200
    a = client.get("/api/context/MM-STDA").json()
    assert a["questions"][0]["prompt"] == "Which shape has 4 equal sides?" and a["questions"][0]["choices"] == ["Square", "Triangle"]
    assert client.get("/api/context/MM-STDB").json() == b
    # 12. unassign
    assert client.delete(f"/api/assignments/{a_assign['id']}", headers=teacher).status_code == 204
    # 13-14. restart: same file, new engine; tokens are memory-only
    progress.configure(db)
    context.TOKENS.clear()
    a = client.get("/api/context/MM-STDA").json()
    assert a["questions"] == [] and a["subjects"] == ["math", "words", "science", "shapes"]
    assert client.get("/api/context/MM-STDB").json()["levels"] == {"math": "hard"}
    again = login(client, "MM-TCH1", TEACHER_PIN)
    assert [c["prompt"] for c in client.get("/api/content", headers=again).json()] == ["Which shape has 4 equal sides?"]
    # delete the question entirely
    assert client.delete(f"/api/content/{q['id']}", headers=again).status_code == 204
    assert client.get("/api/content", headers=again).json() == []


def test_deleting_question_removes_its_assignments(client, teacher):
    q = client.post("/api/content", json=QUESTION, headers=teacher).json()
    client.post("/api/assignments", json={"studentId": "MM-STDA", "contentId": q["id"]}, headers=teacher)
    client.delete(f"/api/content/{q['id']}", headers=teacher)
    assert client.get("/api/assignments", headers=teacher).json() == []
    assert client.get("/api/context/MM-STDA").json()["questions"] == []


def test_inactive_assignment_is_ignored_and_level_can_be_cleared(client, teacher):
    a = client.post("/api/assignments", json={"studentId": "MM-STDB", "subject": "words", "level": "medium"}, headers=teacher).json()
    assert client.get("/api/context/MM-STDB").json()["levels"] == {"words": "medium"}
    client.put(f"/api/assignments/{a['id']}", json={"clearLevel": True}, headers=teacher)
    ctx = client.get("/api/context/MM-STDB").json()
    assert ctx["levels"] == {} and ctx["subjects"] == ["words"]
    client.put(f"/api/assignments/{a['id']}", json={"active": False}, headers=teacher)
    assert client.get("/api/context/MM-STDB").json()["subjects"] == ["math", "words", "science", "shapes"]


def test_teacher_preferences_change_the_student_context(client, teacher):
    body = {"theme": "sky", "dwellMs": 2000, "largeTargets": True, "sounds": False}
    assert client.put("/api/teacher/students/MM-STDA/preferences", json=body, headers=teacher).status_code == 200
    prefs = client.get("/api/context/MM-STDA").json()["preferences"]
    assert prefs == body
    # the same values reach the existing per-player comfort record the app restores
    comfort = client.get("/api/players/MM-STDA").json()["comfort"]
    assert (comfort["dwellMs"], comfort["largeTargets"], comfort["sounds"]) == (2000, True, False)
    assert client.get("/api/context/MM-STDB").json()["preferences"]["theme"] == "sun"


def test_teacher_only_manages_own_students(client, admin):
    other = client.post("/api/users", json={"name": "Other Teacher", "role": "teacher", "pin": "9999"}, headers=admin).json()
    kid = client.post("/api/users", json={"name": "Kid", "role": "student", "teacherId": other["userId"], "consent": True}, headers=admin).json()
    t = login(client, "MM-TCH1", TEACHER_PIN)
    assert {s["userId"] for s in client.get("/api/teacher/students", headers=t).json()} == {"MM-STDA", "MM-STDB"}
    assert client.post("/api/assignments", json={"studentId": kid["userId"], "subject": "math"}, headers=t).status_code == 403
    assert client.put(f"/api/teacher/students/{kid['userId']}/preferences", json={"theme": "mint"}, headers=t).status_code == 403


def test_teacher_cannot_edit_another_teachers_question(client, admin, teacher):
    q = client.post("/api/content", json=QUESTION, headers=admin).json()
    assert client.put(f"/api/content/{q['id']}", json=QUESTION, headers=teacher).status_code == 403
    assert client.delete(f"/api/content/{q['id']}", headers=teacher).status_code == 403


def test_admin_user_management_and_roles(client, admin):
    assert client.post("/api/users", json={"name": "NoConsent", "role": "student"}, headers=admin).status_code == 422
    assert client.post("/api/users", json={"name": "NoPin", "role": "teacher"}, headers=admin).status_code == 422
    kid = client.post("/api/users", json={"name": "New Kid", "avatar": "🐸", "role": "student", "teacherId": "MM-TCH1", "consent": True}, headers=admin).json()
    assert kid["role"] == "student" and kid["teacherName"] == "Demo Teacher"
    # promote to teacher needs a PIN
    assert client.put(f"/api/users/{kid['userId']}", json={"role": "teacher"}, headers=admin).status_code == 400
    up = client.put(f"/api/users/{kid['userId']}", json={"role": "teacher", "pin": "4321"}, headers=admin).json()
    assert up["role"] == "teacher" and up["teacherId"] is None
    login(client, kid["userId"], "4321")
    assert client.put("/api/users/MM-ADM1", json={"role": "student"}, headers=admin).status_code == 400
    assert client.delete("/api/users/MM-ADM1", headers=admin).status_code == 400
    assert client.delete(f"/api/users/{kid['userId']}", headers=admin).status_code == 204
    assert client.get(f"/api/context/{kid['userId']}").status_code == 404


def test_settings(client, admin):
    assert client.get("/api/settings").json()["allowGuest"] is True
    client.put("/api/settings", json={"allowGuest": False, "schoolName": "Test School"}, headers=admin)
    assert client.get("/api/settings").json() == {"allowGuest": False, "schoolName": "Test School"}


def test_browser_sync_cannot_rename_staff_accounts(client):
    body = {"name": "Hacker", "avatar": "🦊", "comfort": None, "progress": {}}
    assert client.put("/api/players/MM-TCH1", json=body).status_code == 403
    assert client.put("/api/players/MM-STDA", json={**body, "name": "Student A"}).status_code == 200


def test_bluetooth_players_without_profile_are_students(client):
    body = {"name": "Fox", "avatar": "🦊", "comfort": None, "progress": {}}
    client.put("/api/players/MM-FOX1", json=body)
    ctx = client.get("/api/context/MM-FOX1").json()
    assert ctx["role"] == "student" and ctx["subjects"] == ["math", "words", "science", "shapes"]


def test_class_list_shows_only_students(client):
    assert [s["userId"] for s in client.get("/api/class").json()] == ["MM-STDA", "MM-STDB"]
    staff = {s["userId"]: s["role"] for s in client.get("/api/staff").json()}
    assert staff == {"MM-ADM1": "admin", "MM-TCH1": "teacher"}
    assert all("pin" not in s and "pin_hash" not in s for s in client.get("/api/staff").json())
