"""Create an empty MoveMinds database (tables only, no personal data).

Usage (from backend/):  python -m tools.init_db [--reset]
The file is MOVEMIND_DB or backend/data/movemind.db. --reset deletes the existing file first.
The server also creates missing tables automatically on start, so this script is optional.
"""

import argparse
import os
from pathlib import Path

from app import progress


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset", action="store_true", help="delete the existing database first")
    args = parser.parse_args()
    path = Path(os.environ.get("MOVEMIND_DB", progress.DEFAULT_DB))
    if args.reset and path.exists():
        path.unlink()
        print(f"Deleted {path}")
    progress.configure()
    print(f"Database ready: {path}")


if __name__ == "__main__":
    main()
