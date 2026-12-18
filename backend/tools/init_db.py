"""Create the MoveMinds database: empty, with your first admin, or with anonymous demo data.

Run from backend/:
  python -m tools.init_db                      tables only (no personal data)
  python -m tools.init_db --reset              delete the existing database first
  python -m tools.init_db --admin "Name" --pin 1234
                                               create the first admin account (choose your own PIN)
  python -m tools.init_db --demo               anonymous demo data: 1 admin, 1 teacher, Student A, Student B

The file is MOVEMIND_DB or backend/data/movemind.db (never committed to Git). The demo accounts and
their PINs are listed in README.md ("Demo accounts"); they are for local testing only.
"""

import argparse
import os
from pathlib import Path

from sqlalchemy.orm import Session

from app import progress
from app.context import Player, Profile, hash_pin, new_user_id

DEMO_USERS = [
    # user_id, name, avatar, role, teacher, theme, pin
    ("MM-ADM1", "Demo Admin", "🦉", "admin", None, "default", "2468"),
    ("MM-TCH1", "Demo Teacher", "🍎", "teacher", None, "default", "1357"),
    ("MM-STDA", "Student A", "🦊", "student", "MM-TCH1", "mint", None),
    ("MM-STDB", "Student B", "🐼", "student", "MM-TCH1", "sun", None),
]


def add_user(db: Session, user_id: str, name: str, avatar: str, role: str, teacher: str | None, theme: str, pin: str | None):
    if db.get(Player, user_id):
        print(f"  {user_id} already exists, skipped")
        return
    db.add(Player(user_id=user_id, name=name, avatar=avatar, comfort=None))
    db.flush()
    db.add(
        Profile(
            user_id=user_id,
            role=role,
            teacher_id=teacher,
            theme=theme,
            consent=role == "student",  # demo students are fictional; real students need guardian consent
            pin_hash=hash_pin(pin) if pin else None,
        )
    )
    print(f"  {user_id}  {role:8} {name}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reset", action="store_true", help="delete the existing database first")
    parser.add_argument("--demo", action="store_true", help="add anonymous demo users")
    parser.add_argument("--admin", metavar="NAME", help="create an admin account with this name")
    parser.add_argument("--pin", help="PIN (4-8 digits) for --admin")
    args = parser.parse_args()

    path = Path(os.environ.get("MOVEMIND_DB", progress.DEFAULT_DB))
    if args.reset and path.exists():
        path.unlink()
        print(f"Deleted {path}")
    progress.configure()
    with Session(progress.engine()) as db:
        if args.admin:
            if not (args.pin and args.pin.isdigit() and 4 <= len(args.pin) <= 8):
                parser.error("--admin needs --pin with 4-8 digits")
            add_user(db, new_user_id(db), args.admin, "🦉", "admin", None, "default", args.pin)
        if args.demo:
            for u in DEMO_USERS:
                add_user(db, *u)
        db.commit()
    print(f"Database ready: {path}")


if __name__ == "__main__":
    main()
