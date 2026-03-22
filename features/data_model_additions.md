# Data Model Additions + Endpoint Mapping

See ERD: `features/data_model_erd.md`.
See payloads: `features/payload_examples.md`.

## Endpoint -> Table Mapping

### 1. Governor outcomes
Endpoints:
- `GetLegislationGovernorSigned`
- `GetLegislationGovernorVeto`
- `GetLegislationGovernorPartialVeto`

Target table: `bill_outcomes`
- `outcome_type`: `governor_signed`, `governor_vetoed`, `governor_partial_veto`
- key fields: `biennium`, `bill_id`, `bill_number`, `outcome_date` (from ingest timestamp or status cross-link), `source_endpoint`

### 2. Rejected/failed interpretation
Endpoints:
- `GetLegislativeStatusChangesByBillId`
- `GetLegislativeStatusChangesByBillNumber`
- `GetLegislationHistoricalRecapCategoriesByLegislationNumber`

Target table: `bill_outcomes`
- `outcome_type`: `rejected_heuristic`
- include `source_detail` with matched status/history text.

### 3. Bill category timeline
Endpoint:
- `GetLegislationHistoricalRecapCategoriesByLegislationNumber`

Target table: `bill_categories`
- `biennium`, `bill_number`, `bill_id` (resolve via bills table), `action_date`, `category`, `history_text`, `agency`

### 4. Legislator roster enrichment
Endpoints:
- `SponsorService:GetSponsors`
- optional chamber-specific roster endpoints

Target table: `legislators`
- `legislator_id`, `agency`, `party`, `district`, `phone`, `email`, `first_name`, `last_name`, `long_name`, `biennium`

### 5. Committees
Endpoints:
- `CommitteeService:GetActiveCommittees`
- optional biennium-specific committee list endpoints

Target table: `committees`
- `committee_id`, `agency`, `name`, `long_name`, `acronym`, `phone`, `is_active`, `biennium`

### 6. Committee memberships
Endpoint:
- `CommitteeService:GetActiveCommitteeMembers` (per agency + committeeName)

Target table: `committee_memberships`
- `committee_id`, `legislator_id`, `biennium`, `role` (if inferable), `party`, `district`, `is_active`

### 7. Committee meetings and items
Endpoints:
- `CommitteeMeetingService:GetCommitteeMeetings`
- `CommitteeMeetingService:GetRevisedCommitteeMeetings`
- `CommitteeMeetingService:GetCommitteeMeetingItems`

Target tables:
- `committee_meetings`
- `committee_meeting_committees`
- `committee_meeting_items`

### 8. Document coverage expansion
Endpoints:
- `GetDocumentClasses`
- `GetDocumentsByClass`

Target impact:
- strengthen `documents` completeness before text extraction/AI summary.

## SQL Migration Plan (Concrete)
1. Create planned tables in `SCHEMA_SQL` (`db.py`).
2. Add indexes:
- `bill_outcomes(biennium, outcome_type, outcome_date)`
- `bill_categories(biennium, bill_number, action_date)`
- `legislators(legislator_id, biennium)`
- `committee_memberships(committee_id, legislator_id, biennium)`
- `committee_meetings(meeting_date, revised_date)`
- `committee_meeting_items(bill_id, hearing_type)`
3. Add idempotent migrations in `init_db()` for existing DBs.
4. Add upsert functions for each new table.

## Ingest Orchestrator Changes (Concrete)
In `ingest.py`, add top-level sequence:
1. `ingest_core_bills(...)` (existing)
2. `ingest_governor_outcomes(...)`
3. `ingest_recap_categories(...)`
4. `ingest_legislator_roster(...)`
5. `ingest_committees_and_members(...)`
6. `ingest_committee_meetings(...)`
7. `reconcile_missing_status_events(...)`
8. `run_data_quality_checks(...)`

## Data Quality Rules To Implement
- Bills with no status events after fallback -> warn.
- Outcome source consistency:
  - governor endpoints vs status-event text should not conflict silently.
- Committee ID integrity across committee/meeting tables.
- Sponsor-legislator alignment:
  - `sponsor_entity_type='legislator'` should resolve to `legislators.legislator_id`.

## Definition of Done For Gap Closure
- New sources are ingested and persisted in normalized tables.
- Existing UI queries can switch from text heuristics to normalized outcomes.
- Committee and legislator pages can be built from dedicated dimensions.
- Data quality checks pass at end of ingest run.
