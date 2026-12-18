"""Face identification, staff-led registration and expression estimates.

Most tests use a stand-in embedder (the "face" is a coloured square, its colour is the embedding)
so no real faces are needed. One test runs the real DeepFace model on a public sample photo that
ships with ultralytics; it is skipped when DeepFace or its weights are not installed.
"""

import base64
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app import context, face, progress
from app.main import app
from tools.init_db import DEMO_USERS, add_user

ADMIN_PIN, TEACHER_PIN = "2468", "1357"
COLOURS = {"A": (40, 200, 40), "B": (200, 40, 40), "T": (40, 40, 200), "X": (200, 200, 40)}


def picture(who: str | None, faces: int = 1) -> np.ndarray:
    """A 320x240 frame with `faces` coloured squares (a 'face' of person `who`)."""
    img = np.full((240, 320, 3), 128, np.uint8)
    for i in range(faces if who else 0):
        x = 40 + i * 140
        img[60:180, x : x + 120] = COLOURS[who]
    return img


def fake_embedder(img: np.ndarray) -> list[dict]:
    out = []
    for x in (40, 180):
        patch = img[60:180, x : x + 120].reshape(-1, 3)
        if (patch != 128).any():
            colour = patch.mean(axis=0).astype(np.float32)
            out.append({"box": (x, 60, 120, 120), "confidence": 0.95, "embedding": colour - 100})
    return out or [{"box": (0, 0, img.shape[1], img.shape[0]), "confidence": 0.0, "embedding": np.ones(3, np.float32)}]


def b64(img: np.ndarray) -> str:
    return base64.b64encode(cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 95])[1].tobytes()).decode()


@pytest.fixture
def client(tmp_path, monkeypatch):
    progress.configure(f"sqlite:///{tmp_path / 'test.db'}")
    with Session(progress.engine()) as s:
        for u in DEMO_USERS:
            add_user(s, *u)
        s.commit()
    context.TOKENS.clear()
    monkeypatch.setattr(face, "GALLERY", face.Gallery(root=tmp_path / "registered_faces", embedder=fake_embedder))
    yield TestClient(app)
    progress.configure(f"sqlite:///{tmp_path / 'other.db'}")


def login(client, user_id, pin):
    r = client.post("/api/auth/login", json={"userId": user_id, "pin": pin})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def register(client, headers, user_id, who, consent=True):
    return client.post("/api/face/register", json={"userId": user_id, "jpeg": b64(picture(who)), "consent": consent}, headers=headers)


def identify(client, img):
    r = client.post("/api/face/identify", json={"jpeg": b64(img)})
    assert r.status_code == 200, r.text
    return r.json()


def test_unknown_face_is_unknown_user_and_gets_no_access(client):
    out = identify(client, picture("X"))
    assert out["status"] == "unknown" and out["label"] == "Unknown User"
    assert "userId" not in out and "token" not in out


def test_registration_needs_a_signed_in_teacher_and_consent(client):
    assert register(client, {}, "MM-STDA", "A").status_code == 401  # nobody signed in
    teacher = login(client, "MM-TCH1", TEACHER_PIN)
    assert register(client, teacher, "MM-STDA", "A", consent=False).status_code == 400
    assert not (face.GALLERY.root / "students" / "MM-STDA").exists()


def test_register_then_identify_a_student_opens_their_profile(client):
    teacher = login(client, "MM-TCH1", TEACHER_PIN)
    r = register(client, teacher, "MM-STDA", "A")
    assert r.status_code == 200 and r.json()["role"] == "student"
    assert len(list((face.GALLERY.root / "students" / "MM-STDA").glob("*.jpg"))) == 1  # saved in the role folder

    out = identify(client, picture("A"))  # verify
    assert out["status"] == "known" and out["userId"] == "MM-STDA" and out["name"] == "Student A"
    assert out["requiresPin"] is False
    ctx = client.get(f"/api/context/{out['userId']}").json()  # the student interface then loads the context
    assert ctx["theme"] == "mint"
    assert identify(client, picture("B"))["status"] == "unknown"  # another child is not Student A


