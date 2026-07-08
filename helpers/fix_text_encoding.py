"""One-off repair for mojibake in previously extracted bill text.

Earlier text-pipeline runs decoded UTF-8 responses as Latin-1 (requests'
default when the server omits a charset header), storing sequences like
"ï»¿" (UTF-8 BOM) and "Â " (non-breaking space) in bill_text_versions and
bill_text_diffs. This script reverses the double-encoding where detectable
and normalizes BOM/NBSP characters.

Usage:
    python -m helpers.fix_text_encoding [--db wa_leg.sqlite] [--dry-run]
"""
from __future__ import annotations

import argparse
import sqlite3

# Telltale prefixes of UTF-8 bytes mis-decoded as Latin-1. "â" alone covers
# sequences whose continuation bytes are invisible C1 controls.
MOJIBAKE_MARKERS = ("ï»¿", "Â", "â", "Ã")

# Fallback for mixed-encoding rows (mojibake alongside already-correct UTF-8,
# where a whole-text latin-1 round-trip raises): map the common UTF-8-as-Latin-1
# sequences directly.
SEQUENCE_FIXES = (
    ("ï»¿", ""),        # BOM
    ("Â\xa0", " "),     # NBSP
    ("Â ", " "),        # NBSP variant
    # cp1252-style mojibake (continuation bytes shown as printable chars)
    ("â€™", "’"),  # right single quote
    ("â€˜", "‘"),  # left single quote
    ("â€œ", "“"),  # left double quote
    ("â€\x9d", "”"),  # right double quote
    ("â€“", "–"),  # en dash
    ("â€”", "—"),  # em dash
    ("â€¦", "…"),  # ellipsis
    # latin-1-style mojibake (continuation bytes land in the invisible
    # C1 control range U+0080–U+009F)
    ("â\x80\x99", "’"),
    ("â\x80\x98", "‘"),
    ("â\x80\x9c", "“"),
    ("â\x80\x9d", "”"),
    ("â\x80\x93", "–"),
    ("â\x80\x94", "—"),
    ("â\x80¦", "…"),
    ("â\x80¢", "•"),
    ("â\x80¯", " "),  # narrow no-break space
    ("Â§", "§"),        # section sign
    ("Â", ""),          # stray leftover
)


def repair(text: str) -> str:
    fixed = text
    if any(m in fixed for m in MOJIBAKE_MARKERS):
        try:
            candidate = fixed.encode("latin-1").decode("utf-8")
            # Only accept the round-trip if it actually removed mojibake.
            if sum(candidate.count(m) for m in MOJIBAKE_MARKERS) < sum(fixed.count(m) for m in MOJIBAKE_MARKERS):
                fixed = candidate
        except (UnicodeEncodeError, UnicodeDecodeError):
            # Mixed encoding — fall back to targeted sequence replacement.
            for bad, good in SEQUENCE_FIXES:
                fixed = fixed.replace(bad, good)
    return fixed.replace("﻿", "").replace("\xa0", " ")


def repair_table(conn: sqlite3.Connection, table: str, key_col: str, text_col: str, dry_run: bool) -> tuple[int, int]:
    rows = conn.execute(
        f"SELECT {key_col} AS k, {text_col} AS t FROM {table} WHERE {text_col} IS NOT NULL"
    ).fetchall()
    changed = 0
    for row in rows:
        fixed = repair(row["t"])
        if fixed != row["t"]:
            changed += 1
            if not dry_run:
                conn.execute(f"UPDATE {table} SET {text_col} = ? WHERE {key_col} = ?", (fixed, row["k"]))
    return len(rows), changed


def main() -> None:
    parser = argparse.ArgumentParser(description="Repair mojibake in extracted bill text")
    parser.add_argument("--db", default="wa_leg.sqlite", help="Path to SQLite database")
    parser.add_argument("--dry-run", action="store_true", help="Report changes without writing")
    args = parser.parse_args()

    conn = sqlite3.connect(args.db)
    conn.row_factory = sqlite3.Row
    try:
        for table, key_col, text_col in (
            ("bill_text_versions", "text_version_id", "extracted_text"),
            ("bill_text_diffs", "diff_id", "diff_text"),
        ):
            exists = conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", (table,)
            ).fetchone()
            if not exists:
                print(f"{table}: not present, skipping")
                continue
            total, changed = repair_table(conn, table, key_col, text_col, args.dry_run)
            action = "would fix" if args.dry_run else "fixed"
            print(f"{table}: {total} rows scanned, {action} {changed}")
        if not args.dry_run:
            conn.commit()
    finally:
        conn.close()


if __name__ == "__main__":
    main()
