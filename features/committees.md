# Committee Pages Feature

**Status:** DATA COMPLETE — UI Partial
- ✅ `committees` table ingested (34 active committees)
- ✅ `committee_memberships` table ingested (462 memberships)
- ✅ `committee_meetings` table ingested (2,021 meetings)
- ✅ `committee_meeting_items` table ingested (8,504 agenda items)
- ✅ Committees list page renders
- ❌ Individual committee profile page not fully built (members, meetings, upcoming hearings)
- ❌ Upcoming meeting schedule not surfaced on committee page
- ❌ Bill hearing items not linked from committee page to bill detail

---

## Product Goal
Deliver committee-specific pages with:
- committee profile and metadata,
- active membership,
- meeting schedule,
- hearing items (bills heard),
- committee activity trends.

See shared payloads: `features/payload_examples.md`.

## Data Sources
### Existing partial signal
- Committee sponsors from bill sponsor rows (`sponsors.sponsor_entity_type='committee'`).

### New core sources
- Committee catalog: `CommitteeService:GetActiveCommittees`.
- Committee membership: `CommitteeService:GetActiveCommitteeMembers`.
- Meeting schedule: `CommitteeMeetingService:GetCommitteeMeetings` and `GetRevisedCommitteeMeetings`.
- Meeting bill items/hearing types: `CommitteeMeetingService:GetCommitteeMeetingItems`.
- Optional bill-scoped hearing fallback: `LegislationService:GetHearings`.

## Required Tables/Views
- `committees`
- `committee_memberships`
- `committee_meetings`
- `committee_meeting_committees`
- `committee_meeting_items`
- `v_committee_activity`

## Helper Functions (planned)
- `helpers/committee_service.py`
  - committee list/member retrieval + parsing
- `helpers/committee_meetings.py`
  - meeting + revised meeting + meeting item retrieval/parsing

## Concrete Implementation Steps
1. Add `committees` table and `upsert_committees(...)`.
2. Add `committee_memberships` table and upsert.
3. Add `committee_meetings` table keyed by `agenda_id`.
4. Add `committee_meeting_committees` join table for many-to-many mapping.
5. Add `committee_meeting_items` table keyed by `(agenda_id, bill_id, hearing_type)`.
6. In `ingest.py`, add:
   - `ingest_committees_and_members(conn, biennium)`
   - `ingest_committee_meetings(conn, begin_date, end_date)`
   - `ingest_revised_committee_meetings(conn, changed_since)`
   - `ingest_committee_meeting_items(conn, agenda_ids)`
7. Add reconciliation check: every `committee_id` from meetings must exist in `committees`.
8. Update committee pages in the application UI to display profile, members, upcoming/recent meetings, and bill hearing items.

## Acceptance Criteria
- Committee list is sourced from committee service, not inferred sponsor names.
- Membership roster is queryable by committee and biennium.
- Meeting updates support incremental revised polling.
- Committee page links hearing items to bill detail pages.
