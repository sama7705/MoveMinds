"""Optional capture of real movement segments, for building recorded DollarPy templates.

Set MOVEMIND_RECORD_DIR to a folder before starting the server. Every movement the DollarPy
classifier segments is then written there as one JSON file (wrist path + the verdict it got).
A session whose hello context has `take` (e.g. "real1/wave_right", set by /dev/gestures?take=...)
is written to that subfolder, so recordings arrive already labelled.
Turn good ones into templates with:  python -m tools.add_template <file> --label wave|circle
Nothing is recorded unless the variable is set. Files contain wrist coordinates only, no images.
"""

import json
import os
import re
import time
from pathlib import Path

TAKE_PART = re.compile(r"^[A-Za-z0-9_-]{1,32}$")


def take_folder(take: str | None) -> Path:
    """'real1/wave_right' → Path('real1/wave_right'); anything unsafe is ignored."""
    parts = (take or "").split("/")
    return Path(*parts) if 0 < len(parts) <= 2 and all(TAKE_PART.match(p) for p in parts) else Path()


def segment_recorder(session_id: str, take: str | None = None):
    folder = os.environ.get("MOVEMIND_RECORD_DIR")
    if not folder:
        return None
    out = Path(folder) / take_folder(take)
    out.mkdir(parents=True, exist_ok=True)
    safe_session = re.sub(r"[^A-Za-z0-9_-]", "", session_id)[:16]

    def record(segment, report) -> None:
        name = f"{time.strftime('%Y%m%d-%H%M%S')}-{safe_session}-{segment.side}-{int(segment.samples[-1].t)}.json"
        payload = {
            "session": session_id,
            "take": take,
            "side": segment.side,
            "verdict": report.as_message(),
            "samples": [[round(s.t, 1), round(s.x, 4), round(s.y, 4)] for s in segment.samples],
        }
        (out / name).write_text(json.dumps(payload), encoding="utf-8")

    return record
