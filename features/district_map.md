# District Map Feature (Legislator Coverage + Click-to-Filter)

**Status:** NOT IMPLEMENTED
- ✅ `legislators.district` field populated for all 158 legislators
- ❌ `legislative_district_boundaries` table not created
- ❌ No boundary geometry ingested
- ❌ No map component built


## Product Goal
Add Washington legislative district maps to the application so users can:
- see the district boundary on each legislator profile page, and
- browse a full statewide district map on the legislators page and click a district to filter the legislator table.

This feature should use **legislative districts** (not county/city boundaries).

## User Experience Goals

### 1) Legislator Profile Page
On each legislator detail page:
- show a map highlighting the legislator's district boundary
- display district number, chamber, and legislator name/party next to the map
- support zoom/pan and a "reset view" action
- handle missing district geometry gracefully (fallback message)

### 2) Legislators Page (Directory)
On the legislators list page:
- show a full statewide district boundary map
- clicking a district filters the legislators table to that district
- clicking the same district again clears the filter (or provide a clear button)
- hovering a district shows district number and (if available) current legislators
- table and map stay in sync with selected biennium

## Scope (MVP)

### In Scope
- District boundary polygons (Washington legislative districts)
- Read-only interactive map rendering in Next.js
- District selection -> legislator table filtering
- Legislator profile district highlight map
- Biennium-aware district metadata handling (if geometry versioning is needed later)

### Out of Scope (for MVP)
- County/city overlays
- Precinct-level boundaries
- Address geocoding / "find my district"
- Editable map tools
- Historical redistricting playback UI (can be added later)

## Data Model Requirements

Current legislator data already includes:
- `legislators.district` (district number as text)
- `legislators.agency` (`House` / `Senate`)

Missing for map support:
- district boundary geometry

### Proposed Table: `legislative_district_boundaries`
Store district polygons in the pipeline/database for app reads.

Suggested fields:
- `district_key` (PK, stable key; e.g. `wa-ld-2020:37`)
- `state` (`WA`)
- `district_number` (integer)
- `district_label` (text, e.g. `37`)
- `geometry_geojson` (GeoJSON Polygon/MultiPolygon)
- `bbox_json` (optional cached bounding box for fast map fit)
- `source_name` (dataset/source identifier)
- `source_version` (e.g. redistricting cycle/year)
- `effective_start` (optional date)
- `effective_end` (optional date)
- `ingested_at`

Indexes:
- `(district_number)`
- `(source_version, district_number)`

## Data Source Requirements

The app needs an authoritative Washington State legislative district boundary dataset (GeoJSON or shapefile).

Requirements for chosen source:
- statewide legislative district polygons
- clear district number attribute
- license/terms allowing app use
- stable update cadence / versioning (redistricting-aware)
- geometry quality sufficient for web rendering

Pipeline tasks:
1. Add a boundary import script (Python) to normalize geometry into DB.
2. Preserve source metadata/version.
3. Validate district count and district-number uniqueness for the selected version.

## API / Data Access Requirements

### Next.js Data Client / Route Handlers
Add simple read paths for district geometry and district summary.

Required capabilities:
- list all district boundaries (statewide map)
- fetch a single district boundary by district number
- optionally return lightweight district summaries for hover labels

Suggested endpoints (if using route handlers):
- `GET /api/districts?biennium=2025-26`
- `GET /api/districts/:districtNumber?biennium=2025-26`

Response shape (MVP) should include:
- `district_number`
- `geometry` (GeoJSON)
- `bbox`
- optional `legislators` summary array for current biennium

## UI Requirements (Next.js)

### Legislator Detail Page Map
- Render one district polygon highlight
- Fit viewport to district bbox on initial load
- Show fallback UI if:
  - legislator has no district
  - district boundary not found
- Keep page performance acceptable:
  - lazy-load map component (client component)
  - fetch only one district geometry for profile view

### Legislators Page Statewide Map
- Render all districts (simplified geometry if necessary)
- Click district -> set selected district filter
- Selected district style should be visually distinct
- Hover tooltip should display district number
- Table filter should use existing data (district column) and selected biennium
- Clear filter control should be obvious

## Interaction + State Rules

### Biennium Sync
- District map and legislator table should use the same selected biennium.
- If district geometry is versioned independently of biennium:
  - map layer selection should resolve to the appropriate boundary version for that biennium.

### Chamber Behavior
- A district can map to multiple legislators (typically 2 House + 1 Senate).
- Legislators page filter should show all legislators in that district for the selected biennium.
- Legislator profile map should highlight the district regardless of chamber.

## Performance Requirements

MVP performance targets:
- Legislator profile map should not noticeably delay initial SSR page content
- Statewide district map should load progressively and remain interactive

Implementation guidance:
- lazy-load client map library (`Leaflet` / `MapLibre GL` / similar)
- simplify geometry for statewide view (topology/simplified GeoJSON)
- cache district boundary responses (server + client)
- avoid embedding all geometry inline in SSR HTML

## Accessibility Requirements
- Keyboard-accessible district selection alternative (table/filter control)
- Visible focus state for any district list/filter controls
- Tooltip info also available in non-hover UI (selection summary text)
- Color contrast for selected/unselected district styling

## Acceptance Criteria (MVP)

### Legislator Profile
- A legislator with a valid district shows a district map highlight.
- A legislator without district geometry shows a graceful fallback message.
- Map does not block core page content render.

### Legislators Directory
- Statewide district boundary map renders.
- Clicking a district filters the legislators table to that district.
- Clearing selection restores full table.
- Selected district is visually highlighted.
- Table + map remain synchronized across biennium changes.

## Implementation Plan (Suggested)

1. Add `legislative_district_boundaries` table in `db.py`.
2. Add Python import helper for district geometry dataset.
3. Ingest/load statewide boundaries into local SQLite.
4. Add Next.js data-client methods + route handlers for district geometry.
5. Build reusable `DistrictMap` client component.
6. Add district highlight map to legislator detail page.
7. Add statewide clickable district map to legislators page.
8. Add geometry simplification/caching pass if initial render is too heavy.

## Risks / Notes

- District boundaries are not counties/cities; users may expect those overlays.
- Redistricting can change district shapes over time; source versioning should be preserved.
- Some legislator records may have missing `district` values and need fallback handling.
- Geometry payload size can become a frontend bottleneck if not simplified/cached.

## Open Questions (For Later)

- Which boundary source will be used (official state source vs public GIS distribution)?
- Do we want county/city overlays in a later phase?
- Do we want a "Find my district" search (address geocoding) later?
