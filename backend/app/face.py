"""Face identification and facial-expression estimation, run locally with DeepFace.

Course material: `facial-expression.ipynb` (DeepFace.analyze, emotion). The course has no face
*identification* lab, so identification uses the same library: DeepFace.represent with the small
SFace model (OpenCV detector) and cosine distance, DeepFace's own verification metric.

Privacy rules this module follows:
- Reference images live in `registered_faces/{students,teachers,admins}/<user id>/` (gitignored),
  or MOVEMIND_FACES_DIR. Embeddings are kept in memory only; nothing is written to the database.
- Images are never sent to an outside service: DeepFace runs on this machine.
- Identification only *suggests* who is in front of the camera. A student is opened with their
  context; a teacher or admin still has to type their PIN. Unknown faces get no access.
- Expressions are uncertain observations: they are returned per request, never stored and never
  used for grading.
"""

from __future__ import annotations

import os
import shutil
import sys
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import numpy as np

BACKEND = Path(__file__).resolve().parent.parent
FACES_DIR = Path(os.environ.get("MOVEMIND_FACES_DIR", BACKEND / "registered_faces"))
ROLE_DIRS = {"student": "students", "teacher": "teachers", "admin": "admins"}
MODEL = "SFace"
DETECTOR = "opencv"
# DeepFace's verification threshold for SFace + cosine is 0.593; we stay a little stricter so a
# look-alike is more likely to be "Unknown User" than someone else.
MATCH_DISTANCE = 0.55
MIN_FACE_CONFIDENCE = 0.5
MIN_FACE_PX = 48  # smaller faces are too far away to identify reliably
MAX_IMAGES_PER_USER = 5

# (image BGR) -> list of {"box": (x, y, w, h), "confidence": float, "embedding": np.ndarray}
Embedder = Callable[[np.ndarray], list[dict]]
# (image BGR) -> list of {"box": ..., "emotion": {name: percent}, "dominant": str}
ExpressionModel = Callable[[np.ndarray], list[dict]]


def library_status() -> dict:
    try:
        import deepface  # noqa: F401
    except Exception as exc:  # pragma: no cover - depends on the machine
        return {"available": False, "reason": f"deepface not installed ({exc.__class__.__name__}); pip install -r requirements-face.txt"}
    return {"available": True, "reason": None}


def _safe_console() -> None:
    # DeepFace logs emoji; a Windows cp1252 console would raise UnicodeEncodeError mid-request.
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(errors="replace")  # type: ignore[attr-defined]
        except Exception:
            pass


def deepface_embedder(image: np.ndarray) -> list[dict]:
    _safe_console()
    from deepface import DeepFace

    faces = DeepFace.represent(image, model_name=MODEL, detector_backend=DETECTOR, enforce_detection=False)
    out = []
    for f in faces:
        a = f["facial_area"]
        out.append({
            "box": (a["x"], a["y"], a["w"], a["h"]),
            "confidence": float(f.get("face_confidence") or 0),
            "embedding": np.asarray(f["embedding"], dtype=np.float32),
        })
    return out


def deepface_expression(image: np.ndarray) -> list[dict]:
    _safe_console()
    from deepface import DeepFace

    res = DeepFace.analyze(image, actions=["emotion"], detector_backend=DETECTOR, enforce_detection=False, silent=True)
    out = []
    for r in res:
        a = r["region"]
        out.append({
            "box": (a["x"], a["y"], a["w"], a["h"]),
            "confidence": float(r.get("face_confidence") or 0),
            "emotion": {k: round(float(v), 1) for k, v in r["emotion"].items()},
            "dominant": r["dominant_emotion"],
        })
    return out


def real_faces(faces: list[dict], image: np.ndarray) -> list[dict]:
    """With enforce_detection=False DeepFace returns the whole image when it finds no face."""
    h, w = image.shape[:2]
    keep = []
    for f in faces:
        x, y, fw, fh = f["box"]
        whole_image = fw >= w * 0.95 and fh >= h * 0.95
        if whole_image or f["confidence"] < MIN_FACE_CONFIDENCE or min(fw, fh) < MIN_FACE_PX:
            continue
        keep.append(f)
    return keep


def cosine_distance(a: np.ndarray, b: np.ndarray) -> float:
    return float(1 - np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))


