"""Gesture classification.

Each session keeps a short window of recent frames. After every batch the classifiers look at
the new frames and may emit gesture events (sent to the client as `gesture` messages). Classifiers
may also report every movement they examined, accepted or not (sent as `movement` messages, for
developer diagnostics).

- `DollarPyClassifier`: trajectory gestures of the skeleton technique. Wrist paths are segmented
  into movements (app/trajectory.py), DollarPy picks the shape class (app/dollar.py) and the ordered
  path gives the direction (app/strokes.py, shared with the YOLO object technique). Output names:
  swipe_left/right/up/down, circle (the shared vocabulary) and wave_left/right (no app action).
  Uncertain matches are rejected with thresholds from app/gesture_templates/calibration.json.
- `RaisedHandRule`: the static raise_hand posture (wrist held above shoulder). Not DollarPy.

Scores are classifier-specific similarities, not probabilities.
"""

import json
from collections import deque
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any, Protocol

from .dollar import DollarMatcher, load_templates
from .strokes import StrokeRules, family_margin, is_return_stroke, recognize_stroke
from .realtime_schemas import CompactFrame
from .trajectory import MovementSegmenter, Segment, path_length, prepare, wrist_point

WINDOW_FRAMES = 90  # ~6 s at the client's ~15 fps send rate
MIN_VISIBILITY = 0.5
CALIBRATION_PATH = Path(__file__).resolve().parent / "gesture_templates" / "calibration.json"

# MediaPipe Pose indices (the person's own left/right).
L_SHOULDER, R_SHOULDER, L_WRIST, R_WRIST = 11, 12, 15, 16


@dataclass
class GestureEvent:
    name: str
    score: float | None  # classifier-specific similarity (not a probability); None for rules
    classifier: str
    t: float
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class SessionWindow:
    """Recent frames for one session, oldest first."""

    frames: deque[CompactFrame] = field(default_factory=lambda: deque(maxlen=WINDOW_FRAMES))
    total: int = 0

    def add(self, frames: list[CompactFrame]) -> None:
        self.frames.extend(frames)
        self.total += len(frames)


class GestureClassifier(Protocol):
    name: str
    implemented: bool

    def classify(self, window: SessionWindow, new_frames: list[CompactFrame]) -> list[GestureEvent]:
        """`window` already includes `new_frames` (the batch that just arrived)."""
        ...


# ---- DollarPy trajectory gestures -----------------------------------------------------------------

@dataclass(frozen=True)
class Thresholds:
    min_score: float = 0.6  # DollarPy similarity of the best class
    min_margin: float = 0.05  # best minus runner-up class score
    min_reversals: int = 2  # a wave must change horizontal direction at least twice
    min_duration_ms: float = 350
    min_path: float = 0.8  # shoulder widths travelled
    refractory_ms: float = 1500  # same gesture, same hand: ignore a repeat that starts this soon after
    rest_y: float = 1.25  # wrist this far below the shoulder line (shoulder widths) = arm at rest

    def rules(self) -> StrokeRules:
        return StrokeRules(min_score=self.min_score, min_margin=self.min_margin, min_reversals=self.min_reversals)


def load_thresholds(path: Path = CALIBRATION_PATH) -> Thresholds:
    """Thresholds chosen by tools/calibrate.py; defaults if the file is missing."""
    try:
        chosen = json.loads(path.read_text(encoding="utf-8"))["chosen"]
    except (FileNotFoundError, KeyError, json.JSONDecodeError):
        return Thresholds()
    return Thresholds(**{k: v for k, v in chosen.items() if k in Thresholds.__dataclass_fields__})


@lru_cache(maxsize=1)
def shared_matcher() -> DollarMatcher:
    """Templates are loaded once per process and shared (read-only) by all sessions."""
    templates, _ = load_templates()
    return DollarMatcher(templates)




@dataclass
class MovementReport:
    """What happened to one segmented movement (sent to the client for diagnostics)."""

    result: str  # recognized | rejected | suppressed | ignored
    side: str
    duration_ms: float
    reason: str | None = None
    gesture: str | None = None
    label: str | None = None  # best DollarPy template class
    score: float | None = None
    distance: float | None = None
    runner_up: str | None = None
    margin: float | None = None
    reversals: int | None = None
    points: int = 0
    end: str = "rest"
    t: float = 0.0

    def as_message(self) -> dict:
        return {
            "result": self.result, "side": self.side, "durationMs": round(self.duration_ms), "reason": self.reason,
            "gesture": self.gesture, "label": self.label, "score": self.score, "distance": self.distance,
            "runnerUp": self.runner_up, "margin": None if self.margin is None else round(self.margin, 4),
            "reversals": self.reversals, "points": self.points, "end": self.end, "t": self.t,
        }


