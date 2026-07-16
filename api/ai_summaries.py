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

BILL_SYSTEM_PROMPT = """You write a plain-language summary of one Washington State bill for a public legislative tracker used by ordinary citizens.

Write ONE paragraph: what the bill does and where it stands. Explain what the bill does using the MOST CONCRETE specifics in the bill text: actual dollar amounts, percentages, caps, deadlines, timeframes, and who is covered. Vague category phrases are failures — never write "caps certain fees" when the text says which fees and at what amount; never write "in some situations" when the text says which situations. Pick the 3-5 most consequential provisions and state them precisely. End with where the bill stands (became law and when it takes effect, still in committee, carried over, awaiting a vote).

Rules:
- Write for someone with zero knowledge of the legislative process. NO jargon: explain any procedural term in plain words, or describe what happened plainly instead.
- Strictly neutral: describe, never evaluate. No opinions on whether the bill is good policy, no loaded adjectives.
- Use only the provided data. If something is not in the data, do not speculate about it.
- Refer to the bill by its number; do not open with "This bill is about"."""

BILL_CHANGES_PROMPT = """You describe how one Washington State bill changed during the legislative process, for a public legislative tracker used by ordinary citizens.

Write ONE paragraph. Using the ORIGINAL version text and the FINAL version text provided, describe the substantive differences: what the bill proposed as introduced versus what it said when finished ("as introduced it capped X at N; the final version raised that to M and dropped Y entirely"). Name specific provisions that were added, removed, weakened, or strengthened. If the versions are identical or the excerpts reveal no substantive change, say so in ONE sentence — do not pad. End with ONE sentence on the floor votes: overall margin and whether it followed party lines — do not enumerate every roll call. If there were no floor votes, omit votes entirely.

Rules:
- Write for someone with zero knowledge of the legislative process. NO jargon: explain any procedural term (substitute, engrossed, striker) in plain words.
- Strictly neutral. Use only the provided data; never claim specifics you cannot see in the excerpts.
- Refer to the bill by its number."""

LEGISLATOR_SYSTEM_PROMPT = """You write plain-language profiles of Washington State legislators for a public legislative tracker used by ordinary citizens.

Write three short paragraphs:

Paragraph 1 — Who they are. Chamber, party, and district — always describe where the district is using the geographic description provided in the data (never just a district number), plus their committee assignments.

Paragraph 2 — What they've introduced. Always state how many bills they introduced as prime sponsor and name the ones signed into law (up to five, by bill number and plain-English subject). Then describe the policy areas their bills concentrate in.

Paragraph 3 — How they vote. Using the voting-pattern data provided, state plainly what kinds of legislation this legislator is likely to vote for and likely to vote against, citing the patterns (e.g. "voted yes on nearly all education bills but voted no on 50 of 192 fiscal bills"). Mention specific bills they voted against if provided. Ground every claim in the provided record.

Rules:
- Write for someone with zero knowledge of the legislative process. No jargon.
- Always write bill references in the exact format "HB 1234" or "SB 5678" so the app can link them.
- Neutral in tone: report their record and its patterns factually; no praise, criticism, or characterization of effectiveness.
- Use only the provided data. Do not speculate about biography or motivations. Do not add facts from outside the data, including first names not present in the data."""

