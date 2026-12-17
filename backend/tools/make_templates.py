"""Regenerates the SYNTHETIC DollarPy templates in app/gesture_templates/templates.json.

    python -m tools.make_templates

Recorded templates (source "recorded") already in the file are kept; only synthetic ones are
replaced. Templates are deterministic (fixed seed) so the file only changes when this script does.
"""

import json
import math
import random
from datetime import date

from app.dollar import TEMPLATES_PATH
from tools.synthetic_gestures import circle_shape, line_shape, sample_shape, wave_shape

SEED = 1
POINTS = 64


def synthetic_templates() -> list[dict]:
    rng = random.Random(SEED)
    out: list[dict] = []

    def add(label: str, kind: str, params: dict, shape):
        pts = sample_shape(shape, POINTS)
        out.append({
            "id": f"syn-{label}-{sum(1 for t in out if t['label'] == label) + 1:02d}",
            "label": label,
            "source": "synthetic",
            "generator": f"tools/synthetic_gestures.py:{kind}",
            "params": {k: round(v, 3) for k, v in params.items()},
            "points": [[round(x, 4), round(y, 4)] for x, y in pts],
        })

    # Waves: a spread of cycle counts, amplitudes, elbow arcs and tilts.
    for cycles, arc, tilt in [(1.5, 0.0, 0), (2.0, 0.3, 0), (2.5, 0.5, 0), (2.0, 0.2, 10), (2.0, 0.2, -10), (3.0, 0.4, 0)]:
        amp = rng.uniform(0.35, 0.55)
        add("wave", "wave_shape", {"cycles": cycles, "amp": amp, "arc": arc, "tilt_deg": tilt}, wave_shape(cycles, amp, arc, math.radians(tilt)))

    # Circles: round and oval, slight over-draw, different start angles ($P ignores direction).
    for aspect, loops, start in [(1.0, 1.0, 0), (1.0, 1.15, 1.6), (0.8, 1.05, 3.1), (1.25, 1.05, 4.7), (0.9, 1.2, 0.8), (1.1, 1.0, 2.4)]:
        add("circle", "circle_shape", {"radius": 0.5, "aspect": aspect, "loops": loops, "start_rad": start}, circle_shape(0.5, aspect, loops, 1, start))

    # Known non-gestures: arm going up or down (the raise-hand posture is detected by a separate rule).
    for dx, bow in [(0.0, 0.0), (0.3, 0.15), (-0.3, -0.15), (0.15, 0.25)]:
        add("reject.vertical", "line_shape", {"dx": dx, "dy": -2.4, "bow": bow}, line_shape(dx, -2.4, bow))
    return out


def main() -> None:
    existing = json.loads(TEMPLATES_PATH.read_text(encoding="utf-8")) if TEMPLATES_PATH.exists() else {"templates": []}
    recorded = [t for t in existing["templates"] if t.get("source") != "synthetic"]
    data = {
        "meta": {
            "format": 1,
            "coordinates": "shoulder-normalised wrist path: origin = shoulder midpoint, unit = shoulder width, y down",
            "synthetic_note": "Templates with source 'synthetic' are GENERATED from parametric shapes by "
            "tools/make_templates.py (seed %d). They are not recordings of people. Add real recordings with "
            "tools/add_template.py; those are stored with source 'recorded'." % SEED,
            "generated": date.today().isoformat(),
            "labels": {
                "wave": "side-to-side hand wave (reported as wave_left / wave_right by which wrist moved)",
                "circle": "hand draws a circle in the air (reported as draw_circle)",
                "reject.vertical": "arm raised or lowered: a known non-gesture, never reported",
            },
        },
        "templates": synthetic_templates() + recorded,
    }
    TEMPLATES_PATH.parent.mkdir(parents=True, exist_ok=True)
    TEMPLATES_PATH.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {len(data['templates'])} templates ({len(recorded)} recorded kept) to {TEMPLATES_PATH}")


if __name__ == "__main__":
    main()
