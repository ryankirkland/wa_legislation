import type { BillDetail } from '@/lib/data-client/types'
import {
  type Chamber,
  attributeChambers,
  inferOriginChamber,
  isCommitteeActionEvent,
  isFloorCalendarEvent,
  isPassageEvent,
  isReferralEvent,
  opposite,
  sortStatusEvents,
} from '@/lib/bill-chambers'

/**
 * Stage state semantics (kept deliberately distinct so the UI never asserts a
 * step happened without evidence):
 *  - complete : the step has a recorded event/date
 *  - current  : the furthest step the bill has actually reached
 *  - gap      : an EARLIER step with no recorded action even though a LATER step
 *               completed — a genuine data gap or skipped procedural step
 *  - upcoming : a step the bill has not yet reached
 */
type StageState = 'complete' | 'current' | 'gap' | 'upcoming'

export type BillWorkflowStage = {
  key: string
  label: string
  chamber?: Chamber
  state: StageState
  date: string | null
  shortStatus: string
}

type StatusEvent = BillDetail['status_events'][number]

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function shortEventLabel(e: StatusEvent | null): string | null {
  if (!e) return null
  return (e.history_line ?? e.status ?? '').trim() || null
}

function firstDate(values: Array<string | null | undefined>): string | null {
  const cleaned = values.filter((v): v is string => !!v && v !== '0001-01-01')
  if (!cleaned.length) return null
  return cleaned.slice().sort()[0]
}

function findFirstInRange(
  events: StatusEvent[],
  startInclusive: number,
  endExclusive: number,
  predicate: (e: StatusEvent) => boolean,
): { event: StatusEvent; index: number } | null {
  for (let i = Math.max(0, startInclusive); i < Math.min(events.length, endExclusive); i += 1) {
    if (predicate(events[i])) return { event: events[i], index: i }
  }
  return null
}

function findLastInRange(
  events: StatusEvent[],
  startInclusive: number,
  endExclusive: number,
  predicate: (e: StatusEvent) => boolean,
): { event: StatusEvent; index: number } | null {
  for (let i = Math.min(events.length, endExclusive) - 1; i >= Math.max(0, startInclusive); i -= 1) {
    if (predicate(events[i])) return { event: events[i], index: i }
  }
  return null
}

function findFirst(
  events: StatusEvent[],
  predicate: (e: StatusEvent) => boolean,
): { event: StatusEvent; index: number } | null {
  return findFirstInRange(events, 0, events.length, predicate)
}

