"""WebSocket /ws/vision: object-technique frames in, detections + DollarPy gestures out.

Protocol (JSON text messages):
  client {type: "hello", sessionId, context?}         → server {type: "welcome", ...status}
  client {type: "frame", t, jpeg: <base64 JPEG>}      → server {type: "detections", ...}
                                                         (+ {type: "gesture"} / {type: "movement"})
  client {type: "ping", t}                            → server {type: "pong"}
The client sends the next frame only after the previous `detections` reply (natural back-pressure,
so a slow CPU lowers the frame rate instead of building a queue). Frames are never stored.
"""

import asyncio
import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .realtime import ALLOWED_ORIGINS, CLOSE_FORBIDDEN_ORIGIN
from .vision import ObjectSession, library_status

router = APIRouter()
MAX_FRAME_BYTES = 400 * 1024


@router.get("/api/vision/status")
def vision_status() -> dict:
    return library_status()


@router.websocket("/ws/vision")
async def vision_socket(ws: WebSocket) -> None:
    origin = ws.headers.get("origin")
    if origin is not None and origin not in ALLOWED_ORIGINS:
        await ws.close(code=CLOSE_FORBIDDEN_ORIGIN)
        return
    await ws.accept()
    session: ObjectSession | None = None
    try:
        while True:
            text = await ws.receive_text()
            if len(text) > MAX_FRAME_BYTES:
                await ws.send_json({"type": "error", "code": "too_large", "message": "Frame too large."})
                continue
            try:
                msg = json.loads(text)
            except json.JSONDecodeError:
                await ws.send_json({"type": "error", "code": "invalid_json", "message": "Not JSON."})
                continue
            kind = msg.get("type")
            if kind == "ping":
                await ws.send_json({"type": "pong", "t": msg.get("t")})
            elif kind == "hello":
                status = library_status()
                if status["available"] and session is None:
                    session = ObjectSession()
                await ws.send_json({"type": "welcome", "technique": "object", **status})
            elif kind == "frame":
                if session is None:
                    await ws.send_json({"type": "error", "code": "unavailable", "message": library_status().get("reason", "Send hello first.")})
                    continue
                try:
                    state, gestures, reports = await asyncio.to_thread(session.process_jpeg, msg["jpeg"], float(msg["t"]))
                except (KeyError, ValueError, TypeError) as exc:
                    await ws.send_json({"type": "error", "code": "bad_frame", "message": str(exc)[:120]})
                    continue
                await ws.send_json(state)
                for g in gestures:
                    await ws.send_json(g)
                for r in reports:
                    await ws.send_json({"type": "movement", "classifier": "dollarpy", "technique": "object", **r})
            else:
                await ws.send_json({"type": "error", "code": "unknown_type", "message": f"Unknown message type {kind!r}."})
    except WebSocketDisconnect:
        pass
