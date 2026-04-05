# WA Leg Tracker: Feature Specs + Data Gap Closure

## Purpose
This folder is the implementation blueprint for expanding the MVP into a production-grade legislative intelligence app.

It includes:
- Concrete data-source mapping to WA web services.
- Example payloads from confirmed endpoints.
- Step-by-step implementation tasks with proposed files/functions.
- Mermaid diagrams for ingestion flow and schema relationships.

## Current Snapshot (as of 2026-03-23, 2025-26 biennium)
- Bills (variants): 5,130
- Roll calls: 594
- Votes: 47,323
- Amendments: 3,989
- Documents: 13,711 (Bills: 3,341 · Amendments: 3,989 · Bill Reports: 6,381)
- Bill outcomes (governor): 535
- Bill categories (recap): 74,545
- Legislators: 158
- Committees: 34
- Committee memberships: 462
- Committee meetings: 2,021
- Committee meeting items: 8,504
- DQ hard failures: 0
- DQ soft warnings: 2
- Ingest issues: ~1,483 (mostly expected soft warns: no amendments / no roll calls for many bills)

## Documents

→ **See `FEATURES.md` for the canonical feature map and implementation status of everything.**

### Data & Infrastructure
- `features/phases_checklist.md` — Phase 1–7 data gap closure checklist (all complete)
- `features/phase7_operationalization.md` — Run-level DQ, cadence, and acceptance gate
- `features/data_model_additions.md` — Canonical schema additions + migration plan
- `features/data_model_erd.md` — Mermaid ERD for current + planned tables
- `features/ingestion_flow.md` — Mermaid ingestion flow and phase-by-phase sequence
- `features/payload_examples.md` — Shared trimmed XML payloads for key endpoints

### UI Features (Implemented)
- `features/home_page.md` — Home page data sources + activity stream expansion plan
- `features/bill_detail_ai_summary.md` — Bill detail + AI summary pipeline
- `features/legislators.md` — Legislator roster, profiles, analytics
- `features/committees.md` — Committee pages, meetings, membership

### UI Features (Not Yet Implemented)
- `features/topic_category_browsing.md` — Topic tags and category filter (NEW)
- `features/bill_stage_filter.md` — Full lifecycle stage filter (NEW)
- `features/legislative_glossary.md` — Onboarding tooltips and glossary page (NEW)
- `features/legislator_voting_analytics.md` — Topic-cross-referenced vote analytics (NEW)
- `features/accounts_notifications.md` — Auth, follows, and notification delivery
- `features/district_map.md` — District boundary data model and interactive map

### Platform
- `features/api_developer_docs.md` — Developer docs, Swagger UI, bulk export, versioning (NEW)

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