export function deriveBillWorkflowTimeline(detail: BillDetail): BillWorkflowStage[] {
  const origin = inferOriginChamber(detail.variants)
  const other = opposite(origin)

  // Single ordered sequence + single chamber attribution, shared with the
  // status-history table via lib/bill-chambers.
  const events = sortStatusEvents(detail.status_events.filter((e): e is StatusEvent => !!e))
  const chambers = attributeChambers(events, detail.variants)

  // Crossover = first event attributed to the other chamber. Everything before
  // belongs to the origin chamber's phase; everything from here on to the other.
  const crossoverRaw = chambers.findIndex((c) => c === other)
  const crossoverIndex = crossoverRaw === -1 ? events.length : crossoverRaw

  // --- Origin chamber phase: [0, crossoverIndex) ---
  const originIntroducedDate = firstDate(detail.variants.map((v) => v.introduced_date))
  const originReferral = findFirstInRange(events, 0, crossoverIndex, isReferralEvent)
  const originCommitteeAction = findFirstInRange(events, 0, crossoverIndex, isCommitteeActionEvent)
  const originCommittee = originReferral ?? originCommitteeAction
  const originPass = findFirstInRange(events, 0, crossoverIndex, isPassageEvent)
  const originFloorEnd = originPass?.index ?? crossoverIndex
  const originFloor = findLastInRange(events, 0, originFloorEnd, isFloorCalendarEvent)

  // --- Other chamber phase: [crossoverIndex, end) ---
  const otherStart = crossoverIndex
  const otherIntroduced =
    otherStart < events.length ? { event: events[otherStart], index: otherStart } : null
  const otherReferral = findFirstInRange(events, otherStart, events.length, isReferralEvent)
  const otherCommitteeAction = findFirstInRange(events, otherStart, events.length, isCommitteeActionEvent)
  const otherCommittee = otherReferral ?? otherCommitteeAction
  const otherPass = findFirstInRange(events, otherStart, events.length, isPassageEvent)
  const otherFloorEnd = otherPass?.index ?? events.length
  const otherFloor = findLastInRange(events, otherStart, otherFloorEnd, isFloorCalendarEvent)

  // --- Post-legislative (chamber-agnostic) ---
  const secondChamberPassIndex = otherPass?.index ?? -1
  const presidentSigned = findFirst(events, (e) => normalizeText(e.history_line).includes('president signed'))
  const speakerSigned = findFirst(events, (e) => normalizeText(e.history_line).includes('speaker signed'))
  const concurrence = findFirst(
    events,
    (e) => normalizeText(e.history_line).includes('concurred in') && normalizeText(e.history_line).includes('amendments'),
  )

  let passedLegislature: { event: StatusEvent; index: number } | null = null
  if (concurrence && concurrence.index >= secondChamberPassIndex) {
    passedLegislature = concurrence
  } else if (presidentSigned && speakerSigned) {
    passedLegislature = presidentSigned.index >= speakerSigned.index ? presidentSigned : speakerSigned
  } else if (speakerSigned || presidentSigned) {
    passedLegislature = speakerSigned ?? presidentSigned
  } else if (otherPass) {
    passedLegislature = otherPass
  }

  const onGovernorDesk = findFirst(events, (e) => normalizeText(e.history_line).includes('delivered to governor'))

  const governorActed =
    findFirst(events, (e) => {
      const history = normalizeText(e.history_line)
      return history.includes('governor signed') || history.includes('governor vetoed') || history.includes('partial veto')
    }) ??
    (detail.governor_stage && /Governor/i.test(detail.governor_stage)
      ? findFirst(events, (e) => normalizeText(e.status).includes('veto') || normalizeText(e.history_line).includes('governor'))
      : null)

  const sessionLaw =
    findFirst(events, (e) => /chapter \d+,\s*\d{4} laws\./i.test((e.history_line ?? '').trim())) ??
    findFirst(events, (e) => /^c\s+\d+\s+l\s+\d+$/i.test((e.status ?? '').trim()))

  const stageDefs: Array<{
    key: string
    label: string
    chamber?: Chamber
    date: string | null
    rawStatus: string | null
  }> = [
    {
      key: `${origin.toLowerCase()}-introduced`,
      label: 'Introduced',
      chamber: origin,
      date: originIntroducedDate,
      rawStatus: originIntroducedDate ? 'Bill introduced' : null,
    },
    {
      key: `${origin.toLowerCase()}-committee`,
      label: 'In Committee',
      chamber: origin,
      date: originCommittee?.event.action_date ?? null,
      rawStatus: shortEventLabel(originCommittee?.event ?? null),
    },
    {
      key: `${origin.toLowerCase()}-floor`,
      label: 'On Floor Calendar',
      chamber: origin,
      date: originFloor?.event.action_date ?? null,
      rawStatus: shortEventLabel(originFloor?.event ?? null),
    },
    {
      key: `${origin.toLowerCase()}-passed`,
      label: 'Passed Chamber',
      chamber: origin,
      date: originPass?.event.action_date ?? null,
      rawStatus: shortEventLabel(originPass?.event ?? null),
    },
    {
      key: `${other.toLowerCase()}-introduced`,
      label: 'Introduced',
      chamber: other,
      date: otherIntroduced?.event.action_date ?? null,
      rawStatus: shortEventLabel(otherIntroduced?.event ?? null),
    },
    {
      key: `${other.toLowerCase()}-committee`,
      label: 'In Committee',
      chamber: other,
      date: otherCommittee?.event.action_date ?? null,
      rawStatus: shortEventLabel(otherCommittee?.event ?? null),
    },
    {
      key: `${other.toLowerCase()}-floor`,
      label: 'On Floor Calendar',
      chamber: other,
      date: otherFloor?.event.action_date ?? null,
      rawStatus: shortEventLabel(otherFloor?.event ?? null),
    },
    {
      key: `${other.toLowerCase()}-passed`,
      label: 'Passed Chamber',
      chamber: other,
      date: otherPass?.event.action_date ?? null,
      rawStatus: shortEventLabel(otherPass?.event ?? null),
    },
    {
      key: 'passed-legislature',
      label: 'Passed Legislature',
      date: passedLegislature?.event.action_date ?? null,
      rawStatus: shortEventLabel(passedLegislature?.event ?? null),
    },
    {
      key: 'on-governor-desk',
      label: "On Governor's Desk",
      date: onGovernorDesk?.event.action_date ?? null,
      rawStatus: shortEventLabel(onGovernorDesk?.event ?? null),
    },
    {
      key: 'governor-acted',
      label: 'Governor Acted',
      date: governorActed?.event.action_date ?? null,
      rawStatus: shortEventLabel(governorActed?.event ?? null),
    },
    {
      key: 'session-law',
      label: 'Session Law',
      date: sessionLaw?.event.action_date ?? null,
      rawStatus: shortEventLabel(sessionLaw?.event ?? null),
    },
  ]

  // Furthest step actually reached (highest index with a recorded date).
  let lastComplete = -1
  for (let i = 0; i < stageDefs.length; i += 1) {
    if (stageDefs[i].date) lastComplete = i
  }

  return stageDefs.map((stage, index) => {
    let state: StageState
    if (stage.date) {
      state = index === lastComplete ? 'current' : 'complete'
    } else if (index < lastComplete) {
      // A later step is done but this one has no evidence — surface honestly.
      state = 'gap'
    } else if (lastComplete < 0 && index === 0) {
      state = 'current'
    } else {
      state = 'upcoming'
    }

    const shortStatus =
      stage.rawStatus ?? (state === 'gap' ? 'No recorded action' : 'Not yet reached')

    return {
      key: stage.key,
      label: stage.label,
      chamber: stage.chamber,
      state,
      date: stage.date,
      shortStatus,
    }
  })
}
