from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from . import queries
from .database import db_conn, init_app_tables
from .schemas import AuthResponse, FollowItem, FollowRequest, HealthResponse, LoginRequest, MeResponse, SignupRequest
from .security import generate_token, hash_password, now_iso, session_expiry_iso, verify_password


app = FastAPI(title="WA Leg Tracker API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    init_app_tables()


def _auth_token(authorization: Annotated[str | None, Header()] = None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")
    return authorization.split(" ", 1)[1].strip()


def _require_user(token: Annotated[str, Depends(_auth_token)]) -> dict:
    with db_conn() as conn:
        row = conn.execute(
            """
            SELECT s.token, s.user_id, s.expires_at, u.email
            FROM app_sessions s
            JOIN app_users u ON u.user_id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=401, detail="Invalid session")
        expires_at = datetime.fromisoformat(row["expires_at"])
        if expires_at < datetime.now(timezone.utc):
            conn.execute("DELETE FROM app_sessions WHERE token = ?", (token,))
            conn.commit()
            raise HTTPException(status_code=401, detail="Session expired")
        return {"user_id": row["user_id"], "email": row["email"], "token": row["token"]}


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok")


@app.get("/api/meta")
def meta() -> dict:
    with db_conn() as conn:
        return {
            "biennia": queries.list_biennia(conn),
        }


@app.get("/api/home/summary")
def home_summary(
    biennium: str,
    limit: int = Query(20, ge=1, le=200),
) -> dict:
    with db_conn() as conn:
        return queries.home_summary(conn, biennium=biennium, limit=limit)


@app.get("/api/bills")
def bills(
    biennium: str,
    q: str | None = None,
    only_active: bool = False,
    committee: str | None = None,
    governor_stage: str | None = None,
    include_filters: bool = False,
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> dict:
    with db_conn() as conn:
        rows = queries.bill_list(
            conn,
            biennium=biennium,
            search=q,
            only_active=only_active,
            committee=committee,
            governor_stage=governor_stage,
            limit=limit,
            offset=offset,
        )
        payload = {"items": rows}
        if include_filters:
            payload["committees"] = queries.list_committees_for_filter(conn, biennium=biennium)
        return payload


@app.get("/api/bills/filters")
def bill_filters(biennium: str) -> dict:
    with db_conn() as conn:
        return {"committees": queries.list_committees_for_filter(conn, biennium=biennium)}


@app.get("/api/bills/{biennium}/{bill_number}")
def bill_detail(
    biennium: str,
    bill_number: int,
    include_text_assets: bool = Query(False),
) -> dict:
    with db_conn() as conn:
        data = queries.bill_detail(
            conn,
            biennium=biennium,
            bill_number=bill_number,
            include_text_assets=include_text_assets,
        )
        if not data:
            raise HTTPException(status_code=404, detail="Bill not found")
        return data


@app.get("/api/legislators")
def legislators(
    biennium: str,
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> dict:
    with db_conn() as conn:
        return {"items": queries.legislators(conn, biennium=biennium, limit=limit, offset=offset)}


@app.get("/api/legislators/{legislator_id}")
def legislator_detail(legislator_id: int) -> dict:
    with db_conn() as conn:
        data = queries.legislator_detail(conn, legislator_id=legislator_id)
        if not data:
            raise HTTPException(status_code=404, detail="Legislator not found")
        return data


@app.get("/api/committees")
def committees(
    biennium: str,
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> dict:
    with db_conn() as conn:
        return {"items": queries.committees(conn, biennium=biennium, limit=limit, offset=offset)}


@app.get("/api/committees/{committee_id}")
def committee_detail(committee_id: int) -> dict:
    with db_conn() as conn:
        data = queries.committee_detail(conn, committee_id=committee_id)
        if not data:
            raise HTTPException(status_code=404, detail="Committee not found")
        return data


@app.get("/api/search")
def search(biennium: str, q: str = Query(..., min_length=2), limit: int = Query(20, ge=1, le=200)) -> dict:
    with db_conn() as conn:
        return queries.search(conn, biennium=biennium, q=q, limit=limit)


@app.post("/api/auth/signup", response_model=AuthResponse)
def signup(body: SignupRequest) -> AuthResponse:
    with db_conn() as conn:
        existing = conn.execute("SELECT user_id FROM app_users WHERE email = ?", (body.email.lower(),)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Email already exists")

        conn.execute(
            "INSERT INTO app_users (email, password_hash, created_at) VALUES (?, ?, ?)",
            (body.email.lower(), hash_password(body.password), now_iso()),
        )
        user_id = conn.execute("SELECT user_id FROM app_users WHERE email = ?", (body.email.lower(),)).fetchone()["user_id"]
        token = generate_token()
        conn.execute(
            "INSERT INTO app_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (token, user_id, now_iso(), session_expiry_iso()),
        )
        conn.commit()
        return AuthResponse(token=token, user_id=user_id, email=body.email.lower())


@app.post("/api/auth/login", response_model=AuthResponse)
def login(body: LoginRequest) -> AuthResponse:
    with db_conn() as conn:
        row = conn.execute(
            "SELECT user_id, email, password_hash FROM app_users WHERE email = ?",
            (body.email.lower(),),
        ).fetchone()
        if not row or not verify_password(body.password, row["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid credentials")

        token = generate_token()
        conn.execute(
            "INSERT INTO app_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (token, row["user_id"], now_iso(), session_expiry_iso()),
        )
        conn.commit()
        return AuthResponse(token=token, user_id=row["user_id"], email=row["email"])


@app.post("/api/auth/logout")
def logout(user: Annotated[dict, Depends(_require_user)]) -> dict:
    with db_conn() as conn:
        conn.execute("DELETE FROM app_sessions WHERE token = ?", (user["token"],))
        conn.commit()
        return {"ok": True}


@app.get("/api/auth/me", response_model=MeResponse)
def me(user: Annotated[dict, Depends(_require_user)]) -> MeResponse:
    return MeResponse(user_id=user["user_id"], email=user["email"])


@app.get("/api/follows", response_model=list[FollowItem])
def follows(user: Annotated[dict, Depends(_require_user)]) -> list[FollowItem]:
    with db_conn() as conn:
        rows = conn.execute(
            """
            SELECT entity_type, entity_key, created_at
            FROM app_follows
            WHERE user_id = ?
            ORDER BY created_at DESC
            """,
            (user["user_id"],),
        ).fetchall()
        return [FollowItem(**dict(r)) for r in rows]


@app.post("/api/follows", response_model=FollowItem)
def add_follow(body: FollowRequest, user: Annotated[dict, Depends(_require_user)]) -> FollowItem:
    with db_conn() as conn:
        conn.execute(
            """
            INSERT OR IGNORE INTO app_follows (user_id, entity_type, entity_key, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (user["user_id"], body.entity_type, body.entity_key, now_iso()),
        )
        row = conn.execute(
            """
            SELECT entity_type, entity_key, created_at
            FROM app_follows
            WHERE user_id = ? AND entity_type = ? AND entity_key = ?
            """,
            (user["user_id"], body.entity_type, body.entity_key),
        ).fetchone()
        conn.commit()
        return FollowItem(**dict(row))


@app.delete("/api/follows")
def remove_follow(
    user: Annotated[dict, Depends(_require_user)],
    entity_type: str,
    entity_key: str,
) -> dict:
    with db_conn() as conn:
        conn.execute(
            "DELETE FROM app_follows WHERE user_id = ? AND entity_type = ? AND entity_key = ?",
            (user["user_id"], entity_type, entity_key),
        )
        conn.commit()
        return {"ok": True}
