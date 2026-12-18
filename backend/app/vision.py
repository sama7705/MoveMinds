"""Object interaction technique: YOLO detection + tracking → object-centre trajectory → DollarPy.

    browser camera ─JPEG─► /ws/vision ─► YOLO11n detect ─► centroid tracker (IDs) ─► locked object's centre path
        ─► movement segmentation ─► DollarPy shape + direction (app/strokes.py) ─► gesture event

Course material: lab/YOLOV11.ipynb (Ultralytics `YOLO("yolo11n.pt")`, `model.predict`). The
pretrained COCO model is used as is (no training). Persistent IDs come from a small centroid tracker
(`CentroidTracker`): Ultralytics' ByteTrack matches boxes by overlap (IoU), and in testing it dropped
a hand-held object during a fast swipe at ~8 frames/s because consecutive boxes hardly overlap.
Matching by nearest centre (gated by the object's size) keeps the same ID through the swipe. The browser stays the only owner of the webcam; it sends ~8 small frames per second only
while object mode is on.

Handled cases:
- several objects: all are drawn, but only ONE locked track drives gestures (the most confident at
  lock time); it stays locked until it has been missing for `release_ms`.
- tracking loss: the trajectory ends ("lost") and the lock is released after `release_ms`.
- stationary object: speed never reaches `start_speed`, so no movement is segmented.
- invalid / uncertain trajectories: rejected by DollarPy score, family margin, straightness.
- repeats: the same gesture is ignored if it starts within `refractory_ms` of the previous one, and an
  opposite swipe right after a swipe is the object being brought back ("return stroke"), not a command.
"""

import base64
import math
import os
import time
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from threading import Lock
from typing import Any

from .classifier import MovementReport, shared_matcher
from .strokes import StrokeRules, family_margin, is_return_stroke, recognize_stroke
from .trajectory import MovementSegmenter, Segment, path_length, smooth, trim_still_ends

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
MODEL_PATH = Path(os.environ.get("MOVEMIND_YOLO_MODEL", MODELS_DIR / "yolo11n.pt"))
# COCO classes a child can easily hold up and move (pretrained yolo11n knows all of them).
DEFAULT_CLASSES = ("sports ball", "apple", "orange", "bottle", "cup")
TARGET_CLASSES = tuple(c.strip() for c in os.environ.get("MOVEMIND_YOLO_CLASSES", ",".join(DEFAULT_CLASSES)).split(",") if c.strip())


@dataclass(frozen=True)
class ObjectRules:
    min_conf: float = 0.25  # detections below this are ignored (Ultralytics default)
    lock_conf: float = 0.40  # a NEW object must be at least this confident to be locked
    release_ms: float = 800  # locked object missing this long → lock released
    min_duration_ms: float = 250
    min_path: float = 0.25  # in frame heights
    trim_offset: float = 0.03  # resting jitter at both ends, in frame heights
    refractory_ms: float = 1200
    stroke: StrokeRules = StrokeRules(min_score=0.6, min_margin=0.15)


def library_status() -> dict:
    try:
        import ultralytics  # noqa: F401
    except ImportError:
        return {"available": False, "reason": "ultralytics not installed: pip install -r requirements-vision.txt"}
    if not MODEL_PATH.exists():
        return {"available": False, "reason": f"model missing: run python -m tools.download_models ({MODEL_PATH.name})"}
    return {"available": True, "model": MODEL_PATH.name, "classes": list(TARGET_CLASSES)}


_load_lock = Lock()


def load_model():
    """One YOLO instance per session (sessions never share predictor state)."""
    from ultralytics import YOLO

    with _load_lock:
        return YOLO(str(MODEL_PATH))


def decode_jpeg(data: bytes):
    import cv2
    import numpy as np

    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)


