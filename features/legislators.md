# Legislator Pages Feature

**Status:** CORE IMPLEMENTED — Analytics TODO
- ✅ `legislators` table ingested (158 rows for 2025-26)
- ✅ `committee_memberships` table ingested (462 rows)
- ✅ Legislators list page: name, party, district, sponsored count, votes count, committees count
- ✅ Individual legislator profile page with sponsored bills and committee memberships
- ❌ Voting analytics by topic not implemented (see `legislator_voting_analytics.md`)
- ❌ District map not implemented (see `district_map.md`)
- ❌ No party filter or chamber filter on legislators list

---

## Product Goal
Create robust legislator profiles with:
- sponsorship behavior,
- voting behavior,
- bill-type and topic tendencies,
- committee roles.

See shared payloads: `features/payload_examples.md`.

## Data Sources
### Existing
- Bill sponsors per bill: `LegislationService:GetSponsors`.
- Roll-call votes: `LegislationService:GetRollCalls`.

### New
- Legislator roster + metadata: `SponsorService:GetSponsors` (and optionally chamber-specific roster endpoints).
- Committee memberships: `CommitteeService:GetActiveCommitteeMembers`.

## Required Tables/Views
- `legislators` (planned)
- `committee_memberships` (planned)
- `v_legislator_stats` (planned)
- `v_legislator_vote_stats` (planned)

## Helper Functions (planned)
- `helpers/sponsor_service.py`
  - `get_sponsor_roster_root(biennium)`
  - `parse_members(root)`
- `helpers/committee_service.py`
  - `get_active_committee_members_root(agency, committee_name)`
  - `parse_committee_members(root, committee_id)`

## Concrete Implementation Steps
1. Add `legislators` table in `db.py` with fields from SponsorService payload:
   - `legislator_id`, `agency`, `party`, `district`, `phone`, `email`, `first_name`, `last_name`, `long_name`, `biennium`.
2. Add `upsert_legislators(conn, rows)`.
3. Build SponsorService helper and ingest stage in `ingest.py`:
   - `ingest_legislator_roster(conn, biennium)`.
4. Add `committee_memberships` table and upsert API.
5. Populate memberships from CommitteeService results keyed by committee + legislator.
6. Add read views for profile metrics (sponsorship counts, vote split, active bills).
7. Update the legislator page in the application UI:
   - select from `legislators` table,
   - show party/district/agency,
   - join sponsorship + vote + committee membership data.

## Acceptance Criteria
- Every sponsor classified as `legislator` maps to a row in `legislators`.
- Legislator page includes party/district/chamber.
- Vote metrics are computed from `votes` + `roll_calls` and scoped by biennium.
- Committee assignments appear per legislator when available.
