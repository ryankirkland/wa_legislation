# Next.js Migration Plan (Application Layer)

Date: 2026-02-22

## Status Snapshot (Current Progress)

Implemented in `next-app/` (local SQLite mode):
- App Router shell, shared styling, nav, metadata shell, `robots.txt`, `sitemap.xml`
- Public read pages: Home, Bills, Bill Detail (core detail), Governor Feed, Introduced Feed, Legislators list/detail, Committees list/detail
- Simple API route parity in Next.js for: `health`, `meta`, `home/summary`, `bills`, `bills/filters`, `bills/:biennium/:billNumber`, `legislators`, `legislators/:id`, `committees`, `committees/:id`, `search`
- Auth and follows in Next.js (current token model preserved): `signup`, `login`, `logout`, `me`, `follows`
- User-facing auth/follows UI: login/signup pages, header auth state, follow buttons on bill/legislator/committee detail pages, `/following` page
- Data access abstraction with SQLite adapter (active) and Supabase adapter seam (stub for later implementation)

Still pending for full migration:
- Supabase adapter implementation (`supabase-js`) and production env wiring
- Pipeline-generated bill text/diff artifact tables + Next.js read path
- Deployment integration (Vercel + Supabase + Python pipeline target)
- Final cutover hardening and documentation cleanup (legacy `web/` removed)

## Goal

Migrate the application UI from `React + Vite` (`web/`) to `Next.js` while keeping the data pipeline in `Python + SQL` (`ingest.py`, `db.py`, SQLite/Postgres-compatible schema evolution later).

This plan assumes:
- Python remains the source of truth for ingestion/normalization.
- The user-facing app becomes Next.js.
- Existing FastAPI endpoints can be used during migration to reduce risk.

## Target Architecture (Confirmed Direction)

### Keep (Python)
- `ingest.py`, `db.py`, helper scripts, ETL/parsing logic
- Text extraction / diff generation (Python is strong here)
- DB maintenance/migrations related to ingestion schema

### Migrate to Next.js
- All UI pages currently in `web/src/pages/*`
- Layout/navigation/auth screens
- Client state and data fetching patterns
- Frontend routing

### Transitional Backend Strategy (Updated per decision)
- Stand up a new `next-app/` directory (legacy `web/` app has now been removed after migration progress).
- Rewrite **simple app APIs** into Next.js Route Handlers (or direct DB access in server components where appropriate).
- Keep **non-simple / Python-native** operations in Python (FastAPI and/or pipeline helpers), especially anything involving:
  - heavy text extraction/parsing/diff generation
  - ingestion workflows / SOAP/XML normalization
  - long-running or batch processing better suited to pipeline execution
- Prefer moving expensive repeatable work into the Python data pipeline when possible rather than doing it on request in Next.js.

## Migration Principles

1. Preserve behavior before improving architecture.
2. Ship incrementally with page-by-page parity.
3. Avoid big-bang cutover until core paths are verified.
4. Keep heavy processing off the request path (already improved; preserve that in Next.js).
5. Maintain a rollback path until production cutover is stable.

## High-Level Phases

## Phase 0: Decisions and Constraints (1-2 days)

Confirmed / provisional decisions:
- Next.js App Router (recommended and assumed)
- Stand up in a new `next-app/` directory
- Legacy `web/` app was preserved during migration but is now removed
- Keep current token-based auth for now
- All pages are priority (app is still small)
- SEO/public indexing is required
- Likely prototype deployment: `Vercel + Supabase` (not final)
- Local/runtime DB for now: SQLite

Still requires final confirmation:
- Final production database for deployed app if using Vercel (see SQLite/Vercel note below)
- Whether Python API is deployed as a separate service for non-simple endpoints in prototype

Deliverables:
- Final architecture decisions
- Env var contract
- Migration acceptance criteria

## Phase 1: Bootstrap Next.js App (1-2 days)

Create a new `next-app/` with:
- Next.js App Router
- TypeScript
- ESLint/formatting
- Shared styling baseline (reuse current CSS initially for speed)
- API client layer for FastAPI integration
- Error boundary and loading states

Suggested structure:

```txt
next-app/
  app/
    layout.tsx
    page.tsx
    bills/
      page.tsx
      [biennium]/
        [billNumber]/
          page.tsx
    legislators/
      page.tsx
      [legislatorId]/
        page.tsx
    committees/
      page.tsx
      [committeeId]/
        page.tsx
    feeds/
      governor/page.tsx
      introduced/page.tsx
    login/page.tsx
    signup/page.tsx
  components/
  lib/
    api.ts
    auth.ts
    meta.ts
  styles/
```

