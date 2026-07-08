import sqlite3
import json
from datetime import datetime, timezone
from typing import Iterable, Optional


SCHEMA_SQL = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS bills (
  biennium TEXT NOT NULL,
  bill_id TEXT NOT NULL,               -- e.g. "HB 2180", "SSB 5855"
  bill_number INTEGER,                 -- e.g. 2180, 5855
  short_description TEXT,
  long_description TEXT,
  legal_title TEXT,
  introduced_date TEXT,                -- YYYY-MM-DD
  active INTEGER,                      -- 0/1
  state_fiscal_note INTEGER,           -- 0/1
  local_fiscal_note INTEGER,           -- 0/1
  appropriations INTEGER,              -- 0/1
  requested_by_governor INTEGER,        -- 0/1
  requested_by_budget_committee INTEGER,
  requested_by_department INTEGER,
  requested_by_other INTEGER,
  original_agency TEXT,                -- "House"/"Senate"
  last_seen_at TEXT,                   -- ISO datetime
  PRIMARY KEY (biennium, bill_id)
);

CREATE INDEX IF NOT EXISTS idx_bills_billnum ON bills(biennium, bill_number);
CREATE INDEX IF NOT EXISTS idx_bills_intro ON bills(introduced_date);

CREATE TABLE IF NOT EXISTS bill_status_current (
  biennium TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  action_date TEXT,                    -- YYYY-MM-DD
  status TEXT,
  history_line TEXT,
  status_chamber TEXT,                 -- derived "House"/"Senate"
  amended_by_opposite_body INTEGER,
  partial_veto INTEGER,
  veto INTEGER,
  amendments_exist INTEGER,
  fetched_at TEXT,
  PRIMARY KEY (biennium, bill_id),
  FOREIGN KEY (biennium, bill_id) REFERENCES bills(biennium, bill_id)
);

CREATE TABLE IF NOT EXISTS bill_status_events (
  event_key TEXT PRIMARY KEY,          -- sha256(biennium|bill_id|date|status|history)
  biennium TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  action_date TEXT,                    -- YYYY-MM-DD
  status TEXT,
  history_line TEXT,
  status_chamber TEXT,                 -- derived "House"/"Senate"
  amended_by_opposite_body INTEGER,
  partial_veto INTEGER,
  veto INTEGER,
  amendments_exist INTEGER,
  ingested_at TEXT,
  FOREIGN KEY (biennium, bill_id) REFERENCES bills(biennium, bill_id)
);

CREATE INDEX IF NOT EXISTS idx_events_bill ON bill_status_events(biennium, bill_id, action_date);

CREATE TABLE IF NOT EXISTS sponsors (
  biennium TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  sponsor_name TEXT,                   -- display
  sponsor_id INTEGER NOT NULL,         -- if provided by endpoint
  sponsor_long_name TEXT,
  sponsor_agency TEXT,
  sponsor_acronym TEXT,
  sponsor_type TEXT,                   -- e.g. "Primary"/"Secondary"
  sponsor_order INTEGER,
  sponsor_phone TEXT,
  sponsor_email TEXT,
  sponsor_first_name TEXT,
  sponsor_last_name TEXT,
  sponsor_entity_type TEXT,            -- "legislator" / "committee" / "unknown"
  is_primary INTEGER,                  -- 0/1 if you want later
  PRIMARY KEY (biennium, bill_id, sponsor_id),
  FOREIGN KEY (biennium, bill_id) REFERENCES bills(biennium, bill_id)
);

CREATE INDEX IF NOT EXISTS idx_sponsors_biennium_entity_name
  ON sponsors(biennium, sponsor_entity_type, sponsor_name);

