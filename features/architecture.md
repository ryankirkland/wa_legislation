# System Architecture

Current-state architecture (2026-07). Medallion layout: bronze (raw API
responses) → silver (normalized tables) → gold (derived views, FTS index,
AI summaries).

```mermaid
flowchart TB
    subgraph external [External services]
        WSL[WA legislature SOAP APIs]
        CENSUS[US Census geocoder]
        LLM[LLM APIs - OpenAI / Anthropic]
    end

    subgraph pipelines [Python pipelines]
        INGEST["ingest.py + helpers/<br/>raw_get captures, then parses/upserts<br/>post-run: DQ checks, FTS rebuild, notifications"]
        TEXTP["api/text_pipeline.py<br/>fetch + extract bill text, diffs"]
        AISUM["api/ai_summaries.py<br/>provider auto-detect, swappable models"]
    end

    subgraph storage [SQLite]
        BRONZE[("wa_leg_raw.sqlite<br/>raw_payloads — replayable")]
        SILVER[("wa_leg.sqlite<br/>26 tables + 4 views<br/>+ bill_text_fts + ai_summaries")]
    end

    subgraph app [Next.js app]
        PAGES[Pages: bills, legislators, committees, search, feeds]
        ROUTES[API routes: bills, search, auth, follows, notifications]
        ASK[Ask AI chat - streaming, page context + FTS retrieval]
        DISTRICT[District lookup - find your legislators]
    end

    FASTAPI[FastAPI server - legacy parallel auth, candidate for removal]
    BROWSER[Browser]

    WSL -->|XML every run| INGEST
    INGEST -->|raw bytes| BRONZE
    INGEST -->|parsed rows| SILVER
    TEXTP --> SILVER
    LLM --> AISUM --> SILVER
    SILVER -->|read-only data client| app
    app -->|account writes| SILVER
    ASK --> LLM
    DISTRICT --> CENSUS
    app --> BROWSER
```

Notes:
- The Next.js data client opens `wa_leg.sqlite` read-only; a second writable
  connection handles the app-owned tables (users, sessions, follows,
  notifications).
- The ingest DB connection uses WAL with a 60s busy timeout so long backfills
  tolerate concurrent app writes.
- Provider selection for both AI features is auto-detected from which API key
  is present (`OPENAI_API_KEY` / `ANTHROPIC_API_KEY`), overridable via
  `AI_PROVIDER` / `ASK_AI_PROVIDER`; models via `AI_SUMMARY_MODEL` /
  `ASK_AI_MODEL`.
- The FastAPI server duplicates the Next.js auth stack and is unused by the
  app — flagged in the 2026-07 code review as a consolidation/removal
  candidate.
```