Deliverables:
- Running Next.js shell
- Base layout/nav
- Local env config wired to FastAPI

## Phase 2: Shared Infrastructure Port (2-4 days)

Port reusable pieces before pages:
- `SponsorLinks` component
- biennia/meta loading (prefer server-side fetch + cache)
- auth context/session handling (temporary compatibility with existing token auth)
- chart wrapper/components (or keep `react-chartjs-2`)

Recommended improvements during port:
- Use server components for SEO-important/read-heavy pages
- Use client components only where interactivity is needed (filters/charts/forms/auth UI)
- Centralize API calls and response typing
- Add a DB access abstraction so simple endpoints can live in Next.js while non-simple operations remain in Python

Deliverables:
- Shared UI components
- Typed API client
- Auth/session plumbing

## Phase 3: Page-by-Page Parity Migration (1-2 weeks)

All pages are priority, but implementation order should still minimize risk.

Recommended build order (technical dependency order, not product priority):
1. `Layout` + nav + global styles + metadata shell
2. `Home`
3. `Bills` list + filters
4. `Bill Detail` (without heavy text assets first, then add deferred text assets)
5. `Governor Feed` / `Introduced Feed`
6. `Legislators` list + detail
7. `Committees` list + detail
8. `Login` / `Signup`

Parity checklist per page:
- Route works
- Data loads correctly
- Empty/error/loading states
- Links and navigation parity
- Basic performance check (no duplicate request storms)

Deliverables:
- All pages available in Next.js
- Legacy Vite app no longer required for local fallback

## Phase 4: Data Fetching and Caching Optimization (3-5 days)

After parity, optimize using Next.js capabilities:
- Server-side fetching for list/feed pages
- Cache headers / revalidation (`revalidate` / tag-based invalidation if needed)
- Move repeated `/meta` fetches to server layout or cached utility
- Preload common data on navigation
- Split large client payloads (especially bill detail text assets)

Recommended patterns:
- Server Components for read-heavy + SEO-sensitive pages
- Client Components for filters/charts/forms
- Route Handlers for simple API compatibility endpoints and proxying/caching
- Python endpoints/helpers for complex extraction/diff/batch work

Deliverables:
- Reduced client-side waterfalls
- Better first paint on list/feed pages
- Clear caching policy per route

## Phase 5: Auth Migration Hardening (2-4 days)

Decide whether to:
- Keep existing FastAPI token auth (lowest migration risk), or
- Move auth to cookie-based Next.js/Auth.js (better web ergonomics/SSR)

Recommended incremental path:
- Phase 5A: Keep existing FastAPI bearer tokens, integrate in Next.js client/server fetch wrappers.
- Phase 5B: Optional migration to HTTP-only cookies/session service later.

Deliverables:
- Stable auth flows in Next.js
- Session expiration/refresh behavior defined

## Phase 6: Deployment and Cutover (2-5 days)

Deployment options:
- Next.js app + FastAPI + SQLite on one host (simple, limited concurrency; not Vercel-native)
- Next.js app + FastAPI + Postgres (recommended for growth)
- Vercel (Next.js) + separate Python service + managed DB (likely best prototype path if using Vercel)

### Important Note: SQLite on Vercel

SQLite is a good local/prototype development DB, but it is generally a poor fit for Vercel-hosted Next.js production workloads because:
- Vercel functions are stateless/ephemeral
- local filesystem writes are not durable across invocations
- concurrency and file locking are problematic

If Vercel is chosen for deployment, the practical prototype path is:
- keep SQLite for local development and pipeline experiments
- use Supabase (Postgres) for deployed app data
- have the Python pipeline write directly to Supabase (preferred), or sync from SQLite to Postgres if needed

Cutover strategy:
1. Deploy Next.js in parallel.
2. Run smoke tests against production-like data.
3. Switch traffic to Next.js app.
4. Retire old frontend once stable (completed locally).
5. Keep rollback path via deployment artifact/version pinning rather than local `web/` source.

Rollback plan:
- Keep a known-good previous deployment artifact/release available.
- Preserve API compatibility during cutover.
- Use feature flags / route-level switch if possible.

Deliverables:
- Production deployment
- Rollback procedure documented

## Phase 7: Cleanup and Consolidation (2-4 days)

