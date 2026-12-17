"""Players + learning progress in SQLite: persistence across restarts, separation, validation."""

import pytest
from fastapi.testclient import TestClient

from app import progress
from app.main import app


def state(level="easy", rounds=1, updated="2026-11-03T10:00:00.000Z", great=0):
    return {"level": level, "greatStreak": great, "toughStreak": 0, "rounds": rounds, "recent": ["m1", "m2"], "history": [], "reason": "x", "updatedAt": updated}


def round_body(level="easy", correct=5, prog=None):
    return {"name": "Fox", "avatar": "🦊", "categoryId": "math", "level": level, "correct": correct, "total": 5, "questionIds": ["m1", "m2", "m3", "m4", "m6"], "progress": prog or state()}


@pytest.fixture
def db(tmp_path):
    url = f"sqlite:///{tmp_path / 'test.db'}"
    progress.configure(url)
    yield url
    progress.configure(f"sqlite:///{tmp_path / 'other.db'}")


@pytest.fixture
def client(db):
    return TestClient(app)


def test_unknown_player_is_404_and_bad_ids_rejected(client):
    assert client.get("/api/players/MM-ZZZZ").status_code == 404
    assert client.get("/api/players/fox").status_code == 422
    assert client.post("/api/players/MM-AAAA/rounds", json=round_body(correct=6)).status_code == 422


def test_round_saves_session_and_progress_and_survives_restart(client, db):
    assert client.post("/api/players/MM-FOX1/rounds", json=round_body(prog=state(great=1))).status_code == 201
    assert client.post("/api/players/MM-FOX1/rounds", json=round_body(prog=state("medium", rounds=2, updated="2026-11-03T10:05:00.000Z"))).status_code == 201
    progress.configure(db)  # simulate a backend restart: new engine on the same file
    body = TestClient(app).get("/api/players/MM-FOX1").json()
    assert body["name"] == "Fox" and body["progress"]["math"]["level"] == "medium"
    assert [r["level"] for r in body["rounds"]] == ["easy", "easy"]
    assert len(body["rounds"]) == 2


def test_players_have_separate_progress(client):
    client.post("/api/players/MM-FOX1/rounds", json=round_body(prog=state("medium", updated="2026-11-03T11:00:00.000Z")))
    client.put("/api/players/MM-OWL1", json={"name": "Owl", "avatar": "🦉"})
    assert client.get("/api/players/MM-OWL1").json()["progress"] == {}
    assert client.get("/api/players/MM-FOX1").json()["progress"]["math"]["level"] == "medium"
    assert {p["userId"] for p in client.get("/api/players").json()} == {"MM-FOX1", "MM-OWL1"}


def test_newest_progress_wins_and_comfort_is_stored(client):
    client.put("/api/players/MM-FOX1", json={"name": "Fox", "avatar": "🦊", "progress": {"math": state("hard", updated="2026-11-03T12:00:00.000Z")}})
    # An older copy (e.g. from another browser) does not overwrite the newer level.
    client.put("/api/players/MM-FOX1", json={"name": "Fox", "avatar": "🦊", "progress": {"math": state("easy", updated="2026-11-01T00:00:00.000Z")}})
    comfort = {"dwellMs": 2000, "largeTargets": True, "sounds": False, "mirror": True, "smoothing": 0.6}
    body = client.put("/api/players/MM-FOX1", json={"name": "Fox", "avatar": "🦊", "comfort": comfort}).json()
    assert body["progress"]["math"]["level"] == "hard"
    assert body["comfort"] == comfort
