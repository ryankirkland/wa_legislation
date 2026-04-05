# Local Lens — Master Feature Index

This is the canonical map of all features: what's built, what's planned, and where to find the spec.

**Last updated:** 2026-03-24
**Current data snapshot:** 5,130 bills · 158 legislators · 34 committees · 47,323 votes · 535 governor outcomes · 74,545 bill categories (2025-26 biennium)

---

## Implementation Status Legend

| Symbol | Meaning |
|---|---|
| ✅ COMPLETE | Fully implemented and working |
| 🔶 PARTIAL | Core implemented, enhancements pending |
| ❌ TODO | Designed, not yet implemented |
| 📋 SPEC | Fully specced, ready to build |
| 🔵 BACKLOG | Identified need, spec not yet written |

---

## Data Infrastructure

| Feature | Status | Priority | Spec |
|---|---|---|---|
| Core bill ingestion pipeline | ✅ COMPLETE | — | `ingestion_flow.md` |
| Governor outcomes (signed/veto/partial) | ✅ COMPLETE | — | `data_model_additions.md` |
| Legislator roster ingestion | ✅ COMPLETE | — | `legislators.md` |
| Committee + membership ingestion | ✅ COMPLETE | — | `committees.md` |
| Committee meeting + agenda ingestion | ✅ COMPLETE | — | `committees.md` |
| Bill category / recap categories | ✅ COMPLETE | — | `data_model_additions.md` |
| Document ingestion (by class) | ✅ COMPLETE | — | `bill_detail_ai_summary.md` |
| Status event reconciliation | ✅ COMPLETE | — | `phases_checklist.md` |
| Run-level DQ checks | ✅ COMPLETE | — | `phase7_operationalization.md` |
| Normalized read views (v_bill_latest_outcomes, v_legislator_stats, v_committee_activity) | ✅ COMPLETE | — | `phase7_operationalization.md` |
| Topic taxonomy view (v_bill_topics — 11 buckets) | ✅ COMPLETE | — | `topic_category_browsing.md` |
| Text extraction pipeline (bill_text_versions, bill_text_diffs) | ✅ COMPLETE | — | `bill_detail_ai_summary.md` |
| Ingest resume (`--start-from`) flag | ✅ COMPLETE | — | — |
| Enrichment-phase error handling | ✅ COMPLETE | — | — |
| District boundary ingestion | ❌ TODO | Medium | `district_map.md` |
| AI summary generation (bill_ai_summaries) | ❌ TODO | Medium | `bill_detail_ai_summary.md` |
| Text diff batch processing (run text_pipeline) | ❌ TODO | High | `bill_detail_ai_summary.md` |

---

## Frontend — Bills

| Feature | Status | Priority | Spec |
|---|---|---|---|
| Bills list page with filters | ✅ COMPLETE | — | — |
| Committee filter on bills list | ✅ COMPLETE | — | — |
| Governor stage filter | ✅ COMPLETE | — | — |
| Active only filter | ✅ COMPLETE | — | — |
| Bill detail page (timeline, sponsors, votes) | ✅ COMPLETE | — | `bill_detail_ai_summary.md` |
| Bill version diff viewer (side-by-side) | ✅ COMPLETE | — | `bill_detail_ai_summary.md` |
| Amendment diff viewer | ✅ COMPLETE | — | `bill_detail_ai_summary.md` |
| AI summary on bill detail | 🔶 PARTIAL | Medium | `bill_detail_ai_summary.md` |
| Topic / category tags on bill cards | ✅ COMPLETE | — | `topic_category_browsing.md` |
| Topic filter on bills list (multi-select pills) | ✅ COMPLETE | — | `topic_category_browsing.md` |
| Topic tags on bill detail page | ✅ COMPLETE | — | `topic_category_browsing.md` |
| Full lifecycle stage filter (Introduced → Signed) | ❌ TODO | **High** | `bill_stage_filter.md` |
| Stage color-coded badges | 🔶 PARTIAL | High | `bill_stage_filter.md` |
| Bill variant tooltip (replaces "+N" badge) | ❌ TODO | Medium | `legislative_glossary.md` |
| Status code tooltips (Del to Gov, HRules X, etc.) | ❌ TODO | Medium | `legislative_glossary.md` |

