# WA Leg Tracker: Feature Specs + Data Gap Closure

## Purpose
This folder is the implementation blueprint for expanding the MVP into a production-grade legislative intelligence app.

It includes:
- Concrete data-source mapping to WA web services.
- Example payloads from confirmed endpoints.
- Step-by-step implementation tasks with proposed files/functions.
- Mermaid diagrams for ingestion flow and schema relationships.

## Current Snapshot (as of 2026-02-16)
- Bills: 746
- Current status rows: 667
- Status events: 4,647
- Sponsors: 4,530
- Roll calls: 146
- Votes: 13,524
- Amendments: 756
- Documents: 4,165
- Bill outcomes: 423
- Bill categories: 7,605
- Legislators: 155
- Committees: 52
- Committee memberships: 462
- Committee meetings: 1,336
- Committee meeting committees: 1,338
- Committee meeting items: 7,235
- Ingest issues: 1,105

## Documents
- `features/payload_examples.md`
  - Shared trimmed XML payloads for key endpoints.
- `features/ingestion_flow.md`
  - Mermaid ingestion flow and phase-by-phase implementation sequence.
- `features/data_model_erd.md`
  - Mermaid ERD for current + planned tables and relationships.
- `features/phases_checklist.md`
  - Execution checklist for phased data-gap closure.
- `features/phase7_operationalization.md`
  - Run-level DQ, cadence, and acceptance gate.
- `features/home_page.md`
  - Home page outcomes and reliability plan.
- `features/legislators.md`
  - Legislator analytics and roster enrichment plan.
- `features/committees.md`
  - Committee data model and meeting/hearing ingestion plan.
- `features/bill_detail_ai_summary.md`
  - Bill detail + AI summary pipeline plan.
- `features/accounts_notifications.md`
  - Accounts, follows, and notification eventing plan.
- `features/data_model_additions.md`
  - Canonical schema additions + migration plan.

## WA Data Sources In Use
- `LegislationService`
  - `GetLegislationGovernorSigned`
  - `GetLegislationGovernorVeto`
  - `GetLegislationGovernorPartialVeto`
  - `GetLegislationHistoricalRecapCategoriesByLegislationNumber`
  - `GetLegislativeStatusChangesByBillNumber`
  - `GetLegislativeStatusChangesByDateRange`
- `SponsorService`
  - `GetSponsors`
- `CommitteeService`
  - `GetActiveCommittees`
  - `GetActiveCommitteeMembers`
- `CommitteeMeetingService`
  - `GetCommitteeMeetings`
  - `GetRevisedCommitteeMeetings`
  - `GetCommitteeMeetingItems`
- `LegislativeDocumentService`
  - `GetAllDocumentsByClass`
  - `GetDocumentsByClass`
  - `GetDocumentClasses`

## Implemented Helper Modules
- `helpers/recap_categories.py`
- `helpers/sponsor_service.py`
- `helpers/committee_service.py`
- `helpers/committee_meetings.py`
- `helpers/document_classes.py`

## Implemented DB APIs
- `upsert_legislators`
- `upsert_committees`
- `upsert_committee_memberships`
- `upsert_committee_meetings`
- `upsert_committee_meeting_committees`
- `upsert_committee_meeting_items`
- `upsert_bill_outcomes`
- `upsert_bill_categories`

## Implemented Orchestration Functions
- `ingest_governor_outcomes(...)`
- `ingest_legislator_roster(...)`
- `ingest_committees_and_members(...)`
- `ingest_committee_meetings_and_items(...)`
- `ingest_recap_categories(...)`
- `ingest_documents_by_class(...)`
- `reconcile_missing_status_events(...)`
- `run_data_quality_checks(...)`

## Status
- Phase checklist is complete through Phase 7.
- Optional fallback still deferred by design:
  - `GetHearings` reconciliation for agenda items.
