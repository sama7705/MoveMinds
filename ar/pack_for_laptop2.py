"""Make the ZIP for the AR laptop:  python ar/pack_for_laptop2.py

Writes ar/dist/MoveMindsAR_Laptop2.zip (ignored by Git): the Unity project, the course target, the
printable card and the guides. Share it privately with team members of the course only.

Left out on purpose: Unity's generated folders, the Vuforia licence key, and Vuforia itself (its
licence is personal, so each person downloads it from Vuforia: Unity does that when the project opens).
"""
import zipfile
from pathlib import Path

AR = Path(__file__).resolve().parent
PROJECT = AR / "MoveMindsAR"
KEEP = ("Assets", "Packages", "ProjectSettings")
NEEDED = [PROJECT / "Assets/StreamingAssets/Vuforia/HCI.dat", PROJECT / "Assets/StreamingAssets/Vuforia/HCI.xml",
          PROJECT / "Packages/manifest.json", AR / "marker/MoveMinds_AR_card_A4.pdf"]


def project_files():
    for top in KEEP:
        for p in sorted((PROJECT / top).rglob("*")):
            if p.is_file() and "com.ptc.vuforia.engine" not in p.parts and not p.name.startswith("VuforiaConfiguration.asset"):
                yield p


def main() -> None:
    for p in NEEDED:
        if not p.exists():
            raise SystemExit(f"Missing: {p} (see ar/README.md, part E)")
    out = AR / "dist" / "MoveMindsAR_Laptop2.zip"
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for p in project_files():
            z.write(p, "MoveMindsAR/" + p.relative_to(PROJECT).as_posix())
        for p in sorted((AR / "marker").glob("*.pdf")):
            z.write(p, p.name)
        z.write(AR.parent / "AR_HANDOVER.md", "START_HERE_AR_HANDOVER.md")
        z.write(AR / "TEAMMATE_CLAUDE_PROMPT.md", "TEAMMATE_CLAUDE_PROMPT.md")
        z.write(AR / "README.md", "AR_README.md")
    print(f"{out}  ({out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