After stable cutover:
- Remove `web/` Vite app (or archive) (completed locally)
- Consolidate duplicate API response types
- Add monitoring/logging for slow endpoints
- Decide which FastAPI endpoints stay vs move to Next.js route handlers
- Update docs (`README`, local dev instructions)

Deliverables:
- Simplified repo structure
- Updated documentation
- Clear ownership boundaries (Python vs Next.js)

## Work Breakdown by Layer

## Frontend/UI (Next.js)
- Port layout and navigation
- Port pages and components
- Port chart setup
- Replace Vite routing with App Router
- Implement loading/error boundaries
- Preserve deferred bill text loading UX

## Backend/API (FastAPI during migration)
- Maintain endpoint compatibility only where needed during transition
- Move simple app endpoints to Next.js Route Handlers/direct server DB reads (against Supabase/Postgres in deployed environments)
- Keep heavy text processing in Python pipeline jobs/helpers
- Prefer precomputed artifacts/tables over on-demand Python text-assets endpoints

## Data/Pipeline (Python/SQL)
- No major rewrite required
- Continue ingestion independently
- Consider future DB upgrade path (SQLite -> Postgres) if app traffic grows

## Testing Plan

## During Migration
- API contract checks (existing endpoints)
- Page smoke tests (manual + scripted)
- Basic performance profiling for:
  - `/api/home/summary`
  - `/api/bills`
  - `/api/bills/{id}` (default and text-assets mode)

## Pre-Cutover
- Route parity validation checklist
- Auth flow tests (signup/login/logout/me)
- Broken-link scan
- Browser/device sanity check (desktop/mobile)

## Post-Cutover
- Endpoint latency monitoring
- Error-rate monitoring
- User-path verification (home -> bill -> detail -> feeds)

## Risks and Mitigations

1. **Reintroducing request-path lag**
- Mitigation: Preserve deferred text/diff loading; do not SSR heavy text assets by default.

2. **Auth regressions during SSR/server fetches**
- Mitigation: Start with client-side auth compatibility, then migrate auth model later.

3. **SQLite concurrency limitations under Next.js server load**
- Mitigation: Keep writes in ingestion windows, evaluate Postgres for production growth.

4. **Dual-stack complexity (Next.js + FastAPI)**
- Mitigation: Accept temporarily; define a "simple vs non-simple" ownership matrix and deprecate intentionally.

5. **Big-bang migration risk**
- Mitigation: Parallel-run Next.js and migrate page-by-page.

## Suggested Timeline (Pragmatic)

- Week 1:
  - Phase 0-2
  - Home + Bills pages migrated

- Week 2:
  - Bill Detail + feeds + auth
  - Legislators/Committees list/detail

- Week 3:
  - Optimization pass
  - Deployment hardening
  - Cutover + rollback window

## Success Criteria

- Next.js app reaches feature parity with current `web/` app
- No major regression in bill/bill-detail responsiveness
- FastAPI/Python ingestion continues unchanged
- Clear deployment path documented and repeatable
- `web/` Vite app can be retired safely

## API Portability Matrix (Next.js vs Python)

This section identifies what can be ported simply to Next.js and what should stay in Python (or move to pipeline) based on current code.

### Simple to Port to Next.js (Route Handlers or direct DB reads)

- `GET /api/health`
- `GET /api/meta`
- `GET /api/bills`
- `GET /api/bills/filters`
- `GET /api/bills/{biennium}/{bill_number}` (core detail fields only, excluding text assets)
- `GET /api/legislators`
- `GET /api/legislators/{legislator_id}` (query logic is SQL-based and portable)
- `GET /api/committees`
- `GET /api/committees/{committee_id}` (query logic is SQL-based and portable)
- `GET /api/search`
- auth endpoints (if keeping same token model, can be ported with Node crypto-compatible implementations)
- follow endpoints

### Not Simple / Keep in Python (at least initially)

- Bill text extraction and parsing from remote HTML/PDF sources
  - `api/text_pipeline.py` (`requests`, `BeautifulSoup`, diff generation)
- Amendment diff generation (pipeline job, not request-time)
- Ingestion / SOAP/XML parsing from WA Legislature services
  - `ingest.py`, helper SOAP/XML parsing modules
- Data normalization/upsert pipeline logic in `db.py` + ingestion orchestration

### Prefer to Move into Pipeline (rather than Next.js request path) [Confirmed]

- Precomputing bill text extractions
- Precomputing amendment diffs
- Any expensive derived artifacts that do not need real-time generation
- Publishing derived results into app-readable tables in Supabase/Postgres

