"""Persistent learning progress per MoveMind UserID (SQLite via SQLAlchemy).

Tables: players (profile + comfort settings), subject_progress (one row per player and subject,
holding the adaptive-difficulty state) and game_rounds (every finished five-question round).
The difficulty rules themselves run in the app (frontend/src/learning/rules.ts); the server
stores their result, and per subject the newest state wins, so rounds played offline are kept.

Database file: MOVEMIND_DB (default backend/data/movemind.db). It survives server restarts.
"""

import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path as PathParam
from pydantic import BaseModel, Field
from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

DEFAULT_DB = Path(__file__).resolve().parents[1] / "data" / "movemind.db"

CategoryId = Literal["math", "words", "science", "shapes"]
Level = Literal["easy", "medium", "hard"]
UserId = Annotated[str, PathParam(pattern=r"^MM-[A-Z0-9]{4}$")]


class Base(DeclarativeBase):
    pass


def now() -> datetime:
    return datetime.now(timezone.utc)


class Player(Base):
    __tablename__ = "players"
    user_id: Mapped[str] = mapped_column(String(7), primary_key=True)
    name: Mapped[str] = mapped_column(String(40))
    avatar: Mapped[str] = mapped_column(String(16))
    comfort: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class SubjectProgressRow(Base):
    __tablename__ = "subject_progress"
    user_id: Mapped[str] = mapped_column(ForeignKey("players.user_id"), primary_key=True)
    category: Mapped[str] = mapped_column(String(16), primary_key=True)
    level: Mapped[str] = mapped_column(String(8))
    state: Mapped[dict] = mapped_column(JSON)
    updated_at: Mapped[str] = mapped_column(String(40))


class GameRound(Base):
    __tablename__ = "game_rounds"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("players.user_id"), index=True)
    category: Mapped[str] = mapped_column(String(16))
    level: Mapped[str] = mapped_column(String(8))
    correct: Mapped[int] = mapped_column(Integer)
    total: Mapped[int] = mapped_column(Integer)
    question_ids: Mapped[list] = mapped_column(JSON)
    finished_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


_engine: Engine | None = None


def configure(url: str | None = None) -> Engine:
    """(Re)opens the database. Tests pass a temporary file URL."""
    global _engine
    if url is None:
        path = Path(os.environ.get("MOVEMIND_DB", DEFAULT_DB))
        path.parent.mkdir(parents=True, exist_ok=True)
        url = f"sqlite:///{path}"
    if _engine is not None:
        _engine.dispose()
    _engine = create_engine(url, connect_args={"check_same_thread": False})
    Base.metadata.create_all(_engine)
    return _engine


def engine() -> Engine:
    return _engine or configure()


# ---- API schemas -------------------------------------------------------------------------------


class RoundRecord(BaseModel):
    level: Level
    correct: int = Field(ge=0)
    total: int = Field(ge=0)
    at: str = Field(max_length=40)


class SubjectProgress(BaseModel):
    level: Level
    greatStreak: int = Field(ge=0)
    toughStreak: int = Field(ge=0)
    rounds: int = Field(ge=0)
    recent: list[Annotated[str, Field(max_length=8)]] = Field(max_length=50)
    history: list[RoundRecord] = Field(max_length=10)
    reason: str = Field(max_length=200)
    updatedAt: str = Field(max_length=40)


class Comfort(BaseModel):
    dwellMs: int = Field(ge=300, le=10000)
    largeTargets: bool
    sounds: bool
    mirror: bool
    smoothing: float = Field(ge=0, le=1)


class PlayerIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    avatar: str = Field(min_length=1, max_length=16)
    comfort: Comfort | None = None
    progress: dict[CategoryId, SubjectProgress] = Field(default_factory=dict)


class RoundIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    avatar: str = Field(min_length=1, max_length=16)
    categoryId: CategoryId
    level: Level
    correct: int = Field(ge=0)
    total: int = Field(ge=1, le=20)
    questionIds: list[Annotated[str, Field(max_length=8)]] = Field(max_length=20)
    progress: SubjectProgress


# ---- storage helpers ---------------------------------------------------------------------------


def _upsert_player(s: Session, user_id: str, name: str, avatar: str, comfort: Comfort | None = None) -> Player:
    p = s.get(Player, user_id)
    if p is None:
        p = Player(user_id=user_id, name=name, avatar=avatar)
        s.add(p)
    p.name, p.avatar = name, avatar
    if comfort is not None:
        p.comfort = comfort.model_dump()
    return p


def _upsert_progress(s: Session, user_id: str, category: str, prog: SubjectProgress) -> None:
    row = s.get(SubjectProgressRow, (user_id, category))
    if row is None:
        s.add(SubjectProgressRow(user_id=user_id, category=category, level=prog.level, state=prog.model_dump(), updated_at=prog.updatedAt))
    elif prog.updatedAt > row.updated_at:  # newest wins (ISO timestamps compare as strings)
        row.level, row.state, row.updated_at = prog.level, prog.model_dump(), prog.updatedAt


def _player_out(s: Session, p: Player) -> dict:
    rows = s.scalars(select(SubjectProgressRow).where(SubjectProgressRow.user_id == p.user_id)).all()
    rounds = s.scalars(select(GameRound).where(GameRound.user_id == p.user_id).order_by(GameRound.id.desc()).limit(10)).all()
    return {
        "userId": p.user_id,
        "name": p.name,
        "avatar": p.avatar,
        "comfort": p.comfort,
        "progress": {r.category: r.state for r in rows},
        "rounds": [
            {"categoryId": r.category, "level": r.level, "correct": r.correct, "total": r.total, "finishedAt": r.finished_at.isoformat()}
            for r in rounds
        ],
    }


# ---- routes ------------------------------------------------------------------------------------

router = APIRouter(prefix="/api/players", tags=["players"])


@router.get("")
def list_players() -> list[dict]:
    with Session(engine()) as s:
        return [{"userId": p.user_id, "name": p.name, "avatar": p.avatar} for p in s.scalars(select(Player).order_by(Player.created_at))]


@router.get("/{user_id}")
def get_player(user_id: UserId) -> dict:
    with Session(engine()) as s:
        p = s.get(Player, user_id)
        if p is None:
            raise HTTPException(404, "Unknown player")
        return _player_out(s, p)


@router.put("/{user_id}")
def put_player(user_id: UserId, body: PlayerIn) -> dict:
    from .context import role_of  # local import: context.py builds on this module

    with Session(engine()) as s:
        if s.get(Player, user_id) and role_of(s, user_id) != "student":
            raise HTTPException(403, "Teacher and admin accounts are managed by the admin")
    with Session(engine()) as s, s.begin():
        p = _upsert_player(s, user_id, body.name, body.avatar, body.comfort)
        for category, prog in body.progress.items():
            _upsert_progress(s, user_id, category, prog)
    with Session(engine()) as s:
        return _player_out(s, s.get(Player, user_id))


@router.post("/{user_id}/rounds", status_code=201)
def post_round(user_id: UserId, body: RoundIn) -> dict:
    if body.correct > body.total:
        raise HTTPException(422, "correct cannot exceed total")
    with Session(engine()) as s, s.begin():
        _upsert_player(s, user_id, body.name, body.avatar)
        s.flush()
        r = GameRound(user_id=user_id, category=body.categoryId, level=body.level, correct=body.correct, total=body.total, question_ids=body.questionIds)
        s.add(r)
        _upsert_progress(s, user_id, body.categoryId, body.progress)
        s.flush()
        round_id = r.id
    return {"roundId": round_id, "level": body.progress.level}
