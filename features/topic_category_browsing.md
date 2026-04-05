# Topic / Category Browsing Feature

**Status:** ✅ COMPLETE
**Completed:** 2026-03-24
**Priority:** High — highest-ROI improvement for all user personas
**Depends on:** `bill_categories` table (fully ingested — 74,545 rows for 2025-26)

---

## Product Goal

Surface the `bill_categories` / recap categories data as browsable, filterable topic tags throughout the UI. Users should be able to:
- Browse bills by topic without knowing bill numbers or legislator names
- Filter the Bills list by one or more topic tags
- See topic tags on bill cards and bill detail pages
- Follow a topic to receive notifications when matching bills move *(follow feature is future — see `accounts_notifications.md`)*

---

## What Was Built

### Topic Taxonomy

Instead of exposing the raw (poorly normalized) `category` column from `bill_categories`, a SQLite view `v_bill_topics` maps committee referral history text to 11 normalized topic buckets. This gives ~97% coverage of 2025-26 bills with clean, consistent labels.

| Topic | Bills (2025-26) |
|---|---|
| Fiscal Policy | 629 |
| Education | 536 |
| Government & Elections | 431 |
| Public Safety & Justice | 426 |
| Environment & Energy | 352 |
| Health Care | 290 |
| Labor & Employment | 245 |
| Business & Technology | 229 |
| Human Services | 223 |
| Transportation | 201 |
| Housing | 132 |

### Data Layer — `v_bill_topics` SQLite View

Defined in `db.py` (`init_db()`), materialized directly in `wa_leg.sqlite`:

```sql
CREATE VIEW IF NOT EXISTS v_bill_topics AS
SELECT DISTINCT
  bc.biennium, b.bill_number,
  CASE
    WHEN bc.history_text LIKE '%Appropriations%' OR bc.history_text LIKE '%Ways & Means%'
      OR bc.history_text LIKE '%Finance%' OR bc.history_text LIKE '%Capital Budget%'
      THEN 'Fiscal Policy'
    WHEN bc.history_text LIKE '%referred to Housing%' THEN 'Housing'
    WHEN bc.history_text LIKE '%Transportation%' THEN 'Transportation'
    WHEN bc.history_text LIKE '%Labor%' THEN 'Labor & Employment'
    WHEN bc.history_text LIKE '%Health Care%' OR bc.history_text LIKE '%Health & Long%'
      THEN 'Health Care'
    WHEN bc.history_text LIKE '%Human Services%' THEN 'Human Services'
    WHEN bc.history_text LIKE '%Law & Justice%' OR bc.history_text LIKE '%Community Safety%'
      OR bc.history_text LIKE '%Civil Rights%' THEN 'Public Safety & Justice'
    WHEN bc.history_text LIKE '%State Government%' OR bc.history_text LIKE '%Local Government%'
      THEN 'Government & Elections'
    WHEN bc.history_text LIKE '%Environment%' OR bc.history_text LIKE '%Agriculture%'
      THEN 'Environment & Energy'
    WHEN bc.history_text LIKE '%Education%' OR bc.history_text LIKE '%Postsecondary%'
      THEN 'Education'
    WHEN bc.history_text LIKE '%Business%' OR bc.history_text LIKE '%Consumer%'
      OR bc.history_text LIKE '%Technology%' THEN 'Business & Technology'
    ELSE NULL
  END AS topic
FROM bill_categories bc
JOIN bills b ON b.biennium = bc.biennium AND b.bill_id = bc.bill_id
WHERE bc.history_text LIKE 'First reading, referred to%';
```

> **Note:** The view uses single-quoted string literals. SQLite double-quoted strings are treated as column identifiers and will cause a `no such column` error.

### Data Client — `sqlite.ts`

Three additions:

**`listTopicsForFilter(biennium)`** — returns `{ topic, bill_count }[]` sorted by frequency for filter UI population. Guards with `tableExists('v_bill_topics')` which checks both tables and views in `sqlite_master`.

**`billTopicTags(biennium, billNumber)`** — returns `string[]` of topic names for a single bill. Used server-side on bill detail pages.

**`billList({ ..., topics? })`** — extended to accept `topics?: string[] | null`. When provided, adds an `EXISTS` subquery against `v_bill_topics` to filter to bills tagged with any of the selected topics.

> **Bug fixed:** `tableExists()` originally checked `type = 'table'` only. Since `v_bill_topics` is a view (`type = 'view'`), the guard always returned false and all topic calls silently returned `[]`. Fixed by changing the check to `type IN ('table', 'view')`.

### API Routes

**`GET /api/bills/filters?biennium=2025-26`** — extended to return both committees and topics:
```json
{
  "committees": ["Appropriations", "..."],
  "topics": [
    { "topic": "Fiscal Policy", "bill_count": 629 },
    ...
  ]
}
```

**`GET /api/bills/[biennium]/[billNumber]/topics`** (new route) — returns topic tags for a single bill:
```json
{ "topics": ["Fiscal Policy", "Health Care"] }
```

**`GET /api/bills?biennium=2025-26&topics=Housing,Education`** — extended to accept comma-separated `topics` param.

### UI Components

**`components/TopicFilter.tsx`** — multi-select pill row. Props: `topics: TopicOption[]`, `selected: string[]`, `onChange`. Active pills render with dark evergreen fill and a `×` dismiss control. "Clear topics" link appears when any topic is active. Returns `null` when no topic options exist.

**`components/TopicTagList.tsx`** — compact chip row for bill cards and detail page header. Props: `topics: string[]`, `biennium`, `max` (default 3), `linked` (default true). Chips link to `/bills?biennium=X&topics=Y`. Shows `+N` overflow indicator when there are more tags than `max`.

### Bills List Page (`BillsClient.tsx`)

- `topicOptions` state populated from `/api/bills/filters`
- `selectedTopics: string[]` state drives filter
- `<TopicFilter>` rendered between the toolbar and bill results card
- `billTopics: Record<string, string[]>` state holds per-bill tags, populated by batched async fetches (up to 50 at a time) with an in-memory `topicCache` Map to avoid re-fetching across filter changes
- TOPICS column added to the bills table showing `<TopicTagList max={2} />`

### Bill Detail Page (`app/bills/[biennium]/[billNumber]/page.tsx`)

- `billTopicTags(biennium, billNumber)` called server-side
- Topic chips rendered below the bill identifier line, above the AI Summary card
- Each chip links to `/bills?biennium=X&topics=Y`

---

## Acceptance Criteria — Final Status

- [x] `/api/bills/filters` returns sorted topics with bill counts
- [x] Bills list page has a working multi-select topic filter that correctly narrows results
- [x] Bill cards in the bills table show up to 2 topic tags per row
- [x] Bill detail page shows all assigned topics, each linking to filtered bills list
- [x] Empty state handled gracefully (TopicFilter and TopicTagList both return null on empty input)
- [ ] Selecting a topic on the Bills page updates the URL (shareable/deep-linkable) — *deferred*

---

## Known Gaps / Future Work

- **URL state sync** — selected topics are not reflected in the URL query string. Deep-linking to a topic-filtered view is not yet possible.
- **Topic following** — the "Follow a topic" flow depends on the auth/notifications system (`accounts_notifications.md`).
- **Taxonomy expansion** — the 11-bucket taxonomy could be refined (e.g. split "Fiscal Policy" into Appropriations / Revenue / Capital Budget, add Firearms & Weapons bucket, etc.).
- **Bills with no topic** — ~3% of bills have no committee referral text and won't receive a topic tag. A fallback using the raw `category` column could fill some of these.
