# Legislator Voting Analytics by Topic Feature

**Status:** NOT IMPLEMENTED
**Priority:** Medium
**Depends on:** `votes`, `roll_calls`, `bill_categories`, `legislators` (all fully ingested)

---

## Product Goal

Let users understand how each legislator votes on bills within a specific topic area — not just raw vote counts. A housing advocate should be able to see "Rep. Smith voted Yea on 89% of housing bills that reached a floor vote." A journalist covering fiscal policy should be able to rank legislators by their support for tax-related bills.

---

## Current State

The Legislators page shows:
- Name, party, district, chamber
- Total sponsored bills count
- Total votes cast count
- Committee memberships count

**What's missing:** No breakdown of vote behavior by topic. The raw vote data exists (`votes` table — 47,323 individual votes for 2025-26) but is not cross-referenced with `bill_categories`.

---

## Data Available

```sql
-- Cross-reference votes → roll_calls → bills → bill_categories
SELECT
  v.legislator_id,
  l.long_name,
  bc.category,
  v.vote,
  COUNT(*) as vote_count
FROM votes v
JOIN roll_calls rc ON v.roll_call_id = rc.roll_call_id
JOIN bills b ON rc.bill_id = b.bill_id
JOIN bill_categories bc ON b.bill_number = bc.bill_number AND b.biennium = bc.biennium
JOIN legislators l ON v.legislator_id = l.legislator_id
GROUP BY v.legislator_id, bc.category, v.vote;
```

---

## User Experience Goals

### Legislator Profile Page — New "Voting by Topic" Tab or Section

Show a breakdown table or bar chart:

| Topic | Yea | Nay | Absent/Excused | Yea % |
|---|---|---|---|---|
| Housing | 14 | 2 | 1 | 87.5% |
| Fiscal | 22 | 8 | 0 | 73.3% |
| Environment | 18 | 0 | 2 | 100% |

Sorted by most bills voted on (descending).

Clicking a topic row navigates to the bills list filtered by that topic, scoped to bills this legislator voted on.

### Legislators Directory Page — Topic Filter

When a topic filter is selected on the legislators directory:
- Sort legislators by their Yea % on that topic
- Show the Yea % column in the table replacing the generic "Votes" count

This lets users answer: "Which legislators most reliably support housing policy?"

### Comparison View (Stretch Goal)

Allow selecting 2–4 legislators and comparing their voting records side-by-side across topics. Useful for constituency research and journalism.

---

## Implementation Plan

### 1. Database View — `v_legislator_topic_votes`

```sql
CREATE VIEW v_legislator_topic_votes AS
SELECT
  v.legislator_id,
  b.biennium,
  bc.category,
  COUNT(CASE WHEN v.vote = 'Yea' THEN 1 END)     AS yea_count,
  COUNT(CASE WHEN v.vote = 'Nay' THEN 1 END)     AS nay_count,
  COUNT(CASE WHEN v.vote IN ('Absent','Excused') THEN 1 END) AS absent_count,
  COUNT(*)                                         AS total_votes,
  ROUND(
    COUNT(CASE WHEN v.vote = 'Yea' THEN 1 END) * 100.0
    / NULLIF(COUNT(CASE WHEN v.vote IN ('Yea','Nay') THEN 1 END), 0),
    1
  ) AS yea_pct
FROM votes v
JOIN roll_calls rc ON v.roll_call_id = rc.roll_call_id
JOIN bills b ON rc.bill_id = b.bill_id
JOIN bill_categories bc ON b.bill_number = bc.bill_number AND b.biennium = bc.biennium
GROUP BY v.legislator_id, b.biennium, bc.category;
```

### 2. Data Client

Add `legislatorTopicVotes(legislatorId, biennium)` query to `sqlite.ts`.

Add `legislatorsByTopicSupport(biennium, topic)` query that returns legislators sorted by `yea_pct` for a given topic.

### 3. API Routes

- `GET /api/legislators/{legislatorId}/topic-votes?biennium=2025-26` — returns topic vote breakdown for one legislator
- Extend `GET /api/legislators?biennium=2025-26&topic=Housing&sort=yea_pct` — sort by topic support

### 4. UI Components

**`LegislatorTopicVotes.tsx`** — table component showing per-topic vote breakdown for a legislator profile.

**`TopicSupportBar.tsx`** — horizontal bar showing Yea % with color encoding (green > 70%, amber 40–70%, red < 40%).

Update the Legislators directory table to accept an optional `topic` filter and render `TopicSupportBar` in the Votes column when a topic is selected.

---

## Acceptance Criteria

- [ ] Legislator detail page has a per-topic vote breakdown showing Yea %, Nay %, Absent counts
- [ ] Legislators directory can be sorted by topic support when a topic filter is active
- [ ] `v_legislator_topic_votes` view is created in `db.py` `init_db()`
- [ ] Data client exposes `legislatorTopicVotes(...)` method
- [ ] Minimum 3 votes in a topic required before showing a Yea % (suppress noise from single-vote topics)
- [ ] Topics with fewer than 3 votes are shown as "Too few votes" rather than a misleading percentage

---

## Notes / Risks

- Bill categories are assigned at bill-number level. If the same bill number spans multiple categories, each roll call vote will be counted once per category — this is expected behavior but may inflate vote counts for highly categorized bills.
- Some legislators have very few floor votes (freshmen, appointees). Display minimums should suppress misleading percentages.
- This feature depends on `topic_category_browsing.md` being implemented first (the topic taxonomy needs to be finalized before building analytics on top of it).
