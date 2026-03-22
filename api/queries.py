from __future__ import annotations

from typing import Any

from .text_pipeline import build_bill_text_payload


def _rows(conn, sql: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    cur = conn.execute(sql, params or {})
    return [dict(r) for r in cur.fetchall()]


def _sponsor_items_for_bills(
    conn,
    *,
    biennium: str,
    bill_ids: list[str],
    prefer_legislators: bool = False,
) -> dict[str, list[dict[str, Any]]]:
    if not bill_ids:
        return {}

    placeholders = ",".join("?" for _ in bill_ids)
    rows = [
        dict(r)
        for r in conn.execute(
            f"""
            SELECT
              s.bill_id,
              s.sponsor_id,
              s.sponsor_name,
              COALESCE(s.sponsor_entity_type, 'unknown') AS sponsor_entity_type,
              MIN(COALESCE(s.sponsor_order, 9999)) AS sponsor_order
            FROM sponsors s
            WHERE s.biennium = ?
              AND s.bill_id IN ({placeholders})
            GROUP BY
              s.bill_id,
              s.sponsor_id,
              s.sponsor_name,
              COALESCE(s.sponsor_entity_type, 'unknown')
            ORDER BY s.bill_id, sponsor_order, s.sponsor_name
            """,
            (biennium, *bill_ids),
        ).fetchall()
    ]

    grouped: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        grouped.setdefault(row["bill_id"], []).append(
            {
                "sponsor_id": row["sponsor_id"],
                "sponsor_name": row["sponsor_name"],
                "sponsor_entity_type": row["sponsor_entity_type"],
            }
        )

    if prefer_legislators:
        for bill_id, items in list(grouped.items()):
            legislators = [x for x in items if x["sponsor_entity_type"] == "legislator"]
            if legislators:
                grouped[bill_id] = legislators

    return grouped


def home_summary(conn, *, biennium: str, limit: int = 20) -> dict[str, Any]:
    latest_introduced = _rows(
        conn,
        """
        WITH ranked AS (
          SELECT
            b.biennium,
            b.bill_number,
            b.bill_id,
            b.short_description AS bill_name,
            COALESCE(NULLIF(b.long_description, ''), b.short_description, b.legal_title) AS bill_summary,
            MIN(b.introduced_date) OVER (
              PARTITION BY b.biennium, b.bill_number
            ) AS first_introduced_date,
            ROW_NUMBER() OVER (
              PARTITION BY b.biennium, b.bill_number
              ORDER BY
                COALESCE(b.introduced_date, '9999-12-31') ASC,
                LENGTH(b.bill_id) ASC,
                b.bill_id ASC
            ) AS rn_first
          FROM bills b
          WHERE b.biennium = :biennium
        )
        SELECT
          bill_number,
          bill_id,
          bill_name,
          bill_summary,
          first_introduced_date AS action_date
        FROM ranked
        WHERE rn_first = 1
        ORDER BY COALESCE(action_date, '') DESC, bill_number DESC
        LIMIT :limit
        """,
        {"biennium": biennium, "limit": limit},
    )

    outcome_breakdown = _rows(
        conn,
        """
        SELECT governor_stage, COUNT(*) AS bills
        FROM v_bill_latest_outcomes
        WHERE biennium = :biennium
        GROUP BY governor_stage
        ORDER BY governor_stage
        """,
        {"biennium": biennium},
    )

    governor_feed = _rows(
        conn,
        """
        SELECT
          o.outcome_date AS action_date,
          CASE o.outcome_type
            WHEN 'governor_signed' THEN 'Signed by Governor'
            WHEN 'governor_vetoed' THEN 'Vetoed by Governor'
            WHEN 'governor_partial_veto' THEN 'Partially Vetoed by Governor'
            ELSE o.outcome_type
          END AS action,
          o.outcome_type,
          o.bill_id,
          b.bill_number,
          b.short_description AS bill_name,
          COALESCE(NULLIF(b.long_description, ''), b.short_description, b.legal_title) AS bill_summary
        FROM bill_outcomes o
        JOIN bills b ON b.biennium = o.biennium AND b.bill_id = o.bill_id
        WHERE o.biennium = :biennium
          AND o.outcome_type IN ('governor_signed', 'governor_vetoed', 'governor_partial_veto')
        ORDER BY COALESCE(o.outcome_date, '') DESC, o.bill_id
        LIMIT :limit
        """,
        {"biennium": biennium, "limit": limit},
    )

    introduced_trend = _rows(
        conn,
        """
        SELECT introduced_date AS date, COUNT(*) AS bills
        FROM bills
        WHERE biennium = :biennium AND introduced_date IS NOT NULL
        GROUP BY introduced_date
        ORDER BY introduced_date
        """,
        {"biennium": biennium},
    )

    introduced_sponsors = _sponsor_items_for_bills(
        conn,
        biennium=biennium,
        bill_ids=[r["bill_id"] for r in latest_introduced if r.get("bill_id")],
        prefer_legislators=True,
    )
    governor_sponsors = _sponsor_items_for_bills(
        conn,
        biennium=biennium,
        bill_ids=[r["bill_id"] for r in governor_feed if r.get("bill_id")],
        prefer_legislators=False,
    )

    for row in latest_introduced:
        items = introduced_sponsors.get(row["bill_id"], [])
        row["sponsor_items"] = items
        row["sponsors"] = ", ".join(x["sponsor_name"] for x in items) if items else ""

    for row in governor_feed:
        items = governor_sponsors.get(row["bill_id"], [])
        row["sponsor_items"] = items
        row["sponsors"] = ", ".join(x["sponsor_name"] for x in items) if items else ""

    return {
        "latest_introduced": latest_introduced,
        "governor_feed": governor_feed,
        "outcome_breakdown": outcome_breakdown,
        "introduced_trend": introduced_trend,
    }


def bill_list(
    conn,
    *,
    biennium: str,
    search: str | None,
    only_active: bool,
    committee: str | None,
    governor_stage: str | None,
    limit: int,
    offset: int,
) -> list[dict[str, Any]]:
    where = ["b.biennium = :biennium"]
    params: dict[str, Any] = {"biennium": biennium, "limit": limit, "offset": offset}

    if only_active:
        where.append("b.active = 1")

    if search:
        where.append("(b.bill_id LIKE :q OR b.short_description LIKE :q OR b.long_description LIKE :q)")
        params["q"] = f"%{search.strip()}%"

    if committee:
        where.append(
            """
            EXISTS (
              SELECT 1
              FROM bills bf
              JOIN sponsors s ON s.biennium = bf.biennium AND s.bill_id = bf.bill_id
              WHERE bf.biennium = b.biennium
                AND bf.bill_number = b.bill_number
                AND s.sponsor_entity_type = 'committee'
                AND s.sponsor_name = :committee_name
            )
            """
        )
        params["committee_name"] = committee

    if governor_stage:
        where.append("COALESCE(vlo.governor_stage, 'Has not reached governor') = :governor_stage")
        params["governor_stage"] = governor_stage

    sql = f"""
    WITH ranked AS (
      SELECT
        b.biennium,
        b.bill_number,
        b.bill_id,
        b.short_description,
        b.introduced_date,
        b.active,
        cs.action_date AS current_action_date,
        cs.status AS current_status,
        ROW_NUMBER() OVER (
          PARTITION BY b.biennium, b.bill_number
          ORDER BY COALESCE(cs.action_date, b.introduced_date) DESC, b.bill_id
        ) AS rn,
        COUNT(*) OVER (PARTITION BY b.biennium, b.bill_number) AS variants,
        COALESCE(vlo.governor_stage, 'Has not reached governor') AS governor_stage
      FROM bills b
      LEFT JOIN bill_status_current cs ON cs.biennium = b.biennium AND cs.bill_id = b.bill_id
      LEFT JOIN v_bill_latest_outcomes vlo
        ON vlo.biennium = b.biennium AND vlo.bill_number = b.bill_number
      WHERE {' AND '.join(where)}
    )
    SELECT biennium, bill_number, bill_id, short_description, introduced_date, active,
           current_action_date, current_status, variants, governor_stage
    FROM ranked
    WHERE rn = 1
    ORDER BY COALESCE(current_action_date, introduced_date) DESC, bill_number DESC
    LIMIT :limit OFFSET :offset
    """
    return _rows(conn, sql, params)


def bill_detail(
    conn,
    *,
    biennium: str,
    bill_number: int,
    include_text_assets: bool = False,
) -> dict[str, Any]:
    variants = _rows(
        conn,
        """
        SELECT bill_id, short_description, long_description, legal_title, introduced_date, active
        FROM bills
        WHERE biennium = :biennium AND bill_number = :bill_number
        ORDER BY bill_id
        """,
        {"biennium": biennium, "bill_number": bill_number},
    )
    if not variants:
        return {}

    status_events = _rows(
        conn,
        """
        SELECT bill_id, action_date, status, history_line
        FROM bill_status_events
        WHERE biennium = :biennium
          AND bill_id IN (SELECT bill_id FROM bills WHERE biennium = :biennium AND bill_number = :bill_number)
        ORDER BY action_date, bill_id
        """,
        {"biennium": biennium, "bill_number": bill_number},
    )

    categories = _rows(
        conn,
        """
        SELECT action_date, category, history_text, agency
        FROM bill_categories
        WHERE biennium = :biennium AND bill_number = :bill_number
        ORDER BY action_date
        """,
        {"biennium": biennium, "bill_number": bill_number},
    )

    sponsors = _rows(
        conn,
        """
        SELECT sponsor_name, sponsor_entity_type, sponsor_type, is_primary
        FROM sponsors
        WHERE biennium = :biennium
          AND bill_id IN (SELECT bill_id FROM bills WHERE biennium = :biennium AND bill_number = :bill_number)
        ORDER BY sponsor_entity_type, sponsor_type, sponsor_name
        """,
        {"biennium": biennium, "bill_number": bill_number},
    )

    outcome = _rows(
        conn,
        """
        SELECT governor_stage
        FROM v_bill_latest_outcomes
        WHERE biennium = :biennium AND bill_number = :bill_number
        LIMIT 1
        """,
        {"biennium": biennium, "bill_number": bill_number},
    )

    vote_summary = _rows(
        conn,
        """
        SELECT v.vote, COUNT(*) AS votes
        FROM votes v
        JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
        WHERE rc.biennium = :biennium
          AND rc.bill_id IN (SELECT bill_id FROM bills WHERE biennium = :biennium AND bill_number = :bill_number)
        GROUP BY v.vote
        ORDER BY votes DESC
        """,
        {"biennium": biennium, "bill_number": bill_number},
    )

    documents = _rows(
        conn,
        """
        SELECT bill_id, document_class, name, htm_url, pdf_url
        FROM documents
        WHERE biennium = :biennium
          AND bill_id IN (SELECT bill_id FROM bills WHERE biennium = :biennium AND bill_number = :bill_number)
        ORDER BY document_class, name
        """,
        {"biennium": biennium, "bill_number": bill_number},
    )
    text_payload: dict[str, Any]
    if include_text_assets:
        text_payload = build_bill_text_payload(conn, biennium=biennium, bill_number=bill_number)
        conn.commit()
    else:
        text_payload = {
            "full_bill_text": None,
            "source_text_links": [],
            "amendment_diffs": [],
            "version_diffs": [],
            "text_versions": [],
        }

    return {
        "biennium": biennium,
        "bill_number": bill_number,
        "governor_stage": outcome[0]["governor_stage"] if outcome else "Has not reached governor",
        "variants": variants,
        "status_events": status_events,
        "categories": categories,
        "sponsors": sponsors,
        "vote_summary": vote_summary,
        "documents": documents,
        "full_bill_text": text_payload["full_bill_text"],
        "source_text_links": text_payload["source_text_links"],
        "amendment_diffs": text_payload["amendment_diffs"],
        "version_diffs": text_payload.get("version_diffs", []),
        "text_versions": text_payload["text_versions"],
        "text_assets_loaded": bool(text_payload.get("text_versions")) if include_text_assets else False,
        "ai_summary": (
            "Lorem ipsum dolor sit amet, consectetur adipiscing elit. "
            "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua."
        ),
    }


def legislators(conn, *, biennium: str, limit: int, offset: int) -> list[dict[str, Any]]:
    return _rows(
        conn,
        """
        WITH sponsor_counts AS (
          SELECT s.sponsor_id AS legislator_id, COUNT(DISTINCT s.bill_id) AS sponsored_bills
          FROM sponsors s
          WHERE s.biennium = :biennium
            AND s.sponsor_entity_type = 'legislator'
          GROUP BY s.sponsor_id
        ),
        vote_counts AS (
          SELECT v.member_id AS legislator_id, COUNT(*) AS total_votes
          FROM votes v
          JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
          WHERE rc.biennium = :biennium
          GROUP BY v.member_id
        ),
        committee_counts AS (
          SELECT cm.legislator_id, COUNT(DISTINCT cm.committee_id) AS committees
          FROM committee_memberships cm
          WHERE cm.biennium = :biennium
          GROUP BY cm.legislator_id
        )
        SELECT
          l.legislator_id,
          l.long_name,
          l.agency,
          l.party,
          l.district,
          COALESCE(sc.sponsored_bills, 0) AS sponsored_bills,
          COALESCE(vc.total_votes, 0) AS total_votes,
          COALESCE(cc.committees, 0) AS committees
        FROM legislators l
        LEFT JOIN sponsor_counts sc ON sc.legislator_id = l.legislator_id
        LEFT JOIN vote_counts vc ON vc.legislator_id = l.legislator_id
        LEFT JOIN committee_counts cc ON cc.legislator_id = l.legislator_id
        WHERE l.biennium = :biennium
        ORDER BY sponsored_bills DESC, total_votes DESC, l.long_name
        LIMIT :limit OFFSET :offset
        """,
        {"biennium": biennium, "limit": limit, "offset": offset},
    )


def legislator_detail(conn, *, legislator_id: int) -> dict[str, Any]:
    profile = _rows(
        conn,
        """
        WITH latest_profile AS (
          SELECT
            l.legislator_id,
            l.biennium,
            l.name,
            l.long_name,
            l.agency,
            l.party,
            l.district
          FROM legislators l
          WHERE l.legislator_id = :legislator_id
          ORDER BY l.biennium DESC
          LIMIT 1
        )
        SELECT
          lp.legislator_id,
          lp.biennium,
          lp.name,
          lp.long_name,
          lp.agency,
          lp.party,
          lp.district,
          COALESCE((
            SELECT COUNT(DISTINCT s.bill_id)
            FROM sponsors s
            WHERE s.sponsor_id = lp.legislator_id
              AND s.biennium = lp.biennium
              AND s.sponsor_entity_type = 'legislator'
          ), 0) AS sponsored_bills,
          COALESCE((
            SELECT COUNT(DISTINCT s.biennium)
            FROM sponsors s
            WHERE s.sponsor_id = lp.legislator_id
              AND s.sponsor_entity_type = 'legislator'
          ), 0) AS sponsor_biennia,
          COALESCE((
            SELECT COUNT(*)
            FROM votes v
            JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
            WHERE v.member_id = lp.legislator_id
              AND rc.biennium = lp.biennium
          ), 0) AS total_votes,
          COALESCE((
            SELECT COUNT(DISTINCT cm.committee_id)
            FROM committee_memberships cm
            WHERE cm.legislator_id = lp.legislator_id
              AND cm.biennium = lp.biennium
          ), 0) AS committees
        FROM latest_profile lp
        """,
        {"legislator_id": legislator_id},
    )
    if not profile:
        return {}

    bills_over_time = _rows(
        conn,
        """
        SELECT b.introduced_date AS date, COUNT(*) AS bills
        FROM sponsors s
        JOIN bills b ON b.biennium = s.biennium AND b.bill_id = s.bill_id
        WHERE s.sponsor_id = :legislator_id
          AND s.biennium = :biennium
          AND b.introduced_date IS NOT NULL
        GROUP BY b.introduced_date
        ORDER BY b.introduced_date
        """,
        {"legislator_id": legislator_id, "biennium": profile[0]["biennium"]},
    )

    votes = _rows(
        conn,
        """
        SELECT v.vote, COUNT(*) AS votes
        FROM votes v
        JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
        WHERE v.member_id = :legislator_id
          AND rc.biennium = :biennium
        GROUP BY vote
        ORDER BY votes DESC
        """,
        {"legislator_id": legislator_id, "biennium": profile[0]["biennium"]},
    )

    sponsored_bills = _rows(
        conn,
        """
        SELECT b.biennium, b.bill_number, b.bill_id, b.short_description, b.introduced_date
        FROM sponsors s
        JOIN bills b ON b.biennium = s.biennium AND b.bill_id = s.bill_id
        WHERE s.sponsor_id = :legislator_id
          AND s.biennium = :biennium
        ORDER BY b.introduced_date DESC
        LIMIT 300
        """,
        {"legislator_id": legislator_id, "biennium": profile[0]["biennium"]},
    )

    return {
        "profile": profile[0],
        "bills_over_time": bills_over_time,
        "vote_breakdown": votes,
        "sponsored_bills": sponsored_bills,
    }


def committees(conn, *, biennium: str, limit: int, offset: int) -> list[dict[str, Any]]:
    return _rows(
        conn,
        """
        WITH membership_counts AS (
          SELECT committee_id, COUNT(*) AS memberships
          FROM committee_memberships
          WHERE biennium = :biennium
          GROUP BY committee_id
        ),
        meeting_counts AS (
          SELECT committee_id, COUNT(DISTINCT agenda_id) AS meetings
          FROM committee_meeting_committees
          WHERE biennium = :biennium
          GROUP BY committee_id
        ),
        item_counts AS (
          SELECT cmc.committee_id, COUNT(cmi.item_key) AS hearing_items
          FROM committee_meeting_committees cmc
          JOIN committee_meeting_items cmi ON cmi.agenda_id = cmc.agenda_id
          WHERE cmc.biennium = :biennium
          GROUP BY cmc.committee_id
        )
        SELECT
          c.committee_id,
          c.agency,
          c.name,
          COALESCE(mc.memberships, 0) AS memberships,
          COALESCE(mtc.meetings, 0) AS meetings,
          COALESCE(ic.hearing_items, 0) AS hearing_items
        FROM committees c
        LEFT JOIN membership_counts mc ON mc.committee_id = c.committee_id
        LEFT JOIN meeting_counts mtc ON mtc.committee_id = c.committee_id
        LEFT JOIN item_counts ic ON ic.committee_id = c.committee_id
        WHERE c.biennium = :biennium
        ORDER BY meetings DESC, hearing_items DESC, c.name
        LIMIT :limit OFFSET :offset
        """,
        {"biennium": biennium, "limit": limit, "offset": offset},
    )


def committee_detail(conn, *, committee_id: int) -> dict[str, Any]:
    profile = _rows(
        conn,
        """
        WITH latest_profile AS (
          SELECT
            c.committee_id,
            c.biennium,
            c.agency,
            c.name,
            c.long_name,
            c.acronym
          FROM committees c
          WHERE c.committee_id = :committee_id
          ORDER BY c.biennium DESC
          LIMIT 1
        )
        SELECT
          lp.committee_id,
          lp.biennium,
          lp.agency,
          lp.name,
          lp.long_name,
          lp.acronym,
          COALESCE((
            SELECT COUNT(*)
            FROM committee_memberships cm
            WHERE cm.committee_id = lp.committee_id
              AND cm.biennium = lp.biennium
          ), 0) AS memberships,
          COALESCE((
            SELECT COUNT(DISTINCT cmc.agenda_id)
            FROM committee_meeting_committees cmc
            WHERE cmc.committee_id = lp.committee_id
              AND cmc.biennium = lp.biennium
          ), 0) AS meetings,
          COALESCE((
            SELECT COUNT(cmi.item_key)
            FROM committee_meeting_committees cmc
            JOIN committee_meeting_items cmi
              ON cmi.agenda_id = cmc.agenda_id
             AND cmi.biennium = cmc.biennium
            WHERE cmc.committee_id = lp.committee_id
              AND cmc.biennium = lp.biennium
          ), 0) AS hearing_items
        FROM latest_profile lp
        """,
        {"committee_id": committee_id},
    )
    if not profile:
        return {}

    members = _rows(
        conn,
        """
        SELECT cm.legislator_id, l.long_name, l.party, l.district
        FROM committee_memberships cm
        LEFT JOIN legislators l
          ON l.legislator_id = cm.legislator_id
         AND l.biennium = cm.biennium
        WHERE cm.committee_id = :committee_id
          AND cm.biennium = :biennium
        ORDER BY l.party, l.long_name
        """,
        {"committee_id": committee_id, "biennium": profile[0]["biennium"]},
    )

    meetings = _rows(
        conn,
        """
        SELECT cm.meeting_date, cm.cancelled, cm.agenda_id, cm.committee_type,
               COUNT(cmi.item_key) AS items
        FROM committee_meetings cm
        LEFT JOIN committee_meeting_committees cmc
          ON cmc.agenda_id = cm.agenda_id
         AND cmc.biennium = cm.biennium
        LEFT JOIN committee_meeting_items cmi
          ON cmi.agenda_id = cm.agenda_id
         AND cmi.biennium = cm.biennium
        WHERE cmc.committee_id = :committee_id
          AND cmc.biennium = :biennium
          AND cm.biennium = :biennium
        GROUP BY cm.agenda_id, cm.meeting_date, cm.cancelled, cm.committee_type
        ORDER BY cm.meeting_date DESC
        LIMIT 300
        """,
        {"committee_id": committee_id, "biennium": profile[0]["biennium"]},
    )

    hearing_types = _rows(
        conn,
        """
        SELECT cmi.hearing_type, COUNT(*) AS items
        FROM committee_meeting_items cmi
        JOIN committee_meeting_committees cmc
          ON cmc.agenda_id = cmi.agenda_id
         AND cmc.biennium = cmi.biennium
        WHERE cmc.committee_id = :committee_id
          AND cmc.biennium = :biennium
        GROUP BY cmi.hearing_type
        ORDER BY items DESC
        """,
        {"committee_id": committee_id, "biennium": profile[0]["biennium"]},
    )

    return {
        "profile": profile[0],
        "members": members,
        "meetings": meetings,
        "hearing_types": hearing_types,
    }


def search(conn, *, biennium: str, q: str, limit: int) -> dict[str, Any]:
    term = f"%{q}%"
    bills = _rows(
        conn,
        """
        SELECT bill_number, bill_id, short_description
        FROM bills
        WHERE biennium = :biennium
          AND (bill_id LIKE :q OR short_description LIKE :q OR long_description LIKE :q)
        ORDER BY bill_number
        LIMIT :limit
        """,
        {"biennium": biennium, "q": term, "limit": limit},
    )
    legislators = _rows(
        conn,
        """
        SELECT legislator_id, long_name, party, district
        FROM legislators
        WHERE biennium = :biennium
          AND (name LIKE :q OR long_name LIKE :q)
        ORDER BY long_name
        LIMIT :limit
        """,
        {"biennium": biennium, "q": term, "limit": limit},
    )
    committees = _rows(
        conn,
        """
        SELECT committee_id, agency, name
        FROM committees
        WHERE biennium = :biennium
          AND (name LIKE :q OR long_name LIKE :q)
        ORDER BY name
        LIMIT :limit
        """,
        {"biennium": biennium, "q": term, "limit": limit},
    )
    return {"bills": bills, "legislators": legislators, "committees": committees}


def list_biennia(conn) -> list[str]:
    rows = _rows(conn, "SELECT DISTINCT biennium FROM bills ORDER BY biennium DESC")
    return [r["biennium"] for r in rows if r.get("biennium")]


def list_committees_for_filter(conn, *, biennium: str) -> list[str]:
    rows = _rows(
        conn,
        """
        SELECT DISTINCT sponsor_name
        FROM sponsors
        WHERE biennium = :biennium AND sponsor_entity_type = 'committee'
        ORDER BY sponsor_name
        """,
        {"biennium": biennium},
    )
    return [r["sponsor_name"] for r in rows if r.get("sponsor_name")]
