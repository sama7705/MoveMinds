"""Turns the automatic experiment logs into the workbook's blue (logged) cells.

    python -m evaluation.summarize_sessions                       # prints + writes output/session_summary.csv
    python -m evaluation.summarize_sessions --into evaluation/MoveMinds_Experiment.xlsx

Logs: backend/sessions/P01.jsonl ... (written by POST /api/experiment/log while the app runs with
?participant=P01). For each participant and technique the **last completed round** with that
technique is used:

    Time (s)            round.start → round.end
    Correct answers     round.end correct
    Wrong answers       total - correct
    Attempts            movements the recognizer classified during the round (recognized + rejected)
    Accepted gestures   commands that changed the screen during the round
    Rejected movements  movements rejected during the round

Unintended commands, completion, satisfaction and feedback are observed and typed by hand.
--into only writes cells that are empty (use --overwrite to replace).
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SESSIONS = HERE.parent / "backend" / "sessions"
TECH = {"object": "Object", "skeleton": "Skeleton"}
COLUMNS = {"time_s": "G", "correct": "I", "wrong": "J", "attempts": "M", "accepted": "N", "rejected": "O"}


def rounds_of(events: list[dict]) -> list[dict]:
    """Completed rounds with the events that happened inside them (same session, by time)."""
    out = []
    by_session: dict[str, list[dict]] = {}
    for e in events:
        by_session.setdefault(e["session"], []).append(e)
    for evs in by_session.values():
        evs.sort(key=lambda e: e["t"])
        start = None
        for e in evs:
            if e["type"] == "round.start":
                start = e
            elif e["type"] == "round.end" and start is not None:
                inside = [x for x in evs if start["t"] <= x["t"] <= e["t"]]
                technique = start.get("technique") or e.get("technique")
                moves = [x for x in inside if x["type"] == "movement" and x.get("technique") == technique]
                out.append({
                    "participant": e["participant"],
                    "technique": TECH.get(technique, technique),
                    "at": e["at"],
                    "subject": start.get("subject") or e.get("subject"),
                    "time_s": round(e.get("ms", (e["t"] - start["t"])) / 1000, 1),
                    "correct": e.get("correct"),
                    "wrong": (e.get("total") or 0) - (e.get("correct") or 0),
                    "attempts": sum(1 for x in moves if x.get("result") in ("recognized", "rejected")),
                    "accepted": sum(1 for x in inside if x["type"] == "command" and x.get("technique") == technique),
                    "rejected": sum(1 for x in moves if x.get("result") == "rejected"),
                })
                start = None
    return out


def summarize(sessions_dir: Path) -> list[dict]:
    rows = []
    for path in sorted(sessions_dir.glob("P*.jsonl")):
        events = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        last: dict[str, dict] = {}
        for r in rounds_of(events):
            if r["technique"] in TECH.values():
                last[r["technique"]] = r  # the last completed round per technique
        rows.extend(last.values())
    return rows


def write_into(rows: list[dict], workbook: Path, overwrite: bool) -> int:
    from openpyxl import load_workbook

    wb = load_workbook(workbook)
    ws = wb["Measurements"]
    written = 0
    for r in rows:
        for row in range(2, ws.max_row + 1):
            if ws[f"A{row}"].value == r["participant"] and ws[f"D{row}"].value == r["technique"]:
                for key, col in COLUMNS.items():
                    cell = ws[f"{col}{row}"]
                    if cell.value is None or overwrite:
                        cell.value = r[key]
                        written += 1
    wb.save(workbook)
    return written


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--sessions", type=Path, default=SESSIONS)
    ap.add_argument("--into", type=Path, help="experiment workbook to fill (blue cells)")
    ap.add_argument("--overwrite", action="store_true")
    ap.add_argument("--out", type=Path, default=HERE / "output" / "session_summary.csv")
    args = ap.parse_args(argv)
    rows = summarize(args.sessions)
    if not rows:
        print(f"No completed rounds found in {args.sessions}. Nothing written.")
        return 0
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        print(r)
    if args.into:
        print(f"{write_into(rows, args.into, args.overwrite)} cells written into {args.into}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
