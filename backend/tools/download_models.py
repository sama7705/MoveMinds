"""Downloads the pretrained models used by MoveMinds into backend/models/ (never committed).

    python -m tools.download_models            # YOLO11n (object technique)
    python -m tools.download_models --face     # also pre-loads the DeepFace weights (face ID + expression)

YOLO11n comes from the Ultralytics release assets (same model as lab/YOLOV11.ipynb).
DeepFace stores its weights in %USERPROFILE%/.deepface/weights on first use.
"""

import argparse
import shutil
from pathlib import Path

from app.vision import MODEL_PATH, MODELS_DIR


def yolo() -> None:
    if MODEL_PATH.exists():
        print(f"YOLO model already present: {MODEL_PATH}")
        return
    from ultralytics.utils.downloads import attempt_download_asset

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    got = Path(attempt_download_asset(MODEL_PATH.name))
    if got.resolve() != MODEL_PATH.resolve():
        shutil.move(str(got), MODEL_PATH)
    print(f"YOLO model saved: {MODEL_PATH} ({MODEL_PATH.stat().st_size // 1024} KB)")


def face() -> None:
    from app.face import warm_up

    print(warm_up())


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--face", action="store_true", help="also download DeepFace weights")
    args = ap.parse_args()
    yolo()
    if args.face:
        face()
