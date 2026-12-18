"""Roles, individual user context and teacher-managed content (SQLite via SQLAlchemy).

Tables (same database as progress.py):
  profiles       one row per user: role (student/teacher/admin), teacher of a student, theme,
                 guardian consent, PIN hash for teachers and admins
  content_items  questions written by teachers (subject, level, prompt, 2-4 choices, answer)
  assignments    teacher -> student: a subject (optionally at a fixed level) or one content item
  settings       small key/value table for system settings managed by the admin

Student context (GET /api/context/{user_id}) is what the student interface loads after the player
is identified: role, theme, comfort preferences, which subjects to show, the teacher's level per
subject and the questions assigned to this student. It is read from the database every time, so a
teacher's change is visible on the student's next load, and it survives a server restart.

Teacher and admin endpoints need a PIN login (POST /api/auth/login); the token lives in memory and
ends when the server restarts. Face identification alone never grants these roles.
"""

import hashlib
import hmac
import secrets
from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Path as PathParam
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, delete, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from .progress import Base, GameRound, Player, SubjectProgressRow, engine

Role = Literal["student", "teacher", "admin"]
Subject = Literal["math", "words", "science", "shapes"]
Level = Literal["easy", "medium", "hard"]
Theme = Literal["default", "mint", "sun", "sky", "rose"]
SUBJECTS: list[str] = ["math", "words", "science", "shapes"]
USER_ID = r"^MM-[A-Z0-9]{4}$"
UserId = Annotated[str, PathParam(pattern=USER_ID)]
ID_CHARS = "ABCDEFGHJKMNPQRSTVWXYZ23456789"
DEFAULT_COMFORT = {"dwellMs": 1200, "largeTargets": False, "sounds": True, "mirror": True, "smoothing": 0.5}
DEFAULT_SETTINGS = {"allowGuest": True, "schoolName": "MoveMinds School"}


def now() -> datetime:
    return datetime.now(timezone.utc)


class Profile(Base):
    __tablename__ = "profiles"
    user_id: Mapped[str] = mapped_column(ForeignKey("players.user_id"), primary_key=True)
    role: Mapped[str] = mapped_column(String(8), default="student")
    teacher_id: Mapped[str | None] = mapped_column(String(7), nullable=True, index=True)
    theme: Mapped[str] = mapped_column(String(10), default="default")
    consent: Mapped[bool] = mapped_column(Boolean, default=False)
    pin_hash: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ContentItem(Base):
    __tablename__ = "content_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    subject: Mapped[str] = mapped_column(String(16))
    level: Mapped[str] = mapped_column(String(8))
    prompt: Mapped[str] = mapped_column(String(200))
    visual: Mapped[str | None] = mapped_column(String(40), nullable=True)
    choices: Mapped[list] = mapped_column(JSON)
    answer: Mapped[str] = mapped_column(String(60))
    created_by: Mapped[str] = mapped_column(String(7))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class Assignment(Base):
    __tablename__ = "assignments"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    teacher_id: Mapped[str] = mapped_column(String(7))
    student_id: Mapped[str] = mapped_column(ForeignKey("players.user_id"), index=True)
    subject: Mapped[str] = mapped_column(String(16))
    level: Mapped[str | None] = mapped_column(String(8), nullable=True)
    content_id: Mapped[int | None] = mapped_column(ForeignKey("content_items.id"), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class SettingRow(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)


# ---- PIN hashing and sessions ------------------------------------------------------------------


def hash_pin(pin: str) -> str:
    salt = secrets.token_hex(8)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), salt.encode(), 120_000).hex()
    return f"{salt}${digest}"


def check_pin(pin: str, stored: str | None) -> bool:
    if not stored or "$" not in stored:
        return False
    salt, digest = stored.split("$", 1)
    return hmac.compare_digest(hashlib.pbkdf2_hmac("sha256", pin.encode(), salt.encode(), 120_000).hex(), digest)