CREATE TABLE IF NOT EXISTS legislators (
  legislator_id INTEGER PRIMARY KEY,   -- SponsorService member Id
  biennium TEXT,                       -- roster source biennium
  name TEXT,
  long_name TEXT,
  agency TEXT,
  acronym TEXT,
  party TEXT,
  district TEXT,
  legislator_photo_link TEXT,
  phone TEXT,
  email TEXT,
  first_name TEXT,
  last_name TEXT,
  is_active INTEGER,                   -- 0/1
  last_seen_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_legislators_biennium ON legislators(biennium, agency, party);

CREATE TABLE IF NOT EXISTS committees (
  committee_id INTEGER PRIMARY KEY,
  biennium TEXT,
  name TEXT NOT NULL,
  long_name TEXT,
  agency TEXT,
  acronym TEXT,
  phone TEXT,
  is_active INTEGER,
  last_seen_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_committees_biennium ON committees(biennium, agency, name);

CREATE TABLE IF NOT EXISTS committee_memberships (
  committee_id INTEGER NOT NULL,
  legislator_id INTEGER NOT NULL,
  biennium TEXT,
  role TEXT,
  party TEXT,
  district TEXT,
  is_active INTEGER,
  last_seen_at TEXT,
  PRIMARY KEY (committee_id, legislator_id),
  FOREIGN KEY (committee_id) REFERENCES committees(committee_id),
  FOREIGN KEY (legislator_id) REFERENCES legislators(legislator_id)
);

CREATE INDEX IF NOT EXISTS idx_committee_memberships_biennium ON committee_memberships(biennium, committee_id, legislator_id);

CREATE TABLE IF NOT EXISTS committee_meetings (
  agenda_id INTEGER PRIMARY KEY,
  biennium TEXT,
  agency TEXT,
  meeting_date TEXT,                  -- ISO datetime
  cancelled INTEGER,                  -- 0/1
  revised_at TEXT,                    -- ISO datetime
  committee_type TEXT,
  source_endpoint TEXT,
  ingested_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_committee_meetings_date ON committee_meetings(meeting_date, revised_at);

CREATE TABLE IF NOT EXISTS committee_meeting_committees (
  agenda_id INTEGER NOT NULL,
  committee_id INTEGER NOT NULL,
  biennium TEXT,
  agency TEXT,
  committee_name TEXT,
  committee_acronym TEXT,
  PRIMARY KEY (agenda_id, committee_id),
  FOREIGN KEY (agenda_id) REFERENCES committee_meetings(agenda_id),
  FOREIGN KEY (committee_id) REFERENCES committees(committee_id)
);

CREATE INDEX IF NOT EXISTS idx_committee_meeting_committees_lookup ON committee_meeting_committees(biennium, committee_id, agenda_id);

CREATE TABLE IF NOT EXISTS committee_meeting_items (
  item_key TEXT PRIMARY KEY,
  agenda_id INTEGER NOT NULL,
  biennium TEXT,
  bill_id TEXT,
  bill_number INTEGER,
  hearing_type TEXT,
  hearing_type_description TEXT,
  source_endpoint TEXT,
  ingested_at TEXT,
  FOREIGN KEY (agenda_id) REFERENCES committee_meetings(agenda_id)
);

CREATE INDEX IF NOT EXISTS idx_committee_meeting_items_bill ON committee_meeting_items(biennium, bill_id, bill_number);

CREATE TABLE IF NOT EXISTS bill_categories (
  category_key TEXT PRIMARY KEY,       -- sha256(biennium|bill_id|action_date|category|history_text)
  biennium TEXT NOT NULL,
  bill_id TEXT,
  bill_number INTEGER NOT NULL,
  action_date TEXT,                    -- YYYY-MM-DD
  category TEXT,
  history_text TEXT,
  agency TEXT,
  source_endpoint TEXT,
  ingested_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_bill_categories_lookup ON bill_categories(biennium, bill_number, action_date, category);

CREATE TABLE IF NOT EXISTS amendments (
  amendment_key TEXT PRIMARY KEY,      -- stable hash
  biennium TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  bill_number INTEGER,
  name TEXT,
  bill_id_inner TEXT,
  legislative_session TEXT,
  type TEXT,
  floor_number INTEGER,
  sponsor_name TEXT,
  description TEXT,
  drafter TEXT,
  floor_action TEXT,
  floor_action_date TEXT,              -- YYYY-MM-DD
  document_exists INTEGER,
  htm_url TEXT,
  pdf_url TEXT,
  agency TEXT,
  ingested_at TEXT,
  FOREIGN KEY (biennium, bill_id) REFERENCES bills(biennium, bill_id)
);

CREATE INDEX IF NOT EXISTS idx_amend_bill ON amendments(biennium, bill_id, floor_action_date);

CREATE TABLE IF NOT EXISTS roll_calls (
  roll_call_key TEXT PRIMARY KEY,      -- stable hash
  biennium TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  agency TEXT,
  motion TEXT,
  sequence_number INTEGER,
  vote_date TEXT,                      -- YYYY-MM-DD
  yea_count INTEGER,
  nay_count INTEGER,
  absent_count INTEGER,
  excused_count INTEGER,
  ingested_at TEXT,
  FOREIGN KEY (biennium, bill_id) REFERENCES bills(biennium, bill_id)
);

CREATE INDEX IF NOT EXISTS idx_rollcalls_bill ON roll_calls(biennium, bill_id, vote_date);

CREATE TABLE IF NOT EXISTS votes (
  roll_call_key TEXT NOT NULL,
  member_id INTEGER NOT NULL,
  name TEXT,
  vote TEXT,
  PRIMARY KEY (roll_call_key, member_id),
  FOREIGN KEY (roll_call_key) REFERENCES roll_calls(roll_call_key)
);

CREATE INDEX IF NOT EXISTS idx_votes_member ON votes(member_id, vote);

CREATE TABLE IF NOT EXISTS documents (
  doc_key TEXT PRIMARY KEY,            -- stable hash
  biennium TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  document_class TEXT,
  name TEXT,
  htm_url TEXT,
  pdf_url TEXT,
  ingested_at TEXT,
  FOREIGN KEY (biennium, bill_id) REFERENCES bills(biennium, bill_id)
);

CREATE INDEX IF NOT EXISTS idx_docs_bill ON documents(biennium, bill_id);

CREATE TABLE IF NOT EXISTS bill_outcomes (
  outcome_key TEXT PRIMARY KEY,        -- sha256(biennium|bill_id|outcome_type)
  biennium TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  bill_number INTEGER,
  outcome_type TEXT NOT NULL,          -- governor_signed/governor_vetoed/governor_partial_veto/rejected_heuristic
  outcome_date TEXT,                   -- YYYY-MM-DD when known
  source_endpoint TEXT,
  source_detail TEXT,
  ingested_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_outcomes_lookup ON bill_outcomes(biennium, outcome_type, outcome_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_outcomes_unique ON bill_outcomes(biennium, bill_id, outcome_type);

CREATE TABLE IF NOT EXISTS ingest_runs (
  run_id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,                -- running/success/failed
  mode TEXT,
  since_date TEXT,
  status_begin TEXT,
  status_end TEXT,
  message TEXT
);

CREATE TABLE IF NOT EXISTS ingest_watermarks (
  source_name TEXT PRIMARY KEY,
  watermark_value TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS ingest_issues (
  issue_id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT,
  stage TEXT,
  biennium TEXT,
  bill_number TEXT,
  bill_id TEXT,
  message TEXT
);
"""


def connect(db_path: str) -> sqlite3.Connection:
    # Generous lock timeout: long ingest runs share the WAL database with the
    # Next.js app, whose app-table connections are writable. The 5s default
    # aborted a multi-hour backfill mid-run with "database is locked".
    conn = sqlite3.connect(db_path, timeout=60)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA_SQL)
    _migrate_legislators_schema(conn)
    _migrate_status_chamber_schema(conn)
    _migrate_sponsors_schema(conn)
    refresh_sponsor_entity_types(conn)
    _create_read_views(conn)
    conn.commit()


def _b(v: Optional[bool]) -> Optional[int]:
    if v is None:
        return None
    return 1 if v else 0


def _table_has_column(conn: sqlite3.Connection, table_name: str, column_name: str) -> bool:
    rows = conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    return any(r[1] == column_name for r in rows)


def _migrate_sponsors_schema(conn: sqlite3.Connection) -> None:
    if not _table_has_column(conn, "sponsors", "sponsor_entity_type"):
        conn.execute("ALTER TABLE sponsors ADD COLUMN sponsor_entity_type TEXT")
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_sponsors_entity_type ON sponsors(sponsor_entity_type)"
    )
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_sponsors_biennium_entity_name ON sponsors(biennium, sponsor_entity_type, sponsor_name)"
    )


def _legislator_photo_link(legislator_id: Optional[int]) -> Optional[str]:
    if legislator_id is None:
        return None
    try:
        lid = int(legislator_id)
    except (TypeError, ValueError):
        return None
    if lid <= 0:
        return None
    return f"https://leg.wa.gov/memberphoto/{lid}.jpg"


def _migrate_legislators_schema(conn: sqlite3.Connection) -> None:
    if not _table_has_column(conn, "legislators", "legislator_photo_link"):
        conn.execute("ALTER TABLE legislators ADD COLUMN legislator_photo_link TEXT")

    rows = conn.execute(
        """
        SELECT legislator_id
        FROM legislators
        WHERE legislator_photo_link IS NULL OR TRIM(legislator_photo_link) = ''
        """
    ).fetchall()
    if rows:
        conn.executemany(
            "UPDATE legislators SET legislator_photo_link = ? WHERE legislator_id = ?",
            [(_legislator_photo_link(r["legislator_id"]), r["legislator_id"]) for r in rows],
        )


def infer_status_chamber(status: Optional[str], history_line: Optional[str]) -> Optional[str]:
    status = (status or "").strip()
    history = (history_line or "").strip()
    hay = f"{status} {history}".lower()

    if "house" in hay:
        return "House"
    if "senate" in hay:
        return "Senate"

    # WA status codes commonly start with H/S (e.g. H2nd Reading, S Rules X)
    if status[:1].lower() == "h":
        return "House"
    if status[:1].lower() == "s":
        return "Senate"
    return None


def _migrate_status_chamber_schema(conn: sqlite3.Connection) -> None:
    if not _table_has_column(conn, "bill_status_current", "status_chamber"):
        conn.execute("ALTER TABLE bill_status_current ADD COLUMN status_chamber TEXT")
    if not _table_has_column(conn, "bill_status_events", "status_chamber"):
        conn.execute("ALTER TABLE bill_status_events ADD COLUMN status_chamber TEXT")

    # Backfill existing rows so UI/API can consume stored chamber values immediately.
    for table_name in ("bill_status_current", "bill_status_events"):
        rows = conn.execute(
            f"""
            SELECT rowid, status, history_line
            FROM {table_name}
            WHERE status_chamber IS NULL OR status_chamber NOT IN ('House', 'Senate')
            """
        ).fetchall()
        if not rows:
            continue
        updates = []
        for row in rows:
            updates.append((infer_status_chamber(row["status"], row["history_line"]), row["rowid"]))
        conn.executemany(
            f"UPDATE {table_name} SET status_chamber = ? WHERE rowid = ?",
            updates,
        )


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _create_read_views(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE VIEW IF NOT EXISTS v_bill_latest_outcomes AS
        WITH family AS (
          SELECT
            b.biennium,
            b.bill_number,
            MIN(b.bill_id) AS sample_bill_id,
            MIN(b.short_description) AS short_description,
            MIN(b.introduced_date) AS introduced_date
          FROM bills b
          GROUP BY b.biennium, b.bill_number
        ),
        gov AS (
          -- Single join + conditional aggregation: ~200x faster than 3 correlated EXISTS per row
          SELECT bv.biennium, bv.bill_number,
            MAX(CASE WHEN o.outcome_type = 'governor_vetoed'       THEN 1 ELSE 0 END) AS vetoed,
            MAX(CASE WHEN o.outcome_type = 'governor_partial_veto' THEN 1 ELSE 0 END) AS partial_veto,
            MAX(CASE WHEN o.outcome_type = 'governor_signed'       THEN 1 ELSE 0 END) AS signed
          FROM bills bv
          JOIN bill_outcomes o ON o.biennium = bv.biennium AND o.bill_id = bv.bill_id
          GROUP BY bv.biennium, bv.bill_number
        )
        SELECT
          f.biennium,
          f.bill_number,
          f.sample_bill_id AS bill_id,
          f.short_description,
          f.introduced_date,
          CASE
            WHEN go.vetoed       = 1 THEN 'Governor Vetoed'
            WHEN go.partial_veto = 1 THEN 'Governor Partial Veto'
            WHEN go.signed       = 1 THEN 'Governor Signed'
            ELSE 'Has not reached governor'
          END AS governor_stage
        FROM family f
        LEFT JOIN gov go ON go.biennium = f.biennium AND go.bill_number = f.bill_number;

        CREATE VIEW IF NOT EXISTS v_legislator_stats AS
        WITH sponsor_counts AS (
          SELECT
            s.sponsor_id AS legislator_id,
            COUNT(DISTINCT s.bill_id) AS sponsored_bills,
            COUNT(DISTINCT s.biennium) AS sponsor_biennia
          FROM sponsors s
          WHERE s.sponsor_entity_type = 'legislator'
          GROUP BY s.sponsor_id
        ),
        vote_counts AS (
          SELECT
            v.member_id AS legislator_id,
            COUNT(*) AS total_votes
          FROM votes v
          GROUP BY v.member_id
        ),
        committee_counts AS (
          SELECT
            cm.legislator_id,
            COUNT(DISTINCT cm.committee_id) AS committees
          FROM committee_memberships cm
          GROUP BY cm.legislator_id
        )
        SELECT
          l.legislator_id,
          l.biennium,
          l.name,
          l.long_name,
          l.agency,
          l.party,
          l.district,
          COALESCE(sc.sponsored_bills, 0) AS sponsored_bills,
          COALESCE(sc.sponsor_biennia, 0) AS sponsor_biennia,
          COALESCE(vc.total_votes, 0) AS total_votes,
          COALESCE(cc.committees, 0) AS committees
        FROM legislators l
        LEFT JOIN sponsor_counts sc ON sc.legislator_id = l.legislator_id
        LEFT JOIN vote_counts vc ON vc.legislator_id = l.legislator_id
        LEFT JOIN committee_counts cc ON cc.legislator_id = l.legislator_id;

        CREATE VIEW IF NOT EXISTS v_committee_activity AS
        WITH membership_counts AS (
          SELECT committee_id, COUNT(*) AS memberships
          FROM committee_memberships
          GROUP BY committee_id
        ),
        meeting_counts AS (
          SELECT cmc.committee_id, COUNT(DISTINCT cmc.agenda_id) AS meetings
          FROM committee_meeting_committees cmc
          GROUP BY cmc.committee_id
        ),
        item_counts AS (
          SELECT cmc.committee_id, COUNT(cmi.item_key) AS hearing_items
          FROM committee_meeting_committees cmc
          JOIN committee_meeting_items cmi ON cmi.agenda_id = cmc.agenda_id
          GROUP BY cmc.committee_id
        )
        SELECT
          c.committee_id,
          c.biennium,
          c.agency,
          c.name,
          c.long_name,
          c.acronym,
          COALESCE(mc.memberships, 0) AS memberships,
          COALESCE(mtc.meetings, 0) AS meetings,
          COALESCE(ic.hearing_items, 0) AS hearing_items
        FROM committees c
        LEFT JOIN membership_counts mc ON mc.committee_id = c.committee_id
        LEFT JOIN meeting_counts mtc ON mtc.committee_id = c.committee_id
        LEFT JOIN item_counts ic ON ic.committee_id = c.committee_id;

        CREATE VIEW IF NOT EXISTS v_bill_topics AS
        SELECT DISTINCT
          bc.biennium,
          b.bill_number,
          CASE
            WHEN bc.history_text LIKE '%Appropriations%'
              OR bc.history_text LIKE '%Ways & Means%'
              OR bc.history_text LIKE '%Finance%'
              OR bc.history_text LIKE '%Capital Budget%'
              THEN 'Fiscal Policy'
            WHEN bc.history_text LIKE '%referred to Housing%'
              THEN 'Housing'
            WHEN bc.history_text LIKE '%Transportation%'
              THEN 'Transportation'
            WHEN bc.history_text LIKE '%Labor%'
              THEN 'Labor & Employment'
            WHEN bc.history_text LIKE '%Health Care%'
              OR bc.history_text LIKE '%Health & Long%'
              THEN 'Health Care'
            WHEN bc.history_text LIKE '%Human Services%'
              THEN 'Human Services'
            WHEN bc.history_text LIKE '%Law & Justice%'
              OR bc.history_text LIKE '%Community Safety%'
              OR bc.history_text LIKE '%Civil Rights%'
              THEN 'Public Safety & Justice'
            WHEN bc.history_text LIKE '%State Government%'
              OR bc.history_text LIKE '%Local Government%'
              THEN 'Government & Elections'
            WHEN bc.history_text LIKE '%Environment%'
              OR bc.history_text LIKE '%Agriculture%'
              THEN 'Environment & Energy'
            WHEN bc.history_text LIKE '%Education%'
              OR bc.history_text LIKE '%Postsecondary%'
              THEN 'Education'
            WHEN bc.history_text LIKE '%Business%'
              OR bc.history_text LIKE '%Consumer%'
              OR bc.history_text LIKE '%Technology%'
              THEN 'Business & Technology'
            ELSE NULL
          END AS topic
        FROM bill_categories bc
        JOIN bills b ON b.biennium = bc.biennium AND b.bill_id = bc.bill_id
        WHERE bc.history_text LIKE 'First reading, referred to%';
        """
    )


def infer_sponsor_entity_type(sponsor: dict) -> str:
    first_name = sponsor.get("first_name") or sponsor.get("sponsor_first_name")
    last_name = sponsor.get("last_name") or sponsor.get("sponsor_last_name")
    if first_name or last_name:
        return "legislator"
    return "committee"


def start_ingest_run(
    conn: sqlite3.Connection,
    *,
    mode: str,
    since_date: str | None = None,
    status_begin: str | None = None,
    status_end: str | None = None,
) -> str:
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S") + "_" + str(int(datetime.now(timezone.utc).timestamp()))
    conn.execute(
        """
        INSERT INTO ingest_runs (run_id, started_at, status, mode, since_date, status_begin, status_end)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (run_id, _now_iso(), "running", mode, since_date, status_begin, status_end),
    )
    return run_id


def finish_ingest_run(conn: sqlite3.Connection, run_id: str, *, status: str, message: str | None = None) -> None:
    conn.execute(
        """
        UPDATE ingest_runs
        SET finished_at = ?, status = ?, message = ?
        WHERE run_id = ?
        """,
        (_now_iso(), status, message, run_id),
    )


def set_ingest_watermark(conn: sqlite3.Connection, source_name: str, watermark_value: str) -> None:
    conn.execute(
        """
        INSERT INTO ingest_watermarks (source_name, watermark_value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT (source_name) DO UPDATE SET
          watermark_value = excluded.watermark_value,
          updated_at = excluded.updated_at
        """,
        (source_name, watermark_value, _now_iso()),
    )


def refresh_sponsor_entity_types(
    conn: sqlite3.Connection,
    *,
    biennium: str | None = None,
    bill_id: str | None = None,
) -> None:
    where = []
    params: dict[str, str] = {}
    if biennium:
        where.append("s.biennium = :biennium")
        params["biennium"] = biennium
    if bill_id:
        where.append("s.bill_id = :bill_id")
        params["bill_id"] = bill_id
    where_sql = f"WHERE {' AND '.join(where)}" if where else ""

    conn.execute(
        f"""
        UPDATE sponsors AS s
        SET sponsor_entity_type = CASE
          WHEN COALESCE(s.sponsor_first_name, '') <> '' OR COALESCE(s.sponsor_last_name, '') <> '' THEN 'legislator'
          WHEN EXISTS (
            SELECT 1
            FROM votes v
            WHERE v.member_id = s.sponsor_id
          ) THEN 'legislator'
          ELSE 'committee'
        END
        {where_sql}
        """,
        params,
    )


def upsert_bill(conn: sqlite3.Connection, bill: dict) -> None:
    conn.execute(
        """
        INSERT INTO bills (
          biennium, bill_id, bill_number,
          short_description, long_description, legal_title,
          introduced_date, active,
          state_fiscal_note, local_fiscal_note, appropriations,
          requested_by_governor, requested_by_budget_committee, requested_by_department, requested_by_other,
          original_agency, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (biennium, bill_id) DO UPDATE SET
          bill_number=excluded.bill_number,
          short_description=excluded.short_description,
          long_description=excluded.long_description,
          legal_title=excluded.legal_title,
          introduced_date=excluded.introduced_date,
          active=excluded.active,
          state_fiscal_note=excluded.state_fiscal_note,
          local_fiscal_note=excluded.local_fiscal_note,
          appropriations=excluded.appropriations,
          requested_by_governor=excluded.requested_by_governor,
          requested_by_budget_committee=excluded.requested_by_budget_committee,
          requested_by_department=excluded.requested_by_department,
          requested_by_other=excluded.requested_by_other,
          original_agency=excluded.original_agency,
          last_seen_at=excluded.last_seen_at
        """,
        (
            bill.get("biennium"),
            bill.get("bill_id"),
            bill.get("bill_number"),
            bill.get("short_description"),
            bill.get("long_description"),
            bill.get("legal_title"),
            bill.get("introduced_date"),
            _b(bill.get("active")),
            _b(bill.get("state_fiscal_note")),
            _b(bill.get("local_fiscal_note")),
            _b(bill.get("appropriations")),
            _b(bill.get("requested_by_governor")),
            _b(bill.get("requested_by_budget_committee")),
            _b(bill.get("requested_by_department")),
            _b(bill.get("requested_by_other")),
            bill.get("original_agency"),
            bill.get("last_seen_at"),
        ),
    )


def upsert_current_status(conn: sqlite3.Connection, biennium: str, bill_id: str, status: dict) -> None:
    conn.execute(
        """
        INSERT INTO bill_status_current (
          biennium, bill_id, action_date, status, history_line, status_chamber,
          amended_by_opposite_body, partial_veto, veto, amendments_exist,
          fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (biennium, bill_id) DO UPDATE SET
          action_date=excluded.action_date,
          status=excluded.status,
          history_line=excluded.history_line,
          status_chamber=excluded.status_chamber,
          amended_by_opposite_body=excluded.amended_by_opposite_body,
          partial_veto=excluded.partial_veto,
          veto=excluded.veto,
          amendments_exist=excluded.amendments_exist,
          fetched_at=excluded.fetched_at
        """,
        (
            biennium, bill_id,
            status.get("action_date"),
            status.get("status"),
            status.get("history_line"),
            status.get("status_chamber") or infer_status_chamber(status.get("status"), status.get("history_line")),
            _b(status.get("amended_by_opposite_body")),
            _b(status.get("partial_veto")),
            _b(status.get("veto")),
            _b(status.get("amendments_exist")),
            status.get("fetched_at"),
        ),
    )


def insert_status_events(conn: sqlite3.Connection, events: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT OR IGNORE INTO bill_status_events (
          event_key, biennium, bill_id, action_date, status, history_line, status_chamber,
          amended_by_opposite_body, partial_veto, veto, amendments_exist, ingested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (
                e["event_key"], e.get("biennium"), e.get("bill_id"),
                e.get("action_date"), e.get("status"), e.get("history_line"),
                e.get("status_chamber") or infer_status_chamber(e.get("status"), e.get("history_line")),
                _b(e.get("amended_by_opposite_body")),
                _b(e.get("partial_veto")),
                _b(e.get("veto")),
                _b(e.get("amendments_exist")),
                e.get("ingested_at"),
            )
            for e in events
        ],
    )


def upsert_sponsors(conn: sqlite3.Connection, biennium: str, bill_id: str, sponsors: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO sponsors (
          biennium, bill_id, sponsor_name, sponsor_id,
          sponsor_long_name, sponsor_agency, sponsor_acronym,
          sponsor_type, sponsor_order, sponsor_phone, sponsor_email,
          sponsor_first_name, sponsor_last_name, sponsor_entity_type, is_primary
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (biennium, bill_id, sponsor_id) DO UPDATE SET
          sponsor_name=excluded.sponsor_name,
          sponsor_id=excluded.sponsor_id,
          sponsor_long_name=excluded.sponsor_long_name,
          sponsor_agency=excluded.sponsor_agency,
          sponsor_acronym=excluded.sponsor_acronym,
          sponsor_type=excluded.sponsor_type,
          sponsor_order=excluded.sponsor_order,
          sponsor_phone=excluded.sponsor_phone,
          sponsor_email=excluded.sponsor_email,
          sponsor_first_name=excluded.sponsor_first_name,
          sponsor_last_name=excluded.sponsor_last_name,
          sponsor_entity_type=excluded.sponsor_entity_type,
          is_primary=excluded.is_primary
        """,
        [
            (
                biennium, bill_id,
                s.get("name") or s.get("sponsor_name"),
                s.get("id") or s.get("sponsor_id"),
                s.get("long_name") or s.get("sponsor_long_name"),
                s.get("agency") or s.get("sponsor_agency"),
                s.get("acronym") or s.get("sponsor_acronym"),
                s.get("type") or s.get("sponsor_type"),
                s.get("order") or s.get("sponsor_order"),
                s.get("phone") or s.get("sponsor_phone"),
                s.get("email") or s.get("sponsor_email"),
                s.get("first_name") or s.get("sponsor_first_name"),
                s.get("last_name") or s.get("sponsor_last_name"),
                s.get("entity_type") or s.get("sponsor_entity_type") or infer_sponsor_entity_type(s),
                _b(s.get("is_primary")),
            )
            for s in sponsors
        ],
    )


def upsert_legislators(conn: sqlite3.Connection, legislators: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO legislators (
          legislator_id, biennium, name, long_name, agency, acronym, party, district,
          legislator_photo_link, phone, email, first_name, last_name, is_active, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (legislator_id) DO UPDATE SET
          biennium=excluded.biennium,
          name=excluded.name,
          long_name=excluded.long_name,
          agency=excluded.agency,
          acronym=excluded.acronym,
          party=excluded.party,
          district=excluded.district,
          legislator_photo_link=excluded.legislator_photo_link,
          phone=excluded.phone,
          email=excluded.email,
          first_name=excluded.first_name,
          last_name=excluded.last_name,
          is_active=excluded.is_active,
          last_seen_at=excluded.last_seen_at
        """,
        [
            (
                l.get("legislator_id") or l.get("id"),
                l.get("biennium"),
                l.get("name"),
                l.get("long_name"),
                l.get("agency"),
                l.get("acronym"),
                l.get("party"),
                l.get("district"),
                l.get("legislator_photo_link") or _legislator_photo_link(l.get("legislator_id") or l.get("id")),
                l.get("phone"),
                l.get("email"),
                l.get("first_name"),
                l.get("last_name"),
                _b(l.get("is_active") if l.get("is_active") is not None else True),
                l.get("last_seen_at") or _now_iso(),
            )
            for l in legislators
            if (l.get("legislator_id") or l.get("id")) is not None
        ],
    )


def upsert_committees(conn: sqlite3.Connection, committees: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO committees (
          committee_id, biennium, name, long_name, agency, acronym, phone, is_active, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (committee_id) DO UPDATE SET
          biennium=excluded.biennium,
          name=excluded.name,
          long_name=excluded.long_name,
          agency=excluded.agency,
          acronym=excluded.acronym,
          phone=excluded.phone,
          is_active=excluded.is_active,
          last_seen_at=excluded.last_seen_at
        """,
        [
            (
                c.get("committee_id") or c.get("id"),
                c.get("biennium"),
                c.get("name"),
                c.get("long_name"),
                c.get("agency"),
                c.get("acronym"),
                c.get("phone"),
                _b(c.get("is_active") if c.get("is_active") is not None else True),
                c.get("last_seen_at") or _now_iso(),
            )
            for c in committees
            if (c.get("committee_id") or c.get("id")) is not None and c.get("name")
        ],
    )


def upsert_committee_memberships(conn: sqlite3.Connection, memberships: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO committee_memberships (
          committee_id, legislator_id, biennium, role, party, district, is_active, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (committee_id, legislator_id) DO UPDATE SET
          biennium=excluded.biennium,
          role=excluded.role,
          party=excluded.party,
          district=excluded.district,
          is_active=excluded.is_active,
          last_seen_at=excluded.last_seen_at
        """,
        [
            (
                m.get("committee_id"),
                m.get("legislator_id") or m.get("member_id") or m.get("id"),
                m.get("biennium"),
                m.get("role"),
                m.get("party"),
                m.get("district"),
                _b(m.get("is_active") if m.get("is_active") is not None else True),
                m.get("last_seen_at") or _now_iso(),
            )
            for m in memberships
            if m.get("committee_id") is not None
            and (m.get("legislator_id") or m.get("member_id") or m.get("id")) is not None
        ],
    )


def upsert_committee_meetings(conn: sqlite3.Connection, meetings: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO committee_meetings (
          agenda_id, biennium, agency, meeting_date, cancelled, revised_at, committee_type, source_endpoint, ingested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (agenda_id) DO UPDATE SET
          biennium=excluded.biennium,
          agency=excluded.agency,
          meeting_date=excluded.meeting_date,
          cancelled=excluded.cancelled,
          revised_at=excluded.revised_at,
          committee_type=excluded.committee_type,
          source_endpoint=excluded.source_endpoint,
          ingested_at=excluded.ingested_at
        """,
        [
            (
                m.get("agenda_id"),
                m.get("biennium"),
                m.get("agency"),
                m.get("meeting_date"),
                _b(m.get("cancelled")),
                m.get("revised_at"),
                m.get("committee_type"),
                m.get("source_endpoint"),
                m.get("ingested_at") or _now_iso(),
            )
            for m in meetings
            if m.get("agenda_id") is not None
        ],
    )


def upsert_committee_meeting_committees(conn: sqlite3.Connection, rows: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO committee_meeting_committees (
          agenda_id, committee_id, biennium, agency, committee_name, committee_acronym
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (agenda_id, committee_id) DO UPDATE SET
          biennium=excluded.biennium,
          agency=excluded.agency,
          committee_name=excluded.committee_name,
          committee_acronym=excluded.committee_acronym
        """,
        [
            (
                r.get("agenda_id"),
                r.get("committee_id"),
                r.get("biennium"),
                r.get("agency"),
                r.get("committee_name"),
                r.get("committee_acronym"),
            )
            for r in rows
            if r.get("agenda_id") is not None and r.get("committee_id") is not None
        ],
    )


def upsert_committee_meeting_items(conn: sqlite3.Connection, items: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO committee_meeting_items (
          item_key, agenda_id, biennium, bill_id, bill_number, hearing_type, hearing_type_description, source_endpoint, ingested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (item_key) DO UPDATE SET
          biennium=excluded.biennium,
          bill_id=excluded.bill_id,
          bill_number=excluded.bill_number,
          hearing_type=excluded.hearing_type,
          hearing_type_description=excluded.hearing_type_description,
          source_endpoint=excluded.source_endpoint,
          ingested_at=excluded.ingested_at
        """,
        [
            (
                i.get("item_key"),
                i.get("agenda_id"),
                i.get("biennium"),
                i.get("bill_id"),
                i.get("bill_number"),
                i.get("hearing_type"),
                i.get("hearing_type_description"),
                i.get("source_endpoint"),
                i.get("ingested_at") or _now_iso(),
            )
            for i in items
            if i.get("item_key") and i.get("agenda_id") is not None
        ],
    )


def upsert_bill_categories(conn: sqlite3.Connection, categories: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO bill_categories (
          category_key, biennium, bill_id, bill_number, action_date, category, history_text, agency, source_endpoint, ingested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (category_key) DO UPDATE SET
          bill_id=excluded.bill_id,
          action_date=excluded.action_date,
          category=excluded.category,
          history_text=excluded.history_text,
          agency=excluded.agency,
          source_endpoint=excluded.source_endpoint,
          ingested_at=excluded.ingested_at
        """,
        [
            (
                c.get("category_key"),
                c.get("biennium"),
                c.get("bill_id"),
                c.get("bill_number"),
                c.get("action_date"),
                c.get("category"),
                c.get("history_text"),
                c.get("agency"),
                c.get("source_endpoint"),
                c.get("ingested_at") or _now_iso(),
            )
            for c in categories
            if c.get("category_key") and c.get("biennium") and c.get("bill_number") is not None
        ],
    )


def upsert_amendments(conn: sqlite3.Connection, amendments: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO amendments (
          amendment_key, biennium, bill_id, bill_number, name, bill_id_inner, legislative_session, type, floor_number,
          sponsor_name, description, drafter, floor_action, floor_action_date, document_exists,
          htm_url, pdf_url, agency, ingested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (amendment_key) DO UPDATE SET
          floor_action=excluded.floor_action,
          floor_action_date=excluded.floor_action_date,
          htm_url=excluded.htm_url,
          pdf_url=excluded.pdf_url,
          ingested_at=excluded.ingested_at
        """,
        [
            (
                a["amendment_key"],
                a.get("biennium"), a.get("bill_id"), a.get("bill_number"),
                a.get("name"), a.get("bill_id_inner"), a.get("legislative_session"), a.get("type"), a.get("floor_number"),
                a.get("sponsor_name"), a.get("description"), a.get("drafter"),
                a.get("floor_action"), a.get("floor_action_date"),
                _b(a.get("document_exists")),
                a.get("htm_url"), a.get("pdf_url"), a.get("agency"),
                a.get("ingested_at"),
            )
            for a in amendments
        ],
    )


def upsert_rollcalls(conn: sqlite3.Connection, rollcalls: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO roll_calls (
          roll_call_key, biennium, bill_id, agency, motion, sequence_number, vote_date,
          yea_count, nay_count, absent_count, excused_count, ingested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (roll_call_key) DO UPDATE SET
          yea_count=excluded.yea_count,
          nay_count=excluded.nay_count,
          absent_count=excluded.absent_count,
          excused_count=excluded.excused_count,
          ingested_at=excluded.ingested_at
        """,
        [
            (
                r["roll_call_key"],
                r.get("biennium"), r.get("bill_id"), r.get("agency"),
                r.get("motion"), r.get("sequence_number"), r.get("vote_date"),
                r.get("totals", {}).get("yea"),
                r.get("totals", {}).get("nay"),
                r.get("totals", {}).get("absent"),
                r.get("totals", {}).get("excused"),
                r.get("ingested_at"),
            )
            for r in rollcalls
        ],
    )


def upsert_votes(conn: sqlite3.Connection, rollcalls: Iterable[dict]) -> None:
    rows = []
    for r in rollcalls:
        rk = r["roll_call_key"]
        for v in r.get("votes", []):
            if v.get("member_id") is None:
                continue
            rows.append((rk, v.get("member_id"), v.get("name"), v.get("vote")))
    conn.executemany(
        """
        INSERT INTO votes (roll_call_key, member_id, name, vote)
        VALUES (?, ?, ?, ?)
        ON CONFLICT (roll_call_key, member_id) DO UPDATE SET
          name=excluded.name,
          vote=excluded.vote
        """,
        rows,
    )


def upsert_documents(conn: sqlite3.Connection, documents: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO documents (doc_key, biennium, bill_id, document_class, name, htm_url, pdf_url, ingested_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (doc_key) DO UPDATE SET
          htm_url=excluded.htm_url,
          pdf_url=excluded.pdf_url,
          ingested_at=excluded.ingested_at
        """,
        [
            (
                d["doc_key"],
                d.get("biennium"), d.get("bill_id"),
                d.get("document_class"), d.get("name"),
                d.get("htm_url"), d.get("pdf_url"),
                d.get("ingested_at"),
            )
            for d in documents
        ],
    )


def upsert_bill_outcomes(conn: sqlite3.Connection, outcomes: Iterable[dict]) -> None:
    conn.executemany(
        """
        INSERT INTO bill_outcomes (
          outcome_key, biennium, bill_id, bill_number, outcome_type, outcome_date,
          source_endpoint, source_detail, ingested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (outcome_key) DO UPDATE SET
          bill_number=excluded.bill_number,
          outcome_date=excluded.outcome_date,
          source_endpoint=excluded.source_endpoint,
          source_detail=excluded.source_detail,
          ingested_at=excluded.ingested_at
        """,
        [
            (
                o["outcome_key"],
                o.get("biennium"),
                o.get("bill_id"),
                o.get("bill_number"),
                o.get("outcome_type"),
                o.get("outcome_date"),
                o.get("source_endpoint"),
                o.get("source_detail"),
                o.get("ingested_at"),
            )
            for o in outcomes
        ],
    )


def log_ingest_issue(
    conn: sqlite3.Connection,
    *,
    stage: str,
    biennium: str | None = None,
    bill_number: str | None = None,
    bill_id: str | None = None,
    message: str,
) -> None:
    conn.execute(
        """
        INSERT INTO ingest_issues (created_at, stage, biennium, bill_number, bill_id, message)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            datetime.now(timezone.utc).isoformat(timespec="seconds"),
            stage,
            biennium,
            bill_number,
            bill_id,
            message,
        ),
    )
