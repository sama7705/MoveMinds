"""The gaze heatmap tool (lab Heatmap.ipynb method). Inputs are generated in the test, not real data."""

import json

import cv2
import numpy as np

from tools import gaze_heatmap


def test_heatmap_from_exported_points_over_a_screenshot(tmp_path):
    rng = np.random.default_rng(1)
    pts = [[float(x), float(y), i] for i, (x, y) in enumerate(rng.normal([0.75, 0.25], 0.05, (200, 2)).clip(0, 1))]
    src = tmp_path / "gaze.json"
    src.write_text(json.dumps({"screen": {"width": 1280, "height": 720}, "page": "/play/math", "points": pts}))
    shot = tmp_path / "screen.png"
    cv2.imwrite(str(shot), np.full((720, 1280, 3), 240, np.uint8))
    out = tmp_path / "heat.png"
    counts = gaze_heatmap.main([str(src), "--image", str(shot), "--out", str(out)])
    assert out.exists() and out.stat().st_size > 1000
    assert max(counts, key=counts.get) == "TR" and sum(counts.values()) == 200


def test_lab_csv_format_in_pixels(tmp_path):
    csv = tmp_path / "data.csv"
    csv.write_text("100,600\n120,610\n130,590\n1100,100\n")
    pts = gaze_heatmap.load_points(csv, 1280, 720)
    assert gaze_heatmap.region_counts(pts, 1280, 720) == {"TL": 0, "TR": 1, "BL": 3, "BR": 0}
