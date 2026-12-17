"""DollarPy ($P point-cloud recognizer) wrapper: template loading and per-class matching.

DollarPy 0.1.1 notes (read from its source, dollarpy.py):
- `Recognizer(templates).recognize(points, n)` returns (name, score), score = max((2 - d) / 2, 0)
  where d is the greedy point-cloud distance after resampling to n points, scaling and centring.
  The score is a similarity in [0, 1]; it is NOT a probability.
- $P matches unordered point clouds: direction of travel and stroke order are ignored, and
  there is no rotation normalisation.
- `_resample` inserts points into the list it is given, so templates and inputs are passed as
  fresh copies on every call.
- `_scale` starts `x_max`/`y_max` at 0, so coordinates are shifted to be non-negative first.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from dollarpy import Point, Recognizer, Template

TEMPLATES_PATH = Path(__file__).resolve().parent / "gesture_templates" / "templates.json"
RESAMPLE_N = 32

PointXY = tuple[float, float]


@dataclass(frozen=True)
class TemplateEntry:
    id: str
    label: str  # gesture shape class, or "reject.<something>" for known non-gestures
    source: str  # "synthetic" | "recorded"
    points: tuple[PointXY, ...]


@dataclass
class Match:
    label: str | None
    score: float  # DollarPy similarity of the best class, 0..1 (not a probability)
    runner_up: str | None
    runner_up_score: float
    scores: dict[str, float]

    @property
    def distance(self) -> float:
        """DollarPy's matching distance, recovered from the score (lower = closer)."""
        return round(2 - 2 * self.score, 4)

    @property
    def margin(self) -> float:
        return self.score - self.runner_up_score


def load_templates(path: Path = TEMPLATES_PATH) -> tuple[list[TemplateEntry], dict]:
    """Returns the templates and the file's metadata (provenance)."""
    data = json.loads(path.read_text(encoding="utf-8"))
    entries = []
    for t in data["templates"]:
        if len(t["points"]) < 2:
            raise ValueError(f"template {t['id']} needs at least 2 points")
        entries.append(TemplateEntry(t["id"], t["label"], t["source"], tuple((float(x), float(y)) for x, y in t["points"])))
    return entries, data.get("meta", {})


def _to_dollar(points: list[PointXY] | tuple[PointXY, ...]) -> list[Point]:
    min_x = min(p[0] for p in points)
    min_y = min(p[1] for p in points)
    return [Point(x - min_x, y - min_y, 1) for x, y in points]


def usable(points: list[PointXY]) -> bool:
    """DollarPy needs at least 2 points and a non-zero extent (it divides by both)."""
    if len(points) < 2:
        return False
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return max(max(xs) - min(xs), max(ys) - min(ys)) > 1e-6


class DollarMatcher:
    """Scores a trajectory against every template class with DollarPy and ranks the classes."""

    def __init__(self, templates: list[TemplateEntry], n: int = RESAMPLE_N):
        self.n = n
        self.by_label: dict[str, list[TemplateEntry]] = {}
        for t in templates:
            self.by_label.setdefault(t.label, []).append(t)

    @property
    def labels(self) -> list[str]:
        return sorted(self.by_label)

    def match(self, points: list[PointXY]) -> Match:
        if not usable(points):
            return Match(None, 0.0, None, 0.0, {})
        scores: dict[str, float] = {}
        for label, entries in self.by_label.items():
            # One DollarPy Recognizer per class gives the best score within that class, so classes
            # can be compared (best vs runner-up) for rejection. Fresh copies every call (see above).
            recognizer = Recognizer([Template(label, _to_dollar(e.points)) for e in entries])
            try:
                name, score = recognizer.recognize(_to_dollar(points), self.n)
            except (IndexError, ZeroDivisionError):  # degenerate resampling inside DollarPy
                name, score = None, 0.0
            scores[label] = round(float(score), 4) if name else 0.0
        ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        (best, best_score), (second, second_score) = ranked[0], ranked[1] if len(ranked) > 1 else (None, 0.0)
        return Match(best if best_score > 0 else None, best_score, second, second_score, scores)
