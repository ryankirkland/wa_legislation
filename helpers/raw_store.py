"""Bronze layer: record every WA web-service response before parsing.

`raw_get(url, params=..., timeout=...)` is a drop-in replacement for
`requests.get` used at every API fetch site. Each response is stored in a
separate SQLite database (wa_leg_raw.sqlite by default) as a
zlib-compressed blob keyed by request + content hash, so identical
responses across re-runs are stored once. If the medallion "silver" schema
(the main wa_leg.sqlite tables) ever needs restructuring, history can be
replayed from here instead of re-fetching years of API calls.

Recording is fail-open: a raw-store error logs a warning and the response
is still returned, so ingestion never breaks because of the bronze layer.

Scope note: this captures the structured WA web-service endpoints (the
data our tables are derived from). Bill-text HTML fetched by the text
pipeline is deliberately excluded — it is stable, re-fetchable archival
content addressed by URL, and its extraction is already persisted in
bill_text_versions.

Environment:
    WA_LEG_RAW_DB — override the bronze database path (default wa_leg_raw.sqlite)
"""
from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import threading
import zlib
from datetime import datetime, timezone
from pathlib import Path

import requests

_DEFAULT_DB = Path(__file__).resolve().parents[1] / "wa_leg_raw.sqlite"

_lock = threading.Lock()
_conn: sqlite3.Connection | None = None


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _raw_db_path() -> str:
    return os.environ.get("WA_LEG_RAW_DB", str(_DEFAULT_DB))


def _get_conn() -> sqlite3.Connection:
    global _conn
    if _conn is not None:
        return _conn
    conn = sqlite3.connect(_raw_db_path(), check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA busy_timeout=5000")
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS raw_payloads (
          payload_id INTEGER PRIMARY KEY AUTOINCREMENT,
          endpoint TEXT NOT NULL,           -- last path segment, e.g. GetLegislation
          url TEXT NOT NULL,                -- base URL without query string
          params_json TEXT,                 -- request params as sorted JSON
          request_key TEXT NOT NULL,        -- sha256(url + params_json)
          content_sha256 TEXT NOT NULL,     -- hash of the uncompressed body
          http_status INTEGER NOT NULL,
          content_encoding TEXT NOT NULL DEFAULT 'zlib',
          body BLOB NOT NULL,               -- zlib-compressed response body
          body_bytes INTEGER NOT NULL,      -- uncompressed size
          fetched_at TEXT NOT NULL,
          UNIQUE (request_key, content_sha256)
        );

        CREATE INDEX IF NOT EXISTS idx_raw_payloads_endpoint
          ON raw_payloads(endpoint, fetched_at);
        """
    )
    conn.commit()
    _conn = conn
    return conn


def _record(url: str, params: dict | None, resp: requests.Response) -> None:
    body = resp.content or b""
    params_json = json.dumps(params, sort_keys=True, default=str) if params else None
    request_key = hashlib.sha256((url + (params_json or "")).encode("utf-8")).hexdigest()
    content_sha = hashlib.sha256(body).hexdigest()
    endpoint = url.rstrip("/").rsplit("/", 1)[-1]
    with _lock:
        conn = _get_conn()
        conn.execute(
            """
            INSERT OR IGNORE INTO raw_payloads
              (endpoint, url, params_json, request_key, content_sha256,
               http_status, body, body_bytes, fetched_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                endpoint,
                url,
                params_json,
                request_key,
                content_sha,
                resp.status_code,
                zlib.compress(body, 6),
                len(body),
                _now_iso(),
            ),
        )
        conn.commit()


def raw_get(url: str, params: dict | None = None, timeout: int = 60, **kwargs) -> requests.Response:
    """Drop-in for requests.get that records the response in the bronze store."""
    resp = requests.get(url, params=params, timeout=timeout, **kwargs)
    try:
        _record(url, params, resp)
    except Exception as exc:  # never let bronze break ingestion
        print(f"WARNING: raw payload capture failed for {url}: {exc}")
    return resp
