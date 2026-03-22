# Data Gap Closure Checklist

Use this as the execution tracker.

## Phase 1: Outcomes + Freshness (Complete)
- [x] Define Phase 1 scope and endpoints.
- [x] Add tables: `bill_outcomes`, `ingest_runs`, `ingest_watermarks`.
- [x] Add upsert/logging functions in `db.py`.
- [x] Ingest canonical outcomes:
  - [x] `GetLegislationGovernorSigned`
  - [x] `GetLegislationGovernorVeto`
  - [x] `GetLegislationGovernorPartialVeto`
- [x] Normalize Phase 1 status into governor outcomes plus `Has not reached governor` display logic.
- [x] Write ingest run lifecycle (`start_ingest_run` / `finish_ingest_run`).
- [x] Persist success watermarks.
- [x] Validate with a local ingest run and SQL checks.
- [x] Update the app/admin data review UI with a Phase 1 review page.

## Phase 2: Legislator Dimension
- [x] Add `legislators` table + upsert.
- [x] Ingest `SponsorService:GetSponsors` roster.
- [x] Reconcile legislator IDs with `sponsors` and `votes`.
- [x] Update legislator queries to source metadata from `legislators`.
- [x] Update the app/admin data review UI with a Phase 2 review section.

## Phase 3: Committees + Membership
- [x] Add `committees` table + upsert.
- [x] Add `committee_memberships` table + upsert.
- [x] Ingest active committees and active committee members.
- [x] Add consistency checks for committee/member integrity.
- [x] Update the app/admin data review UI with a Phase 3 review section.

## Phase 4: Meetings/Hearings
- [x] Add `committee_meetings` table.
- [x] Add `committee_meeting_committees` table.
- [x] Add `committee_meeting_items` table.
- [x] Ingest `GetCommitteeMeetings`.
- [x] Ingest `GetRevisedCommitteeMeetings`.
- [x] Ingest `GetCommitteeMeetingItems`.
- [ ] Optional fallback ingest via `GetHearings`.
- [x] Update the app/admin data review UI with a Phase 4 review section.

## Phase 5: Categories + Reconciliation
- [x] Add `bill_categories` table + upsert.
- [x] Ingest recap categories endpoint.
- [x] Add status reconciliation via:
  - [x] `GetLegislativeStatusChangesByBillNumber`
  - [x] `GetLegislativeStatusChangesByDateRange`
- [x] Backfill bills with missing status events.
- [x] Update the app/admin data review UI with a Phase 5 review section.

## Phase 6: Document Completeness For AI Readiness
- [x] Ingest `GetDocumentClasses`.
- [x] Ingest `GetDocumentsByClass`.
- [x] Reconcile and dedupe against existing `GetDocuments` coverage.
- [x] Update the app/admin data review UI with a Phase 6 review section.

## Phase 7: Hardening + Operationalization
- [x] Add run-level DQ checks (hard-fail + soft-warn).
- [x] Add normalized read views:
  - [x] `v_bill_latest_outcomes`
  - [x] `v_legislator_stats`
  - [x] `v_committee_activity`
- [x] Establish incremental cadence and reconciliation cadence.
- [x] Finalize acceptance criteria for feature build-out.
- [x] Update the app/admin data review UI with a Phase 7 review section.
