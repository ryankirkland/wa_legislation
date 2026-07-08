# WA Leg Tracker — Runbook

Local development, ingestion, and smoke-test guide.

---

## Prerequisites

| Tool | Required version | Check |
|---|---|---|
| Node.js | 22.x | `node --version` |
| Python | 3.11 (via `.venv`) | `.venv/bin/python --version` |
| SQLite DB | `wa_leg.sqlite` in project root | `ls wa_leg.sqlite` |

The Python virtual environment (`.venv/`) and the SQLite database (`wa_leg.sqlite`) are already present in the repo. No extra setup is needed for local development.

---

## 1. Start the Next.js Frontend

```bash
npm --prefix next-app run dev
```

Open **http://localhost:3000**

The app reads from `wa_leg.sqlite` by default (resolved as `../wa_leg.sqlite` relative to `next-app/`). No environment variables are required.

**Optional overrides:**

| Env var | Default | Purpose |
|---|---|---|
| `WA_LEG_DB_PATH` | `../wa_leg.sqlite` | Point the app at a different SQLite file (e.g. `wa_leg_sample.sqlite`) |
| `NEXT_APP_DATA_BACKEND` | _(unset — uses SQLite)_ | Set to `supabase` to switch to the Supabase data client |

Example using the sample DB:
```bash
WA_LEG_DB_PATH=../wa_leg_sample.sqlite npm --prefix next-app run dev
```

---

## 2. Start the FastAPI Server (optional)

The FastAPI server powers the developer REST API. It is **not** required for the UI — only needed if you're testing the API layer directly.

```bash
.venv/bin/python -m uvicorn api.main:app --port 8000 --loop asyncio --http h11
```

- API root: **http://localhost:8000**
- Interactive docs (Swagger UI): **http://localhost:8000/docs**

> **Note:** The FastAPI server currently allows CORS from `localhost:5173`. If you need to call it from the Next.js dev server on port 3000, update `allow_origins` in `api/main.py`.

---

## 3. Re-run Ingestion

Pulls fresh data from the WA Legislature SOAP web services and upserts into `wa_leg.sqlite`.

```bash
python ingest.py
```

### CLI flags

| Flag | Default | Purpose |
|---|---|---|
| `--db` | `wa_leg.sqlite` | Path to the target SQLite database |
| `--since` | `2025-01-01` | Ingest bills introduced on or after this date |
| `--status-begin` | `2025-01-01` | Start of the status event date range |
| `--status-end` | `2026-12-31` | End of the status event date range |
| `--start-from` | _(none)_ | Resume from a specific bill number (skips all earlier bills) |

### Common invocations

Full ingest (current biennium):
```bash
python ingest.py
```

Resume an interrupted run from bill 1500:
```bash
python ingest.py --start-from 1500
```

Backfill a historical biennium (e.g. 2023-24):
```bash
python ingest.py --since 2023-01-01 --status-begin 2023-01-01 --status-end 2024-12-31
```

### Raw payload capture (bronze layer)

Every WA web-service response is automatically recorded to `wa_leg_raw.sqlite`
(zlib-compressed, deduplicated by request + content hash) via
`helpers/raw_store.py` before parsing. If the main table schema ever needs
restructuring, history can be replayed from this store instead of re-fetching
the API. Override the location with `WA_LEG_RAW_DB=/path/to/raw.sqlite`.
Bill-text HTML from the text pipeline is deliberately excluded (stable,
re-fetchable by URL, extraction already persisted).

Notes on historical backfills:
- Takes hours (polite pacing against the WA web services). Safe to run
  while the dev server is up — the DB is in WAL mode, so readers don't
  block the writer. Use `--start-from <bill#>` to resume after interruption.
- Bills, sponsors, votes, status history, documents, and governor outcomes
  are fully historical. **Committee rosters/membership are current-only**
  (the WA `GetActiveCommittees` endpoints have no historical variant), so
  committee pages for past biennia will be sparse.
- The FTS search index is rebuilt automatically at the end of the run.
- All biennium dropdowns populate from the DB; the newest biennium remains
  the default everywhere.

Ingest into a scratch database:
```bash
python ingest.py --db wa_leg_scratch.sqlite
```

---

## 4. Smoke-Test Checklist

Once the Next.js app is running on port 3000, walk through these pages to verify everything is working:

### Home page — `http://localhost:3000`
- [ ] Session stats banner shows bills signed / vetoed / introduced counts
- [ ] Governor Actions feed shows recent entries
- [ ] Recently Introduced feed shows recent bills

### Bills list — `http://localhost:3000/bills`
- [ ] Bill cards render with topic tags
- [ ] Topic pill filters (multi-select) narrow the list
- [ ] Committee dropdown filter works
- [ ] "Active only" toggle works
- [ ] Clicking a bill card navigates to the detail page

### Bill detail — `http://localhost:3000/bills/2025-26/[number]`
- [ ] Timeline / status history renders
- [ ] Sponsors listed
- [ ] Roll-call vote breakdown renders
- [ ] Bill version diff viewer loads (if versions exist)
- [ ] Legislative term tooltips appear on bill ID badges (HB, SHB, ESSB, etc.)

### Legislators — `http://localhost:3000/legislators`
- [ ] Legislator list loads
- [ ] Click a legislator → profile shows sponsored bills, committee memberships, vote counts

### Committees — `http://localhost:3000/committees`
- [ ] Committee list loads
- [ ] Click a committee → basic profile renders

### Appointments — `http://localhost:3000/appointments`
- [ ] SGA table renders with confirmation status, vote, committee, date
- [ ] Search field narrows results

### Search — `http://localhost:3000/search`
- [ ] Entering a keyword (e.g. "climate") returns matching bills

---

## 5. Key File Map

| Path | What it is |
|---|---|
| `ingest.py` | Main ingestion orchestrator — pulls from WA SOAP endpoints |
| `db.py` | SQLite schema definitions and upsert helpers |
| `api/` | FastAPI server (developer REST API) |
| `next-app/` | Next.js frontend (App Router) |
| `next-app/lib/data-client/sqlite.ts` | SQLite data client used by Next.js route handlers |
| `next-app/lib/config.ts` | `WA_LEG_DB_PATH` and backend toggle config |
| `wa_leg.sqlite` | Primary database (updated by ingestion) |
| `wa_leg_sample.sqlite` | Sample database for development / testing |
| `features/FEATURES.md` | Master feature index — what's built, what's planned |
| `.claude/launch.json` | IDE launch configurations for both servers |
