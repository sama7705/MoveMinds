"""Evaluates and calibrates DollarPy on REAL recordings (captured with MOVEMIND_RECORD_DIR).

Recordings are labelled by folder, as written by /dev/gestures?take=<round>/<label>:

    recordings/<round>/wave_left/*.json
    recordings/<round>/wave_right/*.json
    recordings/<round>/draw_circle/*.json
    recordings/<round>/negative/*.json     (everyday movement: no gesture intended)

    python -m tools.real_eval report recordings/real1
    python -m tools.real_eval add-templates recordings/train      # positives → recorded templates
    python -m tools.real_eval calibrate --val recordings/val [--test recordings/test]

Every recording is one segment, replayed through the same preprocessing, DollarPy matching and
decision rule as the live classifier (duplicate suppression aside). In a positive take, segments
too small to be a gesture (pauses, jitter) are counted separately, not as misses.
"""

import argparse
import json
from collections import Counter, defaultdict
from dataclasses import asdict
from datetime import date
from pathlib import Path

from app.classifier import CALIBRATION_PATH, GESTURE_FOR_LABEL, Thresholds, load_thresholds, shared_matcher
from app.trajectory import horizontal_reversals, path_length, prepare
from tools.add_template import add_recording
from tools.calibrate import MAX_FALSE_ACCEPT, MAX_WRONG_CLASS, SegmentResult, decide

POSITIVES = {"wave_left": "wave", "wave_right": "wave", "draw_circle": "circle"}


def load_take(root: Path) -> list[tuple[str, Path, dict]]:
    """(folder label, file, recording) for every recording under root/<label>/."""
    out = []
    for f in sorted(root.glob("*/*.json")):
        out.append((f.parent.name, f, json.loads(f.read_text(encoding="utf-8"))))
    if not out:
        raise SystemExit(f"no recordings under {root}/<label>/")
    return out


def analyse(rec: dict) -> SegmentResult:
    samples = rec["samples"]
    pts = prepare([(x, y) for _, x, y in samples])
    m = shared_matcher().match(pts)
    return SegmentResult(m.label, m.score, m.margin, horizontal_reversals(pts), samples[-1][0] - samples[0][0], path_length(pts))


def too_small(r: SegmentResult, th: Thresholds) -> bool:
    return r.duration_ms < th.min_duration_ms or r.path < th.min_path


def evaluate(take: list[tuple[str, SegmentResult, str]], th: Thresholds) -> dict:
    per: dict[str, Counter] = defaultdict(Counter)
    for folder, r, side in take:
        out = decide(r, side, th)
        c = per[folder]
        if folder in POSITIVES:
            if too_small(r, th):
                c["too_small"] += 1
                continue
            c["segments"] += 1
            c["recognised" if out == folder else "wrong_class" if out else "missed"] += 1
        else:
            c["segments"] += 1
            if out:
                c[f"false:{out}"] += 1
    pos = [per[g] for g in POSITIVES if g in per]
    neg = [c for f, c in per.items() if f not in POSITIVES]
    n_pos = sum(c["segments"] for c in pos)
    n_neg = sum(c["segments"] for c in neg)
    false = sum(v for c in neg for k, v in c.items() if k.startswith("false:"))
    return {
        "recognised": round(sum(c["recognised"] for c in pos) / n_pos, 3) if n_pos else None,
        "wrong_class": round(sum(c["wrong_class"] for c in pos) / n_pos, 3) if n_pos else None,
        "false_accept": round(false / n_neg, 3) if n_neg else None,
        "by_take": {f: dict(c) for f, c in sorted(per.items())},
    }


def results(root: Path) -> list[tuple[str, SegmentResult, str]]:
    return [(folder, analyse(rec), rec["side"]) for folder, _, rec in load_take(root)]


def report(root: Path) -> None:
    th = load_thresholds()
    rows = load_take(root)
    print(f"thresholds: {asdict(th)}\n")
    print(f"{'take':<12} {'file':<44} {'hand':<5} {'class':<16} {'score':>5} {'margin':>6} {'rev':>3} {'ms':>5} {'path':>5}  decision")
    for folder, f, rec in rows:
        r = analyse(rec)
        out = decide(r, rec["side"], th)
        why = "too_small" if too_small(r, th) else out or "-"
        print(f"{folder:<12} {f.name[-44:]:<44} {rec['side']:<5} {str(r.label):<16} {r.score:5.2f} {r.margin:6.2f} {r.reversals:3d} {r.duration_ms:5.0f} {r.path:5.2f}  {why}")
    gaps = [b[0] - a[0] for _, _, rec in rows for a, b in zip(rec["samples"], rec["samples"][1:])]
    if gaps:
        gaps.sort()
        print(f"\nbody frame interval on the backend: median {gaps[len(gaps) // 2]:.0f} ms, 90th pct {gaps[int(len(gaps) * 0.9)]:.0f} ms")
    print(json.dumps(evaluate([(fo, analyse(rec), rec["side"]) for fo, _, rec in rows], th), indent=1))


def add_templates(root: Path) -> None:
    th = load_thresholds()
    for folder, f, rec in load_take(root):
        label = POSITIVES.get(folder)
        if not label or too_small(analyse(rec), th):
            continue
        print(add_recording(f, label, note=f"take {rec.get('take')}"), f.name)
    print("templates updated; restart the backend and run calibrate")


def calibrate(val: Path, test: Path | None) -> None:
    val_res = results(val)
    current = load_thresholds()
    best = None
    for min_score in [round(0.40 + 0.02 * i, 2) for i in range(26)]:
        for min_margin in (0.0, 0.02, 0.05, 0.1, 0.15):
            th = Thresholds(**{**asdict(current), "min_score": min_score, "min_margin": min_margin})
            m = evaluate(val_res, th)
            if (m["false_accept"] or 0) > MAX_FALSE_ACCEPT or (m["wrong_class"] or 0) > MAX_WRONG_CLASS:
                continue
            key = (m["recognised"] or 0, min_score, min_margin)
            if best is None or key > best[0]:
                best = (key, th, m)
    if best is None:
        raise SystemExit("no threshold met the false-accept limit on the real validation set")
    _, th, val_metrics = best
    data = json.loads(CALIBRATION_PATH.read_text(encoding="utf-8"))
    data["synthetic_previous_chosen"] = data.get("synthetic_previous_chosen", data["chosen"])
    data["chosen"] = asdict(th)
    data["real"] = {
        "note": "Thresholds chosen on REAL webcam validation recordings (one person). Scores are DollarPy similarities, not probabilities.",
        "created": date.today().isoformat(),
        "validation_dir": str(val),
        "validation": val_metrics,
    }
    if test:
        data["real"]["test_dir"] = str(test)
        data["real"]["held_out_test"] = evaluate(results(test), th)
    CALIBRATION_PATH.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    print(json.dumps({"chosen": data["chosen"], **data["real"]}, indent=1))


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("report").add_argument("root", type=Path)
    sub.add_parser("add-templates").add_argument("root", type=Path)
    c = sub.add_parser("calibrate")
    c.add_argument("--val", type=Path, required=True)
    c.add_argument("--test", type=Path)
    args = ap.parse_args()
    if args.cmd == "report":
        report(args.root)
    elif args.cmd == "add-templates":
        add_templates(args.root)
    else:
        calibrate(args.val, args.test)


if __name__ == "__main__":
    main()