TOKENS: dict[str, str] = {}  # token -> user_id (memory only)


class Staff(BaseModel):
    userId: str
    name: str
    role: Role


def current_staff(authorization: Annotated[str | None, Header()] = None) -> Staff:
    token = (authorization or "").removeprefix("Bearer ").strip()
    user_id = TOKENS.get(token)
    if not user_id:
        raise HTTPException(401, "Please sign in with your PIN")
    with Session(engine()) as db:
        prof, player = db.get(Profile, user_id), db.get(Player, user_id)
        if not prof or not player or prof.role not in ("teacher", "admin"):
            TOKENS.pop(token, None)
            raise HTTPException(401, "Please sign in with your PIN")
        return Staff(userId=user_id, name=player.name, role=prof.role)


def require_teacher(staff: Annotated[Staff, Depends(current_staff)]) -> Staff:
    return staff  # teachers and admins


def require_admin(staff: Annotated[Staff, Depends(current_staff)]) -> Staff:
    if staff.role != "admin":
        raise HTTPException(403, "Only an admin can do this")
    return staff


# ---- Schemas -----------------------------------------------------------------------------------


class Preferences(BaseModel):
    """What the teacher can change for a student. dwellMs/largeTargets/sounds are the comfort settings."""

    theme: Theme = "default"
    dwellMs: int = Field(1200, ge=300, le=10000)
    largeTargets: bool = False
    sounds: bool = True


class UserIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    avatar: str = Field("🙂", min_length=1, max_length=16)
    role: Role = "student"
    teacherId: str | None = Field(None, pattern=USER_ID)
    pin: str | None = Field(None, pattern=r"^\d{4,8}$")
    consent: bool = False
    userId: str | None = Field(None, pattern=USER_ID)

    @model_validator(mode="after")
    def _rules(self):
        if self.role in ("teacher", "admin") and not self.pin:
            raise ValueError("Teachers and admins need a PIN (4-8 digits)")
        if self.role == "student" and not self.consent:
            raise ValueError("Guardian consent is required to register a student")
        return self


class UserUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=40)
    avatar: str | None = Field(None, min_length=1, max_length=16)
    role: Role | None = None
    teacherId: str | None = Field(None, pattern=USER_ID)
    pin: str | None = Field(None, pattern=r"^\d{4,8}$")
    consent: bool | None = None


class ContentIn(BaseModel):
    subject: Subject
    level: Level
    prompt: str = Field(min_length=1, max_length=200)
    visual: str | None = Field(None, max_length=40)
    choices: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(min_length=2, max_length=4)
    answer: str = Field(min_length=1, max_length=60)

    @model_validator(mode="after")
    def _answer_in_choices(self):
        self.choices = [c.strip() for c in self.choices]
        self.answer = self.answer.strip()
        if len(set(self.choices)) != len(self.choices):
            raise ValueError("Choices must be different")
        if self.answer not in self.choices:
            raise ValueError("The answer must be one of the choices")
        return self


class AssignmentIn(BaseModel):
    studentId: str = Field(pattern=USER_ID)
    subject: Subject | None = None
    level: Level | None = None
    contentId: int | None = None
    active: bool = True

    @model_validator(mode="after")
    def _target(self):
        if self.subject is None and self.contentId is None:
            raise ValueError("Choose a subject or a question")
        return self


class AssignmentUpdate(BaseModel):
    subject: Subject | None = None
    level: Level | None = None
    clearLevel: bool = False
    contentId: int | None = None
    active: bool | None = None


class SettingsIn(BaseModel):
    allowGuest: bool
    schoolName: str = Field(min_length=1, max_length=60)


class LoginIn(BaseModel):
    userId: str = Field(pattern=USER_ID)
    pin: str = Field(pattern=r"^\d{4,8}$")


# ---- Helpers -----------------------------------------------------------------------------------


def new_user_id(db: Session) -> str:
    while True:
        uid = "MM-" + "".join(secrets.choice(ID_CHARS) for _ in range(4))
        if not db.get(Player, uid):
            return uid