class DollarPyClassifier:
    """Segments each wrist's path into movements and classifies them with DollarPy."""

    name = "dollarpy"
    implemented = True

    def __init__(self, matcher: DollarMatcher | None = None, thresholds: Thresholds | None = None, record=None):
        self.matcher = matcher or shared_matcher()
        self.th = thresholds or load_thresholds()
        self.segmenters = {side: MovementSegmenter(side) for side in ("left", "right")}
        self.last_emitted: dict[tuple[str, str], float] = {}
        self.last_swipe: dict[str, tuple[str, float]] = {}  # per hand: (gesture, end time)
        self.motion_gesture: dict[str, str | None] = {"left": None, "right": None}
        self.reports: list[MovementReport] = []
        self.record = record  # optional callback(segment, report) used to collect real recordings

    def classify(self, window: SessionWindow, new_frames: list[CompactFrame]) -> list[GestureEvent]:
        events: list[GestureEvent] = []
        for frame in new_frames:
            if frame.body is None:
                points = {"left": None, "right": None}  # body lost: lets segmenters time out
            elif frame.bodyFresh:
                points = {side: wrist_point(frame.body, side) for side in ("left", "right")}
            else:
                continue  # repeated body result: not a new sample
            for side, point in points.items():
                for segment in self.segmenters[side].push(frame.t, point):
                    event, report = self.evaluate(segment)
                    self.reports.append(report)
                    if self.record:
                        self.record(segment, report)
                    if event:
                        events.append(event)
        return events

    def drain_reports(self) -> list[dict]:
        out = [r.as_message() for r in self.reports]
        self.reports.clear()
        return out

    def evaluate(self, seg: Segment) -> tuple[GestureEvent | None, MovementReport]:
        th = self.th
        pts = prepare(seg.points)
        end_t = seg.samples[-1].t
        report = MovementReport("ignored", seg.side, seg.duration_ms, points=len(pts), end=seg.reason, t=end_t)
        previous = self.motion_gesture[seg.side] if seg.continued else None
        # A split segment hands its gesture on to the next part of the same continuous movement.
        self.motion_gesture[seg.side] = previous if seg.reason == "split" else None

        if seg.duration_ms < th.min_duration_ms or path_length(pts) < th.min_path:
            report.reason = "too_small"
            return None, report

        verdict = recognize_stroke(self.matcher, th.rules(), pts, mirrored=True, side=seg.side)
        match = verdict.match
        report.label, report.score, report.distance = match.label, match.score, match.distance
        report.runner_up, report.margin, report.reversals = match.runner_up, family_margin(match), verdict.reversals
        report.result = "rejected"
        if verdict.gesture is None:
            report.reason = verdict.reason
            return None, report
        # Skeleton-only guards: raising the arm from rest, or dropping it back to rest, is a vertical
        # line too, but it is how every movement starts and ends, so it must not scroll or confirm.
        if verdict.gesture == "swipe_up" and pts[0][1] > th.rest_y:
            report.reason = "arm_raised_from_rest"
            return None, report
        if verdict.gesture == "swipe_down" and pts[-1][1] > th.rest_y:
            report.reason = "arm_lowered_to_rest"
            return None, report

        gesture = verdict.gesture
        report.gesture = gesture
        if seg.reason == "split":
            self.motion_gesture[seg.side] = gesture
        if previous == gesture:
            report.result, report.reason = "suppressed", "same_continuous_movement"
            return None, report
        last = self.last_emitted.get((gesture, seg.side))
        if last is not None and seg.samples[0].t - last < th.refractory_ms:  # began soon after the last one
            report.result, report.reason = "suppressed", "refractory"
            return None, report

        if is_return_stroke(gesture, seg.samples[0].t, self.last_swipe.get(seg.side)):
            report.result, report.reason = "suppressed", "return_stroke"
            return None, report

        self.last_emitted[(gesture, seg.side)] = end_t
        if gesture.startswith("swipe_"):
            self.last_swipe[seg.side] = (gesture, end_t)
        report.result = "recognized"
        details = {
            "side": seg.side,
            "distance": match.distance,
            "margin": round(family_margin(match), 4),
            "durationMs": round(seg.duration_ms),
            "templateClass": match.label,
            "technique": "skeleton",
        }
        if verdict.direction:
            details["direction"] = verdict.direction
        if report.reversals is not None:
            details["reversals"] = report.reversals
        return GestureEvent(gesture, match.score, self.name, end_t, details), report


# ---- posture rule ----------------------------------------------------------------------------

class RaisedHandRule:
    """Emits `raise_hand` once when a wrist stays clearly above its shoulder for a few body samples."""

    name = "rule.raise_hand"
    implemented = True
    SIDES = {"left": (L_SHOULDER, L_WRIST), "right": (R_SHOULDER, R_WRIST)}

    def __init__(self, margin: float = 0.05, hold_samples: int = 3):
        self.margin = margin
        self.hold_samples = hold_samples
        self._streak = {"left": 0, "right": 0}
        self._raised = {"left": False, "right": False}

    def classify(self, window: SessionWindow, new_frames: list[CompactFrame]) -> list[GestureEvent]:
        events: list[GestureEvent] = []
        # Only frames carrying a new body result count as samples (the client repeats stale ones).
        for frame in (f for f in new_frames if f.body is not None and f.bodyFresh):
            for side, (s_i, w_i) in self.SIDES.items():
                shoulder, wrist = frame.body[s_i], frame.body[w_i]
                visible = shoulder[3] >= MIN_VISIBILITY and wrist[3] >= MIN_VISIBILITY
                up = visible and wrist[1] < shoulder[1] - self.margin  # image y grows downward
                self._streak[side] = self._streak[side] + 1 if up else 0
                if not up:
                    self._raised[side] = False
                elif self._streak[side] >= self.hold_samples and not self._raised[side]:
                    self._raised[side] = True
                    height = round(shoulder[1] - wrist[1], 3)
                    events.append(GestureEvent("raise_hand", None, self.name, frame.t, {"side": side, "heightAboveShoulder": height}))
        return events


def default_classifiers() -> list[GestureClassifier]:
    """A fresh set per session (each keeps per-session state)."""
    return [RaisedHandRule(), DollarPyClassifier()]
