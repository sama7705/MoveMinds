"""MoveMind API.

REST: health, questions, finished game sessions (in memory), players + learning progress (SQLite).
WebSocket: /ws/gestures streams hand + body landmarks from the browser (see realtime.py).
The frontend keeps working when this server is offline.
"""

import json
import random
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .ble import router as ble_router
from .experiment import router as experiment_router
from .face_routes import router as face_router
from .vision_routes import router as vision_router
from .context import router as context_router
from .progress import router as progress_router
from .realtime import ALLOWED_ORIGINS, router as realtime_router

# Single source of truth for question content, shared with the React app.
QUESTIONS_PATH = Path(__file__).resolve().parents[2] / "frontend" / "src" / "data" / "questions.json"
QUESTIONS: dict[str, list[dict]] = json.loads(QUESTIONS_PATH.read_text(encoding="utf-8"))

CategoryId = Literal["math", "words", "science", "shapes"]

app = FastAPI(title="MoveMinds API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(realtime_router)
app.include_router(progress_router)
app.include_router(ble_router)
app.include_router(context_router)
app.include_router(vision_router)
app.include_router(face_router)
app.include_router(experiment_router)


class AnswerRecord(BaseModel):
    questionId: str
    prompt: str
    chosen: str
    correct: str
    isCorrect: bool


class SessionResult(BaseModel):
    categoryId: CategoryId
    answers: list[AnswerRecord]
    correct: int = Field(ge=0)
    total: int = Field(ge=0)
    accuracy: int = Field(ge=0, le=100)
    stars: int = Field(ge=0)
    userId: str | None = Field(default=None, pattern=r"^MM-[A-Z0-9]{4}$")


class StoredSession(SessionResult):
    id: int
    receivedAt: datetime


SESSIONS: list[StoredSession] = []


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/questions/{category_id}")
def questions(category_id: CategoryId, count: int = 5) -> list[dict]:
    pool = QUESTIONS.get(category_id)
    if not pool:
        raise HTTPException(404, "Unknown category")
    return random.sample(pool, min(count, len(pool)))


@app.post("/api/sessions", status_code=201)
def save_session(result: SessionResult) -> StoredSession:
    stored = StoredSession(**result.model_dump(), id=len(SESSIONS) + 1, receivedAt=datetime.now(timezone.utc))
    SESSIONS.append(stored)
    return stored


@app.get("/api/sessions")
def list_sessions() -> list[StoredSession]:
    return SESSIONS
