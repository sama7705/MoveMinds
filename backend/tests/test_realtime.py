"""WebSocket /ws/gestures protocol tests (FastAPI TestClient, in-process server)."""

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import realtime
from app.main import app

SID = "test-session-0001"


def hand(x=0.5, y=0.5):
    return [[x, y, 0.0]] * 21


def body(wrist_y=0.8, shoulder_y=0.45, vis=0.95):
    pts = [[0.5, 0.5, 0.0, vis]] * 33
    pts[11] = [0.6, shoulder_y, 0.0, vis]  # left shoulder
    pts[12] = [0.4, shoulder_y, 0.0, vis]  # right shoulder
    pts[16] = [0.35, wrist_y, 0.0, vis]  # right wrist
    return pts


def frame(t, **kw):
    return {"t": t, **kw}


@pytest.fixture
def client():
    return TestClient(app)


def hello(ws, sid=SID, **ctx):
    ws.send_json({"type": "hello", "sessionId": sid, "protocol": 1, "context": ctx})
    return ws.receive_json()


def test_hello_welcome_and_status(client):
    with client.websocket_connect("/ws/gestures") as ws:
        welcome = hello(ws, categoryId="math")
        assert welcome["type"] == "welcome"
        assert welcome["sessionId"] == SID
        assert welcome["heartbeatMs"] > 0
        names = {c["name"]: c["implemented"] for c in welcome["classifiers"]}
        assert names["dollarpy"] is True and names["rule.raise_hand"] is True
        status = client.get("/api/realtime").json()
        assert status["connections"] == 1
        assert status["sessions"][0]["context"] == {"categoryId": "math"}
    # Disconnect removes the session.
    assert client.get("/api/realtime").json()["connections"] == 0


def test_frames_are_acknowledged(client):
    with client.websocket_connect("/ws/gestures") as ws:
        hello(ws)
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 0, "frames": [frame(1, hand=hand(), pose="point"), frame(2)]})
        ack = ws.receive_json()
        assert ack == {"type": "ack", "sessionId": SID, "seq": 0, "received": 2, "totalFrames": 2}
        # A replayed sequence number is acknowledged as a duplicate and not stored twice.
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 0, "frames": [frame(3)]})
        assert ws.receive_json()["duplicate"] is True


def test_ping_pong_heartbeat(client):
    with client.websocket_connect("/ws/gestures") as ws:
        ws.send_json({"type": "ping", "t": 123.5})
        pong = ws.receive_json()
        assert pong["type"] == "pong" and pong["t"] == 123.5 and pong["serverTime"] > 0


def test_event_ack(client):
    with client.websocket_connect("/ws/gestures") as ws:
        hello(ws)
        ws.send_json({"type": "event", "sessionId": SID, "name": "question.shown", "t": 5, "data": {"questionId": "m1"}})
        assert ws.receive_json() == {"type": "ack", "sessionId": SID, "event": "question.shown"}


def test_raised_hand_round_trip(client):
    """Backend → frontend gesture events: the raise-hand posture rule fires once per raise."""
    with client.websocket_connect("/ws/gestures") as ws:
        hello(ws)
        raised = [frame(i, body=body(wrist_y=0.2), bodyFresh=True) for i in range(4)]
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 1, "frames": raised})
        assert ws.receive_json()["type"] == "ack"
        ev = ws.receive_json()
        assert ev["type"] == "gesture" and ev["name"] == "raise_hand"
        assert ev["details"]["side"] == "right" and ev["classifier"] == "rule.raise_hand" and ev["score"] is None
        assert ev["sessionId"] == SID
        # Still raised: no repeat. Lowered then raised again: fires again.
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 2, "frames": raised})
        assert ws.receive_json()["type"] == "ack"
        lowered = [frame(10, body=body(wrist_y=0.8), bodyFresh=True)]
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 3, "frames": lowered + raised})
        assert ws.receive_json()["type"] == "ack"
        assert ws.receive_json()["name"] == "raise_hand"


def test_stale_body_frames_do_not_count(client):
    with client.websocket_connect("/ws/gestures") as ws:
        hello(ws)
        stale = [frame(i, body=body(wrist_y=0.2), bodyFresh=False) for i in range(10)]
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 1, "frames": stale})
        assert ws.receive_json()["type"] == "ack"
        ws.send_json({"type": "ping", "t": 1})
        assert ws.receive_json()["type"] == "pong"  # no gesture was queued in between


@pytest.mark.parametrize(
    "payload, code",
    [
        ("not json", "invalid_json"),
        ('{"type": "teleport"}', "invalid_message"),
        ('{"type": "frames", "sessionId": "test-session-0001", "seq": 0, "frames": []}', "invalid_message"),
        ('{"type": "hello", "sessionId": "bad id!", "protocol": 1}', "invalid_message"),
    ],
)
def test_malformed_messages_get_errors_and_keep_connection(client, payload, code):
    with client.websocket_connect("/ws/gestures") as ws:
        hello(ws)
        ws.send_text(payload)
        err = ws.receive_json()
        assert err["type"] == "error" and err["code"] == code
        ws.send_json({"type": "ping", "t": 1})  # still usable
        assert ws.receive_json()["type"] == "pong"