---

## Frontend — Legislators

| Feature | Status | Priority | Spec |
|---|---|---|---|
| Legislators list page | ✅ COMPLETE | — | `legislators.md` |
| Legislator profile page | ✅ COMPLETE | — | `legislators.md` |
| Sponsored bills on profile | ✅ COMPLETE | — | `legislators.md` |
| Committee memberships on profile | ✅ COMPLETE | — | `legislators.md` |
| Vote counts on profile | ✅ COMPLETE | — | `legislators.md` |
| Party / chamber filter on legislators list | ❌ TODO | Medium | `legislators.md` |
| Voting analytics by topic (Yea % per category) | ❌ TODO | Medium | `legislator_voting_analytics.md` |
| Topic-sorted legislator directory | ❌ TODO | Medium | `legislator_voting_analytics.md` |
| District map on profile page | ❌ TODO | Low | `district_map.md` |
| Statewide clickable district map on directory | ❌ TODO | Low | `district_map.md` |

---

## Frontend — Committees

| Feature | Status | Priority | Spec |
|---|---|---|---|
| Committees list page | ✅ COMPLETE | — | `committees.md` |
| Committee profile page (basic) | 🔶 PARTIAL | — | `committees.md` |
| Active membership roster on committee page | ❌ TODO | Medium | `committees.md` |
| Upcoming meeting schedule on committee page | ❌ TODO | Medium | `committees.md` |
| Bill hearing items linked to bill detail | ❌ TODO | Medium | `committees.md` |

---

## Frontend — Home Page & Feeds

| Feature | Status | Priority | Spec |
|---|---|---|---|
| Hero image with Capitol | ✅ COMPLETE | — | `home_page.md` |
| Latest bill activity card (single) | ✅ COMPLETE | — | `home_page.md` |
| Governor Actions Feed page | ✅ COMPLETE | — | `home_page.md` |
| Introduced Feed page | ✅ COMPLETE | — | `home_page.md` |
| Home page session stats banner | ❌ TODO | **High** | `home_page.md` |
| Home page recent governor actions strip (top 5) | ❌ TODO | **High** | `home_page.md` |
| Home page recently introduced strip (top 5) | ❌ TODO | High | `home_page.md` |
| Home page upcoming committee meetings | ❌ TODO | Medium | `home_page.md` |

---

## Frontend — Onboarding & UX

| Feature | Status | Priority | Spec |
|---|---|---|---|
| Navigation icons | ✅ COMPLETE | — | — |
| Bill ID prefix tooltips (HB, SHB, etc.) | ❌ TODO | **High** | `legislative_glossary.md` |
| Biennium tooltip/explainer | ❌ TODO | High | `legislative_glossary.md` |
| Bill number explainer on detail page | ❌ TODO | Medium | `legislative_glossary.md` |
| Glossary page (`/glossary`) | ❌ TODO | Medium | `legislative_glossary.md` |
| First-visit onboarding banner | ❌ TODO | Low | `legislative_glossary.md` |

---

## Accounts, Follows & Notifications

| Feature | Status | Priority | Spec |
|---|---|---|---|
| Login / Sign Up UI placeholders | 🔶 PARTIAL | — | `accounts_notifications.md` |
| Auth system (provider-backed) | ❌ TODO | High | `accounts_notifications.md` |
| User tables + follow tables | ❌ TODO | High | `accounts_notifications.md` |
| Follow a bill | ❌ TODO | High | `accounts_notifications.md` |
| Follow a legislator | ❌ TODO | Medium | `accounts_notifications.md` |
| Follow a committee | ❌ TODO | Medium | `accounts_notifications.md` |
| Follow a topic/category | ❌ TODO | Medium | `accounts_notifications.md` |
| Email notification delivery | ❌ TODO | High | `accounts_notifications.md` |
| Notification history page | ❌ TODO | Medium | `accounts_notifications.md` |
| Following value prop communicated pre-login | ❌ TODO | High | `accounts_notifications.md` |

---

## API & Developer Platform

