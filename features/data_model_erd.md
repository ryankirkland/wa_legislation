# Data Model ERD

Current schema (2026-07): 26 tables + 4 views + FTS index in `wa_leg.sqlite`,
plus `raw_payloads` in the separate bronze database `wa_leg_raw.sqlite`.

Identity model: `bills` rows are **variants** keyed by `(biennium, bill_id)`
(e.g. HB 1217, SHB 1217, 2SHB 1217 are three rows). Lists, search, and
summaries roll variants up to a **family** keyed by `(biennium, bill_number)`.

```mermaid
erDiagram
    bills ||--o{ bill_status_events : "biennium + bill_id"
    bills ||--o| bill_status_current : "latest status"
    bills ||--o{ bill_outcomes : "signed / vetoed"
    bills ||--o{ bill_categories : "recap referrals (topics feed)"
    bills ||--o{ sponsors : ""
    bills ||--o{ documents : ""
    bills ||--o{ amendments : ""
    bills ||--o{ bill_text_versions : "extracted text"
    bills ||--o{ bill_text_diffs : "version diffs"
    bills ||--o{ roll_calls : ""
    roll_calls ||--o{ votes : ""
    legislators ||--o{ votes : "member_id"
    legislators ||--o{ sponsors : "sponsor_id"
    legislators ||--o{ committee_memberships : ""
    committees ||--o{ committee_memberships : ""
    committees ||--o{ committee_meeting_committees : ""
    committee_meetings ||--o{ committee_meeting_committees : ""
    committee_meetings ||--o{ committee_meeting_items : "agenda"
    bills ||--o{ committee_meeting_items : "by bill_number"
    app_users ||--o{ app_sessions : ""
    app_users ||--o{ app_follows : ""
    app_users ||--o{ user_notifications : "outbox"

    bills {
        string biennium PK
        string bill_id PK
        int bill_number "family key"
        string short_description
        string long_description
        string legal_title
        date introduced_date
        bool active
    }
    bill_status_events {
        string event_key PK
        date action_date
        string history_line
        string status_chamber "often null"
    }
    legislators {
        int legislator_id PK
        string biennium PK
        string party
        string district
        string phone
        string email
    }
    roll_calls {
        string roll_call_key PK
        string agency
        string motion
        int yea_count
        int nay_count
    }
    votes {
        string roll_call_key PK
        int member_id PK
        string vote
    }
    committees {
        int committee_id PK
        string agency
        string name
    }
    committee_meetings {
        int agenda_id PK
        datetime meeting_date
        bool cancelled
    }
    committee_meeting_items {
        string item_key PK
        int agenda_id FK
        int bill_number "null for work sessions"
        string hearing_type
    }
    sponsors {
        string biennium PK
        string bill_id PK
        int sponsor_id PK
        bool is_primary
        string sponsor_entity_type
    }
    app_users {
        int user_id PK
        string email
        string password_hash
    }
    app_follows {
        int user_id PK
        string entity_type PK
        string entity_key PK
    }
    user_notifications {
        int notification_id PK
        int user_id FK
        string event_summary
        string read_at
        string sent_at "email phase 2"
    }
    ai_summaries {
        string entity_type PK
        string entity_key PK
        string summary
        string model
        string input_hash "includes model"
    }
```

## Derived layer (gold)

| Object | Kind | Derived from | Rebuilt |
|---|---|---|---|
| `v_bill_topics` | view | `bill_categories` referral text | live (view) |
| `v_bill_latest_outcomes` | view | `bill_outcomes` | live (view) |
| `v_legislator_stats` | view | sponsors/votes/memberships | live (view) |
| `v_committee_activity` | view | meetings/items | live (view) |
| `bill_text_fts` | FTS5 table | bills + latest text version per family | end of each ingest |
| `ai_summaries` | table | LLM generation over bill/legislator data | `api/ai_summaries.py`, hash-gated |

## Operations tables

- `ingest_runs` — run lifecycle + DQ results (feeds the freshness banner)
- `ingest_watermarks` — incremental cursors (incl. notifications watermark)
- `ingest_issues` — per-bill soft errors

## Bronze database (`wa_leg_raw.sqlite`)

- `raw_payloads` — every WA web-service response, zlib-compressed, deduped by
  request + content hash. Enables schema replay without re-fetching the API.

## Write ownership

- Python pipelines write everything except the four `app_*` tables; Next.js
  writes accounts/sessions/follows/notification-reads and reads everything
  else through a read-only connection.
