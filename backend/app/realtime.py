"""Real-time gesture channel: WebSocket /ws/gestures.

Lifecycle of one connection:
  connect → client `hello` (session id, protocol) → server `welcome`
  client `frames` batches   → server `ack` (+ `gesture` events from the classifiers,
                               + `movement` reports: every segmented movement and its verdict)
  client `event`            → server `ack`
  client `ping`             → server `pong`   (heartbeat; silence past IDLE_TIMEOUT_S closes the socket)
Every problem with a message is answered with an `error` message and the connection stays open,
except an unsupported protocol version or a heartbeat timeout, which close it.
"""

import asyncio
import json
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from .classifier import GestureClassifier, SessionWindow, default_classifiers
from .recording import segment_recorder
from .realtime_schemas import (
    MAX_FRAMES_PER_MESSAGE,
    PROTOCOL_VERSION,
    EventMessage,
    FramesMessage,
    HelloMessage,
    PingMessage,
    client_message,
)

router = APIRouter()

# Browsers send an Origin header; CORS does not apply to WebSockets, so it is checked here.
# Non-browser clients (tests, tools) send none and are allowed.
ALLOWED_ORIGINS = os.environ.get("MOVEMIND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")

HEARTBEAT_MS = 5_000
IDLE_TIMEOUT_S = 20.0
MAX_MESSAGE_BYTES = 256 * 1024

# Close codes (4000–4999 are application-defined).
CLOSE_UNSUPPORTED_PROTOCOL = 4002
CLOSE_FORBIDDEN_ORIGIN = 4003
CLOSE_IDLE = 4008


@dataclass
class Session:
    session_id: str
    context: dict[str, str]
    connected_at: datetime
    window: SessionWindow = field(default_factory=SessionWindow)
    classifiers: list[GestureClassifier] = field(default_factory=default_classifiers)

    def __post_init__(self) -> None:
        recorder = segment_recorder(self.session_id, self.context.get("take"))
        for c in self.classifiers:
            if recorder and hasattr(c, "record"):
                c.record = recorder
    last_seq: int = -1
    events: int = 0


class ConnectionRegistry:
    """Open sessions, for the status endpoint (in memory, per process)."""

    def __init__(self) -> None:
        self.sessions: dict[str, Session] = {}

    def add(self, session: Session) -> None:
        self.sessions[session.session_id] = session

    def remove(self, session: Session | None) -> None:
        if session and self.sessions.get(session.session_id) is session:
            del self.sessions[session.session_id]


registry = ConnectionRegistry()


def error(code: str, message: str, **extra) -> dict:
    return {"type": "error", "code": code, "message": message, **extra}


def validation_details(exc: ValidationError) -> list[str]:
    return [f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors()[:3]]


@router.get("/api/realtime")
def realtime_status() -> dict:
    return {
        "protocol": PROTOCOL_VERSION,
        "connections": len(registry.sessions),
        "sessions": [
            {"sessionId": s.session_id, "frames": s.window.total, "events": s.events, "context": s.context}
            for s in registry.sessions.values()
        ],
    }


@router.websocket("/ws/gestures")
async def gestures_socket(ws: WebSocket) -> None:
    origin = ws.headers.get("origin")
    if origin is not None and origin not in ALLOWED_ORIGINS:
        await ws.close(code=CLOSE_FORBIDDEN_ORIGIN)
        return
    await ws.accept()
    session: Session | None = None
    try:
        while True:
            try:
                raw = await asyncio.wait_for(ws.receive(), timeout=IDLE_TIMEOUT_S)
            except asyncio.TimeoutError:
                await ws.send_json(error("heartbeat_timeout", f"No message for {IDLE_TIMEOUT_S:g}s; closing."))
                await ws.close(code=CLOSE_IDLE)
                return
            if raw["type"] == "websocket.disconnect":
                return
            text = raw.get("text")
            if text is None:
                await ws.send_json(error("binary_not_supported", "Send JSON text messages only."))
                continue
            if len(text) > MAX_MESSAGE_BYTES:
                await ws.send_json(error("too_large", f"Messages are limited to {MAX_MESSAGE_BYTES} bytes."))
                continue
            try:
                msg = client_message.validate_python(json.loads(text))
            except json.JSONDecodeError:
                await ws.send_json(error("invalid_json", "Message is not valid JSON."))
                continue
            except ValidationError as exc:
                await ws.send_json(error("invalid_message", "Message does not match the protocol.", details=validation_details(exc)))
                continue

            if isinstance(msg, PingMessage):
                await ws.send_json({"type": "pong", "t": msg.t, "serverTime": time.time() * 1000})
                continue

            if isinstance(msg, HelloMessage):
                if msg.protocol != PROTOCOL_VERSION:
                    await ws.send_json(error("unsupported_protocol", f"Server speaks protocol {PROTOCOL_VERSION}."))
                    await ws.close(code=CLOSE_UNSUPPORTED_PROTOCOL)
                    return
                if session and session.session_id != msg.sessionId:
                    await ws.send_json(error("session_already_started", "One session per connection; reconnect for a new one."))
                    continue
                if not session:
                    session = Session(msg.sessionId, msg.context, datetime.now(timezone.utc))
                    registry.add(session)
                await ws.send_json(
                    {
                        "type": "welcome",
                        "sessionId": session.session_id,
                        "protocol": PROTOCOL_VERSION,
                        "heartbeatMs": HEARTBEAT_MS,
                        "idleTimeoutMs": int(IDLE_TIMEOUT_S * 1000),
                        "maxFramesPerMessage": MAX_FRAMES_PER_MESSAGE,
                        "classifiers": [{"name": c.name, "implemented": c.implemented} for c in session.classifiers],
                    }
                )
                continue

            # frames / event need a session, and it must be this connection's session.
            if not session:
                await ws.send_json(error("no_session", "Send hello before frames or events."))
                continue
            if msg.sessionId != session.session_id:
                await ws.send_json(error("session_mismatch", "Message belongs to a different session.", sessionId=msg.sessionId))
                continue

            if isinstance(msg, FramesMessage):
                if msg.seq <= session.last_seq:
                    await ws.send_json({"type": "ack", "sessionId": session.session_id, "seq": msg.seq, "received": 0, "duplicate": True})
                    continue
                session.last_seq = msg.seq
                session.window.add(msg.frames)
                await ws.send_json(
                    {"type": "ack", "sessionId": session.session_id, "seq": msg.seq, "received": len(msg.frames), "totalFrames": session.window.total}
                )
                for classifier in session.classifiers:
                    # DollarPy matching is pure Python (~50 ms per movement): keep it off the event loop.
                    events = await asyncio.to_thread(classifier.classify, session.window, msg.frames)
                    for ev in events:
                        await ws.send_json(
                            {
                                "type": "gesture",
                                "sessionId": session.session_id,
                                "name": ev.name,
                                "score": ev.score,
                                "classifier": ev.classifier,
                                "t": ev.t,
                                "details": ev.details,
                            }
                        )
                    drain = getattr(classifier, "drain_reports", None)
                    for report in drain() if drain else []:
                        await ws.send_json({"type": "movement", "sessionId": session.session_id, "classifier": classifier.name, **report})
            elif isinstance(msg, EventMessage):
                session.events += 1
                await ws.send_json({"type": "ack", "sessionId": session.session_id, "event": msg.name})
    except WebSocketDisconnect:
        pass
    finally:
        registry.remove(session)
