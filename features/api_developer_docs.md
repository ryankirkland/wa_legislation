# API Developer Documentation Feature

**Status:** NOT IMPLEMENTED
**Priority:** High — blocking for agency/API consumer persona
**Depends on:** FastAPI app running at `api/main.py`

---

## Product Goal

Make Local Lens usable as a data platform for agencies, researchers, journalists, and civic tech developers — not just as a consumer UI. The underlying data (bills, votes, sponsors, amendments, committee meetings, governor outcomes, text diffs) is valuable, but there is currently zero developer-facing documentation.

---

## Current State

- The FastAPI server at `api/main.py` exposes endpoints but with no documentation UI
- FastAPI auto-generates an OpenAPI schema at `/docs` (Swagger UI) when configured — this is not currently enabled or deployed
- No API versioning scheme exists
- No bulk export, no `?since=` filter for incremental polling, no rate limiting communication
- Agencies that want this data have no starting point

---

## Implementation Plan

### 1. Enable FastAPI Auto-Docs (1 hour)

FastAPI generates Swagger UI at `/docs` and ReDoc at `/redoc` automatically when the app is configured with a title and description.

In `api/main.py`:
```python
app = FastAPI(
    title="Local Lens — WA Legislature API",
    description="Legislative data for Washington State: bills, votes, sponsors, committees, and governor outcomes.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)
```

Add Pydantic response models to all existing routes so the schema is accurate and typed in the generated docs.

### 2. Add API Versioning

Prefix all routes with `/v1/`:
- `GET /v1/bills/{biennium}/{bill_number}` (currently `/api/bills/...` via Next.js)
- `GET /v1/legislators?biennium=2025-26`
- `GET /v1/committees?biennium=2025-26`
- `GET /v1/votes/{biennium}/{bill_number}`
- `GET /v1/governor-actions?biennium=2025-26`

FastAPI router prefix: `router = APIRouter(prefix="/v1")`

### 3. Add `?since=` Incremental Polling Parameter

Agencies need to poll for changes without re-downloading the full dataset.

Add `since` query param to all feed-style endpoints:
- `GET /v1/bills?biennium=2025-26&since=2026-01-01` — returns bills where `last_seen_at >= since`
- `GET /v1/governor-actions?biennium=2025-26&since=2026-03-01`
- `GET /v1/status-events?biennium=2025-26&since=2026-01-01`

This is sourced from the existing `last_seen_at` / `ingested_at` columns already in all tables.

### 4. Bulk Export Endpoints

Add CSV and JSON bulk download for power users and agencies:
- `GET /v1/export/bills?biennium=2025-26&format=csv`
- `GET /v1/export/votes?biennium=2025-26&format=json`
- `GET /v1/export/legislators?biennium=2025-26&format=csv`

Use Python's `csv` module for CSV serialization. Add `Content-Disposition: attachment` header.

### 5. Developer Documentation Page — `/developers`

A static Next.js page (or MDX) that serves as the human-readable API guide. Content:

**Sections:**
- Quick Start (copy-paste curl examples)
- Authentication (currently public — document this clearly)
- Rate Limits (document current behavior; suggest future key-based tiers)
- API Reference (link to `/docs` Swagger UI)
- Data Dictionary — what each field means, possible values for enums
- Biennium System — how to understand the 2025-26 structure
- Incremental Polling — how to use `?since=` to stay up to date
- Bulk Export — how to download a full dataset
- Changelog / Versioning Policy

**Data Dictionary Key Terms:**

| Field | Description |
|---|---|
| `biennium` | Two-year legislative session identifier, e.g. `2025-26` |
| `bill_id` | Full bill identifier including variant prefix, e.g. `2SHB 1491` |
| `bill_number` | Numeric bill number only, e.g. `1491` |
| `outcome_type` | One of: `governor_signed`, `governor_vetoed`, `governor_partial_veto`, `rejected_heuristic` |
| `agency` | `House` or `Senate` |
| `sponsor_entity_type` | `legislator` or `committee` |
| `vote` | One of: `Yea`, `Nay`, `Absent`, `Excused` |

### 6. OpenAPI JSON Export Endpoint

Expose the OpenAPI schema at a stable URL for machine consumption:
- `GET /openapi.json` — returns the full OpenAPI 3.0 spec

This allows agencies to auto-generate typed clients in any language.

### 7. CORS Configuration

Ensure the FastAPI app has appropriate CORS headers to allow external clients to call the API from browsers. Currently unknown if configured.

```python
from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"])
```

---

## Endpoint Inventory (Current — to be documented)

From Next.js route handlers (proxied or direct):

| Method | Path | Description |
|---|---|---|
| GET | `/api/bills/{biennium}/{billNumber}` | Single bill detail |
| GET | `/api/bills` | Bills list with filters |
| GET | `/api/legislators` | Legislators list |
| GET | `/api/legislators/{legislatorId}` | Single legislator profile |
| GET | `/api/committees` | Committees list |
| GET | `/api/committees/{committeeId}` | Single committee detail |
| GET | `/api/search` | Cross-entity search |
| GET | `/api/governor-actions` | Governor outcomes feed |
| GET | `/api/introduced` | Introduced bills feed |
| GET | `/api/home/summary` | Home page summary counts |
| GET | `/api/topics` | (planned) Topic/category list |

---

## Acceptance Criteria

- [ ] Swagger UI is accessible at `/docs` with all routes listed and typed
- [ ] All routes have Pydantic response models (typed schemas in Swagger)
- [ ] `/v1/` prefix is applied consistently with a versioning policy documented
- [ ] `?since=ISO_DATE` works on bills, governor actions, and status events
- [ ] `?format=csv` works on bills, votes, and legislators
- [ ] `/developers` page exists with quick-start examples and data dictionary
- [ ] CORS is configured for public GET access
- [ ] `/openapi.json` returns a valid OpenAPI 3.0 schema

---

## Notes / Risks

- The FastAPI server is currently run separately from the Next.js app. For production, consider whether API endpoints should be unified under the Next.js domain (via rewrites) or deployed as a separate service.
- If/when authentication is added for write operations, the public-read / authenticated-write split needs to be clearly documented.
- Rate limiting should be implemented before promoting the API publicly to avoid abuse of the WA Legislature source API.
