"""Build the FTS5 full-text search index over bill text and titles.

Creates one row per bill family (canonical = shortest bill_id) combining the
bill's titles/descriptions with the extracted text of its latest version from
bill_text_versions. Rebuilt from scratch each run — at ~3,300 families this
takes seconds, so incremental maintenance isn't worth the complexity.

"Latest version" heuristic: longest source_label, then reverse-alphabetical.
WA labels grow as bills advance (e.g. "6103" → "6103.PL"), so this picks the
enrolled/passed text when it exists. Search recall barely depends on which
version wins — terms rarely vanish between versions.

Usage:
    python -m helpers.build_fts_index [--db wa_leg.sqlite]

Also invoked automatically at the end of an ingest run.
"""
from __future__ import annotations

import argparse
import sqlite3


def build_fts_index(conn: sqlite3.Connection) -> dict:
    conn.execute("DROP TABLE IF EXISTS bill_text_fts")
    conn.execute(
        """
        CREATE VIRTUAL TABLE bill_text_fts USING fts5(
          biennium UNINDEXED,
          bill_number UNINDEXED,
          bill_id UNINDEXED,
          title,
          description,
          legal_title,
          content,
          tokenize = "unicode61 tokenchars '.'"
        )
        """
    )
    cur = conn.execute(
        """
        WITH canonical AS (
          SELECT
            biennium, bill_number, bill_id,
            short_description, long_description, legal_title,
            ROW_NUMBER() OVER (
              PARTITION BY biennium, bill_number
              ORDER BY LENGTH(bill_id), bill_id
            ) AS rn
          FROM bills
          WHERE bill_id NOT LIKE 'SGA%'
        ),
        latest_text AS (
          SELECT
            b.biennium, b.bill_number, tv.extracted_text,
            ROW_NUMBER() OVER (
              PARTITION BY b.biennium, b.bill_number
              ORDER BY LENGTH(tv.source_label) DESC, tv.source_label DESC
            ) AS rn
          FROM bill_text_versions tv
          JOIN bills b ON b.biennium = tv.biennium AND b.bill_id = tv.bill_id
          WHERE tv.source_type = 'document'
            AND tv.extracted_text IS NOT NULL
        )
        INSERT INTO bill_text_fts (biennium, bill_number, bill_id, title, description, legal_title, content)
        SELECT
          c.biennium,
          c.bill_number,
          c.bill_id,
          COALESCE(c.short_description, ''),
          COALESCE(c.long_description, ''),
          COALESCE(c.legal_title, ''),
          COALESCE(lt.extracted_text, '')
        FROM canonical c
        LEFT JOIN latest_text lt
          ON lt.biennium = c.biennium
         AND lt.bill_number = c.bill_number
         AND lt.rn = 1
        WHERE c.rn = 1
        """
    )
    conn.commit()
    indexed = conn.execute("SELECT COUNT(*) FROM bill_text_fts").fetchone()[0]
    with_text = conn.execute("SELECT COUNT(*) FROM bill_text_fts WHERE content != ''").fetchone()[0]
    return {"indexed_families": indexed, "with_full_text": with_text}


def main() -> None:
    parser = argparse.ArgumentParser(description="Build FTS5 index over bill text")
    parser.add_argument("--db", default="wa_leg.sqlite", help="Path to SQLite database")
    args = parser.parse_args()
    conn = sqlite3.connect(args.db)
    try:
        stats = build_fts_index(conn)
        print(f"bill_text_fts: {stats['indexed_families']} families indexed, {stats['with_full_text']} with full text")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
