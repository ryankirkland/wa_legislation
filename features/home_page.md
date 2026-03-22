# Home Page Feature

## Product Goal
Display near-real-time legislative signal:
- Latest bills introduced.
- Latest bills signed by governor.
- Latest bills vetoed/partially vetoed.
- Latest bills rejected/failed (clearly labeled as heuristic until canonical source is available).

See shared payloads: `features/payload_examples.md`.

## Data Sources
### Existing (already ingested)
- `GetLegislationIntroducedSince` -> new bills.
- `GetCurrentStatus` + `GetLegislativeStatusChangesByBillId` -> timeline context.

### New (to add)
- `GetLegislationGovernorSigned`
- `GetLegislationGovernorVeto`
- `GetLegislationGovernorPartialVeto`
- `GetLegislationHistoricalRecapCategoriesByLegislationNumber` (for better rejected/failed interpretation)
- Optional reconciliation: `GetLegislativeStatusChangesByBillNumber`

## Required Tables/Views
- `bill_outcomes` (planned)
- `bill_categories` (planned)
- `v_bill_latest_outcomes` (planned view)

## Helper Functions (planned)
- `helpers/governor_outcomes.py`
  - `get_governor_signed_root(biennium, agency)`
  - `get_governor_veto_root(biennium, agency)`
  - `get_governor_partial_veto_root(biennium, agency)`
  - `parse_legislation_info_list(root)`
- `helpers/recap_categories.py`
  - `get_recap_categories_root(...)`
  - `parse_recap_categories(root)`

## Concrete Implementation Steps
1. Add `bill_outcomes` table + indexes in `db.py`.
2. Add `upsert_bill_outcomes(conn, rows)` in `db.py`.
3. Add governor outcome helper module and parser.
4. In `ingest.py`, call outcome endpoints for `House` and `Senate` for each biennium in run scope.
5. Upsert normalized rows:
   - `governor_signed`
   - `governor_vetoed`
   - `governor_partial_veto`
6. For `rejected_heuristic`, derive from status/recap text and write to `bill_outcomes` with `source='heuristic'`.
7. Add `v_bill_latest_outcomes` query/view to simplify UI.
8. Update the app home page to read outcome lists from normalized outcomes, not ad-hoc string matching.

## Acceptance Criteria
- Home page sections render from `bill_outcomes`.
- Signed/veto/partial-veto come from dedicated endpoints.
- Rejected/failed rows include a visible heuristic label.
- Each card links to bill detail page with latest timeline data.