def role_of(db: Session, user_id: str) -> str:
    prof = db.get(Profile, user_id)
    return prof.role if prof else "student"  # players created by Bluetooth before roles existed


def ensure_profile(db: Session, user_id: str) -> Profile:
    prof = db.get(Profile, user_id)
    if not prof:
        prof = Profile(user_id=user_id, role="student")
        db.add(prof)
    return prof


def user_out(db: Session, player: Player) -> dict:
    prof = db.get(Profile, player.user_id)
    teacher = db.get(Player, prof.teacher_id) if prof and prof.teacher_id else None
    return {
        "userId": player.user_id,
        "name": player.name,
        "avatar": player.avatar,
        "role": prof.role if prof else "student",
        "teacherId": prof.teacher_id if prof else None,
        "teacherName": teacher.name if teacher else None,
        "theme": prof.theme if prof else "default",
        "consent": prof.consent if prof else False,
        "hasPin": bool(prof and prof.pin_hash),
    }


def content_out(c: ContentItem, db: Session | None = None) -> dict:
    author = db.get(Player, c.created_by) if db else None
    return {
        "id": c.id,
        "subject": c.subject,
        "level": c.level,
        "prompt": c.prompt,
        "visual": c.visual,
        "choices": c.choices,
        "answer": c.answer,
        "createdBy": c.created_by,
        "createdByName": author.name if author else None,
        "updatedAt": c.updated_at.isoformat() if c.updated_at else None,
    }


def assignment_out(a: Assignment, db: Session) -> dict:
    student = db.get(Player, a.student_id)
    item = db.get(ContentItem, a.content_id) if a.content_id else None
    return {
        "id": a.id,
        "teacherId": a.teacher_id,
        "studentId": a.student_id,
        "studentName": student.name if student else a.student_id,
        "subject": a.subject,
        "level": a.level,
        "contentId": a.content_id,
        "contentPrompt": item.prompt if item else None,
        "active": a.active,
    }


def can_manage_student(db: Session, staff: Staff, student_id: str) -> None:
    prof = db.get(Profile, student_id)
    if not db.get(Player, student_id) or role_of(db, student_id) != "student":
        raise HTTPException(404, "Student not found")
    if staff.role != "admin" and (not prof or prof.teacher_id != staff.userId):
        raise HTTPException(403, "This student is not in your class")


def get_settings(db: Session) -> dict:
    row = db.get(SettingRow, "system")
    return {**DEFAULT_SETTINGS, **(row.value if row else {})}


def build_context(db: Session, user_id: str) -> dict:
    """The individual context that decides what the student interface shows."""
    player = db.get(Player, user_id)
    if not player:
        raise HTTPException(404, "Unknown user")
    info = user_out(db, player)
    comfort = {**DEFAULT_COMFORT, **(player.comfort or {})}
    ctx = {
        **info,
        "preferences": {
            "theme": info["theme"],
            "dwellMs": comfort["dwellMs"],
            "largeTargets": comfort["largeTargets"],
            "sounds": comfort["sounds"],
        },
        "subjects": SUBJECTS,
        "levels": {},
        "questions": [],
        "assignedByTeacher": False,
    }
    if info["role"] != "student":
        return ctx
    rows = db.scalars(
        select(Assignment).where(Assignment.student_id == user_id, Assignment.active.is_(True)).order_by(Assignment.id)
    ).all()
    if rows:
        ctx["assignedByTeacher"] = True
        ctx["subjects"] = [s for s in SUBJECTS if any(a.subject == s for a in rows)]
    for a in rows:
        if a.content_id is None and a.level:
            ctx["levels"][a.subject] = a.level
        if a.content_id is not None:
            item = db.get(ContentItem, a.content_id)
            if item:
                ctx["questions"].append(
                    {
                        "id": f"t{item.id}",
                        "subject": item.subject,
                        "level": item.level,
                        "prompt": item.prompt,
                        **({"visual": item.visual} if item.visual else {}),
                        "choices": item.choices,
                        "answer": item.answer,
                    }
                )
    return ctx


