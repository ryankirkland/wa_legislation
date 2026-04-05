import type { BillFeedItem } from '@/lib/data-client/types'

// ── Stage badge ────────────────────────────────────────────────────────────────

export type LegislativeStage =
  | 'Session Law'
  | 'Governor Acted'
  | "On Governor's Desk"
  | 'Passed Legislature'
  | 'Passed Chamber'
  | 'On Floor Calendar'
  | 'In Committee'
  | 'Introduced'
  | 'Unknown'

export function deriveLegislativeStage(row: {
  current_status?: string | null
  current_history_line?: string | null
  governor_stage?: string | null
  introduced_date?: string | null
}): LegislativeStage {
  const status = (row.current_status ?? '').trim()
  const history = (row.current_history_line ?? '').trim()
  const gov = (row.governor_stage ?? '').trim()
  const text = `${status} ${history}`.toLowerCase()

  if (/^c\s+\d+\s+l\s+\d+$/i.test(status) || /chapter \d+,\s*\d{4} laws\./i.test(history))
    return 'Session Law'
  if (/governor signed|governor vetoed|partial veto/i.test(history) || /^governor /i.test(gov))
    return 'Governor Acted'
  if (/delivered to governor/i.test(history))
    return "On Governor's Desk"
  if (/speaker signed|president signed|concurred in .*amendments/i.test(history))
    return 'Passed Legislature'
  if (/third reading,\s*passed|passed final passage/i.test(history))
    return 'Passed Chamber'
  if (/rules|second reading|2nd reading|third reading|consent calendar|floor file/i.test(text))
    return 'On Floor Calendar'
  if (/first reading,\s*referred to|executive action taken by committee|(^|\s)(majority|minority);/i.test(history))
    return 'In Committee'
  if (row.introduced_date) return 'Introduced'
  return 'Unknown'
}

const STAGE_CLASS: Record<LegislativeStage, string> = {
  'Session Law':        'stage-badge stage-session-law',
  'Governor Acted':     'stage-badge stage-governor-acted',
  "On Governor's Desk": 'stage-badge stage-governor-desk',
  'Passed Legislature': 'stage-badge stage-passed-legislature',
  'Passed Chamber':     'stage-badge stage-passed-chamber',
  'On Floor Calendar':  'stage-badge stage-floor',
  'In Committee':       'stage-badge stage-committee',
  'Introduced':         'stage-badge stage-introduced',
  'Unknown':            'stage-badge stage-unknown',
}

export function StageBadge({ row }: { row: Parameters<typeof deriveLegislativeStage>[0] }) {
  const stage = deriveLegislativeStage(row)
  return <span className={STAGE_CLASS[stage]}>{stage}</span>
}

// ── Party badge ────────────────────────────────────────────────────────────────

export function PartyBadge({ party }: { party: string | null | undefined }) {
  if (!party) return null
  const p = party.trim().toUpperCase()
  const cls = p === 'D' ? 'party-badge party-d' : p === 'R' ? 'party-badge party-r' : 'party-badge party-other'
  return <span className={cls}>{p}</span>
}

// ── Agency badge ───────────────────────────────────────────────────────────────

export function AgencyBadge({ agency }: { agency: string | null | undefined }) {
  if (!agency) return null
  const a = agency.trim()
  const cls = a === 'House' ? 'agency-badge agency-house' : a === 'Senate' ? 'agency-badge agency-senate' : 'agency-badge'
  return <span className={cls}>{a}</span>
}
