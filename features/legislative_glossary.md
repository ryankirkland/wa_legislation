# Legislative Glossary / Onboarding Feature

**Status:** NOT IMPLEMENTED
**Priority:** Medium — critical for general user retention
**Depends on:** Nothing (frontend-only, content is static)

---

## Product Goal

Make the application approachable to users with no prior knowledge of the Washington legislative process. The current UI exposes raw legislative shorthand (`2SHB`, `ESSB`, `Del to Gov`, `HRules X`, `biennium`) with no explanation. This creates an immediate comprehension barrier for general users.

---

## Current Pain Points (from UX audit)

- Bill ID prefixes: `HB`, `SHB`, `2SHB`, `ESHB`, `E2SHB`, `SB`, `SSB`, `SGA` — no explanation anywhere
- The `+3` variant badge on bill cards is opaque (means "3 substitute versions exist")
- Status codes: `Hsubst for`, `HRules X`, `Del to Gov`, `HApprops` — raw codes shown in UI
- "Biennium" — never explained; users don't know why sessions are paired in two-year cycles
- "Session Law" as a stage label is not self-explanatory

---

## Proposed Approaches (implement at least two)

### 1. Inline Tooltips — Highest Priority

Wrap any technical term in a `<Tooltip>` component that shows a plain-English explanation on hover (desktop) or tap (mobile).

**Key terms to cover:**

| Term | Tooltip Text |
|---|---|
| `HB` | House Bill — introduced in the House of Representatives |
| `SB` | Senate Bill — introduced in the Senate |
| `SHB` / `SSB` | Substitute Bill — a revised version approved by committee |
| `2SHB` / `2SSB` | Second Substitute — a second round of committee revisions |
| `ESHB` / `ESB` | Engrossed Substitute — includes all adopted floor amendments |
| `E2SHB` | Engrossed Second Substitute — the most amended form |
| `SGA` | Senate Gubernatorial Appointment — governor-nominated appointments confirmed by Senate |
| `biennium` | The two-year legislative cycle (e.g. 2025-26 covers the 2025 and 2026 sessions) |
| `Del to Gov` | Delivered to Governor — the bill has passed both chambers and been sent to the governor |
| `HRules X` | House Rules X-File — the bill was moved to an inactive status by the House Rules Committee |
| `SESSION LAW` | The bill was signed by the governor and became law |
| `+N` (variant badge) | This bill has N substitute versions. Click to see all versions. |
| Roll call / Yea / Nay | Formal recorded vote; Yea = in favor, Nay = opposed |

**Implementation:** `<LegTermTooltip term="SHB" />` — a reusable component that renders an underlined term with an info icon and popover. Use Radix UI Tooltip (already in the stack or easy to add).

### 2. Bill Number Explainer on Bill Detail Page

On each bill detail page, add a small "How to read this bill number" section or tooltip:

```
2SHB 1491 explained:
2S = Second Substitute (revised twice in committee)
H  = House (originated in the House)
B  = Bill
1491 = Bill number assigned this session
```

This appears as a collapsible help note below the bill ID in the header.

### 3. Glossary Page — `/glossary`

A standalone reference page listing all legislative terms alphabetically with plain-English definitions and examples. Linked from the footer and from a help icon in the nav.

**Content sections:**
- Bill Naming & Prefixes
- Legislative Stages
- The Biennium System
- How a Bill Becomes Law in Washington (simplified flowchart)
- Reading Vote Records
- Understanding Committees

### 4. Onboarding Banner (First Visit)

For new/unauthenticated users, show a dismissible banner on the home page:
> "New to Washington legislation? Here's how to navigate the session →"

Links to the glossary page or triggers a 3-step intro modal.

---

## Implementation Plan

**Phase A (Quick wins — 1–2 days):**
1. Create `LegTermTooltip.tsx` component wrapping Radix Tooltip
2. Define static glossary content object (term → definition map)
3. Apply tooltip to: bill ID prefix display, `+N` variant badge, stage labels in bills table, biennium selector label

**Phase B (Medium — 3–5 days):**
4. Add bill number explainer to bill detail header
5. Add `/glossary` route and page with full term reference

**Phase C (Polish — 1 day):**
6. Add dismissible first-visit banner on home page
7. Add "?" help icon in nav footer linking to glossary

---

## Acceptance Criteria

- [ ] Hovering any bill ID prefix (`HB`, `2SHB`, etc.) shows a plain-English definition
- [ ] The `+3` variant badge shows a tooltip listing the actual variant names
- [ ] Stage labels in the bills table have tooltip explanations
- [ ] `/glossary` page exists and covers all major terms
- [ ] Glossary is linked from the app footer
- [ ] "Biennium" label has a tooltip on every page where it appears

---

## Notes

- Content is entirely static — no data model changes needed
- Should be coordinated with `bill_stage_filter.md` to ensure stage labels are consistent between the filter UI and the glossary
- Tooltips should be keyboard-accessible (focus-triggerable)
