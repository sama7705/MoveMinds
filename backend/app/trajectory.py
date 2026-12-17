"""Wrist trajectories from MediaPipe Pose landmarks, and movement segmentation.

Coordinates: each wrist position is expressed relative to the shoulders, so the same movement
gives the same numbers whether the child is near or far from the camera:
    origin = shoulder midpoint, unit = shoulder width
    x grows toward the image's right (raw, un-mirrored camera space), y grows downward.

Segmentation (per wrist): a movement starts when the smoothed wrist speed rises above
`start_speed` and ends when it stays below `stop_speed` for `rest_ms` (or the wrist is lost,
or the movement runs longer than `max_ms`, in which case it is split and continues).
"""

import math
from collections import deque
from dataclasses import dataclass, field
from typing import Literal, Sequence

MIN_VISIBILITY = 0.5
L_SHOULDER, R_SHOULDER, L_WRIST, R_WRIST = 11, 12, 15, 16
WRIST = {"left": L_WRIST, "right": R_WRIST}

Side = Literal["left", "right"]
Point = tuple[float, float]


@dataclass
class Sample:
    t: float  # ms (client clock)
    x: float
    y: float


def wrist_point(body: Sequence[Sequence[float]], side: Side) -> Point | None:
    """Shoulder-normalised wrist position, or None when the wrist or shoulders are not visible."""
    ls, rs, w = body[L_SHOULDER], body[R_SHOULDER], body[WRIST[side]]
    if min(ls[3], rs[3], w[3]) < MIN_VISIBILITY:
        return None
    width = math.hypot(ls[0] - rs[0], ls[1] - rs[1])
    if width < 0.03:  # shoulders collapsed (side-on or bad detection): no reliable scale
        return None
    cx, cy = (ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2
    return ((w[0] - cx) / width, (w[1] - cy) / width)


def path_length(points: Sequence[Point]) -> float:
    return sum(math.dist(points[i - 1], points[i]) for i in range(1, len(points)))


def horizontal_reversals(points: Sequence[Point], min_travel: float = 0.15) -> int:
    """Number of left↔right direction changes, ignoring wiggles shorter than `min_travel`."""
    reversals, direction, anchor = 0, 0, points[0][0] if points else 0.0
    for x, _ in points[1:]:
        d = x - anchor
        if direction >= 0 and d <= -min_travel:
            reversals += direction > 0
            direction, anchor = -1, x
        elif direction <= 0 and d >= min_travel:
            reversals += direction < 0
            direction, anchor = 1, x
        elif (direction > 0 and x > anchor) or (direction < 0 and x < anchor):
            anchor = x  # keep the anchor at the turning point
    return reversals


@dataclass
class Segment:
    side: Side
    samples: list[Sample]
    reason: Literal["rest", "lost", "split"]
    #: True when this segment directly continues a split one (no rest in between).
    continued: bool = False

    @property
    def points(self) -> list[Point]:
        return [(s.x, s.y) for s in self.samples]

    @property
    def duration_ms(self) -> float:
        return self.samples[-1].t - self.samples[0].t if self.samples else 0.0


@dataclass
class MovementSegmenter:
    side: Side
    start_speed: float = 1.0  # shoulder-widths / s
    stop_speed: float = 0.5
    rest_ms: float = 300
    max_ms: float = 2500
    lost_ms: float = 400
    speed_window_ms: float = 200
    preroll_ms: float = 200
    history: deque[Sample] = field(default_factory=lambda: deque(maxlen=64))
    moving: bool = False
    current: list[Sample] = field(default_factory=list)
    slow_since: float | None = None
    last_seen: float | None = None
    continued: bool = False

    def speed(self) -> float:
        """Displacement over the last ~speed_window_ms (robust to per-sample jitter)."""
        if len(self.history) < 2:
            return 0.0
        now = self.history[-1]
        ref = self.history[0]
        for s in reversed(self.history):
            if now.t - s.t >= self.speed_window_ms:
                ref = s
                break
        dt = (now.t - ref.t) / 1000
        return math.hypot(now.x - ref.x, now.y - ref.y) / dt if dt > 0 else 0.0

    def push(self, t: float, point: Point | None) -> list[Segment]:
        """Feed one body sample (None = wrist not visible). Returns finished segments."""
        out: list[Segment] = []
        if point is None:
            if self.moving and self.last_seen is not None and t - self.last_seen > self.lost_ms:
                out.append(self._finish("lost", self.current))
            return out

        sample = Sample(t, point[0], point[1])
        # A long gap means stale history: start fresh.
        if self.last_seen is not None and t - self.last_seen > self.lost_ms:
            if self.moving:
                out.append(self._finish("lost", self.current))
            self.history.clear()
        self.last_seen = t
        self.history.append(sample)
        v = self.speed()

        if not self.moving:
            if v >= self.start_speed:
                self.moving = True
                self.slow_since = None
                self.current = [s for s in self.history if t - s.t <= self.speed_window_ms + self.preroll_ms]
            return out

        self.current.append(sample)
        if v < self.stop_speed:
            self.slow_since = self.slow_since if self.slow_since is not None else t
            if t - self.slow_since >= self.rest_ms:
                # Trim the resting tail so the trajectory ends where the hand stopped.
                kept = [s for s in self.current if s.t <= self.slow_since] or self.current
                out.append(self._finish("rest", kept))
        else:
            self.slow_since = None
            if self.current[-1].t - self.current[0].t >= self.max_ms:
                out.append(self._finish("split", self.current))
                self.moving = True  # still moving: next segment starts right here
                self.current = [sample]
                self.continued = True
        return out

    def _finish(self, reason: Literal["rest", "lost", "split"], samples: list[Sample]) -> Segment:
        seg = Segment(self.side, samples, reason, continued=self.continued)
        self.moving = False
        self.current = []
        self.slow_since = None
        if reason != "split":
            self.continued = False
        return seg


def trim_still_ends(points: Sequence[Point], min_offset: float = 0.12) -> list[Point]:
    """Drops the resting points at both ends (pre-roll and the stop) that are only jitter."""
    if len(points) < 3:
        return list(points)
    start = next((i for i, p in enumerate(points) if math.dist(p, points[0]) > min_offset), 0)
    end = next((i for i in range(len(points) - 1, -1, -1) if math.dist(points[i], points[-1]) > min_offset), len(points) - 1)
    return list(points[max(0, start - 1) : end + 2]) if end > start else list(points)


def smooth(points: Sequence[Point], window: int = 3) -> list[Point]:
    """Centred moving average; removes per-sample tracking jitter but keeps the shape."""
    if len(points) < window:
        return list(points)
    h = window // 2
    out = []
    for i in range(len(points)):
        lo, hi = max(0, i - h), min(len(points), i + h + 1)
        out.append((sum(p[0] for p in points[lo:hi]) / (hi - lo), sum(p[1] for p in points[lo:hi]) / (hi - lo)))
    return out


def prepare(points: Sequence[Point]) -> list[Point]:
    """Preprocessing applied before DollarPy (which then resamples, scales and centres)."""
    return smooth(trim_still_ends(points))
