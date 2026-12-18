"""Read-only link for the AR app, which runs on a second laptop.

Run it next to the normal backend, on its own port and open to the local network:

    uvicorn app.ar_link:app --host 0.0.0.0 --port 8010

It uses the same database as the backend (MOVEMIND_DB) but offers only a student's display name and
Shape Quest level. The full API has routes without a sign-in (players, progress), so it stays on
127.0.0.1 and is never opened to the network.
"""

from fastapi import FastAPI, HTTPException
from sqlalchemy.orm import Session

from .context import UserId, build_context
from .progress import engine

app = FastAPI(title="MoveMinds AR link", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "moveminds-ar-link"}


@app.get("/api/context/{user_id}")
def ar_context(user_id: UserId) -> dict:
    with Session(engine()) as db:
        ctx = build_context(db, user_id)
    if ctx["role"] != "student":
        raise HTTPException(404, "Unknown user")  # staff details are never shared
    return {"name": ctx["name"], "levels": {"shapes": ctx["levels"].get("shapes", "easy")}}