| Feature | Status | Priority | Spec |
|---|---|---|---|
| Bills REST API (Next.js route handlers) | ✅ COMPLETE | — | `api_developer_docs.md` |
| Legislators REST API | ✅ COMPLETE | — | `api_developer_docs.md` |
| Committees REST API | ✅ COMPLETE | — | `api_developer_docs.md` |
| Search API | ✅ COMPLETE | — | `api_developer_docs.md` |
| FastAPI server (runs separately) | ✅ COMPLETE | — | `api_developer_docs.md` |
| Swagger UI / OpenAPI at `/docs` | ❌ TODO | **High** | `api_developer_docs.md` |
| API versioning (`/v1/` prefix) | ❌ TODO | High | `api_developer_docs.md` |
| `?since=` incremental polling filter | ❌ TODO | **High** | `api_developer_docs.md` |
| Bulk export (`?format=csv`) | ❌ TODO | High | `api_developer_docs.md` |
| `/developers` documentation page | ❌ TODO | High | `api_developer_docs.md` |
| CORS configuration | ❌ TODO | High | `api_developer_docs.md` |
| Data dictionary / OpenAPI schema | ❌ TODO | Medium | `api_developer_docs.md` |
| Topic filter on bills API (`?topics=`) | ✅ COMPLETE | — | `topic_category_browsing.md` |
| Rate limiting | 🔵 BACKLOG | Low | — |
| API key management | 🔵 BACKLOG | Low | — |
| Webhook / event stream | 🔵 BACKLOG | Low | — |

---

## Suggested Implementation Sprints

### Sprint 1 — "Make it feel alive" (Home page + Topics)
High-impact, data already exists, frontend only

1. ✅ Topic tags on bill cards + topic filter on bills list + topic tags on bill detail (`topic_category_browsing.md`)
2. Home page stats banner + recent governor actions strip (`home_page.md`)
3. Bill ID prefix tooltips and biennium tooltip (`legislative_glossary.md`)
4. Run text diff batch processing (`python -m api.text_pipeline --changed-only --biennium 2025-26`)

### Sprint 2 — "Power user tools" (Stage filter + Legislator analytics)

5. Full lifecycle stage filter and color-coded badges (`bill_stage_filter.md`)
6. Legislator voting analytics by topic (`legislator_voting_analytics.md`)
7. Committee profile page (membership + meetings) (`committees.md`)

### Sprint 3 — "Developer platform" (API docs)

8. FastAPI Swagger UI enabled + Pydantic response models (`api_developer_docs.md`)
9. `?since=` incremental polling on bills + governor actions
10. Bulk export endpoints
11. `/developers` documentation page

### Sprint 4 — "Personalization" (Accounts + Notifications)

12. Auth system + user/follow tables (`accounts_notifications.md`)
13. Bill follow + email notification delivery
14. Following value prop communicated on home + login pages

### Sprint 5 — "Geography" (District map)

15. Boundary geometry ingestion + district map component (`district_map.md`)
16. District highlight on legislator profile
17. Statewide clickable map on legislators directory

---

## All Feature Docs

| Doc | Contents |
|---|---|
| `FEATURES.md` | This file — master index |
| `README.md` | Folder overview, WA data sources, implemented modules |
| `phases_checklist.md` | Phase 1–7 data gap closure checklist (all complete) |
| `phase7_operationalization.md` | DQ checks, normalized views, cadence |
| `data_model_additions.md` | Endpoint-to-table mapping, migration plan |
| `data_model_erd.md` | Mermaid ERD for schema |
| `ingestion_flow.md` | Mermaid ingestion flow diagram |
| `payload_examples.md` | Sample XML payloads from WA web services |
| `home_page.md` | Home page data sources, activity stream expansion plan |
| `bill_detail_ai_summary.md` | Bill detail page + AI summary pipeline |
| `legislators.md` | Legislator roster, profile pages, analytics |
| `committees.md` | Committee pages, meetings, membership |
| `accounts_notifications.md` | Auth, follows, notification delivery |
| `district_map.md` | District boundary data model and map UI |
| `topic_category_browsing.md` | Topic tags, category filter (NEW) |
| `bill_stage_filter.md` | Full lifecycle stage filter (NEW) |
| `legislative_glossary.md` | Onboarding tooltips and glossary page (NEW) |
| `api_developer_docs.md` | Developer docs, Swagger, bulk export, versioning (NEW) |
| `legislator_voting_analytics.md` | Topic-cross-referenced vote analytics (NEW) |
