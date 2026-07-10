"""AI summary generation for bills and legislators.

Generates plain-language summaries via an LLM provider (OpenAI or Anthropic)
and stores them in the ai_summaries table, keyed by (entity_type, entity_key).
The input hash includes the model id, so switching models regenerates and lets
you compare output side-by-side across runs; unchanged inputs on the same
model are skipped.

Provider selection: AI_PROVIDER env (openai | anthropic), else auto-detected
from which API key is set (ANTHROPIC_API_KEY wins if both are present).

Model selection (easy swapping for output testing):
    --model <alias or full model id>
    AI_SUMMARY_MODEL env var
    OpenAI aliases:    large -> gpt-5.1, mini -> gpt-5-mini, nano -> gpt-5-nano
    Anthropic aliases: opus | sonnet | haiku | fable
    Defaults: gpt-5.1 (openai), claude-opus-4-8 (anthropic)

Usage:
    python -m api.ai_summaries --limit-bills 5 --limit-legislators 5
    python -m api.ai_summaries --bill-numbers 6103,1217 --model mini
    python -m api.ai_summaries --limit-bills 5 --dry-run   # print prompts, no API calls

Auth: reads OPENAI_API_KEY / ANTHROPIC_API_KEY from the environment.
"""
from __future__ import annotations

import argparse
import hashlib
import os
import sqlite3
from datetime import datetime, timezone

ANTHROPIC_ALIASES = {
    "opus": "claude-opus-4-8",
    "sonnet": "claude-sonnet-5",
    "haiku": "claude-haiku-4-5",
    "fable": "claude-fable-5",
}
OPENAI_ALIASES = {
    "large": "gpt-5.1",
    "mini": "gpt-5-mini",
    "nano": "gpt-5-nano",
}
DEFAULT_MODELS = {"openai": "gpt-5.1", "anthropic": "claude-opus-4-8"}


def resolve_provider() -> str:
    explicit = os.environ.get("AI_PROVIDER", "").strip().lower()
    if explicit in ("openai", "anthropic"):
        return explicit
    if os.environ.get("ANTHROPIC_API_KEY"):
        return "anthropic"
    if os.environ.get("OPENAI_API_KEY"):
        return "openai"
    raise SystemExit("No API key found — set OPENAI_API_KEY or ANTHROPIC_API_KEY.")

BILL_SYSTEM_PROMPT = """You write plain-language summaries of Washington State legislation for a public legislative tracker used by citizens, journalists, and legal professionals.

Rules:
- 2 to 4 sentences. Start with what the bill does in concrete terms a non-expert understands.
- Then state where it stands procedurally (e.g. became law with its effective date, died in committee, awaiting a floor vote).
- Strictly neutral: describe, never evaluate. No opinions on whether the bill is good policy, no loaded adjectives.
- Use only the provided data. If something is not in the data, do not speculate about it.
- Refer to the bill as "the bill" or by its number; do not open with "This bill is about"."""

LEGISLATOR_SYSTEM_PROMPT = """You write plain-language profiles of Washington State legislators for a public legislative tracker used by citizens, journalists, and legal professionals.

Rules:
- 3 to 5 sentences. Cover: their role (chamber, district, party), the policy areas their sponsored bills concentrate in, notable legislative output (bills signed into law), and committee work.
- Strictly neutral: describe their legislative record, never evaluate it. No praise, no criticism, no characterization of effectiveness.
- Use only the provided data. Do not speculate about biography, motivations, or positions not evidenced by the bills listed."""


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def resolve_model(provider: str, name: str | None) -> str:
    if not name:
        name = os.environ.get("AI_SUMMARY_MODEL") or DEFAULT_MODELS[provider]
    aliases = ANTHROPIC_ALIASES if provider == "anthropic" else OPENAI_ALIASES
    return aliases.get(name.lower().strip(), name.strip())