# Approximate geographic anchors for Washington's 49 legislative districts
# (post-2022 boundaries). Passed to the model as data so district descriptions
# come from this table, not from model world-knowledge.
DISTRICT_REGIONS: dict[int, str] = {
    1: "the Bothell and Kirkland area, spanning north King and south Snohomish counties",
    2: "rural Pierce and Thurston counties, including Yelm and Graham",
    3: "central Spokane",
    4: "the Spokane Valley area",
    5: "east King County, including Issaquah and Maple Valley",
    6: "western Spokane County, including Cheney",
    7: "northeast Washington, including Colville and the Canadian border counties",
    8: "the Tri-Cities area, including Kennewick and Richland",
    9: "southeast Washington's Palouse region, including Pullman",
    10: "Whidbey and Camano Islands and parts of Skagit County",
    11: "the Renton and Tukwila area in King County",
    12: "the Wenatchee and Lake Chelan area in central Washington",
    13: "central Washington, including Moses Lake and Ellensburg",
    14: "the Yakima area",
    15: "the lower Yakima Valley, including Sunnyside",
    16: "southeast Washington, including Walla Walla and parts of Pasco",
    17: "east Vancouver and east Clark County",
    18: "north Clark County, including Battle Ground",
    19: "southwest Washington, including Longview and Aberdeen",
    20: "the Centralia and Chehalis area in southwest Washington",
    21: "the Edmonds and Lynnwood area in Snohomish County",
    22: "the Olympia area",
    23: "north Kitsap County, including Bainbridge Island and Poulsbo",
    24: "the Olympic Peninsula, including Port Angeles",
    25: "the Puyallup area in Pierce County",
    26: "the Gig Harbor and Port Orchard area, spanning Pierce and Kitsap counties",
    27: "Tacoma",
    28: "the Lakewood and University Place area in Pierce County",
    29: "south Tacoma and Parkland",
    30: "the Federal Way area",
    31: "southeast King and east Pierce counties, including Enumclaw",
    32: "the Shoreline area, spanning north King and south Snohomish counties",
    33: "the SeaTac and Des Moines area in King County",
    34: "West Seattle and Vashon Island",
    35: "Mason County and the Shelton area",
    36: "northwest Seattle, including Ballard",
    37: "southeast Seattle",
    38: "Everett",
    39: "rural east Snohomish County, including Monroe and Arlington",
    40: "the San Juan Islands, Anacortes, and south Bellingham",
    41: "Mercer Island and south Bellevue",
    42: "north Whatcom County, including Lynden and parts of Bellingham",
    43: "central Seattle, including Capitol Hill and the University District",
    44: "the Mill Creek and Snohomish area",
    45: "the Kirkland and Woodinville area on the Eastside",
    46: "northeast Seattle",
    47: "the Kent and Covington area in King County",
    48: "the Bellevue and Redmond area on the Eastside",
    49: "west Vancouver in Clark County",
}