# ---- Routes ------------------------------------------------------------------------------------

router = APIRouter(prefix="/api", tags=["context"])


@router.get("/context/{user_id}")
def student_context(user_id: UserId):
    with Session(engine()) as db:
        return build_context(db, user_id)


@router.get("/settings")
def read_settings():
    with Session(engine()) as db:
        return get_settings(db)


@router.put("/settings")
def write_settings(body: SettingsIn, _: Annotated[Staff, Depends(require_admin)]):
    with Session(engine()) as db:
        row = db.get(SettingRow, "system")
        if row:
            row.value = body.model_dump()
        else:
            db.add(SettingRow(key="system", value=body.model_dump()))
        db.commit()
        return get_settings(db)


@router.get("/class")
def class_list():
    """Registered students (name, avatar, ID only) for the hand-hold "Who are you?" list."""
    with Session(engine()) as db:
        rows = db.scalars(select(Profile).where(Profile.role == "student")).all()
        players = [db.get(Player, p.user_id) for p in rows]
        return sorted(
            ({"userId": p.user_id, "name": p.name, "avatar": p.avatar} for p in players if p), key=lambda s: s["name"]
        )


@router.get("/staff")
def list_staff():
    """Names of teachers and admins for the sign-in screen (no PINs)."""
    with Session(engine()) as db:
        rows = db.scalars(select(Profile).where(Profile.role.in_(["teacher", "admin"]))).all()
        return [user_out(db, db.get(Player, p.user_id)) for p in rows if db.get(Player, p.user_id)]


@router.post("/auth/login")
def login(body: LoginIn):
    with Session(engine()) as db:
        prof, player = db.get(Profile, body.userId), db.get(Player, body.userId)
        if not prof or not player or prof.role not in ("teacher", "admin") or not check_pin(body.pin, prof.pin_hash):
            raise HTTPException(401, "Wrong user or PIN. Check the name and try again; an administrator can set a new PIN.")
        token = secrets.token_urlsafe(24)
        TOKENS[token] = body.userId
        return {"token": token, "user": user_out(db, player)}


@router.post("/auth/logout", status_code=204)
def logout(authorization: Annotated[str | None, Header()] = None):
    TOKENS.pop((authorization or "").removeprefix("Bearer ").strip(), None)


@router.get("/auth/me")
def me(staff: Annotated[Staff, Depends(current_staff)]):
    return staff


# Users (admin) ---------------------------------------------------------------------------------


