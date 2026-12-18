"""Automatic experiment logging: anonymous IDs only, identifying fields dropped."""

import json

import pytest
from fastapi.testclient import TestClient

from app import experiment
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(experiment, "SESSIONS_DIR", tmp_path)
    return TestClient(app)


def batch(**kw):
    base = {"participant": "P01", "session": "P01-abc1", "technique": "object", "events": [
        {"type": "round.start", "t": 10, "at": "2026-12-19T10:00:00Z", "data": {"subject": "math"}},
        {"type": "command", "t": 20, "at": "2026-12-19T10:00:01Z", "data": {"command": "swipe_right", "name": "Alice", "userId": "MM-STDA", "jpeg": "xx"}},
    ]}
    return {**base, **kw}


def test_events_are_appended_as_json_lines_without_identifying_fields(client, tmp_path):
    assert client.post("/api/experiment/log", json=batch()).status_code == 204
    rows = [json.loads(l) for l in (tmp_path / "P01.jsonl").read_text().splitlines()]
    assert [r["type"] for r in rows] == ["round.start", "command"]
    assert rows[1]["command"] == "swipe_right" and rows[1]["technique"] == "object"
    assert not {"name", "userId", "jpeg"} & set(rows[1])


def test_only_anonymous_participant_ids_and_known_event_types(client):
    assert client.post("/api/experiment/log", json=batch(participant="Alice")).status_code == 422
    assert client.post("/api/experiment/log", json=batch(participant="../x")).status_code == 422
    bad = batch(events=[{"type": "screenshot", "t": 1, "at": "x", "data": {}}])
    assert client.post("/api/experiment/log", json=bad).status_code == 422
