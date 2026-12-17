"""Adds a RECORDED movement (captured with MOVEMIND_RECORD_DIR) to the DollarPy templates.

    python -m tools.add_template recordings/20261103-...-right-12345.json --label wave

The template keeps provenance: source "recorded", the recording file name and the date added.
Afterwards re-run `python -m tools.calibrate` so the rejection thresholds reflect the new set.
"""

import argparse
import json
from datetime import date
from pathlib import Path

from app.dollar import TEMPLATES_PATH, usable

LABELS = ("wave", "circle", "reject.vertical")


def add_recording(path: Path, label: str, note: str = "") -> str:
    """Appends one recorded segment as a template; returns its id."""
    rec = json.loads(path.read_text(encoding="utf-8"))
    points = [[x, y] for _, x, y in rec["samples"]]
    if not usable([tuple(p) for p in points]):
        raise ValueError(f"{path.name}: too few points or no movement")
    data = json.loads(TEMPLATES_PATH.read_text(encoding="utf-8"))
    n = sum(1 for t in data["templates"] if t["label"] == label and t["source"] == "recorded") + 1
    tid = f"rec-{label}-{n:02d}"
    data["templates"].append({
        "id": tid,
        "label": label,
        "source": "recorded",
        "recording": path.name,
        "take": rec.get("take"),
        "side": rec.get("side"),
        "added": date.today().isoformat(),
        "note": note,
        "points": points,
    })
    TEMPLATES_PATH.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    return tid


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("recording", type=Path)
    ap.add_argument("--label", required=True, choices=LABELS)
    ap.add_argument("--note", default="")
    args = ap.parse_args()
    try:
        tid = add_recording(args.recording, args.label, args.note)
    except ValueError as e:
        raise SystemExit(str(e))
    print(f"added {tid}")


if __name__ == "__main__":
    main()
