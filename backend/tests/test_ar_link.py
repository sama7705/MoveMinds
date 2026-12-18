"""The AR link is the only part open to the local network, so it must share very little."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app import progress
from app.ar_link import app as ar_app
from app.main import app
from tools.init_db import DEMO_USERS, add_user


@pytest.fixture
def ar(tmp_path):
    progress.configure(f"sqlite:///{tmp_path / 'test.db'}")
    with Session(progress.engine()) as s:
        for u in DEMO_USERS:
            add_user(s, *u)
        s.commit()
    yield TestClient(ar_app)
    progress.configure(f"sqlite:///{tmp_path / 'other.db'}")


def test_student_gets_only_name_and_level(ar):
    r = ar.get("/api/context/MM-STDA")
    assert r.status_code == 200
    assert r.json() == {"name": "Student A", "levels": {"shapes": "easy"}}


def test_level_set_by_the_teacher_is_used(ar):
    main = TestClient(app)
    token = main.post("/api/auth/login", json={"userId": "MM-TCH1", "pin": "1357"}).json()["token"]
    r = main.post(
        "/api/assignments",
        json={"studentId": "MM-STDA", "subject": "shapes", "level": "medium"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 201, r.text
    assert ar.get("/api/context/MM-STDA").json()["levels"]["shapes"] == "medium"


@pytest.mark.parametrize("user_id", ["MM-TCH1", "MM-ADM1", "MM-ZZZZ"])
def test_staff_and_unknown_look_the_same(ar, user_id):
    r = ar.get(f"/api/context/{user_id}")
    assert r.status_code == 404
    assert r.json() == ar.get("/api/context/MM-YYYY").json()


@pytest.mark.parametrize("path", ["/api/users", "/api/players", "/api/class", "/api/staff", "/api/face/status", "/docs", "/openapi.json"])
def test_nothing_else_is_open(ar, path):
    assert ar.get(path).status_code == 404


def test_read_only(ar):
    assert ar.post("/api/context/MM-STDA", json={}).status_code == 405
    assert ar.delete("/api/context/MM-STDA").status_code == 405
