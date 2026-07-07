import type { BillDetail } from '@/lib/data-client/types'

/**
 * Single source of truth for legislative event classification and chamber
 * attribution. Both the bill-detail status-history table and the workflow
 * timeline read from here so the two views can never drift apart.
 */

export type Chamber = 'House' | 'Senate'

/** Non-chamber actors that can own a status event. '—' is the honest fallback
 *  for events we genuinely cannot attribute (e.g. joint conference actions). */
export type ChamberLabel = Chamber | 'Governor' | 'Enacted' | '—'

/** What inferExplicitChamber can return: a chamber from an explicit on-event
 *  signal, or 'Unknown' when the event carries no such signal. */
export type ExplicitChamber = Chamber | 'Unknown'

type StatusEvent = BillDetail['status_events'][number]
type Variant = BillDetail['variants'][number]

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

// --- Event classification predicates -------------------------------------

/** A formal first reading + committee referral. In WA this only happens when a
 *  bill is introduced into a chamber, so it doubles as the crossover signal. */
export function isReferralEvent(e: StatusEvent): boolean {
  const h = normalize(e.history_line)
  return h.includes('first reading') && h.includes('referred to')
}

/** A successful third-reading / final-passage floor vote. */
export function isPassageEvent(e: StatusEvent): boolean {
  const h = normalize(e.history_line)
  return h.includes('third reading, passed') || h.includes('passed final passage')
}

/** A committee acting on the bill (exec action or a majority/minority report). */
export function isCommitteeActionEvent(e: StatusEvent): boolean {
  const h = normalize(e.history_line)
  if (!h) return false
  return h.includes('executive action taken by committee') || /(^|\s)(majority|minority);/.test(h)
}

/** Bill is on a floor/rules calendar (but not the passage vote itself). */
export function isFloorCalendarEvent(e: StatusEvent): boolean {
  if (isPassageEvent(e)) return false
  const h = normalize(e.history_line)
  return (
    h.includes('rules') ||
    h.includes('second reading') ||
    h.includes('2nd reading') ||
    h.includes('consent calendar') ||
    h.includes('third reading') ||
    h.includes('placed on third reading')
  )
}

/** Governor's-office actions: the bill is in the executive's hands. */
export function isGovernorEvent(e: StatusEvent): boolean {
  const h = normalize(e.history_line)
  return (
    h.includes('delivered to governor') ||
    h.includes('returned to governor') ||
    h.includes('governor signed') ||
    h.includes('governor vetoed') ||
    h.includes('governor partially vetoed') ||
    h.includes('partial veto')
  )
}

/** Enactment / archival actions after signing (now law, not a chamber action). */
export function isEnactmentEvent(e: StatusEvent): boolean {
  const h = normalize(e.history_line)
  return (
    h.includes('chapter ') ||
    h.includes('effective date') ||
    h.includes('filed with secretary of state')
  )
}

/** Events after the legislature is done with the bill (governor / enactment).
 *  These are chamber-agnostic and must not advance the per-chamber walk. */
export function isPostLegislativeEvent(e: StatusEvent): boolean {
  return isGovernorEvent(e) || isEnactmentEvent(e)
}

/** Any in-chamber legislative action that should inherit the current chamber.
 *  Deliberately broad: covers committee re-referrals ("Referred to X" without a
 *  first reading), substitutions, and holds that the WA feed records without a
 *  chamber tag — these are all in-chamber procedural steps. */
export function isLegislativeStageEvent(e: StatusEvent): boolean {
  const h = normalize(e.history_line)
  return (
    isReferralEvent(e) ||
    h.includes('referred to') ||
    h.includes('refer to') ||
    h.includes('substitute bill') ||
    h.includes('executive action taken by committee') ||
    h.includes('majority;') ||
    h.includes('minority;') ||
    h.includes('rules') ||
    h.includes('reading') ||
    h.includes('committee amendment') ||
    h.includes('floor amendment') ||
    h.includes('concurred in') ||
    h.includes('speaker signed') ||
    h.includes('president signed') ||
    h.includes('passed final passage') ||
    h.includes('held on calendar') ||
    h.includes('held at the desk') ||
    h.includes('held for further consideration') ||
    h.includes('prefiled for introduction') ||
    h.startsWith('introduced')
  )
}

// --- Chamber inference ----------------------------------------------------

