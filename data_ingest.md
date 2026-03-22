# Data Ingest / Pipeline Backlog

Tracks pipeline-side features and data-quality improvements that should move out of the Next.js app/data-client layer and into ingestion/post-ingest jobs.

## Status Legend
- `[done]` implemented
- `[next]` high-priority next step
- `[planned]` important but not started
- `[later]` useful future enhancement

## Pipeline Updates

1. `[done]` Batch text/diff generation for changed bill families
- Added batch processing support to `api/text_pipeline.py`
- Supports processing all changed bill families in the DB based on source `ingested_at` timestamps vs text-asset timestamps
- New CLI modes:
  - `--changed-only`
  - `--all-bills`
  - optional `--biennium`
  - optional `--limit`
- Example:
  - `python3 -m api.text_pipeline --changed-only`
  - `python3 -m api.text_pipeline --changed-only --biennium 2025-26`

2. `[next]` Automatic post-ingest text/diff generation
- Wire `api/text_pipeline` into the main ingestion flow (`ingest.py`) as an optional post-ingest stage first
- Target behavior: process only bill families changed in that ingest run
- Add flags like:
  - `--with-text-diffs`
  - `--text-diffs-changed-only`

3. `[next]` Status event dedupe / canonical event identity
- Current `parse_status_events()` hashes `status` into `event_key`, which can create duplicate historical rows when WA returns the same `HistoryLine` with a different snapshot `Status`
- Update event identity to key on actual event fields (e.g. `biennium + bill_id + action_date + history_line`)
- Add one-time DB cleanup migration/backfill for existing duplicates

4. `[planned]` Stronger persisted chamber inference for status history
- Current pipeline persists a simple `status_chamber` inference (`House` / `Senate`)
- UI adds stronger sequence-aware inference (origin chamber, crossover, passage context)
- Move the stronger contextual logic into pipeline enrichment and persist it for consistent reuse

5. `[planned]` Persisted bill workflow milestones (timeline)
- Current bill timeline is derived in app code (`next-app/lib/bill-timeline.ts`)
- Add a pipeline-generated table/view (e.g. `bill_workflow_milestones`) for canonical stages:
  - Introduced
  - In Committee
  - On Floor Calendar
  - Passed Chamber (both chambers)
  - Passed Legislature
  - On Governor's Desk
  - Governor Acted
  - Session Law

6. `[planned]` Persisted legislative stage for bills list
- Bills page `Stage` column is currently client-side derived from latest status/history snapshot
- Add a pipeline/view field for `legislative_stage` so list/detail stay aligned

7. `[planned]` Roll-call motion -> amendment link table
- Current amendment vote-motion linking is heuristic in app/data-client layer
- Add a pipeline-generated mapping table (e.g. `roll_call_amendment_links`) so:
  - bill voting tabs
  - legislator vote activity
  can link to amendments deterministically

8. `[planned]` Amendment metadata enrichment from amendment text headers
- `amendments` table can be sparse for some bills; UI currently parses amendment header text as fallback
- Move header parsing into pipeline and persist enriched fields (normalized status/date/sponsor/number/description fallbacks)

9. `[planned]` Persisted AI summaries (when enabled)
- UI currently uses placeholders
- Add pipeline generation + storage for:
  - bill summaries
  - legislator summaries
  - committee summaries

10. `[later]` True applied amendment redlines (instruction parser/applicator)
- Current targeted amendment diffs are heuristic (text-based)
- Future enhancement: parse amendment instructions and apply edits to bill text for authoritative redlines

11. `[later]` Document descriptions (schema + ingest support)
- `documents` table currently has no description field
- Add schema column + ingest parsing if the source provides it (or derive/persist normalized document summaries)

## Notes
- `status_chamber` persistence is already implemented in the pipeline (`db.py` + `ingest.py`)
- Bill text/diff generation code already exists in Python (`api/text_pipeline.py`), but automatic post-ingest execution is not yet wired into `ingest.py`