## SEO Strategy and Why Next.js Helps

SEO is a requirement, so the migration should intentionally use Next.js features for crawlability and metadata.

### Why Next.js is a Good Fit for SEO

1. **Server-rendered HTML**
- Search engines receive HTML with content already rendered (titles, bill summaries, statuses, links), rather than waiting for client-side JS to fetch and render everything.

2. **Route-level metadata**
- Next.js App Router supports per-page metadata (`title`, `description`, canonical URLs, Open Graph/Twitter tags) in a structured way.
- This is especially useful for bill detail pages (`/bills/{biennium}/{billNumber}`) and feed pages.

3. **Static generation / revalidation**
- Pages can be statically generated or incrementally revalidated, which improves speed and crawl efficiency for semi-static legislative data.
- Great fit for lists/feeds and many bill detail pages that update periodically.

4. **Sitemaps and robots support**
- Next.js makes it straightforward to generate `sitemap.xml` and `robots.txt` using file-based conventions.
- This improves discoverability and crawl control.

5. **Better control of canonical URL strategy**
- Prevents duplicate-content issues across filtered pages and feed variants.

### SEO Decisions to Make (and Recommended Defaults)

1. **Rendering strategy**
- Recommendation:
  - `Home`, feed pages, bills list, bill detail pages: SSR/ISR
  - authenticated user-specific pages: dynamic/no-index as appropriate

2. **Canonical URLs**
- Recommendation:
  - Canonicalize bill pages to a single stable route like `/bills/{biennium}/{billNumber}`
  - Avoid indexing ephemeral filtered URLs unless intentionally designed

3. **Metadata**
- Recommendation:
  - Generate per-bill `title` and `description` from bill short/long description
  - Include governor stage and biennium in metadata where helpful

4. **Indexing policy for auth pages**
- Recommendation:
  - `noindex` login/signup/account pages

5. **Sitemap scope**
- Recommendation:
  - Include bill detail pages, public list pages, legislator/committee pages, feeds (if public)

6. **Structured data (optional, later)**
- Recommendation:
  - Add JSON-LD for legislative items only after base SEO is stable

## Clarifying Questions (Answered + Remaining)

### Answered

1. API migration strategy:
- Rewrite simple app APIs into Next.js; keep non-simple work in Python or move to pipeline helpers.

2. Deployment target:
- Likely `Vercel` initially, possibly with `Supabase` for prototype (not final).

3. Auth strategy:
- Keep current auth model for now.

4. DB choice:
- Stay on SQLite for now.

5. Existing frontend:
- Preserve current app and stand up Next.js in a new directory.

6. SEO:
- Yes, SEO/public indexing is required.

7. Page priority:
- All pages are priority (app is still small).

### Remaining (Need Final Decision)

- None blocking for migration planning.
- Implementation-level choices still to make later:
- Supabase access method in Next.js (`postgres`/`pg`, Supabase client, Prisma/Drizzle)
- Supabase access method in Next.js (`postgres`/`pg`, Supabase client, Prisma/Drizzle)
  - Python pipeline write strategy (direct Postgres writes vs export/sync step)

## Decision Log (to fill in)

- API migration strategy: Port simple app APIs to Next.js Route Handlers / server DB access; keep complex processing in Python.
- Non-simple processing delivery: Pipeline-generated artifacts/tables (preferred), not on-demand request-time processing.
- Auth strategy: Keep current auth model for now.
- Deployment target: Likely Vercel + Supabase for prototype (not final).
- Next.js data access client (deployed): Supabase client.
- Database runtime for production app: Supabase/Postgres for deployed app; SQLite retained for local/dev and pipeline experimentation.
- Cutover style: Parallel migration; preserve current `web/`; new app in `next-app/`.
- SEO requirement: Yes.
- Page priority order: All pages are priority; implement in dependency-minimizing order.

## Local Development Data Strategy (Confirmed)

Until Supabase is set up, the Next.js app should support local reads from the existing `wa_leg.sqlite`.

Recommended implementation seam:
- `next-app/lib/data-client/` exposes a common interface for app reads.
- `sqlite` adapter used in local development (current phase).
- `supabase` adapter used in deployed prototype once configured.
- Route handlers/pages call the interface, not the storage-specific adapter directly.

Benefits:
- Keeps migration moving now without waiting on Supabase setup.
- Minimizes rewrite when switching local/deployed data backends.