class CentroidTracker:
    """Gives each detected object a persistent ID by matching it to the nearest previous centre.

    A detection continues a track when it has the same label and its centre is within
    `gate` × (the track's box size) of the track's last centre. Tracks unseen for `max_missing_ms`
    are dropped. Greedy matching, most confident detections first.
    """

    def __init__(self, gate: float = 2.5, max_missing_ms: float = 800):
        self.gate = gate
        self.max_missing_ms = max_missing_ms
        self.tracks: dict[int, dict] = {}  # id -> {cx, cy, size, label, t}
        self.next_id = 1

    def assign(self, objects: list[dict], t: float, aspect: float) -> None:
        self.tracks = {i: tr for i, tr in self.tracks.items() if t - tr["t"] <= self.max_missing_ms}
        free = set(self.tracks)
        for o in sorted(objects, key=lambda o: -o["conf"]):
            x1, y1, x2, y2 = o["box"]
            cx, cy = (x1 + x2) / 2 * aspect, (y1 + y2) / 2
            size = max((x2 - x1) * aspect, y2 - y1)
            best, best_d = None, None
            for i in free:
                tr = self.tracks[i]
                d = math.hypot(cx - tr["cx"], cy - tr["cy"])
                if tr["label"] == o["label"] and d <= self.gate * max(tr["size"], size) and (best_d is None or d < best_d):
                    best, best_d = i, d
            if best is None:
                best = self.next_id
                self.next_id += 1
            else:
                free.discard(best)
            self.tracks[best] = {"cx": cx, "cy": cy, "size": size, "label": o["label"], "t": t}
            o["id"] = best


