# Bill Lifecycle Stage Filter Feature

**Status:** PARTIALLY IMPLEMENTED
**Priority:** High
**Depends on:** `bill_status_events`, `bill_outcomes`, `v_bill_latest_outcomes`

---

## Product Goal

Allow users to filter the Bills list by where a bill currently sits in the legislative lifecycle — from "just introduced" all the way to "signed into law" or "died in committee." This replaces the current binary governor-stage filter with a full-lifecycle filter that covers all active and inactive bills.

---

## Current State

The Bills page has two related but incomplete filters:
1. **Governor Stage** dropdown — options: Governor Signed / Governor Vetoed / Governor Partial Veto / Has not reached governor. This only captures the final ~15% of the lifecycle.
2. **Active Only** checkbox — filters to bills that have had recent status activity, but "active" is loosely defined and not explained to users.

**The gap:** There is no way to filter for "bills currently in committee," "bills that passed the House but not the Senate," or "bills that died without a floor vote."

---

## Proposed Stage Taxonomy

Derived from `bill_status_events` and `bill_outcomes`:

| Stage Label (UI) | Internal Logic |
|---|---|
| Introduced | Has status events, no committee referral yet |
| In Committee | Latest status indicates committee referral, no floor vote |
| Passed First Chamber | Passed House OR Senate, not yet both |
| Passed Both Chambers | Passed House AND Senate, not yet at governor |
| At Governor | Delivered to governor, no outcome yet |
| Signed into Law | `bill_outcomes.outcome_type = 'governor_signed'` |
| Vetoed | `bill_outcomes.outcome_type = 'governor_vetoed'` |
| Partially Vetoed | `bill_outcomes.outcome_type = 'governor_partial_veto'` |
| Dead / Inactive | No floor vote, session ended or rules X-filed |

---

## Implementation Plan

### 1. Stage Resolution Logic — `db.py` / `sqlite.ts`

Add a `resolve_bill_stage(bill_id, biennium)` helper that reads:
1. `bill_outcomes` — if outcome exists, return terminal stage (Signed / Vetoed / Partial Veto)
2. `bill_status_events` — examine most recent event code to classify into the taxonomy above
3. `bill_status_current` — use `status` field as fallback

This logic already partially exists in the frontend as ad-hoc string matching. Centralize it as a computed column or view.

**Proposed view: `v_bill_current_stage`**
```sql
CREATE VIEW v_bill_current_stage AS
SELECT
  b.biennium,
  b.bill_id,
  b.bill_number,
  CASE
    WHEN o.outcome_type = 'governor_signed'        THEN 'Signed into Law'
    WHEN o.outcome_type = 'governor_vetoed'        THEN 'Vetoed'
    WHEN o.outcome_type = 'governor_partial_veto'  THEN 'Partially Vetoed'
    WHEN bsc.status LIKE '%Del to Gov%'            THEN 'At Governor'
    -- ... additional heuristics
    ELSE 'In Progress'
  END AS stage_label
FROM bills b
LEFT JOIN v_bill_latest_outcomes o ON b.bill_id = o.bill_id
LEFT JOIN bill_status_current bsc ON b.bill_id = bsc.bill_id;
```

### 2. API — Extend Bills List Route

Add `stage` query param: `GET /api/bills?biennium=2025-26&stage=Signed+into+Law`

### 3. UI — Bills List Filter

Replace the current "Governor Stage" dropdown with a single **Stage** dropdown that covers the full taxonomy. The current governor-stage options map directly into the new taxonomy — this is a superset, not a replacement.

Add color-coded stage badges in the bills table `STAGE` column (already present) using the resolved stage label.

**Color scheme:**
- Signed: Green
- Vetoed / Partial Veto: Red/Amber
- Passed Both Chambers / At Governor: Blue
- In Committee / Passed First Chamber: Neutral/Grey
- Dead / Inactive: Muted grey

---

## Acceptance Criteria

- [ ] Bills list Stage filter covers full lifecycle from Introduced to Signed/Vetoed
- [ ] Stage resolution is centralized in a view or computed field, not ad-hoc frontend string matching
- [ ] Existing "Governor Stage" filter options are preserved (as a subset of the new taxonomy)
- [ ] Stage badge colors are consistent across Bills list, Search results, and Bill detail header
- [ ] Stage filter is deep-linkable via URL param (`?stage=Signed+into+Law`)
- [ ] "Active Only" checkbox is either renamed with a clear definition or replaced by appropriate stage filters

---

## Notes / Risks

- Stage resolution from status event codes is heuristic — WA status codes are not fully standardized. Some edge cases (e.g. bills that cross chambers multiple times) may resolve to incorrect stages.
- The `SESSION LAW` label currently in the bills table `STAGE` column maps to "Signed into Law" in the new taxonomy.
- Should be coordinated with the `legislative_glossary.md` feature so users understand what each stage means.
