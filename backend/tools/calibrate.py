"""Chooses DollarPy rejection thresholds and writes app/gesture_templates/calibration.json.

    python -m tools.calibrate

Data: SYNTHETIC sequences from tools/synthetic_gestures.py with wider parameter ranges than the
templates, MediaPipe-like jitter and 10/15/20 Hz sampling. A validation set (seed 2) is used to
pick thresholds; a separate held-out set (seed 3) is only used to report the result.
These numbers describe behaviour on generated data. They are NOT an accuracy estimate for real
children in front of a real webcam; that needs recorded sequences (see tools/add_template.py).
"""

import json
import random
from dataclasses import asdict, dataclass
from datetime import date

from app.classifier import CALIBRATION_PATH, GESTURE_FOR_LABEL, Thresholds, shared_matcher
from app.trajectory import MovementSegmenter, horizontal_reversals, path_length, prepare
from tools.synthetic_gestures import NEGATIVE, POSITIVE, sequence

PER_CLASS_SIDE = 25  # positives per gesture per hand
PER_NEGATIVE = 30
MAX_FALSE_ACCEPT = 0.02
MAX_WRONG_CLASS = 0.02


@dataclass
class SegmentResult:
    label: str | None
    score: float
    margin: float
    reversals: int
    duration_ms: float
    path: float


def make_set(seed: int) -> list[tuple[str, str, list]]:
    """(kind, expected gesture or '', samples) for positives and negatives."""
    rng = random.Random(seed)
    data = []
    for side in ("left", "right"):
        for label, gen in POSITIVE.items():
            for _ in range(PER_CLASS_SIDE):
                shape, dur, centre = gen(rng, side, wide=True)
                seq = sequence(shape, dur, centre, rng, hz=rng.choice([10, 15, 20]), noise=rng.uniform(0.01, 0.035))
                data.append((label, GESTURE_FOR_LABEL[label].format(side=side), seq))
    for kind, gen in NEGATIVE.items():
        for _ in range(PER_NEGATIVE):
            side = rng.choice(["left", "right"])
            shape, dur, centre = gen(rng, side, wide=True)
            seq = sequence(shape, dur, centre, rng, hz=rng.choice([10, 15, 20]), noise=rng.uniform(0.01, 0.035))
            data.append((kind, "", seq))
    return data


def segment_results(samples: list, side: str) -> list[tuple[str, SegmentResult]]:
    """Runs the same segmentation + DollarPy matching as the live classifier, without thresholds."""
    matcher = shared_matcher()
    segmenter = MovementSegmenter(side)
    out = []
    segments = [s for t, x, y in samples for s in segmenter.push(t, (x, y))]
    segments += segmenter.push(samples[-1][0] + 10_000, None)  # flush anything still open
    for seg in segments:
        pts = prepare(seg.points)
        m = matcher.match(pts)
        out.append((side, SegmentResult(m.label, m.score, m.margin, horizontal_reversals(pts), seg.duration_ms, path_length(pts))))
    return out


def decide(r: SegmentResult, side: str, th: Thresholds) -> str | None:
    if r.duration_ms < th.min_duration_ms or r.path < th.min_path or r.label is None or r.label.startswith("reject."):
        return None
    if r.score < th.min_score or r.margin < th.min_margin:
        return None
    if r.label == "wave" and r.reversals < th.min_reversals:
        return None
    return GESTURE_FOR_LABEL[r.label].format(side=side)


def evaluate(results, th: Thresholds) -> dict:
    pos = [(exp, segs) for kind, exp, segs in results if exp]
    neg = [(kind, segs) for kind, exp, segs in results if not exp]
    correct = sum(1 for exp, segs in pos if exp in {decide(r, s, th) for s, r in segs})
    wrong = sum(1 for exp, segs in pos if {decide(r, s, th) for s, r in segs} - {exp, None})
    false_accepts = {kind: 0 for kind in NEGATIVE}
    for kind, segs in neg:
        if any(decide(r, s, th) for s, r in segs):
            false_accepts[kind] += 1
    per_gesture: dict[str, list[int]] = {}
    for exp, segs in pos:
        hit = exp in {decide(r, s, th) for s, r in segs}
        per_gesture.setdefault(exp, [0, 0])
        per_gesture[exp][0] += hit
        per_gesture[exp][1] += 1
    return {
        "recognised": round(correct / len(pos), 3),
        "wrong_class": round(wrong / len(pos), 3),
        "false_accept": round(sum(false_accepts.values()) / len(neg), 3),
        "per_gesture_recognised": {g: f"{h}/{n}" for g, (h, n) in sorted(per_gesture.items())},
        "false_accepts_by_negative": {k: f"{v}/{PER_NEGATIVE}" for k, v in false_accepts.items()},
    }


def run(seed: int):
    return [(kind, exp, segment_results(samples, side_of(exp, kind))) for kind, exp, samples in make_set(seed)]


def side_of(expected: str, kind: str) -> str:
    # Negatives were generated for one wrist; replaying on that wrist matches the live pipeline.
    return "left" if expected.endswith("left") else "right"


def main() -> None:
    print("running validation set (seed 2)…")
    val = run(2)
    best = None
    for min_score in [round(0.40 + 0.02 * i, 2) for i in range(26)]:
        for min_margin in (0.0, 0.02, 0.05, 0.1, 0.15):
            th = Thresholds(min_score=min_score, min_margin=min_margin)
            m = evaluate(val, th)
            if m["false_accept"] > MAX_FALSE_ACCEPT or m["wrong_class"] > MAX_WRONG_CLASS:
                continue
            key = (m["recognised"], min_score, min_margin)  # prefer stricter on ties
            if best is None or key > best[0]:
                best = (key, th, m)
    if best is None:
        raise SystemExit("no threshold met the false-accept limit; add templates or loosen limits")
    _, th, val_metrics = best
    print("running held-out test set (seed 3)…")
    test_metrics = evaluate(run(3), th)
    out = {
        "note": "Thresholds chosen on SYNTHETIC validation sequences (seed 2) and reported on a held-out "
        "SYNTHETIC test set (seed 3). Not a measure of real-world accuracy. Scores are DollarPy similarities, not probabilities.",
        "created": date.today().isoformat(),
        "selection_rule": f"maximise recognised positives with false_accept <= {MAX_FALSE_ACCEPT} and wrong_class <= {MAX_WRONG_CLASS}",
        "dataset": {
            "positives_per_gesture": PER_CLASS_SIDE,
            "negatives_per_type": PER_NEGATIVE,
            "negative_types": list(NEGATIVE),
            "sampling_hz": [10, 15, 20],
            "noise_shoulder_widths": [0.01, 0.035],
        },
        "chosen": asdict(th),
        "validation": val_metrics,
        "held_out_test": test_metrics,
    }
    CALIBRATION_PATH.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    print(json.dumps({"chosen": out["chosen"], "validation": val_metrics, "held_out_test": test_metrics}, indent=1))


if __name__ == "__main__":
    main()
