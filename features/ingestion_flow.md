# Ingestion Flow (Current)

## Design Goals
- Keep existing bill-centric ingestion stable.
- Use authoritative sources for outcomes, legislator metadata, committees, categories, and document classes.
- Support incremental updates and reliable notifications.

## Mermaid: End-to-End Ingestion Flow
```mermaid
flowchart TD
    A[Start Ingest Run] --> B[Init DB + Migrations]
    B --> C[Fetch New/Changed Bills
    GetLegislationIntroducedSince]
    C --> D[Hydrate Bill Variants
    GetLegislation]
    D --> E[Current Status
    GetCurrentStatus]
    E --> F[Status Events
    GetLegislativeStatusChangesByBillId]
    F --> G[Sponsors
    GetSponsors]
    G --> H[Roll Calls + Votes
    GetRollCalls]
    H --> I[Amendments
    GetAmendmentsForBiennium]
    I --> J[Documents
    GetDocuments]

    J --> K[Governor Outcomes
    GetLegislationGovernorSigned/Veto/PartialVeto]
    K --> L[Recap Categories
    GetLegislationHistoricalRecapCategoriesByLegislationNumber]
    L --> M[Legislator Roster
    SponsorService:GetSponsors]

    M --> N[Committee Reference
    CommitteeService:GetActiveCommittees]
    N --> O[Committee Membership
    CommitteeService:GetActiveCommitteeMembers]
    O --> P[Committee Meetings
    CommitteeMeetingService:GetCommitteeMeetings/GetRevisedCommitteeMeetings]
    P --> Q[Committee Meeting Items
    CommitteeMeetingService:GetCommitteeMeetingItems]

    Q --> R[Documents by Class
    GetDocumentClasses/GetAllDocumentsByClass]
    R --> S[Reconciliation Pass
    Missing status fallback via BillNumber/DateRange]
    S --> T[Data Quality Checks]
    T --> U[Log ingest_runs + watermarks]
    U --> V[Done]
```

## Concrete Implementation Steps

### Step 1: Add helper modules
Implemented:
- `helpers/recap_categories.py`
  - `get_recap_categories_root(biennium, bill_number, begin_date, end_date)`
  - `parse_recap_categories(root)`
- `helpers/sponsor_service.py`
  - `get_sponsor_roster_root(biennium)`
  - `parse_members(root)`
- `helpers/committee_service.py`
  - `get_active_committees_root()`
  - `get_active_committee_members_root(agency, committee_name)`
  - `parse_committees(root)`
  - `parse_committee_members(root, committee_id)`
- `helpers/committee_meetings.py`
  - `get_committee_meetings_root(begin_date, end_date)`
  - `get_revised_committee_meetings_root(changed_since)`
  - `get_committee_meeting_items_root(agenda_id)`
  - `parse_meetings(root)`
  - `parse_meeting_items(root)`
- `helpers/document_classes.py`
  - `get_document_classes_root(biennium)`
  - `get_all_documents_by_class_root(biennium, document_class)`
  - `get_documents_by_class_root(biennium, document_class)` (fallback)

### Step 2: Add DB schema + upsert APIs
In `db.py`, tables/upserts include:
- `legislators`
- `committees`
- `committee_memberships`
- `committee_meetings`
- `committee_meeting_items`
- `bill_outcomes`
- `bill_categories`
- `ingest_runs`
- `ingest_watermarks`

Add functions:
- `upsert_legislators(...)`
- `upsert_committees(...)`
- `upsert_committee_memberships(...)`
- `upsert_committee_meetings(...)`
- `upsert_committee_meeting_items(...)`
- `upsert_bill_outcomes(...)`
- `upsert_bill_categories(...)`
- `start_ingest_run(...)` / `finish_ingest_run(...)`

### Step 3: Orchestrator in `ingest.py`
Current orchestrated phases:
- `ingest_governor_outcomes(...)`
- `ingest_recap_categories(...)`
- `ingest_legislator_roster(...)`
- `ingest_committees_and_members(...)`
- `ingest_committee_meetings_and_items(...)`
- `ingest_documents_by_class(...)`
- `reconcile_missing_status_events(...)`
- `run_data_quality_checks(...)`

### Step 4: Normalize outcomes
`bill_outcomes` precedence:
1. `governor_vetoed`
2. `governor_partial_veto`
3. `governor_signed`
4. otherwise UI stage = `Has not reached governor`

### Step 5: Add reconciliation jobs
- If a bill has no status events after core ingest:
  - call `GetLegislativeStatusChangesByBillNumber` fallback.
- Periodically run date-range backfill:
  - `GetLegislativeStatusChangesByDateRange` for recent windows.

### Step 6: DQ checks (hard-fail and soft-warn)
Hard fail currently:
- Bill families with no status events.
- Sponsor rows marked `legislator` without matching roster IDs.

Soft warn currently:
- Bill families missing categories.
- Agendas without items (often cancelled/non-bill agendas).

### Step 7: Expose data for UI and downstream jobs
Create query views:
- `v_bill_latest_outcomes`
- `v_legislator_stats`
- `v_committee_activity`

## Run Modes
- Full refresh mode (biennium-wide)
- Incremental mode (since last watermark)
- Reconciliation mode (targeted missing-data repair)