/** Origin chamber inferred from the bill id family (SB → Senate, else House). */
export function inferOriginChamber(variants: Variant[]): Chamber {
  const base = variants
    .map((v) => (v.bill_id ?? '').trim().toUpperCase())
    .filter(Boolean)
    .sort((a, b) => a.length - b.length || a.localeCompare(b))[0] ?? ''
  if (base.includes('SB')) return 'Senate'
  return 'House'
}

export function opposite(chamber: Chamber): Chamber {
  return chamber === 'House' ? 'Senate' : 'House'
}

/** Per-event chamber inference using ONLY explicit signals on the event itself
 *  (the status_chamber column, named chamber in the text, or an H/S status
 *  prefix). Returns 'Unknown' when the event carries no explicit signal —
 *  which is common, because WA overwrites the status field with the bill's
 *  current status rather than the status at the time of the event. */
export function inferExplicitChamber(e: StatusEvent): ExplicitChamber {
  if (e.status_chamber === 'House' || e.status_chamber === 'Senate') return e.status_chamber
  const status = (e.status ?? '').trim()
  const hay = `${status} ${e.history_line ?? ''}`.toLowerCase()
  if (hay.includes('speaker signed')) return 'House'
  if (hay.includes('president signed')) return 'Senate'
  if (hay.includes('house')) return 'House'
  if (hay.includes('senate')) return 'Senate'
  if (/^H/i.test(status)) return 'House'
  if (/^S/i.test(status)) return 'Senate'
  return 'Unknown'
}

/** Canonical chronological ordering. Mirrors the data-client SQL ordering
 *  (action_date, history_line, bill_id) so every consumer attributes and
 *  renders over the exact same sequence. */
export function sortStatusEvents<T extends StatusEvent>(events: T[]): T[] {
  return events.slice().sort((a, b) => {
    const ad = a.action_date ?? ''
    const bd = b.action_date ?? ''
    if (ad !== bd) return ad.localeCompare(bd)
    const ah = a.history_line ?? ''
    const bh = b.history_line ?? ''
    if (ah !== bh) return ah.localeCompare(bh)
    return (a.bill_id ?? '').localeCompare(b.bill_id ?? '')
  })
}

/**
 * Attribute a chamber to every event — the single crossover algorithm.
 *
 * Walks the chronologically-ordered events while tracking the chamber the bill
 * is currently in. The bill starts in its origin chamber; it flips to the other
 * chamber exactly once, at the "crossover": the first first-reading referral
 * that occurs after the origin chamber has passed the bill. This relies on real
 * WA procedure — a first-reading referral only happens when a bill is formally
 * introduced into a chamber, and a bill is introduced into each chamber once.
 *
 * Events explicitly tagged with a chamber are trusted directly; governor-office
 * and enactment events get their own non-chamber labels ('Governor' / 'Enacted');
 * other in-chamber procedural events inherit the current chamber; anything we
 * genuinely cannot attribute falls back to '—'.
 *
 * Returns labels aligned 1:1 with the input order.
 */
export function attributeChambers(events: StatusEvent[], variants: Variant[]): ChamberLabel[] {
  const origin = inferOriginChamber(variants)
  const other = opposite(origin)
  let currentChamber: Chamber = origin
  let originPassedSeen = false
  let oppositeStarted = false

  return events.map((event) => {
    const explicit = inferExplicitChamber(event)
    let chamber: ChamberLabel = '—'

    const isCrossoverReferral =
      explicit === 'Unknown' && !oppositeStarted && originPassedSeen && isReferralEvent(event)

    if (explicit !== 'Unknown') {
      // An explicit chamber signal wins outright — even on post-legislative
      // events like "Speaker signed" (House) / "President signed" (Senate).
      chamber = explicit
      if (!isPostLegislativeEvent(event)) currentChamber = explicit
      if (explicit === other && isReferralEvent(event)) oppositeStarted = true
    } else if (isGovernorEvent(event)) {
      chamber = 'Governor'
    } else if (isEnactmentEvent(event)) {
      chamber = 'Enacted'
    } else if (isCrossoverReferral) {
      chamber = other
      currentChamber = other
      oppositeStarted = true
    } else if (isLegislativeStageEvent(event)) {
      // In-chamber procedural step with no explicit tag: inherit where we are.
      chamber = currentChamber
    }

    if (isPassageEvent(event) && chamber === origin) {
      originPassedSeen = true
    }

    return chamber
  })
}
