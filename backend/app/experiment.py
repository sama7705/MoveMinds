"""Automatic experiment logging (object vs skeleton technique study).

The browser posts batches of events for an anonymous participant ID (P01, P02, ...). They are
appended as JSON lines to backend/sessions/<participant>.jsonl (gitignored; MOVEMIND_SESSIONS_DIR
overrides). No names, user IDs, images or video are accepted: the schema only allows the fields
below. `python -m evaluation.summarize_sessions` turns the logs into workbook rows.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

SESSIONS_DIR = Path(os.environ.get("MOVEMIND_SESSIONS_DIR", Path(__file__).resolve().parent.parent / "sessions"))
router = APIRouter(prefix="/api/experiment", tags=["experiment"])

EventType = Literal[
    "session.start",  # technique, condition order, task
    "round.start",  # subject, level, questions
    "question.shown",
    "answer",  # correct, ms since the question was shown
    "round.end",  # correct, total, ms
    "command",  # accepted gesture command (name, action, technique, DollarPy shape and distance)
    "command.ignored",  # recognised but not used (cooldown, other technique)
    "movement",  # every classified movement: recognized / rejected / ignored + reason
    "note",  # observer note typed during the session
]


class Event(BaseModel):
    type: EventType
    t: float = Field(description="ms since the page loaded (performance.now)")
    at: str = Field(max_length=40, description="ISO time")
    data: dict[str, Any] = Field(default_factory=dict)


class Batch(BaseModel):
    participant: str = Field(pattern=r"^P\d{2}$")
    session: str = Field(pattern=r"^[A-Za-z0-9-]{4,40}$")
    technique: Literal["hand", "skeleton", "object"]
    events: list[Event] = Field(max_length=500)


FORBIDDEN_KEYS = {"name", "userId", "image", "jpeg", "video", "email"}


def clean(data: dict[str, Any]) -> dict[str, Any]:
    """Drops identifying fields and anything large; keeps numbers, short strings and booleans."""
    out = {}
    for k, v in data.items():
        if k in FORBIDDEN_KEYS:
            continue
        if isinstance(v, (int, float, bool)) or v is None:
            out[k] = v
        elif isinstance(v, str):
            out[k] = v[:80]
    return out


@router.post("/log", status_code=204)
def log(batch: Batch):
    SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
    path = SESSIONS_DIR / f"{batch.participant}.jsonl"
    with path.open("a", encoding="utf-8") as f:
        for e in batch.events:
            row = {"participant": batch.participant, "session": batch.session, "technique": batch.technique, "type": e.type, "t": round(e.t, 1), "at": e.at, **clean(e.data)}
            f.write(json.dumps(row) + "\n")