def ensure_table(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS ai_summaries (
          entity_type TEXT NOT NULL,          -- 'bill' | 'legislator'
          entity_key TEXT NOT NULL,           -- bill: '2025-26:6103'; legislator: '20893'
          biennium TEXT,
          summary TEXT NOT NULL,
          model TEXT NOT NULL,
          input_hash TEXT NOT NULL,
          generated_at TEXT NOT NULL,
          PRIMARY KEY (entity_type, entity_key)
        );
        """
    )
    conn.commit()


# ---------- input builders ----------

def build_bill_input(conn: sqlite3.Connection, biennium: str, bill_number: int) -> str | None:
    conn.row_factory = sqlite3.Row
    variants = conn.execute(
        """
        SELECT bill_id, short_description, long_description, legal_title, active
        FROM bills WHERE biennium = ? AND bill_number = ?
        ORDER BY LENGTH(bill_id), bill_id
        """,
        (biennium, bill_number),
    ).fetchall()
    if not variants:
        return None
    base = variants[0]

    topics = [r["topic"] for r in conn.execute(
        "SELECT DISTINCT topic FROM v_bill_topics WHERE biennium = ? AND bill_number = ? AND topic IS NOT NULL",
        (biennium, bill_number),
    )]

    sponsors = conn.execute(
        """
        SELECT DISTINCT s.sponsor_name, s.is_primary
        FROM sponsors s
        JOIN bills b ON b.biennium = s.biennium AND b.bill_id = s.bill_id
        WHERE b.biennium = ? AND b.bill_number = ? AND s.sponsor_entity_type = 'legislator'
        ORDER BY s.is_primary DESC, s.sponsor_name LIMIT 12
        """,
        (biennium, bill_number),
    ).fetchall()

    events = conn.execute(
        """
        SELECT e.action_date, e.history_line
        FROM bill_status_events e
        JOIN bills b ON b.biennium = e.biennium AND b.bill_id = e.bill_id
        WHERE b.biennium = ? AND b.bill_number = ?
        GROUP BY e.action_date, e.history_line
        ORDER BY e.action_date
        """,
        (biennium, bill_number),
    ).fetchall()
    key_markers = (
        "first reading", "third reading, passed", "passed final passage", "delivered to governor",
        "governor signed", "governor vetoed", "partially vetoed", "chapter ", "effective date",
        "adopted", "rules x",
    )
    key_events = [
        f"{e['action_date']}: {e['history_line']}"
        for e in events
        if any(m in (e["history_line"] or "").lower() for m in key_markers)
    ][:14]

    text_row = conn.execute(
        """
        SELECT tv.extracted_text
        FROM bill_text_versions tv
        JOIN bills b ON b.biennium = tv.biennium AND b.bill_id = tv.bill_id
        WHERE b.biennium = ? AND b.bill_number = ? AND tv.source_type = 'document'
          AND tv.extracted_text IS NOT NULL
        ORDER BY LENGTH(tv.source_label) DESC, tv.source_label DESC LIMIT 1
        """,
        (biennium, bill_number),
    ).fetchone()
    text_excerpt = (text_row["extracted_text"][:2500] + "…") if text_row and len(text_row["extracted_text"]) > 2500 else (text_row["extracted_text"] if text_row else "")

    primary = [s["sponsor_name"] for s in sponsors if s["is_primary"]]
    parts = [
        f"Bill: {base['bill_id']} ({biennium} biennium, Washington State)",
        f"Short title: {base['short_description'] or 'n/a'}",
        f"Official description: {base['long_description'] or 'n/a'}",
        f"Legal title: {base['legal_title'] or 'n/a'}",
        f"Topics (from committee referrals): {', '.join(topics) or 'n/a'}",
        f"Prime sponsor(s): {', '.join(primary) or 'n/a'}; {len(sponsors) - len(primary)} co-sponsors listed",
        "Key procedural history:",
        *(f"  - {e}" for e in key_events),
    ]
    if text_excerpt:
        parts.append(f"Bill text excerpt (latest version):\n{text_excerpt}")
    return "\n".join(parts)


def build_legislator_input(conn: sqlite3.Connection, legislator_id: int, biennium: str) -> str | None:
    conn.row_factory = sqlite3.Row
    prof = conn.execute(
        "SELECT * FROM legislators WHERE legislator_id = ? AND biennium = ?",
        (legislator_id, biennium),
    ).fetchone()
    if not prof:
        return None

    committees = [r["name"] for r in conn.execute(
        """
        SELECT c.name FROM committee_memberships cm
        JOIN committees c ON c.committee_id = cm.committee_id
        WHERE cm.legislator_id = ? AND cm.biennium = ?
        """,
        (legislator_id, biennium),
    ) if r["name"]]

    prime_bills = conn.execute(
        """
        SELECT b.bill_number, MIN(b.bill_id) AS bill_id, MAX(b.short_description) AS descr,
          MAX(CASE WHEN o.outcome_type = 'governor_signed' THEN 1 ELSE 0 END) AS signed
        FROM sponsors s
        JOIN bills b ON b.biennium = s.biennium AND b.bill_id = s.bill_id
        LEFT JOIN bill_outcomes o ON o.biennium = b.biennium AND o.bill_id = b.bill_id
        WHERE s.sponsor_id = ? AND s.biennium = ? AND s.sponsor_entity_type = 'legislator'
          AND (s.is_primary = 1 OR LOWER(COALESCE(s.sponsor_type, '')) = 'primary')
        GROUP BY b.bill_number ORDER BY signed DESC, b.bill_number LIMIT 25
        """,
        (legislator_id, biennium),
    ).fetchall()

    co_count = conn.execute(
        """
        SELECT COUNT(DISTINCT s.bill_id) FROM sponsors s
        WHERE s.sponsor_id = ? AND s.biennium = ? AND s.sponsor_entity_type = 'legislator'
          AND NOT (s.is_primary = 1 OR LOWER(COALESCE(s.sponsor_type, '')) = 'primary')
        """,
        (legislator_id, biennium),
    ).fetchone()[0]

    votes = conn.execute(
        """
        SELECT v.vote, COUNT(*) AS n FROM votes v
        JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
        WHERE v.member_id = ? AND rc.biennium = ? GROUP BY v.vote
        """,
        (legislator_id, biennium),
    ).fetchall()
    vote_line = ", ".join(f"{r['vote']}: {r['n']}" for r in votes) or "n/a"

    prior = conn.execute(
        "SELECT COUNT(*) FROM legislators WHERE legislator_id = ? AND biennium < ?",
        (legislator_id, biennium),
    ).fetchone()[0]

    bill_lines = [
        f"  - {b['bill_id']}: {b['descr']}{' [SIGNED INTO LAW]' if b['signed'] else ''}"
        for b in prime_bills
    ]
    return "\n".join([
        f"Legislator: {prof['long_name']} ({prof['first_name']} {prof['last_name']})",
        f"Chamber: {prof['agency']}; Party: {prof['party']}; District: {prof['district']}; Biennium: {biennium}",
        f"Present in prior biennia in this dataset: {'yes' if prior else 'no (data suggests first term, but do not assert seniority beyond the data)'}",
        f"Committee memberships: {', '.join(committees) or 'n/a'}",
        f"Prime-sponsored bills ({len(prime_bills)} shown):",
        *bill_lines,
        f"Co-sponsored bills (secondary sponsor): {co_count}",
        f"Floor votes cast: {vote_line}",
    ])


# ---------- generation ----------

def _input_hash(model: str, input_text: str) -> str:
    return hashlib.sha256((model + "\x00" + input_text).encode("utf-8")).hexdigest()


def _summarize_anthropic(client, model: str, system_prompt: str, input_text: str) -> str | None:
    kwargs = dict(
        model=model,
        max_tokens=1024,
        system=[{"type": "text", "text": system_prompt, "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": input_text}],
    )
    if model == "claude-fable-5":
        # Fable 5 safety classifiers can refuse benign-adjacent content; opt into
        # the server-side fallback so a decline is transparently re-served.
        response = client.beta.messages.create(
            betas=["server-side-fallback-2026-06-01"],
            fallbacks=[{"model": "claude-opus-4-8"}],
            **kwargs,
        )
    else:
        response = client.messages.create(**kwargs)

    if response.stop_reason == "refusal":
        return None
    return next((b.text for b in response.content if b.type == "text"), None)


def _summarize_openai(client, model: str, system_prompt: str, input_text: str) -> str | None:
    response = client.chat.completions.create(
        model=model,
        max_completion_tokens=2048,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": input_text},
        ],
    )
    choice = response.choices[0]
    if getattr(choice.message, "refusal", None):
        return None
    return choice.message.content


def _summarize(provider: str, client, model: str, system_prompt: str, input_text: str) -> str | None:
    if provider == "anthropic":
        return _summarize_anthropic(client, model, system_prompt, input_text)
    return _summarize_openai(client, model, system_prompt, input_text)


def _make_client(provider: str):
    if provider == "anthropic":
        import anthropic
        return anthropic.Anthropic()
    from openai import OpenAI
    return OpenAI()


def generate_summaries(
    conn: sqlite3.Connection,
    *,
    provider: str,
    model: str,
    biennium: str,
    bill_numbers: list[int],
    legislator_ids: list[int],
    force: bool = False,
    dry_run: bool = False,
) -> dict:
    ensure_table(conn)
    client = None if dry_run else _make_client(provider)

    stats = {"generated": 0, "skipped_unchanged": 0, "refused": 0, "missing": 0}

    jobs = [("bill", f"{biennium}:{n}", lambda n=n: build_bill_input(conn, biennium, n), BILL_SYSTEM_PROMPT) for n in bill_numbers]
    jobs += [("legislator", str(i), lambda i=i: build_legislator_input(conn, i, biennium), LEGISLATOR_SYSTEM_PROMPT) for i in legislator_ids]

    for entity_type, entity_key, build, system_prompt in jobs:
        input_text = build()
        if not input_text:
            print(f"  [skip] {entity_type} {entity_key}: no data")
            stats["missing"] += 1
            continue

        h = _input_hash(model, input_text)
        existing = conn.execute(
            "SELECT input_hash FROM ai_summaries WHERE entity_type = ? AND entity_key = ?",
            (entity_type, entity_key),
        ).fetchone()
        if existing and existing[0] == h and not force:
            print(f"  [unchanged] {entity_type} {entity_key}")
            stats["skipped_unchanged"] += 1
            continue

        if dry_run:
            print(f"\n===== {entity_type} {entity_key} (model={model}) =====\n{input_text[:1500]}\n")
            continue

        try:
            summary = _summarize(provider, client, model, system_prompt, input_text)
        except Exception as exc:
            msg = str(exc).lower()
            name = type(exc).__name__
            if name == "AuthenticationError":
                raise SystemExit(f"Authentication failed — check your {provider.upper()} API key.") from exc
            if "credit balance" in msg or "insufficient_quota" in msg or "exceeded your current quota" in msg:
                raise SystemExit(
                    f"The {provider} account has no credits/quota. Fix billing, then re-run."
                ) from exc
            if name == "NotFoundError" or "model_not_found" in msg:
                raise SystemExit(f"Unknown model id for {provider}: {model}") from exc
            print(f"  [error] {entity_type} {entity_key}: {exc}")
            stats.setdefault("errors", 0)
            stats["errors"] += 1
            continue
        if summary is None:
            print(f"  [refused] {entity_type} {entity_key}")
            stats["refused"] += 1
            continue

        conn.execute(
            """
            INSERT INTO ai_summaries (entity_type, entity_key, biennium, summary, model, input_hash, generated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (entity_type, entity_key) DO UPDATE SET
              biennium = excluded.biennium, summary = excluded.summary, model = excluded.model,
              input_hash = excluded.input_hash, generated_at = excluded.generated_at
            """,
            (entity_type, entity_key, biennium, summary.strip(), model, h, now_iso()),
        )
        conn.commit()
        print(f"  [ok] {entity_type} {entity_key} ({len(summary)} chars)")
        stats["generated"] += 1

    return stats


def _default_bills(conn: sqlite3.Connection, biennium: str, limit: int) -> list[int]:
    # Interesting test mix: recently active bill families that have full text.
    rows = conn.execute(
        """
        SELECT DISTINCT b.bill_number FROM bills b
        JOIN bill_text_versions tv ON tv.biennium = b.biennium AND tv.bill_id = b.bill_id
        LEFT JOIN bill_status_current cs ON cs.biennium = b.biennium AND cs.bill_id = b.bill_id
        WHERE b.biennium = ? AND b.bill_id NOT LIKE 'SGA%'
        ORDER BY COALESCE(cs.action_date, '') DESC LIMIT ?
        """,
        (biennium, limit),
    ).fetchall()
    return [r[0] for r in rows]


def _default_legislators(conn: sqlite3.Connection, biennium: str, limit: int) -> list[int]:
    rows = conn.execute(
        """
        SELECT s.sponsor_id, COUNT(DISTINCT CASE WHEN s.is_primary = 1 THEN s.bill_id END) AS prime
        FROM sponsors s
        WHERE s.biennium = ? AND s.sponsor_entity_type = 'legislator'
        GROUP BY s.sponsor_id ORDER BY prime DESC LIMIT ?
        """,
        (biennium, limit),
    ).fetchall()
    return [r[0] for r in rows]


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate AI summaries for bills and legislators")
    parser.add_argument("--db", default="wa_leg.sqlite")
    parser.add_argument("--model", default=None, help="Model alias or full id (openai: large|mini|nano, default gpt-5.1; anthropic: opus|sonnet|haiku|fable, default claude-opus-4-8)")
    parser.add_argument("--biennium", default="2025-26")
    parser.add_argument("--limit-bills", type=int, default=0)
    parser.add_argument("--limit-legislators", type=int, default=0)
    parser.add_argument("--bill-numbers", default=None, help="Comma-separated bill numbers (overrides --limit-bills selection)")
    parser.add_argument("--legislator-ids", default=None, help="Comma-separated legislator ids (overrides --limit-legislators selection)")
    parser.add_argument("--force", action="store_true", help="Regenerate even when inputs are unchanged")
    parser.add_argument("--dry-run", action="store_true", help="Print prompts without calling the API")
    args = parser.parse_args()

    provider = resolve_provider()
    model = resolve_model(provider, args.model)
    conn = sqlite3.connect(args.db, timeout=60)
    conn.row_factory = sqlite3.Row
    try:
        bills = [int(x) for x in args.bill_numbers.split(",")] if args.bill_numbers else _default_bills(conn, args.biennium, args.limit_bills)
        legs = [int(x) for x in args.legislator_ids.split(",")] if args.legislator_ids else _default_legislators(conn, args.biennium, args.limit_legislators)
        print(f"Provider: {provider} | Model: {model} | bills: {bills} | legislators: {legs}")
        stats = generate_summaries(
            conn, provider=provider, model=model, biennium=args.biennium,
            bill_numbers=bills, legislator_ids=legs,
            force=args.force, dry_run=args.dry_run,
        )
        print(f"Done: {stats}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