@dataclass
class Gallery:
    """Registered users' face embeddings, built from the reference images on disk."""

    root: Path = FACES_DIR
    embedder: Embedder = deepface_embedder
    entries: dict[str, dict] = field(default_factory=dict)  # user id -> {role, embeddings}
    loaded: bool = False
    lock: threading.Lock = field(default_factory=threading.Lock)

    def load(self) -> None:
        import cv2

        entries: dict[str, dict] = {}
        for role, folder in ROLE_DIRS.items():
            for user_dir in sorted((self.root / folder).glob("MM-*")) if (self.root / folder).exists() else []:
                embs = []
                for img_path in sorted(user_dir.glob("*.jpg")):
                    img = cv2.imread(str(img_path))
                    faces = real_faces(self.embedder(img), img) if img is not None else []
                    if len(faces) == 1:
                        embs.append(faces[0]["embedding"])
                if embs:
                    entries[user_dir.name] = {"role": role, "embeddings": embs}
        with self.lock:
            self.entries, self.loaded = entries, True

    def ensure_loaded(self) -> None:
        if not self.loaded:
            self.load()

    def counts(self) -> dict[str, int]:
        self.ensure_loaded()
        c = {r: 0 for r in ROLE_DIRS}
        for e in self.entries.values():
            c[e["role"]] += 1
        return c

    def identify(self, image: np.ndarray) -> dict:
        """-> {status: known|unknown|no_face|several_faces, userId?, role?, distance?, box?}"""
        self.ensure_loaded()
        faces = real_faces(self.embedder(image), image)
        if not faces:
            return {"status": "no_face"}
        if len(faces) > 1:
            return {"status": "several_faces", "faces": len(faces)}
        face = faces[0]
        best_id, best_d = None, 9.0
        with self.lock:
            for user_id, e in self.entries.items():
                d = min(cosine_distance(face["embedding"], emb) for emb in e["embeddings"])
                if d < best_d:
                    best_id, best_d = user_id, d
            role = self.entries[best_id]["role"] if best_id else None
        result = {"box": list(face["box"]), "distance": round(best_d, 3) if best_id else None, "threshold": MATCH_DISTANCE}
        if best_id is None or best_d > MATCH_DISTANCE:
            return {"status": "unknown", **result}
        return {"status": "known", "userId": best_id, "role": role, **result}

    def register(self, user_id: str, role: str, image: np.ndarray) -> dict:
        import cv2

        faces = real_faces(self.embedder(image), image)
        if len(faces) != 1:
            return {"saved": False, "reason": "no_face" if not faces else "several_faces"}
        self.ensure_loaded()
        user_dir = self.root / ROLE_DIRS[role] / user_id
        user_dir.mkdir(parents=True, exist_ok=True)
        existing = sorted(user_dir.glob("*.jpg"))
        for old in existing[: max(0, len(existing) - MAX_IMAGES_PER_USER + 1)]:
            old.unlink()  # keep at most MAX_IMAGES_PER_USER reference images
        cv2.imwrite(str(user_dir / f"{int(time.time() * 1000)}.jpg"), image)
        with self.lock:
            e = self.entries.setdefault(user_id, {"role": role, "embeddings": []})
            e["role"] = role
            e["embeddings"] = (e["embeddings"] + [faces[0]["embedding"]])[-MAX_IMAGES_PER_USER:]
            images = len(e["embeddings"])
        return {"saved": True, "images": images, "box": list(faces[0]["box"])}

    def forget(self, user_id: str) -> bool:
        found = False
        for folder in ROLE_DIRS.values():
            d = self.root / folder / user_id
            if d.exists():
                shutil.rmtree(d)
                found = True
        with self.lock:
            found = self.entries.pop(user_id, None) is not None or found
        return found

    def registered(self) -> dict[str, int]:
        self.ensure_loaded()
        with self.lock:
            return {uid: len(e["embeddings"]) for uid, e in self.entries.items()}


# Expression -----------------------------------------------------------------------------------

# DeepFace's 7 classes mapped to the 4 states the student interface adapts to.
EXPRESSION_GROUPS = {
    "happy": "happy",
    "sad": "sad",
    "fear": "sad",
    "angry": "angry",
    "disgust": "angry",
    "neutral": "neutral",
    "surprise": "neutral",
}


def estimate_expression(image: np.ndarray, model: ExpressionModel = deepface_expression) -> dict:
    """One observation. The client smooths over time (stability window + cooldown) before adapting."""
    faces = real_faces(model(image), image)
    if not faces:
        return {"face": False}
    face = max(faces, key=lambda f: f["box"][2] * f["box"][3])  # the child nearest the screen
    dominant = face["dominant"]
    return {
        "face": True,
        "raw": dominant,
        "state": EXPRESSION_GROUPS.get(dominant, "neutral"),
        "confidence": round(face["emotion"].get(dominant, 0) / 100, 3),
        "scores": face["emotion"],
        "box": list(face["box"]),
    }


GALLERY = Gallery()


def warm_up() -> None:
    """Downloads/loads the DeepFace weights once (python -m tools.download_models --face)."""
    blank = np.zeros((160, 160, 3), dtype=np.uint8)
    deepface_embedder(blank)
    deepface_expression(blank)