@pytest.mark.parametrize(
    "bad_frame, detail",
    [
        ({"t": 1, "hand": [[0.5, 0.5, 0]] * 20}, "21 points"),
        ({"t": 1, "body": [[0.5, 0.5, 0, 0.9]] * 32}, "33 points"),
        ({"t": 1, "body": [[0.5, 0.5, 0, 1.7]] * 33}, "less than or equal to 1"),
        ({"t": 1, "hand": [[99, 0.5, 0]] * 21}, "less than or equal to 3"),
        ({"t": 1, "video": "base64..."}, "Extra inputs"),  # raw camera data is rejected
    ],
)
def test_landmark_validation(client, bad_frame, detail):
    with client.websocket_connect("/ws/gestures") as ws:
        hello(ws)
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 0, "frames": [bad_frame]})
        err = ws.receive_json()
        assert err["code"] == "invalid_message"
        assert any(detail in d for d in err["details"]), err["details"]


def test_too_many_frames_rejected(client):
    with client.websocket_connect("/ws/gestures") as ws:
        hello(ws)
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 0, "frames": [frame(i) for i in range(31)]})
        assert ws.receive_json()["code"] == "invalid_message"


def test_frames_before_hello_and_wrong_session(client):
    with client.websocket_connect("/ws/gestures") as ws:
        ws.send_json({"type": "frames", "sessionId": SID, "seq": 0, "frames": [frame(1)]})
        assert ws.receive_json()["code"] == "no_session"
        hello(ws)
        ws.send_json({"type": "frames", "sessionId": "someone-else-01", "seq": 0, "frames": [frame(1)]})
        assert ws.receive_json()["code"] == "session_mismatch"
        ws.send_json({"type": "hello", "sessionId": "someone-else-01", "protocol": 1})
        assert ws.receive_json()["code"] == "session_already_started"


def test_sessions_are_isolated(client):
    with client.websocket_connect("/ws/gestures") as a, client.websocket_connect("/ws/gestures") as b:
        hello(a, "session-aaaa-01")
        hello(b, "session-bbbb-01")
        a.send_json({"type": "frames", "sessionId": "session-aaaa-01", "seq": 0, "frames": [frame(1), frame(2)]})
        b.send_json({"type": "frames", "sessionId": "session-bbbb-01", "seq": 0, "frames": [frame(1)]})
        assert a.receive_json()["totalFrames"] == 2
        assert b.receive_json()["totalFrames"] == 1


def test_binary_and_oversized_messages(client, monkeypatch):
    monkeypatch.setattr(realtime, "MAX_MESSAGE_BYTES", 100)
    with client.websocket_connect("/ws/gestures") as ws:
        ws.send_bytes(b"\x00\x01")
        assert ws.receive_json()["code"] == "binary_not_supported"
        ws.send_text('{"type": "ping", "t": 1, "pad": "' + "x" * 200 + '"}')
        assert ws.receive_json()["code"] == "too_large"


def test_unsupported_protocol_closes(client):
    with client.websocket_connect("/ws/gestures") as ws:
        ws.send_json({"type": "hello", "sessionId": SID, "protocol": 99})
        assert ws.receive_json()["code"] == "unsupported_protocol"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == realtime.CLOSE_UNSUPPORTED_PROTOCOL


def test_idle_connection_times_out(client, monkeypatch):
    monkeypatch.setattr(realtime, "IDLE_TIMEOUT_S", 0.2)
    with client.websocket_connect("/ws/gestures") as ws:
        assert ws.receive_json()["code"] == "heartbeat_timeout"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == realtime.CLOSE_IDLE


def test_unknown_browser_origin_rejected(client):
    with pytest.raises(WebSocketDisconnect) as exc:
        with client.websocket_connect("/ws/gestures", headers={"origin": "https://evil.example"}) as ws:
            ws.receive_json()
    assert exc.value.code == realtime.CLOSE_FORBIDDEN_ORIGIN
    with client.websocket_connect("/ws/gestures", headers={"origin": "http://localhost:5173"}) as ws:
        assert hello(ws)["type"] == "welcome"


def test_rest_api_still_works(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    assert len(client.get("/api/questions/math?count=3").json()) == 3


def test_session_result_accepts_bluetooth_user_id(client):
    body = {"categoryId": "math", "answers": [], "correct": 0, "total": 0, "accuracy": 0, "stars": 0}
    assert client.post("/api/sessions", json={**body, "userId": "MM-7KQ2"}).json()["userId"] == "MM-7KQ2"
    assert client.post("/api/sessions", json=body).json()["userId"] is None
    assert client.post("/api/sessions", json={**body, "userId": "not-an-id"}).status_code == 422
