# Phase 7 Operationalization

## Run-Level DQ Checks

Implemented in `ingest.py` as `run_data_quality_checks(...)`.

Hard-fail checks:
- Bill families with no status events.
- Sponsor rows marked as `legislator` without a matching `legislators` row.

Soft-warn checks:
- Bill families missing recap categories.
- Committee agendas without items (expected in many cancelled/non-bill agendas).

Behavior:
- Hard failures are logged to `ingest_issues` with `stage='dq_hard_fail'` and fail the run.
- Soft warnings are logged to `ingest_issues` with `stage='dq_soft_warn'`.

## Normalized Read Views

Created in `db.py` during `init_db()`:
- `v_bill_latest_outcomes`
- `v_legislator_stats`
- `v_committee_activity`

These are intended to stabilize UI and downstream query logic against schema growth.

## Cadence

Recommended ingestion cadence:
1. Incremental ingest (`since`) every 2-4 hours during legislative session.
2. Nightly reconciliation pass for:
   - status by date range,
   - recap categories,
   - documents by class.
3. Weekly quality audit:
   - inspect `ingest_issues`,
   - review Phase Review metrics in the application/admin UI.

## Acceptance Criteria

Feature-build acceptance gate for active biennium:
1. `dq_hard_fail` count is zero for latest run.
2. Bill families missing status events is zero.
3. Bill families missing documents is zero.
4. Sponsor/vote legislator ID reconciliation remains zero unmatched.
5. Phase Review sections (1-7) render without query errors.