def test_a_known_teacher_still_needs_the_pin(client):
    admin = login(client, "MM-ADM1", ADMIN_PIN)
    assert register(client, admin, "MM-TCH1", "T").status_code == 200
    context.TOKENS.clear()
    out = identify(client, picture("T"))
    assert out["status"] == "known" and out["role"] == "teacher" and out["requiresPin"] is True
    assert "token" not in out
    assert client.get("/api/content").status_code == 401  # face alone does not sign in
    assert (face.GALLERY.root / "teachers" / "MM-TCH1").exists()


def test_teacher_cannot_register_another_staff_member(client):
    teacher = login(client, "MM-TCH1", TEACHER_PIN)
    assert register(client, teacher, "MM-ADM1", "T").status_code == 403


def test_no_face_or_several_faces_are_refused(client):
    teacher = login(client, "MM-TCH1", TEACHER_PIN)
    r = client.post("/api/face/register", json={"userId": "MM-STDA", "jpeg": b64(picture(None)), "consent": True}, headers=teacher)
    assert r.status_code == 422
    r = client.post("/api/face/register", json={"userId": "MM-STDA", "jpeg": b64(picture("A", faces=2)), "consent": True}, headers=teacher)
    assert r.status_code == 422
    assert identify(client, picture(None))["status"] == "no_face"
    assert identify(client, picture("A", faces=2))["status"] == "several_faces"


def test_forgetting_a_face_and_deleting_a_user_remove_the_images(client):
    teacher = login(client, "MM-TCH1", TEACHER_PIN)
    register(client, teacher, "MM-STDA", "A")
    register(client, teacher, "MM-STDB", "B")
    assert client.delete("/api/face/MM-STDA", headers=teacher).status_code == 204
    assert not (face.GALLERY.root / "students" / "MM-STDA").exists()
    assert identify(client, picture("A"))["status"] == "unknown"

    admin = login(client, "MM-ADM1", ADMIN_PIN)
    assert client.delete("/api/users/MM-STDB", headers=admin).status_code == 204
    assert not (face.GALLERY.root / "students" / "MM-STDB").exists()


def test_gallery_reloads_from_disk_after_a_restart(client, tmp_path):
    teacher = login(client, "MM-TCH1", TEACHER_PIN)
    register(client, teacher, "MM-STDA", "A")
    fresh = face.Gallery(root=face.GALLERY.root, embedder=fake_embedder)
    assert fresh.identify(picture("A"))["userId"] == "MM-STDA"


def test_bad_image_is_refused(client):
    assert client.post("/api/face/identify", json={"jpeg": "bm90IGFuIGltYWdl"}).status_code == 400


def test_expression_groups_and_no_face(client, monkeypatch):
    def fake_model(img):
        return [{"box": (40, 60, 120, 120), "confidence": 0.9, "emotion": {"fear": 70.0, "neutral": 30.0}, "dominant": "fear"}]

    out = face.estimate_expression(picture("A"), model=fake_model)
    assert out["state"] == "sad" and out["raw"] == "fear" and out["confidence"] == 0.7
    whole = [{"box": (0, 0, 320, 240), "confidence": 0.0, "emotion": {"neutral": 99.0}, "dominant": "neutral"}]
    assert face.estimate_expression(picture(None), model=lambda img: whole) == {"face": False}


def deepface_ready() -> bool:
    weights = Path.home() / ".deepface" / "weights" / "face_recognition_sface_2021dec.onnx"
    return face.library_status()["available"] and weights.exists()


@pytest.mark.skipif(not deepface_ready(), reason="DeepFace / SFace weights not installed")
def test_real_deepface_matches_the_same_person_and_not_another(tmp_path):
    """Public sample photos from ultralytics (adult footballers), not participants."""
    import ultralytics

    img = cv2.imread(str(Path(ultralytics.__file__).parent / "assets" / "zidane.jpg"))
    g = face.Gallery(root=tmp_path / "faces")
    reg = g.register("MM-TEST", "student", img)
    assert reg["saved"], reg
    x, y, w, h = reg["box"]
    # The same photo shifted and slightly darker must match the registered person.
    shifted = np.roll(cv2.convertScaleAbs(img, alpha=0.9, beta=0), 40, axis=1)
    assert g.identify(shifted)["status"] == "known"
    # The other person in the photo must not.
    other = img.copy()
    other[max(0, y - 20) : y + h + 20, max(0, x - 20) : x + w + 20] = 0
    res = g.identify(other)
    assert res["status"] in ("unknown", "no_face"), res
