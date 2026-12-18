"""Gaze heatmap over a screenshot of the real interface (course: lab/Heatmap.ipynb).

Same method as the lab: seaborn kernel density (kdeplot) drawn over a background image. Input is
the file saved by the app's eye helper (Comfort → Eye helper → Save map data): screen-fraction gaze
points, no video or images. The lab's CSV format (two columns X, Y in pixels) also works.

    python -m tools.gaze_heatmap gaze-2026-12-18T101500.json --image screenshot.png --out heatmap.png

Also prints how the points fall in the four regions (TL/TR/BL/BR).
Gaze from a webcam is approximate; it shows where the eyes probably pointed, not interest.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np


def load_points(path: Path, width: int, height: int) -> np.ndarray:
    """-> N×2 array of pixel coordinates (x right, y down) for a width×height image."""
    if path.suffix.lower() == ".json":
        data = json.loads(path.read_text(encoding="utf-8"))
        pts = np.array([[p[0], p[1]] for p in data["points"]], dtype=float).reshape(-1, 2)
        return pts * [width, height]
    pts = np.loadtxt(path, delimiter=",", ndmin=2)[:, :2]  # lab CSV: X, Y in pixels
    return pts


def region_counts(pts: np.ndarray, width: int, height: int) -> dict[str, int]:
    left, top = pts[:, 0] < width / 2, pts[:, 1] < height / 2
    return {"TL": int(np.sum(top & left)), "TR": int(np.sum(top & ~left)), "BL": int(np.sum(~top & left)), "BR": int(np.sum(~top & ~left))}


def draw(pts: np.ndarray, out: Path, image: Path | None, size: tuple[int, int]) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import seaborn as sns

    width, height = size
    fig, ax = plt.subplots(figsize=(10, 10 * height / width))
    if image is not None:
        import cv2

        img = cv2.cvtColor(cv2.imread(str(image)), cv2.COLOR_BGR2RGB)
        ax.imshow(img, extent=[0, width, height, 0])  # y grows downwards like the screen
    if len(pts) >= 3:
        sns.kdeplot(x=pts[:, 0], y=pts[:, 1], fill=True, cmap="RdBu_r", cbar=False, ax=ax, alpha=0.45, bw_adjust=0.6)
    ax.axvline(width / 2, color="k", lw=0.8, alpha=0.4)
    ax.axhline(height / 2, color="k", lw=0.8, alpha=0.4)
    ax.set_xlim(0, width)
    ax.set_ylim(height, 0)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_frame_on(False)
    fig.savefig(out, bbox_inches="tight", pad_inches=0)
    plt.close(fig)


def main(argv: list[str] | None = None) -> dict:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("points", type=Path, help="gaze-*.json saved by the app, or a lab-style X,Y CSV")
    ap.add_argument("--image", type=Path, help="screenshot of the same screen (background)")
    ap.add_argument("--out", type=Path, default=Path("gaze_heatmap.png"))
    args = ap.parse_args(argv)

    if args.image:
        import cv2

        h, w = cv2.imread(str(args.image)).shape[:2]
    elif args.points.suffix.lower() == ".json":
        screen = json.loads(args.points.read_text(encoding="utf-8"))["screen"]
        w, h = screen["width"], screen["height"]
    else:
        ap.error("--image is required for a CSV in pixels")
    pts = load_points(args.points, w, h)
    counts = region_counts(pts, w, h)
    draw(pts, args.out, args.image, (w, h))
    total = max(1, sum(counts.values()))
    print(f"{len(pts)} gaze points → {args.out}")
    print("  ".join(f"{r}: {c} ({100 * c / total:.0f}%)" for r, c in counts.items()))
    return counts


if __name__ == "__main__":
    main()