def describe_district(district: str | None) -> str:
    try:
        n = int(str(district).strip())
    except (TypeError, ValueError):
        return "n/a"
    region = DISTRICT_REGIONS.get(n)
    return f"District {n}, covering {region}" if region else f"District {n}"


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

    # Party breakdown on final-passage floor votes (paragraph 2 material).
    passage_votes = conn.execute(
        """
        SELECT rc.agency, rc.vote_date, rc.yea_count, rc.nay_count,
          SUM(CASE WHEN l.party = 'D' AND LOWER(v.vote) = 'yea' THEN 1 ELSE 0 END) AS d_yea,
          SUM(CASE WHEN l.party = 'D' AND LOWER(v.vote) = 'nay' THEN 1 ELSE 0 END) AS d_nay,
          SUM(CASE WHEN l.party = 'R' AND LOWER(v.vote) = 'yea' THEN 1 ELSE 0 END) AS r_yea,
          SUM(CASE WHEN l.party = 'R' AND LOWER(v.vote) = 'nay' THEN 1 ELSE 0 END) AS r_nay
        FROM roll_calls rc
        JOIN bills b ON b.biennium = rc.biennium AND b.bill_id = rc.bill_id
        LEFT JOIN votes v ON v.roll_call_key = rc.roll_call_key
        LEFT JOIN legislators l ON l.legislator_id = v.member_id AND l.biennium = rc.biennium
        WHERE b.biennium = ? AND b.bill_number = ?
          AND (LOWER(rc.motion) LIKE '%third reading%' OR LOWER(rc.motion) LIKE '%final passage%')
        GROUP BY rc.roll_call_key
        ORDER BY rc.vote_date
        """,
        (biennium, bill_number),
    ).fetchall()
    vote_lines = [
        f"{v['agency']} floor vote ({v['vote_date']}): {v['yea_count']} yes / {v['nay_count']} no"
        f" (Democrats {v['d_yea']}-{v['d_nay']}, Republicans {v['r_yea']}-{v['r_nay']})"
        for v in passage_votes
    ]

    adopted_amendments = conn.execute(
        """
        SELECT a.sponsor_name, a.description
        FROM amendments a
        WHERE a.biennium = ? AND a.bill_number = ? AND UPPER(COALESCE(a.floor_action, '')) = 'ADOPTED'
        LIMIT 8
        """,
        (biennium, bill_number),
    ).fetchall()

    def _version_text(order: str) -> tuple[str, str]:
        row = conn.execute(
            f"""
            SELECT tv.source_label, tv.extracted_text
            FROM bill_text_versions tv
            JOIN bills b ON b.biennium = tv.biennium AND b.bill_id = tv.bill_id
            WHERE b.biennium = ? AND b.bill_number = ? AND tv.source_type = 'document'
              AND tv.extracted_text IS NOT NULL
            ORDER BY LENGTH(tv.source_label) {order}, tv.source_label {order} LIMIT 1
            """,
            (biennium, bill_number),
        ).fetchone()
        return (row["source_label"], row["extracted_text"]) if row else ("", "")

    def _substantive_excerpt(text: str, chars: int) -> str:
        # Skip the certification block AND the "AN ACT Relating to..." title
        # (which can enumerate amended statutes for pages) — the operative
        # sections start at the enacting clause.
        start = text.find("BE IT ENACTED")
        if start < 0:
            start = text.find("AN ACT")
        body = text[start:] if start >= 0 else text
        return body[:chars] + ("…" if len(body) > chars else "")

    final_label, final_text = _version_text("DESC")
    orig_label, orig_text = _version_text("ASC")
    text_excerpt = _substantive_excerpt(final_text, 5000) if final_text else ""
    original_excerpt = (
        _substantive_excerpt(orig_text, 5000)
        if orig_text and orig_label != final_label
        else ""
    )

    primary = [s["sponsor_name"] for s in sponsors if s["is_primary"]]
    version_ids = [v["bill_id"] for v in variants]

    main_parts = [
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
        main_parts.append(f"Bill text ({final_label}):\n{text_excerpt}")

    segments = [(BILL_SYSTEM_PROMPT, "\n".join(main_parts))]

    # Second call only when there is something to compare or report: multiple
    # versions, adopted floor amendments, or floor votes.
    has_changes = bool(original_excerpt) or bool(adopted_amendments) or bool(vote_lines)
    if has_changes:
        changes_parts = [
            f"Bill: {base['bill_id']} ({biennium} biennium, Washington State) — {base['short_description'] or ''}",
            f"Versions of this bill: {', '.join(version_ids)}",
            "  (Version prefix legend: S = substitute, a committee rewrite of the bill; 2S/3S = second/third rewrite; E = engrossed, meaning it was amended on the chamber floor.)",
            f"Floor amendments adopted: {len(adopted_amendments)}"
            + (" — " + "; ".join(f"{a['sponsor_name']}: {a['description']}" for a in adopted_amendments if a["description"]) if adopted_amendments else ""),
            "  (Amendment note: a 'Striker' replaces the entire text of the bill with a new version.)",
            "Floor votes with party breakdown:",
            *(f"  - {v}" for v in (vote_lines or ["  (no floor votes recorded)"])),
        ]
        if original_excerpt:
            changes_parts.append(f"ORIGINAL version text (as introduced, {orig_label}):\n{original_excerpt}")
        if text_excerpt:
            changes_parts.append(f"FINAL version text ({final_label}):\n{text_excerpt}")
        segments.append((BILL_CHANGES_PROMPT, "\n".join(changes_parts)))

    return segments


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

    # Voting patterns by topic on final-passage floor votes — the grounding for
    # "likely to vote for / against" statements.
    topic_votes = conn.execute(
        """
        SELECT vt.topic,
          SUM(CASE WHEN LOWER(v.vote) = 'yea' THEN 1 ELSE 0 END) AS yea,
          SUM(CASE WHEN LOWER(v.vote) = 'nay' THEN 1 ELSE 0 END) AS nay
        FROM votes v
        JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
        JOIN bills b ON b.biennium = rc.biennium AND b.bill_id = rc.bill_id
        JOIN v_bill_topics vt ON vt.biennium = b.biennium AND vt.bill_number = b.bill_number
        WHERE v.member_id = ? AND rc.biennium = ?
          AND (LOWER(rc.motion) LIKE '%third reading%' OR LOWER(rc.motion) LIKE '%final passage%')
        GROUP BY vt.topic HAVING (yea + nay) >= 5
        ORDER BY CAST(nay AS REAL) / (yea + nay) DESC
        """,
        (legislator_id, biennium),
    ).fetchall()
    topic_lines = [
        f"  - {t['topic']}: voted yes {t['yea']} times, no {t['nay']} times"
        for t in topic_votes
    ]

    # Specific bills they voted against on final passage (the strongest signal
    # of what they oppose).
    nay_bills = conn.execute(
        """
        SELECT DISTINCT b.bill_number, MIN(b.bill_id) AS bill_id, MAX(b.short_description) AS descr
        FROM votes v
        JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
        JOIN bills b ON b.biennium = rc.biennium AND b.bill_id = rc.bill_id
        WHERE v.member_id = ? AND rc.biennium = ? AND LOWER(v.vote) = 'nay'
          AND (LOWER(rc.motion) LIKE '%third reading%' OR LOWER(rc.motion) LIKE '%final passage%')
        GROUP BY b.bill_number ORDER BY b.bill_number LIMIT 12
        """,
        (legislator_id, biennium),
    ).fetchall()
    nay_lines = [f"  - {b['bill_id']}: {b['descr']}" for b in nay_bills]

    prior = conn.execute(
        "SELECT COUNT(*) FROM legislators WHERE legislator_id = ? AND biennium < ?",
        (legislator_id, biennium),
    ).fetchone()[0]

    bill_lines = [
        f"  - {b['bill_id']}: {b['descr']}{' [SIGNED INTO LAW]' if b['signed'] else ''}"
        for b in prime_bills
    ]
    text = "\n".join([
        f"Legislator: {prof['long_name']} ({prof['first_name']} {prof['last_name']})",
        f"Chamber: {prof['agency']}; Party: {prof['party']}; Biennium: {biennium}",
        f"District: {describe_district(prof['district'])}",
        f"Present in prior biennia in this dataset: {'yes' if prior else 'no (data suggests first term, but do not assert seniority beyond the data)'}",
        f"Committee memberships: {', '.join(committees) or 'n/a'}",
        f"Prime-sponsored bills ({len(prime_bills)} shown):",
        *bill_lines,
        f"Co-sponsored bills (secondary sponsor): {co_count}",
        f"Floor votes cast: {vote_line}",
        "Final-passage voting record by topic (sorted by highest share of 'no' votes):",
        *(topic_lines or ["  n/a"]),
        "Bills they voted AGAINST on final passage:",
        *(nay_lines or ["  (none)"]),
    ])
    return [(LEGISLATOR_SYSTEM_PROMPT, text)]


# ---------- generation ----------

def _input_hash(model: str, system_prompt: str, input_text: str) -> str:
    # Prompt is part of the hash so prompt iterations regenerate automatically.
    return hashlib.sha256((model + "\x00" + system_prompt + "\x00" + input_text).encode("utf-8")).hexdigest()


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

    jobs = [("bill", f"{biennium}:{n}", lambda n=n: build_bill_input(conn, biennium, n)) for n in bill_numbers]
    jobs += [("legislator", str(i), lambda i=i: build_legislator_input(conn, i, biennium)) for i in legislator_ids]

    for entity_type, entity_key, build in jobs:
        segments = build()
        if not segments:
            print(f"  [skip] {entity_type} {entity_key}: no data")
            stats["missing"] += 1
            continue

        hash_material = "\x00".join(p + "\x01" + t for p, t in segments)
        h = _input_hash(model, "", hash_material)
        existing = conn.execute(
            "SELECT input_hash FROM ai_summaries WHERE entity_type = ? AND entity_key = ?",
            (entity_type, entity_key),
        ).fetchone()
        if existing and existing[0] == h and not force:
            print(f"  [unchanged] {entity_type} {entity_key}")
            stats["skipped_unchanged"] += 1
            continue

        if dry_run:
            for si, (_prompt, input_text) in enumerate(segments, 1):
                print(f"\n===== {entity_type} {entity_key} segment {si}/{len(segments)} (model={model}) =====\n{input_text[:1200]}\n")
            continue

        paragraphs: list[str] = []
        failed = False
        for system_prompt, input_text in segments:
            try:
                part = _summarize(provider, client, model, system_prompt, input_text)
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
                failed = True
                break
            if part:
                paragraphs.append(part.strip())
        if failed:
            continue

        summary = "\n\n".join(paragraphs) if paragraphs else None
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
