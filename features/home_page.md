# Home Page Feature

**Status:** PARTIALLY IMPLEMENTED
- ✅ Data infrastructure complete (`bill_outcomes`, `v_bill_latest_outcomes`, governor outcome ingestion)
- ✅ Hero image with Capitol building renders
- ✅ Single "Latest Bill Activity" card surfaces most recent governor action
- ❌ Activity stream (multiple cards, introduced feed, upcoming meetings) not built
- ❌ Home page feels sparse — only 1 data card below the hero

**Next steps:** See "Activity Stream Expansion" section below.

---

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

---

## Activity Stream Expansion (TODO)

The current implementation shows one latest bill activity card. The goal is to replace this with a live activity strip that communicates the product's value immediately.

### Proposed Home Page Layout

**Section 1: Session At-a-Glance Stats**
- X bills signed this session
- X bills introduced this week
- X committee meetings scheduled this week
- X bills delivered to governor awaiting action

Sourced from: `bill_outcomes`, `bills.introduced_date`, `committee_meetings`

**Section 2: Recent Governor Actions Feed (last 5)**
Already built as a standalone page (`/feeds/governor`). Embed the top 5 cards directly on home page with a "See all →" link.

**Section 3: Recently Introduced (last 7 days)**
List of bills introduced in the past 7 days. Already sourced for `/feeds/introduced`. Embed top 5 with "See all →" link.

**Section 4: Upcoming Committee Meetings (next 7 days)**
List of committee meetings with bill items scheduled. Sourced from `committee_meetings` + `committee_meeting_items`.

### Implementation Steps
1. Add `homePageSummary(biennium)` query to `sqlite.ts` that returns stat counts
2. Add `HomeStatsBanner.tsx` component for Section 1
3. Reuse `GovernorFeedCard.tsx` (or extract from Governor Feed page) for Section 2
4. Reuse introduced feed card for Section 3
5. Add `UpcomingMeetings.tsx` component for Section 4
6. Compose all sections in `app/page.tsx`
