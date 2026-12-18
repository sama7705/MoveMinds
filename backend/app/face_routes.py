"""HTTP API for face identification, staff-led registration and expression estimates.

The browser owns the camera and posts one JPEG (base64) per request.

  GET    /api/face/status          is DeepFace installed, how many users are registered
  POST   /api/face/identify        who is this? -> known student / known staff (PIN still needed) / Unknown User
  POST   /api/face/register        teacher/admin only, with consent: save one reference image
  GET    /api/face/registered      teacher/admin only: which users have reference images
  DELETE /api/face/{user_id}       teacher/admin only: delete a user's reference images
  POST   /api/face/expression      one expression observation (not stored)
"""

from __future__ import annotations

import base64
import binascii
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from . import face
from .context import USER_ID, Profile, Staff, UserId, require_teacher
from .progress import Player, engine
from .vision import decode_jpeg

router = APIRouter(prefix="/api/face", tags=["face"])
MAX_IMAGE_BYTES = 600 * 1024


class ImageIn(BaseModel):
    jpeg: str = Field(min_length=10, max_length=MAX_IMAGE_BYTES * 4 // 3 + 8)


class RegisterIn(ImageIn):
    userId: str = Field(pattern=USER_ID)
    consent: bool


def image_of(body: ImageIn):
    try:
        img = decode_jpeg(base64.b64decode(body.jpeg, validate=True))
    except (binascii.Error, ValueError):
        img = None
    if img is None:
        raise HTTPException(400, "Not a JPEG image")
    return img


def available() -> None:
    status = face.library_status()
    if not status["available"]:
        raise HTTPException(503, status["reason"])


@router.get("/status")
def status():
    lib = face.library_status()
    if not lib["available"]:
        return {**lib, "registered": None}
    return {**lib, "registered": face.GALLERY.counts(), "threshold": face.MATCH_DISTANCE, "model": face.MODEL}


@router.post("/identify")
async def identify(body: ImageIn):
    available()
    img = image_of(body)
    result = await run_in_threadpool(face.GALLERY.identify, img)
    if result["status"] != "known":
        if result["status"] == "unknown":
            result["label"] = "Unknown User"
        return result
    with Session(engine()) as db:
        player, prof = db.get(Player, result["userId"]), db.get(Profile, result["userId"])
        if not player or not prof or prof.role != result["role"]:
            # Reference images of a deleted user, or a role that changed: treat as unknown.
            return {"status": "unknown", "label": "Unknown User", "distance": result["distance"], "threshold": result["threshold"]}
        return {
            **result,
            "name": player.name,
            "avatar": player.avatar,
            # Face ID never signs staff in by itself: the client must still ask for the PIN.
            "requiresPin": prof.role in ("teacher", "admin"),
        }


@router.post("/register")
async def register(body: RegisterIn, staff: Annotated[Staff, Depends(require_teacher)]):
    available()
    if not body.consent:
        raise HTTPException(400, "Consent is required before a face can be registered")
    with Session(engine()) as db:
        player, prof = db.get(Player, body.userId), db.get(Profile, body.userId)
        if not player or not prof:
            raise HTTPException(404, "No such user")
        if staff.role != "admin" and prof.role != "student" and body.userId != staff.userId:
            raise HTTPException(403, "Teachers can register students and themselves; an admin registers other staff")
        if prof.role == "student" and not prof.consent:
            raise HTTPException(400, "This student has no guardian consent on file (Admin → Users)")
        role = prof.role
    img = image_of(body)
    result = await run_in_threadpool(face.GALLERY.register, body.userId, role, img)
    if not result["saved"]:
        raise HTTPException(422, "No face found" if result["reason"] == "no_face" else "More than one face in the picture")
    return {**result, "userId": body.userId, "role": role}


@router.get("/registered")
def registered(_: Annotated[Staff, Depends(require_teacher)]):
    return face.GALLERY.registered()


@router.delete("/{user_id}", status_code=204)
def forget(user_id: UserId, staff: Annotated[Staff, Depends(require_teacher)]):
    with Session(engine()) as db:
        prof = db.get(Profile, user_id)
        if staff.role != "admin" and prof is not None and prof.role != "student" and user_id != staff.userId:
            raise HTTPException(403, "Only an admin can delete another staff member's face")
    if not face.GALLERY.forget(user_id):
        raise HTTPException(404, "No face registered for this user")


@router.post("/expression")
async def expression(body: ImageIn):
    available()
    img = image_of(body)
    return await run_in_threadpool(face.estimate_expression, img)
