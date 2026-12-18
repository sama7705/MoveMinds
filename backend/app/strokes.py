"""Shared stroke recognition for BOTH interaction techniques (skeleton wrist and YOLO object centre).

    trajectory (ordered points) ──► DollarPy ($P) shape class ──► direction validation ──► gesture

1. DollarPy decides the SHAPE: `line_h` (horizontal stroke), `line_v` (vertical stroke), `circle`,
   or `wave` (back-and-forth). $P compares unordered point clouds, so it cannot tell left from
   right or up from down: a left swipe and a right swipe are the same cloud.
2. The ORIGINAL ORDERED trajectory then gives the direction (start → end displacement) and checks
   that the stroke is straight enough to count. DollarPy stays responsible for the shape decision;
   the direction step never turns a non-line into a swipe.

Shared vocabulary (docs/DECISIONS.md): swipe_left, swipe_right, swipe_up, swipe_down, circle.
`wave_left` / `wave_right` are still recognised (wave class + ≥ 2 reversals) but have no app action.

Coordinates: x grows to the right of the RAW camera image and y grows downward. The child sees a
mirrored preview, so with `mirrored=True` "right" means the child's right (raw x decreasing).
"""

from dataclasses import dataclass, field
from typing import Sequence

from .dollar import DollarMatcher, Match
from .trajectory import horizontal_reversals, path_length

VOCABULARY = ("swipe_left", "swipe_right", "swipe_up", "swipe_down", "circle")
HORIZONTAL = {"line_h", "wave"}
OPPOSITE = {"swipe_left": "swipe_right", "swipe_right": "swipe_left", "swipe_up": "swipe_down", "swipe_down": "swipe_up"}
RETURN_MS = 1000  # an opposite swipe starting this soon after a swipe ended is the hand/object coming back
VERTICAL = {"line_v"}

Point = tuple[float, float]


@dataclass(frozen=True)
class StrokeRules:
    min_score: float = 0.42  # DollarPy similarity of the best class (0..1, not a probability)
    min_margin: float = 0.15  # best class minus runner-up class
    min_reversals: int = 2  # a wave changes horizontal direction at least twice
    min_straightness: float = 0.55  # |net displacement along the axis| / path length, for swipes
    min_axis_ratio: float = 1.3  # the swipe axis must dominate the other axis by this factor
    reversal_travel: float = 0.15  # wiggles shorter than this do not count as reversals


@dataclass
class StrokeVerdict:
    gesture: str | None  # vocabulary name, wave_<side>, or None when rejected
    reason: str | None  # why it was rejected (None when recognised)
    match: Match
    reversals: int | None = None
    direction: dict = field(default_factory=dict)

    @property
    def label(self) -> str | None:
        return self.match.label


def family_margin(match: Match) -> float:
    """Best score minus the best score of a DIFFERENT shape family.

    `wave` and `line_h` are both horizontal point clouds and DollarPy scores them almost equally
    (it sees no order). Being unsure between the two is not ambiguity about the shape family; the
    reversal count of the ordered path separates them afterwards.
    """
    family = HORIZONTAL if match.label in HORIZONTAL else {match.label}
    others = [v for k, v in match.scores.items() if k not in family]
    return match.score - max(others, default=0.0)


def direction_of(points: Sequence[Point], mirrored: bool) -> dict:
    """Net displacement of the ordered stroke, in the child's view."""
    (x0, y0), (x1, y1) = points[0], points[-1]
    dx = (x0 - x1) if mirrored else (x1 - x0)
    dy = y1 - y0
    length = path_length(points) or 1e-9
    return {"dx": round(dx, 4), "dy": round(dy, 4), "pathLength": round(length, 4)}


def recognize_stroke(
    matcher: DollarMatcher,
    rules: StrokeRules,
    points: Sequence[Point],
    *,
    mirrored: bool = True,
    side: str = "right",
) -> StrokeVerdict:
    """DollarPy shape match, then direction validation on the ordered points."""
    match = matcher.match(list(points))
    verdict = StrokeVerdict(None, None, match)
    if match.label is None:
        verdict.reason = "no_match"
        return verdict
    if match.label.startswith("reject."):
        verdict.reason = f"non_gesture:{match.label}"
        return verdict
    if match.score < rules.min_score:
        verdict.reason = "low_score"
        return verdict
    if family_margin(match) < rules.min_margin:
        verdict.reason = "ambiguous"
        return verdict

    if match.label == "circle":
        verdict.gesture = "circle"
        return verdict

    d = direction_of(points, mirrored)
    verdict.direction = d
    if match.label in HORIZONTAL:
        verdict.reversals = horizontal_reversals(points, rules.reversal_travel)
        if verdict.reversals >= rules.min_reversals:
            # Horizontal shape that keeps reversing: a wave (whether DollarPy ranked wave or line_h first).
            verdict.gesture = f"wave_{side}"
            return verdict
        along, across = abs(d["dx"]), abs(d["dy"])
        if along / d["pathLength"] < rules.min_straightness or along < rules.min_axis_ratio * across:
            verdict.reason = "direction_unclear"
            return verdict
        verdict.gesture = "swipe_right" if d["dx"] > 0 else "swipe_left"
        return verdict

    if match.label in VERTICAL:
        along, across = abs(d["dy"]), abs(d["dx"])
        if along / d["pathLength"] < rules.min_straightness or along < rules.min_axis_ratio * across:
            verdict.reason = "direction_unclear"
            return verdict
        verdict.gesture = "swipe_down" if d["dy"] > 0 else "swipe_up"
        return verdict

    verdict.reason = f"no_action_for:{match.label}"
    return verdict


def is_return_stroke(gesture: str, start_t: float, last: tuple[str, float] | None, window_ms: float = RETURN_MS) -> bool:
    """After a swipe the child brings the hand/object back: that opposite stroke is not a command."""
    return last is not None and OPPOSITE.get(last[0]) == gesture and start_t - last[1] < window_ms
