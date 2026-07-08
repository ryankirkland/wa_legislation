"""Notification outbox generator (Phase 1: in-app only).

After each ingest run, turns newly ingested bill status events into
notification rows for users who follow those bills. Rows land in
user_notifications and are read by the Next.js /notifications page.
Email delivery (Phase 2) will drain the same outbox via sent_at.

Watermark semantics: only events with ingested_at AFTER the stored
watermark generate notifications. On the very first run the watermark is
baselined to the newest event WITHOUT generating anything — users should
be notified about what happens after they follow, not a dump of history.

Usage:
    python -m api.notifications [--db wa_leg.sqlite] [--since ISO]

Also invoked automatically at the end of an ingest run.
"""
from __future__ import annotations

import argparse
import sqlite3
from datetime import datetime, timezone

WATERMARK_KEY = "notifications_bill_events"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def ensure_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS user_notifications (
          notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          entity_type TEXT NOT NULL,
          entity_key TEXT NOT NULL,
          biennium TEXT,
          bill_number INTEGER,
          event_summary TEXT NOT NULL,
          action_date TEXT,
          created_at TEXT NOT NULL,
          read_at TEXT,
          sent_at TEXT,
          UNIQUE (user_id, entity_type, entity_key, event_summary, action_date),
          FOREIGN KEY (user_id) REFERENCES app_users(user_id)
        );

        CREATE INDEX IF NOT EXISTS idx_user_notifications_user
          ON user_notifications(user_id, created_at DESC);
        """
    )


def _get_watermark(conn: sqlite3.Connection) -> str | None:
    row = conn.execute(
        "SELECT watermark_value FROM ingest_watermarks WHERE source_name = ?",
        (WATERMARK_KEY,),
    ).fetchone()
    return row[0] if row else None


def _set_watermark(conn: sqlite3.Connection, value: str) -> None:
    conn.execute(
        """
        INSERT INTO ingest_watermarks (source_name, watermark_value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT (source_name) DO UPDATE SET
          watermark_value = excluded.watermark_value,
          updated_at = excluded.updated_at
        """,
        (WATERMARK_KEY, value, now_iso()),
    )


def generate_notifications(conn: sqlite3.Connection, *, since: str | None = None) -> dict:
    ensure_tables(conn)

    max_row = conn.execute("SELECT MAX(ingested_at) FROM bill_status_events").fetchone()
    max_ingested = max_row[0] if max_row else None
    if max_ingested is None:
        return {"created": 0, "baseline": False}

    watermark = since or _get_watermark(conn)
    if watermark is None:
        # First activation: baseline without notifying about all of history.
        _set_watermark(conn, max_ingested)
        conn.commit()
        return {"created": 0, "baseline": True}

    cur = conn.execute(
        """
        INSERT OR IGNORE INTO user_notifications
          (user_id, entity_type, entity_key, biennium, bill_number, event_summary, action_date, created_at)
        SELECT
          f.user_id,
          'bill',
          f.entity_key,
          b.biennium,
          b.bill_number,
          e.history_line,
          e.action_date,
          ?
        FROM bill_status_events e
        JOIN bills b
          ON b.biennium = e.biennium AND b.bill_id = e.bill_id
        JOIN app_follows f
          ON f.entity_type = 'bill'
         AND f.entity_key = b.biennium || ':' || b.bill_number
        WHERE e.ingested_at > ?
          AND e.history_line IS NOT NULL
          AND e.history_line != ''
        """,
        (now_iso(), watermark),
    )
    created = cur.rowcount if cur.rowcount and cur.rowcount > 0 else 0
    _set_watermark(conn, max_ingested)
    conn.commit()
    return {"created": created, "baseline": False}


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate follow notifications from new status events")
    parser.add_argument("--db", default="wa_leg.sqlite", help="Path to SQLite database")
    parser.add_argument("--since", default=None, help="Override watermark: process events ingested after this ISO timestamp")
    args = parser.parse_args()
    conn = sqlite3.connect(args.db)
    try:
        stats = generate_notifications(conn, since=args.since)
        if stats["baseline"]:
            print("Notifications watermark baselined — no historical notifications generated.")
        else:
            print(f"Notifications created: {stats['created']}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
