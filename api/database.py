import sqlite3
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(__file__).resolve().parents[1] / "wa_leg.sqlite"


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


@contextmanager
def db_conn():
    conn = get_conn()
    try:
        yield conn
    finally:
        conn.close()


def init_app_tables() -> None:
    with db_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS app_users (
              user_id INTEGER PRIMARY KEY AUTOINCREMENT,
              email TEXT NOT NULL UNIQUE,
              password_hash TEXT NOT NULL,
              created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS app_sessions (
              token TEXT PRIMARY KEY,
              user_id INTEGER NOT NULL,
              created_at TEXT NOT NULL,
              expires_at TEXT NOT NULL,
              FOREIGN KEY (user_id) REFERENCES app_users(user_id)
            );

            CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions(user_id);

            CREATE TABLE IF NOT EXISTS app_follows (
              user_id INTEGER NOT NULL,
              entity_type TEXT NOT NULL,
              entity_key TEXT NOT NULL,
              created_at TEXT NOT NULL,
              PRIMARY KEY (user_id, entity_type, entity_key),
              FOREIGN KEY (user_id) REFERENCES app_users(user_id)
            );

            CREATE TABLE IF NOT EXISTS bill_text_versions (
              text_version_id INTEGER PRIMARY KEY AUTOINCREMENT,
              biennium TEXT NOT NULL,
              bill_id TEXT NOT NULL,
              source_type TEXT NOT NULL,          -- document | amendment
              source_key TEXT NOT NULL,           -- documents.doc_key | amendments.amendment_key
              source_label TEXT,                  -- display label
              source_url TEXT,                    -- html/pdf source URL used for extraction
              extracted_text TEXT,
              extracted_at TEXT NOT NULL,
              UNIQUE (biennium, bill_id, source_type, source_key)
            );

            CREATE INDEX IF NOT EXISTS idx_bill_text_versions_lookup
              ON bill_text_versions(biennium, bill_id, source_type);

            CREATE TABLE IF NOT EXISTS bill_text_diffs (
              diff_id INTEGER PRIMARY KEY AUTOINCREMENT,
              biennium TEXT NOT NULL,
              bill_id TEXT NOT NULL,
              from_source_key TEXT NOT NULL,
              to_source_key TEXT NOT NULL,
              diff_text TEXT,
              generated_at TEXT NOT NULL,
              UNIQUE (biennium, bill_id, from_source_key, to_source_key)
            );
            """
        )
        sponsors_exists = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sponsors' LIMIT 1"
        ).fetchone()
        if sponsors_exists:
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_sponsors_biennium_entity_name ON sponsors(biennium, sponsor_entity_type, sponsor_name)"
            )
        conn.commit()
