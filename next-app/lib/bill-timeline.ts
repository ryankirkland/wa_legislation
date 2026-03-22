import type { BillDetail } from '@/lib/data-client/types'

type Chamber = 'House' | 'Senate'
type StageState = 'complete' | 'current' | 'pending'

export type BillWorkflowStage = {
  key: string
  label: string
  chamber?: Chamber
  state: StageState
  date: string | null
  shortStatus: string
}

type StatusEvent = BillDetail['status_events'][number]
type Variant = BillDetail['variants'][number]

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function eventText(e: StatusEvent): string {
  return `${e.status ?? ''} ${e.history_line ?? ''}`.toLowerCase()
}

function inferOriginChamber(variants: Variant[]): Chamber {
  const ids = variants
    .map((v) => (v.bill_id ?? '').trim().toUpperCase())
    .filter(Boolean)
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
  const base = ids[0] ?? ''
  if (base.includes('HB')) return 'House'
  if (base.includes('SB')) return 'Senate'
  return 'House'
}

function opposite(chamber: Chamber): Chamber {
  return chamber === 'House' ? 'Senate' : 'House'
}

function inferChamberFromEvent(e: StatusEvent): Chamber | null {
  if (e.status_chamber === 'House' || e.status_chamber === 'Senate') return e.status_chamber
  const hay = eventText(e)
  if (hay.includes('house')) return 'House'
  if (hay.includes('senate')) return 'Senate'
  const status = (e.status ?? '').trim()
  if (/^H/i.test(status)) return 'House'
  if (/^S/i.test(status)) return 'Senate'
  return null
}

function firstDate(values: Array<string | null | undefined>): string | null {
  const cleaned = values.filter((v): v is string => !!v && v !== '0001-01-01')
  if (!cleaned.length) return null
  return cleaned.slice().sort()[0]
}

function shortEventLabel(e: StatusEvent | null, fallback: string): string {
  if (!e) return fallback
  return (e.history_line ?? e.status ?? '').trim() || fallback
}

function isReferralEvent(e: StatusEvent): boolean {
  const history = normalizeText(e.history_line)
  return history.includes('first reading') && history.includes('referred to')
}

function isCommitteeActionEvent(e: StatusEvent): boolean {
  const history = normalizeText(e.history_line)
  if (!history) return false
  return (
    history.includes('executive action taken by committee') ||
    /(^|\s)(majority|minority);/.test(history)
  )
}

function isFloorCalendarEvent(e: StatusEvent): boolean {
  const history = normalizeText(e.history_line)
  if (isPassageEvent(e)) return false
  return (
    history.includes('rules') ||
    history.includes('second reading') ||
    history.includes('2nd reading') ||
    history.includes('consent calendar') ||
    history.includes('third reading') ||
    history.includes('placed on third reading')
  )
}

function isPassageEvent(e: StatusEvent): boolean {
  const history = normalizeText(e.history_line)
  return (
    history.includes('third reading, passed') ||
    history.includes('passed final passage')
  )
}

function isMovedToNextChamberEvent(e: StatusEvent, nextChamber: Chamber): boolean {
  const history = normalizeText(e.history_line)
  if (nextChamber === 'Senate') return history.includes('first reading') && history.includes('referred to')
  if (nextChamber === 'House') return history.includes('first reading') && history.includes('referred to')
  return false
}

