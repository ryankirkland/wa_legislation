# Database Tables + Relationships (Current + Planned)

Legend:
- Existing tables are marked `(current)`.
- New tables are marked `(planned)`.

## Mermaid ERD
```mermaid
erDiagram
    BILLS {
        string biennium PK
        string bill_id PK
        int bill_number
        string short_description
        string introduced_date
        int active
    }

    BILL_STATUS_CURRENT {
        string biennium PK
        string bill_id PK
        string action_date
        string status
        string history_line
    }

    BILL_STATUS_EVENTS {
        string event_key PK
        string biennium
        string bill_id
        string action_date
        string status
        string history_line
    }

    SPONSORS {
        string biennium PK
        string bill_id PK
        int sponsor_id PK
        string sponsor_name
        string sponsor_entity_type
        string sponsor_type
        int is_primary
    }

    AMENDMENTS {
        string amendment_key PK
        string biennium
        string bill_id
        int bill_number
        string bill_id_inner
        string floor_action_date
    }

    ROLL_CALLS {
        string roll_call_key PK
        string biennium
        string bill_id
        string vote_date
        string motion
        int yea_count
        int nay_count
    }

    VOTES {
        string roll_call_key PK
        int member_id PK
        string name
        string vote
    }

    DOCUMENTS {
        string doc_key PK
        string biennium
        string bill_id
        string document_class
        string name
        string htm_url
        string pdf_url
    }

    INGEST_ISSUES {
        int issue_id PK
        string created_at
        string stage
        string biennium
        string bill_id
        string message
    }

    LEGISLATORS {
        int legislator_id PK
        string biennium
        string agency
        string party
        string district
        string email
        string phone
        string first_name
        string last_name
        string long_name
    }

    COMMITTEES {
        int committee_id PK
        string biennium
        string agency
        string name
        string long_name
        string acronym
        string phone
        int is_active
    }

    COMMITTEE_MEMBERSHIPS {
        int committee_id PK
        int legislator_id PK
        string biennium PK
        string role
        string party
        string district
        int is_active
    }

    COMMITTEE_MEETINGS {
        int agenda_id PK
        string agency
        string meeting_date
        int cancelled
        string revised_date
        string committee_type
        string room
        string building
        string city
        string state
    }

    COMMITTEE_MEETING_COMMITTEES {
        int agenda_id PK
        int committee_id PK
    }

    COMMITTEE_MEETING_ITEMS {
        int agenda_id PK
        string bill_id PK
        string hearing_type
        string hearing_type_description
    }

    BILL_OUTCOMES {
        string outcome_key PK
        string biennium
        string bill_id
        int bill_number
        string outcome_type
        string outcome_date
        string source_endpoint
        string source_detail
    }

    BILL_CATEGORIES {
        string category_key PK
        string biennium
        int bill_number
        string bill_id
        string action_date
        string category
        string history_text
        string agency
    }

    INGEST_RUNS {
        string run_id PK
        string started_at
        string finished_at
        string status
        string mode
    }

    INGEST_WATERMARKS {
        string source_name PK
        string watermark_value
        string updated_at
    }

    BILLS ||--|| BILL_STATUS_CURRENT : has
    BILLS ||--o{ BILL_STATUS_EVENTS : has
    BILLS ||--o{ SPONSORS : has
    BILLS ||--o{ AMENDMENTS : has
    BILLS ||--o{ ROLL_CALLS : has
    ROLL_CALLS ||--o{ VOTES : has
    BILLS ||--o{ DOCUMENTS : has
    BILLS ||--o{ BILL_OUTCOMES : has
    BILLS ||--o{ BILL_CATEGORIES : has

    LEGISLATORS ||--o{ SPONSORS : sponsors
    LEGISLATORS ||--o{ VOTES : casts
    LEGISLATORS ||--o{ COMMITTEE_MEMBERSHIPS : serves_on

    COMMITTEES ||--o{ COMMITTEE_MEMBERSHIPS : includes
    COMMITTEE_MEETINGS ||--o{ COMMITTEE_MEETING_COMMITTEES : maps
    COMMITTEES ||--o{ COMMITTEE_MEETING_COMMITTEES : appears_in
    COMMITTEE_MEETINGS ||--o{ COMMITTEE_MEETING_ITEMS : has
    BILLS ||--o{ COMMITTEE_MEETING_ITEMS : discussed_in
```

## Current Tables (already in DB)
- `bills`
- `bill_status_current`
- `bill_status_events`
- `sponsors`
- `amendments`
- `roll_calls`
- `votes`
- `documents`
- `ingest_issues`

## Planned Additions
- `legislators`
- `committees`
- `committee_memberships`
- `committee_meetings`
- `committee_meeting_committees`
- `committee_meeting_items`
- `bill_outcomes`
- `bill_categories`
- `ingest_runs`
- `ingest_watermarks`