@dataclass
class ObjectSession:
    """One browser session in object mode."""

    model: Any = None
    rules: ObjectRules = field(default_factory=ObjectRules)
    locked_id: int | None = None
    locked_label: str | None = None
    last_seen_ms: float | None = None
    segmenter: MovementSegmenter = field(default_factory=lambda: MovementSegmenter(
        "object", start_speed=0.5, stop_speed=0.2, rest_ms=250, max_ms=2500, lost_ms=500, speed_window_ms=250, preroll_ms=150))
    trail: deque = field(default_factory=lambda: deque(maxlen=40))
    last_emitted: dict = field(default_factory=dict)
    last_swipe: tuple[str, float] | None = None
    class_ids: list[int] | None = None
    frames: int = 0
    tracker: CentroidTracker = field(default_factory=CentroidTracker)

    # ---- detection -----------------------------------------------------------------------------
    def detect(self, image) -> tuple[list[dict], float]:
        """Runs YOLO tracking on one BGR frame. Returns objects with normalised boxes."""
        if self.model is None:
            self.model = load_model()
            names = self.model.names
            self.class_ids = [i for i, n in names.items() if n in TARGET_CLASSES] or None
        h, w = image.shape[:2]
        started = time.perf_counter()
        result = self.model.predict(image, classes=self.class_ids, conf=self.rules.min_conf, imgsz=320, verbose=False)[0]
        ms = (time.perf_counter() - started) * 1000
        objects = []
        boxes = result.boxes
        if boxes is not None and len(boxes):
            for xyxy, conf, cls in zip(boxes.xyxy.tolist(), boxes.conf.tolist(), boxes.cls.tolist()):
                x1, y1, x2, y2 = xyxy
                objects.append({
                    "id": None,
                    "label": self.model.names[int(cls)],
                    "conf": round(float(conf), 3),
                    "box": [round(x1 / w, 4), round(y1 / h, 4), round(x2 / w, 4), round(y2 / h, 4)],
                })
        return objects, ms

    # ---- tracking + gestures -------------------------------------------------------------------
    def update(self, objects: list[dict], t: float, aspect: float) -> tuple[dict, list[dict], list[dict]]:
        """Chooses/keeps the locked object, extends its trajectory and classifies finished movements.

        Returns (state message, gesture messages, movement reports). `aspect` = width / height, so the
        trajectory is in frame-height units on both axes (a circle stays round).
        """
        self.frames += 1
        r = self.rules
        locked = next((o for o in objects if o["id"] is not None and o["id"] == self.locked_id), None)
        status = "tracking"
        if locked is None:
            if self.locked_id is not None and self.last_seen_ms is not None and t - self.last_seen_ms <= r.release_ms:
                status = "lost"  # briefly missing: keep the lock, the trajectory pauses
            else:
                self.locked_id = self.locked_label = None
                candidates = [o for o in objects if o["id"] is not None and o["conf"] >= r.lock_conf]
                if candidates:
                    best = max(candidates, key=lambda o: o["conf"] * (o["box"][2] - o["box"][0]) * (o["box"][3] - o["box"][1]))
                    self.locked_id, self.locked_label, locked = best["id"], best["label"], best
                    self.trail.clear()
                else:
                    status = "searching"

        point = None
        if locked is not None:
            self.last_seen_ms = t
            x1, y1, x2, y2 = locked["box"]
            cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
            point = (cx * aspect, cy)  # frame-height units
            self.trail.append([round(cx, 4), round(cy, 4)])

        gestures, reports = [], []
        for seg in self.segmenter.push(t, point):
            gesture, report = self.evaluate(seg)
            reports.append(report.as_message())
            if gesture:
                gestures.append(gesture)

        state = {
            "type": "detections",
            "t": t,
            "objects": objects,
            "lockedId": self.locked_id,
            "lockedLabel": self.locked_label,
            "status": status,
            "moving": self.segmenter.moving,
            "trail": list(self.trail),
        }
        return state, gestures, reports

    def evaluate(self, seg: Segment) -> tuple[dict | None, MovementReport]:
        r = self.rules
        pts = smooth(trim_still_ends(seg.points, r.trim_offset))
        end_t = seg.samples[-1].t
        report = MovementReport("ignored", "object", seg.duration_ms, points=len(pts), end=seg.reason, t=end_t)
        if seg.duration_ms < r.min_duration_ms or path_length(pts) < r.min_path:
            report.reason = "too_small"
            return None, report
        verdict = recognize_stroke(shared_matcher(), r.stroke, pts, mirrored=True, side="object")
        m = verdict.match
        report.label, report.score, report.distance = m.label, m.score, m.distance
        report.runner_up, report.margin, report.reversals = m.runner_up, family_margin(m), verdict.reversals
        report.result = "rejected"
        if verdict.gesture is None:
            report.reason = verdict.reason
            return None, report
        report.gesture = verdict.gesture
        last = self.last_emitted.get(verdict.gesture)
        if last is not None and seg.samples[0].t - last < r.refractory_ms:
            report.result, report.reason = "suppressed", "refractory"
            return None, report
        if is_return_stroke(verdict.gesture, seg.samples[0].t, self.last_swipe):
            report.result, report.reason = "suppressed", "return_stroke"
            return None, report
        self.last_emitted[verdict.gesture] = end_t
        if verdict.gesture.startswith("swipe_"):
            self.last_swipe = (verdict.gesture, end_t)
        report.result = "recognized"
        return {
            "type": "gesture",
            "name": verdict.gesture,
            "score": m.score,
            "classifier": "dollarpy",
            "t": end_t,
            "details": {
                "technique": "object",
                "trackId": self.locked_id,
                "object": self.locked_label,
                "templateClass": m.label,
                "distance": m.distance,
                "margin": round(family_margin(m), 4),
                "durationMs": round(seg.duration_ms),
                "direction": verdict.direction,
                **({"reversals": verdict.reversals} if verdict.reversals is not None else {}),
            },
        }, report

    def process_jpeg(self, b64: str, t: float) -> tuple[dict, list[dict], list[dict]]:
        image = decode_jpeg(base64.b64decode(b64))
        if image is None:
            raise ValueError("frame is not a JPEG image")
        objects, ms = self.detect(image)
        h, w = image.shape[:2]
        self.tracker.assign(objects, t, w / h)
        state, gestures, reports = self.update(objects, t, w / h)
        state["inferenceMs"] = round(ms, 1)
        state["frame"] = {"width": w, "height": h}
        return state, gestures, reports