function findFirst(
  events: StatusEvent[],
  predicate: (e: StatusEvent) => boolean,
): { event: StatusEvent; index: number } | null {
  for (let i = 0; i < events.length; i += 1) {
    if (predicate(events[i])) return { event: events[i], index: i }
  }
  return null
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

function matchesChamber(e: StatusEvent, chamber: Chamber): boolean {
  const inferred = inferChamberFromEvent(e)
  return inferred === chamber
}

export function deriveBillWorkflowTimeline(detail: BillDetail): BillWorkflowStage[] {
  const origin = inferOriginChamber(detail.variants)
  const other = opposite(origin)
  const events = detail.status_events
    .slice()
    .filter((e) => !!e)
    .sort((a, b) => {
      const ad = a.action_date ?? ''
      const bd = b.action_date ?? ''
      if (ad !== bd) return ad.localeCompare(bd)
      return (a.bill_id ?? '').localeCompare(b.bill_id ?? '')
    })

  const originIntroducedDate = firstDate(detail.variants.map((v) => v.introduced_date))
  const originIntroducedLabel = originIntroducedDate ? 'Bill introduced' : 'Pending'

  const otherIntroMatch =
    findFirst(events, (e) => isReferralEvent(e) && matchesChamber(e, other))

  const crossoverIndex = otherIntroMatch?.index ?? events.length

  const originReferral =
    findFirstInRange(events, 0, crossoverIndex, (e) => isReferralEvent(e) && (matchesChamber(e, origin) || !inferChamberFromEvent(e))) ??
    findFirstInRange(events, 0, crossoverIndex, isReferralEvent)

  const originCommitteeAction =
    findFirstInRange(events, 0, crossoverIndex, (e) => isCommitteeActionEvent(e) && (matchesChamber(e, origin) || !inferChamberFromEvent(e))) ??
    findFirstInRange(events, 0, crossoverIndex, isCommitteeActionEvent)

  const originCommittee = originReferral ?? originCommitteeAction

  const originPass =
    findFirstInRange(events, 0, crossoverIndex, (e) => isPassageEvent(e) && (matchesChamber(e, origin) || !inferChamberFromEvent(e))) ??
    (otherIntroMatch
      ? findFirstInRange(events, 0, crossoverIndex, (e) => isMovedToNextChamberEvent(e, other))
      : null)

  const originFloorEnd = originPass?.index ?? crossoverIndex
  const originFloor =
    findLastInRange(events, 0, originFloorEnd, (e) => isFloorCalendarEvent(e) && (matchesChamber(e, origin) || !inferChamberFromEvent(e))) ??
    findLastInRange(events, 0, originFloorEnd, isFloorCalendarEvent)

  const otherIntroduced = otherIntroMatch
  const otherStart = otherIntroduced?.index ?? events.length

  const otherReferral =
    findFirstInRange(events, otherStart, events.length, (e) => isReferralEvent(e) && (matchesChamber(e, other) || !inferChamberFromEvent(e))) ??
    null

  const otherCommitteeAction =
    findFirstInRange(events, otherStart, events.length, (e) => isCommitteeActionEvent(e) && (matchesChamber(e, other) || !inferChamberFromEvent(e))) ??
    null

  const otherCommittee = otherReferral ?? otherCommitteeAction

  const otherPass =
    findFirstInRange(events, otherStart, events.length, (e) => isPassageEvent(e) && (matchesChamber(e, other) || !inferChamberFromEvent(e))) ??
    null

  const otherFloorEnd = otherPass?.index ?? events.length
  const otherFloor =
    findLastInRange(events, otherStart, otherFloorEnd, (e) => isFloorCalendarEvent(e) && (matchesChamber(e, other) || !inferChamberFromEvent(e))) ??
    null

  const secondChamberPassIndex = otherPass?.index ?? -1

  const presidentSigned = findFirst(events, (e) => normalizeText(e.history_line).includes('president signed'))
  const speakerSigned = findFirst(events, (e) => normalizeText(e.history_line).includes('speaker signed'))
  const concurrence = findFirst(events, (e) => normalizeText(e.history_line).includes('concurred in') && normalizeText(e.history_line).includes('amendments'))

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
    shortStatus: string
  }> = [
    {
      key: `${origin.toLowerCase()}-introduced`,
      label: 'Introduced',
      chamber: origin,
      date: originIntroducedDate,
      shortStatus: originIntroducedLabel,
    },
    {
      key: `${origin.toLowerCase()}-committee`,
      label: 'In Committee',
      chamber: origin,
      date: originCommittee?.event.action_date ?? null,
      shortStatus: shortEventLabel(originCommittee?.event ?? null, 'Pending'),
    },
    {
      key: `${origin.toLowerCase()}-floor`,
      label: 'On Floor Calendar',
      chamber: origin,
      date: originFloor?.event.action_date ?? null,
      shortStatus: shortEventLabel(originFloor?.event ?? null, 'Pending'),
    },
    {
      key: `${origin.toLowerCase()}-passed`,
      label: 'Passed Chamber',
      chamber: origin,
      date: originPass?.event.action_date ?? null,
      shortStatus: shortEventLabel(originPass?.event ?? null, 'Pending'),
    },
    {
      key: `${other.toLowerCase()}-introduced`,
      label: 'Introduced',
      chamber: other,
      date: otherIntroduced?.event.action_date ?? null,
      shortStatus: shortEventLabel(otherIntroduced?.event ?? null, 'Pending'),
    },
    {
      key: `${other.toLowerCase()}-committee`,
      label: 'In Committee',
      chamber: other,
      date: otherCommittee?.event.action_date ?? null,
      shortStatus: shortEventLabel(otherCommittee?.event ?? null, 'Pending'),
    },
    {
      key: `${other.toLowerCase()}-floor`,
      label: 'On Floor Calendar',
      chamber: other,
      date: otherFloor?.event.action_date ?? null,
      shortStatus: shortEventLabel(otherFloor?.event ?? null, 'Pending'),
    },
    {
      key: `${other.toLowerCase()}-passed`,
      label: 'Passed Chamber',
      chamber: other,
      date: otherPass?.event.action_date ?? null,
      shortStatus: shortEventLabel(otherPass?.event ?? null, 'Pending'),
    },
    {
      key: 'passed-legislature',
      label: 'Passed Legislature',
      date: passedLegislature?.event.action_date ?? null,
      shortStatus: shortEventLabel(passedLegislature?.event ?? null, 'Pending'),
    },
    {
      key: 'on-governor-desk',
      label: "On Governor's Desk",
      date: onGovernorDesk?.event.action_date ?? null,
      shortStatus: shortEventLabel(onGovernorDesk?.event ?? null, 'Pending'),
    },
    {
      key: 'governor-acted',
      label: 'Governor Acted',
      date: governorActed?.event.action_date ?? null,
      shortStatus: shortEventLabel(governorActed?.event ?? null, 'Pending'),
    },
    {
      key: 'session-law',
      label: 'Session Law',
      date: sessionLaw?.event.action_date ?? null,
      shortStatus: shortEventLabel(sessionLaw?.event ?? null, 'Pending'),
    },
  ]

  let lastComplete = -1
  for (let i = 0; i < stageDefs.length; i += 1) {
    if (stageDefs[i].date) lastComplete = i
  }

  return stageDefs.map((stage, index) => ({
    ...stage,
    state:
      lastComplete >= 0
        ? (index < lastComplete ? 'complete' : index === lastComplete ? 'current' : 'pending')
        : (index === 0 ? 'current' : 'pending'),
  }))
}