@router.get("/users")
def list_users(staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        players = db.scalars(select(Player).order_by(Player.name)).all()
        out = [user_out(db, p) for p in players]
        if staff.role != "admin":  # teachers only need the teacher list for display
            out = [u for u in out if u["role"] != "admin"]
        return out


@router.post("/users", status_code=201)
def create_user(body: UserIn, _: Annotated[Staff, Depends(require_admin)]):
    with Session(engine()) as db:
        uid = body.userId or new_user_id(db)
        if db.get(Player, uid):
            raise HTTPException(409, "This UserID already exists")
        if body.teacherId and role_of(db, body.teacherId) != "teacher":
            raise HTTPException(400, "teacherId must be a teacher")
        db.add(Player(user_id=uid, name=body.name, avatar=body.avatar, comfort=None))
        db.flush()
        db.add(
            Profile(
                user_id=uid,
                role=body.role,
                teacher_id=body.teacherId if body.role == "student" else None,
                consent=body.consent,
                pin_hash=hash_pin(body.pin) if body.pin else None,
            )
        )
        db.commit()
        return user_out(db, db.get(Player, uid))


@router.put("/users/{user_id}")
def update_user(user_id: UserId, body: UserUpdate, staff: Annotated[Staff, Depends(require_admin)]):
    with Session(engine()) as db:
        player = db.get(Player, user_id)
        if not player:
            raise HTTPException(404, "User not found")
        prof = ensure_profile(db, user_id)
        new_role = body.role or prof.role
        if user_id == staff.userId and new_role != "admin":
            raise HTTPException(400, "You cannot remove your own admin role")
        if new_role in ("teacher", "admin") and not (body.pin or prof.pin_hash):
            raise HTTPException(400, "Teachers and admins need a PIN")
        if body.teacherId and role_of(db, body.teacherId) != "teacher":
            raise HTTPException(400, "teacherId must be a teacher")
        if body.name:
            player.name = body.name
        if body.avatar:
            player.avatar = body.avatar
        prof.role = new_role
        if "teacherId" in body.model_fields_set:
            prof.teacher_id = body.teacherId
        if new_role != "student":
            prof.teacher_id = None
        if body.pin:
            prof.pin_hash = hash_pin(body.pin)
        if body.consent is not None:
            prof.consent = body.consent
        db.commit()
        return user_out(db, player)


@router.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: UserId, staff: Annotated[Staff, Depends(require_admin)]):
    if user_id == staff.userId:
        raise HTTPException(400, "You cannot delete your own account")
    with Session(engine()) as db:
        if not db.get(Player, user_id):
            raise HTTPException(404, "User not found")
        db.execute(delete(Assignment).where((Assignment.student_id == user_id) | (Assignment.teacher_id == user_id)))
        db.execute(delete(GameRound).where(GameRound.user_id == user_id))
        db.execute(delete(SubjectProgressRow).where(SubjectProgressRow.user_id == user_id))
        for p in db.scalars(select(Profile).where(Profile.teacher_id == user_id)).all():
            p.teacher_id = None
        db.execute(delete(Profile).where(Profile.user_id == user_id))
        db.execute(delete(Player).where(Player.user_id == user_id))
        db.commit()
        for t, uid in list(TOKENS.items()):
            if uid == user_id:
                TOKENS.pop(t)
    # Deleting a user also deletes their face reference images (biometric data).
    from . import face

    face.GALLERY.forget(user_id)


# Students (teacher) ----------------------------------------------------------------------------


@router.get("/teacher/students")
def my_students(staff: Annotated[Staff, Depends(require_teacher)]):
    """The teacher's own students (an admin sees every student), with progress."""
    with Session(engine()) as db:
        q = select(Profile).where(Profile.role == "student")
        if staff.role != "admin":
            q = q.where(Profile.teacher_id == staff.userId)
        out = []
        for prof in db.scalars(q).all():
            player = db.get(Player, prof.user_id)
            if not player:
                continue
            progress = {
                r.category: {"level": r.level, "rounds": r.state.get("rounds", 0), "reason": r.state.get("reason", "")}
                for r in db.scalars(select(SubjectProgressRow).where(SubjectProgressRow.user_id == prof.user_id)).all()
            }
            rounds = db.scalars(
                select(GameRound).where(GameRound.user_id == prof.user_id).order_by(GameRound.id.desc()).limit(5)
            ).all()
            ctx = build_context(db, prof.user_id)
            out.append(
                {
                    **user_out(db, player),
                    "preferences": ctx["preferences"],
                    "progress": progress,
                    "recentRounds": [
                        {"category": r.category, "level": r.level, "correct": r.correct, "total": r.total, "at": r.finished_at.isoformat()}
                        for r in rounds
                    ],
                }
            )
        return sorted(out, key=lambda s: s["name"])


