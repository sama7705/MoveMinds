"""Make the printable AR card from the course package (the picture is not stored in Git).

python ar/marker/make_marker.py "C:/path/to/HCI (1).unitypackage"

Writes next to this file (both ignored by Git):
  MoveMinds_AR_card_A4.pdf  270 x 189 mm, fits a normal A4 printer with margins (recommended)
  MoveMinds_AR_card_A3.pdf  300 x 210 mm, the size stored in the Vuforia database
Print at 100% / "Actual size". Both have the same proportions, so both are recognised.
"""
import sys
import tarfile
from pathlib import Path

import pymupdf

TARGET = "Assets/Editor/Vuforia/ImageTargetTextures/HCI/8q9pe_scaled.jpg"
MM = 72 / 25.4


def course_image(package: str) -> bytes:
    with tarfile.open(package) as tar:
        for m in tar.getmembers():
            if m.name.endswith("/pathname") and tar.extractfile(m).read().decode().split("\n")[0].strip() == TARGET:
                return tar.extractfile(m.name[: -len("pathname")] + "asset").read()
    raise SystemExit(f"{TARGET} not found in {package}")


def make(image: bytes, out: Path, page_mm, card_mm):
    doc = pymupdf.open()
    page = doc.new_page(width=page_mm[0] * MM, height=page_mm[1] * MM)
    x, y = (page_mm[0] - card_mm[0]) / 2, (page_mm[1] - card_mm[1]) / 2
    page.insert_image(pymupdf.Rect(x * MM, y * MM, (x + card_mm[0]) * MM, (y + card_mm[1]) * MM),
                      stream=image, keep_proportion=False)
    page.insert_text((x * MM, (y + card_mm[1] + 5) * MM),
                     f"MoveMinds AR card: print at 100%. The picture must measure {card_mm[0]} x {card_mm[1]} mm.", fontsize=8)
    doc.save(out)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    img = course_image(sys.argv[1])
    here = Path(__file__).parent
    make(img, here / "MoveMinds_AR_card_A4.pdf", (297, 210), (270, 189))
    make(img, here / "MoveMinds_AR_card_A3.pdf", (420, 297), (300, 210))
    print("Saved the A4 and A3 cards in", here)