@router.put("/teacher/students/{user_id}/preferences")
def set_preferences(user_id: UserId, body: Preferences, staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        can_manage_student(db, staff, user_id)
        player = db.get(Player, user_id)
        prof = ensure_profile(db, user_id)
        prof.theme = body.theme
        player.comfort = {
            **DEFAULT_COMFORT,
            **(player.comfort or {}),
            "dwellMs": body.dwellMs,
            "largeTargets": body.largeTargets,
            "sounds": body.sounds,
        }
        player.updated_at = now()
        db.commit()
        return build_context(db, user_id)["preferences"]


# Content CRUD (teacher) ------------------------------------------------------------------------


def _own_item(db: Session, staff: Staff, item_id: int) -> ContentItem:
    item = db.get(ContentItem, item_id)
    if not item:
        raise HTTPException(404, "Question not found")
    if staff.role != "admin" and item.created_by != staff.userId:
        raise HTTPException(403, "You can only change your own questions")
    return item


@router.get("/content")
def list_content(_: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        return [content_out(c, db) for c in db.scalars(select(ContentItem).order_by(ContentItem.id)).all()]


@router.post("/content", status_code=201)
def create_content(body: ContentIn, staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        item = ContentItem(**body.model_dump(), created_by=staff.userId)
        db.add(item)
        db.commit()
        return content_out(item, db)


@router.put("/content/{item_id}")
def update_content(item_id: int, body: ContentIn, staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        item = _own_item(db, staff, item_id)
        for k, v in body.model_dump().items():
            setattr(item, k, v)
        # keep assignments of this question consistent with its subject
        for a in db.scalars(select(Assignment).where(Assignment.content_id == item_id)).all():
            a.subject = item.subject
        db.commit()
        return content_out(item, db)


@router.delete("/content/{item_id}", status_code=204)
def delete_content(item_id: int, staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        item = _own_item(db, staff, item_id)
        db.execute(delete(Assignment).where(Assignment.content_id == item_id))
        db.delete(item)
        db.commit()


# Assignments (teacher) -------------------------------------------------------------------------


@router.get("/assignments")
def list_assignments(staff: Annotated[Staff, Depends(require_teacher)], studentId: str | None = None):
    with Session(engine()) as db:
        q = select(Assignment).order_by(Assignment.id)
        if staff.role != "admin":
            q = q.where(Assignment.teacher_id == staff.userId)
        if studentId:
            q = q.where(Assignment.student_id == studentId)
        return [assignment_out(a, db) for a in db.scalars(q).all()]


@router.post("/assignments", status_code=201)
def create_assignment(body: AssignmentIn, staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        can_manage_student(db, staff, body.studentId)
        subject = body.subject
        if body.contentId is not None:
            item = db.get(ContentItem, body.contentId)
            if not item:
                raise HTTPException(404, "Question not found")
            subject = item.subject
        a = Assignment(
            teacher_id=staff.userId,
            student_id=body.studentId,
            subject=subject,
            level=body.level if body.contentId is None else None,
            content_id=body.contentId,
            active=body.active,
        )
        db.add(a)
        db.commit()
        return assignment_out(a, db)


def _own_assignment(db: Session, staff: Staff, assignment_id: int) -> Assignment:
    a = db.get(Assignment, assignment_id)
    if not a:
        raise HTTPException(404, "Assignment not found")
    if staff.role != "admin" and a.teacher_id != staff.userId:
        raise HTTPException(403, "This is not your assignment")
    return a


@router.put("/assignments/{assignment_id}")
def update_assignment(assignment_id: int, body: AssignmentUpdate, staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        a = _own_assignment(db, staff, assignment_id)
        if body.contentId is not None:
            item = db.get(ContentItem, body.contentId)
            if not item:
                raise HTTPException(404, "Question not found")
            a.content_id, a.subject, a.level = item.id, item.subject, None
        elif body.subject is not None and a.content_id is None:
            a.subject = body.subject
        if a.content_id is None:
            if body.clearLevel:
                a.level = None
            elif body.level is not None:
                a.level = body.level
        if body.active is not None:
            a.active = body.active
        db.commit()
        return assignment_out(a, db)


@router.delete("/assignments/{assignment_id}", status_code=204)
def delete_assignment(assignment_id: int, staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        db.delete(_own_assignment(db, staff, assignment_id))
        db.commit()
