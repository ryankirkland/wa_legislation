import Database from 'better-sqlite3'
import path from 'node:path'
import { getSqlitePath } from '@/lib/config'
import type {
  AppointmentItem,
  BillDetail,
  BillFeedItem,
  CommitteeDetail,
  CommitteeListItem,
  DataClient,
  HomeSummary,
  LatestBillActivity,
  LegislatorDetail,
  LegislatorListItem,
  SearchResults,
  SponsorItem,
} from './types'

declare global {
  // Persist across Next.js dev module reloads to avoid leaking DB connections in HMR.
  // eslint-disable-next-line no-var
  var __waLegSqliteDb: Database | undefined
}

function db() {
  if (globalThis.__waLegSqliteDb) return globalThis.__waLegSqliteDb
  const resolved = path.resolve(process.cwd(), getSqlitePath())
  const instance = new Database(resolved, { readonly: true })
  instance.pragma('foreign_keys = ON')
  globalThis.__waLegSqliteDb = instance
  return instance
}

function all<T>(sql: string, params?: Record<string, unknown>): T[] {
  return db().prepare(sql).all(params ?? {}) as T[]
}

function one<T>(sql: string, params?: Record<string, unknown>): T | undefined {
  return db().prepare(sql).get(params ?? {}) as T | undefined
}

function tableExists(name: string): boolean {
  return !!one<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type IN ('table', 'view') AND name = @name LIMIT 1`,
    { name },
  )
}

function tableHasColumn(tableName: string, columnName: string): boolean {
  const rows = all<{ name: string }>(`PRAGMA table_info(${tableName})`)
  return rows.some((r) => r.name === columnName)
}

function uniqueBy<T>(items: T[], keyFn: (item: T) => string): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const key = keyFn(item)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

function normalizeStatusHistoryKeyPart(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function dedupeStatusEventsForDisplay<T extends {
  action_date?: string | null
  history_line?: string | null
  ingested_at?: string | null
}>(rows: T[]): T[] {
  const sorted = rows.slice().sort((a, b) => {
    const ad = String(a.action_date ?? '')
    const bd = String(b.action_date ?? '')
    if (ad !== bd) return ad.localeCompare(bd)
    const ah = normalizeStatusHistoryKeyPart(a.history_line)
    const bh = normalizeStatusHistoryKeyPart(b.history_line)
    if (ah !== bh) return ah.localeCompare(bh)
    return String(a.ingested_at ?? '').localeCompare(String(b.ingested_at ?? ''))
  })

  const seen = new Set<string>()
  const out: T[] = []
  for (const row of sorted) {
    const key = `${normalizeStatusHistoryKeyPart(row.action_date)}|${normalizeStatusHistoryKeyPart(row.history_line)}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(row)
  }
  return out
}

function billDocVersionOrderKey(v: any): string {
  const label = String(v?.source_label ?? '')
  const normalized = label.trim().toUpperCase()
  const hyphenCount = (normalized.match(/-/g) ?? []).length
  const alphaWeight = normalized.replace(/\d+/g, '').length
  return `${String(hyphenCount).padStart(3, '0')}:${String(alphaWeight).padStart(3, '0')}:${normalized}`
}

function normalizeAmendmentMotionText(value: string | null | undefined): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\bpg\b/g, 'page')
    .replace(/\bln\b/g, 'line')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

type AmendmentMatchRow = {
  bill_id: string | null
  name: string | null
  floor_number: number | null
  sponsor_name: string | null
  description: string | null
  htm_url: string | null
  pdf_url: string | null
}

function findAmendmentMatchForMotion(
  motion: string | null | undefined,
  amendments: AmendmentMatchRow[],
): AmendmentMatchRow | null {
  if (!motion) return null
  const motionNorm = normalizeAmendmentMotionText(motion)
  if (!motionNorm) return null

  const numberMatch = String(motion).match(/\b(\d{2,5})\b/)
  const motionNumber = numberMatch ? Number(numberMatch[1]) : null
  const indexed = amendments.map((a) => ({
    row: a,
    num: a.floor_number ?? null,
    sponsor: String(a.sponsor_name ?? '').toLowerCase(),
    descNorm: normalizeAmendmentMotionText(a.description),
    nameNorm: normalizeAmendmentMotionText(a.name),
  }))

  let match = indexed.find((a) => a.num != null && motionNumber != null && a.num === motionNumber) ?? null
  if (match && match.sponsor && !motionNorm.includes(match.sponsor)) {
    const sameNum = indexed.filter((a) => a.num != null && motionNumber != null && a.num === motionNumber)
    const sponsorFiltered = sameNum.find((a) => a.sponsor && motionNorm.includes(a.sponsor))
    if (sponsorFiltered) match = sponsorFiltered
  }
  if (!match && motionNumber != null) {
    const sameNum = indexed.filter((a) => a.num != null && a.num === motionNumber)
    match = sameNum.find((a) =>
      (a.sponsor && motionNorm.includes(a.sponsor)) ||
      (a.descNorm && motionNorm.includes(a.descNorm)),
    ) ?? null
  }
  if (!match) {
    match = indexed.find((a) => a.nameNorm && a.nameNorm === motionNorm) ?? null
  }
  return match?.row ?? null
}

/** Fetch a generated AI summary from the ai_summaries table (written by
 *  api/ai_summaries.py). Returns null when absent or the table doesn't exist. */
function getAiSummary(
  entityType: 'bill' | 'legislator',
  entityKey: string,
): { summary: string; model: string; generated_at: string } | null {
  if (!tableExists('ai_summaries')) return null
  return one<{ summary: string; model: string; generated_at: string }>(
    `SELECT summary, model, generated_at FROM ai_summaries WHERE entity_type = @t AND entity_key = @k`,
    { t: entityType, k: entityKey },
  ) ?? null
}

/** Shared WHERE builder for billList and billListTotal so the visible rows and
 *  the reported total can never disagree. */
function buildBillListFilters(args: {
  biennium: string
  search?: string | null
  onlyActive?: boolean
  committee?: string | null
  governorStage?: string | null
  topics?: string[] | null
}): { where: string[]; params: Record<string, unknown> } {
  const { biennium, search, onlyActive, committee, governorStage, topics } = args
  const where: string[] = ['b.biennium = @biennium', "b.bill_id NOT LIKE 'SGA%'"]
  const params: Record<string, unknown> = { biennium }

  if (onlyActive) where.push('b.active = 1')
  if (search?.trim()) {
    where.push("(b.bill_id LIKE @q OR b.short_description LIKE @q OR b.long_description LIKE @q)")
    params.q = `%${search.trim()}%`
  }
  if (committee) {
    where.push(`
      EXISTS (
        SELECT 1
        FROM bills bf
        JOIN sponsors s ON s.biennium = bf.biennium AND s.bill_id = bf.bill_id
        WHERE bf.biennium = b.biennium
          AND bf.bill_number = b.bill_number
          AND s.sponsor_entity_type = 'committee'
          AND s.sponsor_name = @committee_name
      )
    `)
    params.committee_name = committee
  }
  if (governorStage) {
    where.push(`
      CASE
        WHEN go.vetoed       = 1 THEN 'Governor Vetoed'
        WHEN go.partial_veto = 1 THEN 'Governor Partial Veto'
        WHEN go.signed       = 1 THEN 'Governor Signed'
        ELSE 'Has not reached governor'
      END = @governor_stage
    `)
    params.governor_stage = governorStage
  }
  if (topics && topics.length > 0 && tableExists('v_bill_topics')) {
    const topicPlaceholders = topics.map((_, i) => `@topic_${i}`).join(', ')
    where.push(`
      EXISTS (
        SELECT 1 FROM v_bill_topics vbt
        WHERE vbt.biennium = b.biennium
          AND vbt.bill_number = b.bill_number
          AND vbt.topic IN (${topicPlaceholders})
      )
    `)
    topics.forEach((t, i) => { params[`topic_${i}`] = t })
  }

  return { where, params }
}

function sponsorItemsForBills(
  biennium: string,
  billIds: string[],
  preferLegislators: boolean,
): Record<string, SponsorItem[]> {
  if (!billIds.length) return {}
  const placeholders = billIds.map((_, i) => `@bill_id_${i}`).join(',')
  const params: Record<string, unknown> = { biennium }
  billIds.forEach((id, i) => { params[`bill_id_${i}`] = id })

  const rows = all<{
    bill_id: string
    sponsor_id: number
    sponsor_name: string
    sponsor_entity_type: string
    sponsor_order: number
  }>(
    `
    SELECT
      s.bill_id,
      s.sponsor_id,
      s.sponsor_name,
      COALESCE(s.sponsor_entity_type, 'unknown') AS sponsor_entity_type,
      MIN(COALESCE(s.sponsor_order, 9999)) AS sponsor_order
    FROM sponsors s
    WHERE s.biennium = @biennium
      AND s.bill_id IN (${placeholders})
    GROUP BY
      s.bill_id,
      s.sponsor_id,
      s.sponsor_name,
      COALESCE(s.sponsor_entity_type, 'unknown')
    ORDER BY s.bill_id, sponsor_order, s.sponsor_name
    `,
    params,
  )

  const out: Record<string, SponsorItem[]> = {}
  for (const r of rows) {
    ;(out[r.bill_id] ??= []).push({
      sponsor_id: r.sponsor_id,
      sponsor_name: r.sponsor_name,
      sponsor_entity_type: r.sponsor_entity_type,
    })
  }

  if (preferLegislators) {
    for (const [billId, items] of Object.entries(out)) {
      const legislators = items.filter((x) => x.sponsor_entity_type === 'legislator')
      if (legislators.length) out[billId] = legislators
    }
  }

  return out
}

export const sqliteDataClient: DataClient = {
  health() {
    return { status: 'ok' }
  },

  listBiennia() {
    const rows = all<{ biennium: string | null }>('SELECT DISTINCT biennium FROM bills ORDER BY biennium DESC')
    return rows.map((r) => r.biennium).filter((x): x is string => !!x)
  },

  listCommitteesForFilter(biennium) {
    const rows = all<{ sponsor_name: string | null }>(
      `
      SELECT DISTINCT sponsor_name
      FROM sponsors
      WHERE biennium = @biennium AND sponsor_entity_type = 'committee'
      ORDER BY sponsor_name
      `,
      { biennium },
    )
    return rows.map((r) => r.sponsor_name).filter((x): x is string => !!x)
  },

  listTopicsForFilter(biennium) {
    if (!tableExists('v_bill_topics')) return []
    return all<{ topic: string; bill_count: number }>(
      `
      SELECT topic, COUNT(DISTINCT bill_number) AS bill_count
      FROM v_bill_topics
      WHERE biennium = @biennium AND topic IS NOT NULL
      GROUP BY topic
      ORDER BY bill_count DESC
      `,
      { biennium },
    )
  },

  billTopicTags(biennium, billNumber) {
    if (!tableExists('v_bill_topics')) return []
    const rows = all<{ topic: string }>(
      `
      SELECT DISTINCT topic
      FROM v_bill_topics
      WHERE biennium = @biennium AND bill_number = @bill_number AND topic IS NOT NULL
      ORDER BY topic
      `,
      { biennium, bill_number: billNumber },
    )
    return rows.map((r) => r.topic)
  },

  search({ biennium, q, limit }) {
    const term = `%${q}%`
    const cleaned = q.trim()
    // Word-boundary patterns so "rent" doesn't match "parental" or "apprentice".
    // SQLite LIKE has no regex, so we enumerate the boundary characters that
    // actually precede words in WA bill descriptions.
    const boundary = {
      pfx: `${cleaned}%`,
      sp: `% ${cleaned}%`,
      slash: `%/${cleaned}%`,
      dash: `%-${cleaned}%`,
      paren: `%(${cleaned}%`,
      quote: `%"${cleaned}%`,
    }
    const descMatch = (col: string) =>
      `(${col} LIKE @pfx OR ${col} LIKE @sp OR ${col} LIKE @slash OR ${col} LIKE @dash OR ${col} LIKE @paren OR ${col} LIKE @quote)`
    // One row per bill family (canonical = shortest bill_id), matching if ANY
    // variant matches — mirrors how the bills list treats a "bill".
    const bills = all<SearchResults['bills'][number]>(
      `
      WITH matched_families AS (
        SELECT DISTINCT b.bill_number
        FROM bills b
        WHERE b.biennium = @biennium
          AND b.bill_id NOT LIKE 'SGA%'
          AND (
            b.bill_id LIKE @q
            OR ${descMatch('b.short_description')}
            OR ${descMatch('b.long_description')}
          )
      ),
      canonical AS (
        SELECT
          b.bill_number,
          b.bill_id,
          b.short_description,
          COUNT(*) OVER (PARTITION BY b.bill_number) AS variants,
          ROW_NUMBER() OVER (PARTITION BY b.bill_number ORDER BY LENGTH(b.bill_id), b.bill_id) AS rn
        FROM bills b
        JOIN matched_families mf ON mf.bill_number = b.bill_number
        WHERE b.biennium = @biennium
      )
      SELECT bill_number, bill_id, short_description, variants
      FROM canonical
      WHERE rn = 1
      ORDER BY bill_number
      LIMIT @limit
      `,
      { biennium, q: term, limit, ...boundary },
    )
    // Full-text tier: matches inside actual bill text (FTS5). Excludes families
    // the title tier already found so results don't duplicate. Guarded so
    // search works unchanged when the index hasn't been built yet.
    let textMatches: SearchResults['text_matches'] = []
    if (tableExists('bill_text_fts')) {
      // Quote each token so user input can't hit FTS5 query syntax (AND/OR/NEAR/*).
      const ftsQuery = cleaned
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => `"${t.replace(/"/g, '')}"`)
        .join(' ')
      if (ftsQuery) {
        const titleHits = new Set(bills.map((b) => b.bill_number))
        try {
          const rows = all<{ bill_number: number; bill_id: string; short_description: string | null; snippet: string | null }>(
            `
            SELECT
              f.bill_number,
              f.bill_id,
              NULLIF(f.title, '') AS short_description,
              snippet(bill_text_fts, 6, '[[', ']]', ' … ', 14) AS snippet
            FROM bill_text_fts f
            WHERE bill_text_fts MATCH @match
              AND f.biennium = @biennium
            ORDER BY rank
            LIMIT @limit
            `,
            { match: ftsQuery, biennium, limit },
          )
          textMatches = rows.filter((r) => !titleHits.has(r.bill_number))
        } catch {
          // Malformed FTS query (edge-case input) — fall back to title-only results.
          textMatches = []
        }
      }
    }
    const legislators = all<SearchResults['legislators'][number]>(
      `
      SELECT legislator_id, long_name, party, district
      FROM legislators
      WHERE biennium = @biennium
        AND (name LIKE @q OR long_name LIKE @q)
      ORDER BY long_name
      LIMIT @limit
      `,
      { biennium, q: term, limit },
    )
    const committees = all<SearchResults['committees'][number]>(
      `
      SELECT committee_id, agency, name
      FROM committees
      WHERE biennium = @biennium
        AND (name LIKE @q OR long_name LIKE @q)
      ORDER BY name
      LIMIT @limit
      `,
      { biennium, q: term, limit },
    )
    return { bills, text_matches: textMatches, legislators, committees }
  },

  homeSummary({ biennium, limit }) {
    const latestIntroduced = all<any>(
      `
      WITH ranked AS (
        SELECT
          b.biennium,
          b.bill_number,
          b.bill_id,
          b.short_description AS bill_name,
          COALESCE(NULLIF(b.long_description, ''), b.short_description, b.legal_title) AS bill_summary,
          MIN(b.introduced_date) OVER (PARTITION BY b.biennium, b.bill_number) AS first_introduced_date,
          ROW_NUMBER() OVER (
            PARTITION BY b.biennium, b.bill_number
            ORDER BY COALESCE(b.introduced_date, '9999-12-31') ASC, LENGTH(b.bill_id) ASC, b.bill_id ASC
          ) AS rn_first
        FROM bills b
        WHERE b.biennium = @biennium
          AND b.bill_id NOT LIKE 'SGA%'
      )
      SELECT bill_number, bill_id, bill_name, bill_summary, first_introduced_date AS action_date
      FROM ranked
      WHERE rn_first = 1
      ORDER BY COALESCE(action_date, '') DESC, bill_number DESC
      LIMIT @limit
      `,
      { biennium, limit },
    )

    const outcomeBreakdown = all<{ governor_stage: string; bills: number }>(
      `
      SELECT governor_stage, COUNT(*) AS bills
      FROM v_bill_latest_outcomes
      WHERE biennium = @biennium
      GROUP BY governor_stage
      ORDER BY governor_stage
      `,
      { biennium },
    )

    const governorFeed = all<any>(
      `
      SELECT
        o.outcome_date AS action_date,
        CASE o.outcome_type
          WHEN 'governor_signed' THEN 'Signed by Governor'
          WHEN 'governor_vetoed' THEN 'Vetoed by Governor'
          WHEN 'governor_partial_veto' THEN 'Partially Vetoed by Governor'
          ELSE o.outcome_type
        END AS action,
        o.outcome_type,
        o.bill_id,
        b.bill_number,
        b.short_description AS bill_name,
        COALESCE(NULLIF(b.long_description, ''), b.short_description, b.legal_title) AS bill_summary
      FROM bill_outcomes o
      JOIN bills b ON b.biennium = o.biennium AND b.bill_id = o.bill_id
      WHERE o.biennium = @biennium
        AND o.outcome_type IN ('governor_signed', 'governor_vetoed', 'governor_partial_veto')
      ORDER BY COALESCE(o.outcome_date, '') DESC, o.bill_id
      LIMIT @limit
      `,
      { biennium, limit },
    )

    const introducedTrend = all<{ date: string; bills: number }>(
      `
      SELECT introduced_date AS date, COUNT(*) AS bills
      FROM bills
      WHERE biennium = @biennium AND introduced_date IS NOT NULL
      GROUP BY introduced_date
      ORDER BY introduced_date
      `,
      { biennium },
    )

    const introducedSponsors = sponsorItemsForBills(
      biennium,
      latestIntroduced.map((r: any) => r.bill_id).filter(Boolean),
      true,
    )
    const governorSponsors = sponsorItemsForBills(
      biennium,
      governorFeed.map((r: any) => r.bill_id).filter(Boolean),
      false,
    )

    for (const row of latestIntroduced) {
      const items = introducedSponsors[row.bill_id] ?? []
      row.sponsor_items = items
      row.sponsors = items.map((x) => x.sponsor_name).join(', ')
    }
    for (const row of governorFeed) {
      const items = governorSponsors[row.bill_id] ?? []
      row.sponsor_items = items
      row.sponsors = items.map((x) => x.sponsor_name).join(', ')
    }

    return {
      latest_introduced: latestIntroduced,
      governor_feed: governorFeed,
      outcome_breakdown: outcomeBreakdown,
      introduced_trend: introducedTrend,
    } satisfies HomeSummary
  },

  latestBillActivity({ biennium }) {
    return one<LatestBillActivity>(
      `
      WITH latest_event AS (
        SELECT
          e.event_key,
          e.biennium,
          e.bill_id,
          e.action_date,
          e.status,
          e.history_line,
          e.ingested_at
        FROM bill_status_events e
        WHERE e.biennium = @biennium
        ORDER BY COALESCE(e.action_date, '') DESC, COALESCE(e.ingested_at, '') DESC, e.event_key DESC
        LIMIT 1
      )
      SELECT
        le.action_date,
        le.status,
        le.history_line,
        le.bill_id,
        b.bill_number,
        b.short_description AS bill_name,
        COALESCE(NULLIF(b.long_description, ''), b.short_description, b.legal_title) AS bill_summary
      FROM latest_event le
      JOIN bills b ON b.biennium = le.biennium AND b.bill_id = le.bill_id
      LIMIT 1
      `,
      { biennium },
    ) ?? null
  },

  sessionStats(biennium) {
    return one<{ total_bills: number; bills_signed: number; bills_vetoed: number; introduced_this_week: number; upcoming_meetings: number }>(
      `SELECT
        (SELECT COUNT(DISTINCT bill_number) FROM bills WHERE biennium = @biennium AND bill_id NOT LIKE 'SGA%') AS total_bills,
        (SELECT COUNT(DISTINCT b.bill_number)
         FROM bills b JOIN bill_outcomes o ON o.biennium = b.biennium AND o.bill_id = b.bill_id
         WHERE b.biennium = @biennium AND o.outcome_type = 'governor_signed') AS bills_signed,
        (SELECT COUNT(DISTINCT b.bill_number)
         FROM bills b JOIN bill_outcomes o ON o.biennium = b.biennium AND o.bill_id = b.bill_id
         WHERE b.biennium = @biennium AND o.outcome_type IN ('governor_vetoed','governor_partial_veto')) AS bills_vetoed,
        (SELECT COUNT(DISTINCT bill_number) FROM bills
         WHERE biennium = @biennium AND introduced_date >= date('now','-7 days')) AS introduced_this_week,
        (SELECT COUNT(*) FROM committee_meetings
         WHERE meeting_date >= date('now') AND meeting_date <= date('now','+7 days')) AS upcoming_meetings`,
      { biennium },
    ) ?? { total_bills: 0, bills_signed: 0, bills_vetoed: 0, introduced_this_week: 0, upcoming_meetings: 0 }
  },

  listAppointments({ biennium, search, committee, status }) {
    const where: string[] = ["b.biennium = @biennium", "b.bill_id LIKE 'SGA%'"]
    const params: Record<string, unknown> = { biennium }

    if (search?.trim()) {
      where.push('b.short_description LIKE @q')
      params.q = `%${search.trim()}%`
    }
    if (committee) {
      where.push('bc.history_text LIKE @committee_q')
      params.committee_q = `%${committee}%`
    }
    if (status === 'Confirmed') {
      where.push("e.status LIKE 'SConfirmed%'")
    } else if (status === 'Returned to Rules') {
      where.push("e.status LIKE 'SRules%'")
    } else if (status === 'Pending') {
      where.push("e.status NOT LIKE 'SConfirmed%' AND e.status NOT LIKE 'SRules%'")
    }

    return all<AppointmentItem>(
      `
      SELECT
        b.bill_id,
        b.bill_number,
        b.short_description AS nominee,
        b.introduced_date,
        TRIM(REPLACE(REPLACE(bc.history_text, 'First reading, referred to ', ''), '.', '')) AS committee,
        CASE
          WHEN e.status LIKE 'SConfirmed%' THEN 'Confirmed'
          WHEN e.status LIKE 'SRules%'     THEN 'Returned to Rules'
          ELSE                                  'Pending'
        END AS confirmation_status,
        CASE WHEN e.status LIKE 'SConfirmed%' THEN e.action_date ELSE NULL END AS confirmed_date,
        CAST(NULLIF(TRIM(SUBSTR(e.history_line,
          INSTR(e.history_line, 'yeas, ') + 6,
          INSTR(e.history_line, ';') - INSTR(e.history_line, 'yeas, ') - 6
        )), '') AS INTEGER) AS yeas,
        CAST(NULLIF(TRIM(SUBSTR(e.history_line,
          INSTR(e.history_line, 'nays, ') + 6,
          INSTR(SUBSTR(e.history_line, INSTR(e.history_line, 'nays, ')), ';') - 1
        )), '') AS INTEGER) AS nays
      FROM bills b
      LEFT JOIN (
        -- One row per appointment: the first referral. Guards against
        -- duplicate 1st-Reading category rows multiplying results.
        SELECT biennium, bill_id, history_text,
               ROW_NUMBER() OVER (PARTITION BY biennium, bill_id ORDER BY action_date) AS rn
        FROM bill_categories
        WHERE category = '1st Reading'
      ) bc
        ON bc.biennium = b.biennium AND bc.bill_id = b.bill_id AND bc.rn = 1
      LEFT JOIN bill_status_current e
        ON e.biennium = b.biennium AND e.bill_id = b.bill_id
      WHERE ${where.join(' AND ')}
      ORDER BY b.bill_number DESC
      `,
      params,
    )
  },

  billList({ biennium, search, onlyActive = false, committee, governorStage, topics, limit, offset }) {
    const { where, params } = buildBillListFilters({ biennium, search, onlyActive, committee, governorStage, topics })
    params.limit = limit
    params.offset = offset

    const rows = all<Omit<BillFeedItem, 'topics'>>(
      `
      WITH gov_outcomes AS (
        -- Single join + conditional aggregation replaces 3 correlated EXISTS per row (~200x faster)
        SELECT bv.biennium, bv.bill_number,
          MAX(CASE WHEN o.outcome_type = 'governor_vetoed'       THEN 1 ELSE 0 END) AS vetoed,
          MAX(CASE WHEN o.outcome_type = 'governor_partial_veto' THEN 1 ELSE 0 END) AS partial_veto,
          MAX(CASE WHEN o.outcome_type = 'governor_signed'       THEN 1 ELSE 0 END) AS signed
        FROM bills bv
        JOIN bill_outcomes o ON o.biennium = bv.biennium AND o.bill_id = bv.bill_id
        WHERE bv.biennium = @biennium
        GROUP BY bv.biennium, bv.bill_number
      ),
      ranked AS (
        SELECT
          b.biennium,
          b.bill_number,
          b.bill_id,
          b.short_description,
          b.introduced_date,
          b.active,
          cs.action_date AS current_action_date,
          cs.status AS current_status,
          cs.history_line AS current_history_line,
          ROW_NUMBER() OVER (
            PARTITION BY b.biennium, b.bill_number
            ORDER BY COALESCE(cs.action_date, b.introduced_date) DESC, b.bill_id
          ) AS rn,
          COUNT(*) OVER (PARTITION BY b.biennium, b.bill_number) AS variants,
          CASE
            WHEN go.vetoed       = 1 THEN 'Governor Vetoed'
            WHEN go.partial_veto = 1 THEN 'Governor Partial Veto'
            WHEN go.signed       = 1 THEN 'Governor Signed'
            ELSE 'Has not reached governor'
          END AS governor_stage
        FROM bills b
        LEFT JOIN bill_status_current cs ON cs.biennium = b.biennium AND cs.bill_id = b.bill_id
        LEFT JOIN gov_outcomes go ON go.biennium = b.biennium AND go.bill_number = b.bill_number
        WHERE ${where.join(' AND ')}
      )
      SELECT
        biennium, bill_number, bill_id, short_description, introduced_date, active,
        current_action_date, current_status, current_history_line, variants, governor_stage
      FROM ranked
      WHERE rn = 1
      ORDER BY COALESCE(current_action_date, introduced_date) DESC, bill_number DESC
      LIMIT @limit OFFSET @offset
      `,
      params,
    )

    // Batch topic tags for the whole page in one view query (~20ms) instead of
    // the former one-request-per-bill N+1 (~400ms each through HTTP).
    const topicsByBill = new Map<number, string[]>()
    if (rows.length && tableExists('v_bill_topics')) {
      const placeholders = rows.map((_, i) => `@bn_${i}`).join(', ')
      const topicParams: Record<string, unknown> = { biennium }
      rows.forEach((r, i) => { topicParams[`bn_${i}`] = r.bill_number })
      const topicRows = all<{ bill_number: number; topic: string }>(
        `
        SELECT DISTINCT bill_number, topic
        FROM v_bill_topics
        WHERE biennium = @biennium AND bill_number IN (${placeholders}) AND topic IS NOT NULL
        ORDER BY bill_number, topic
        `,
        topicParams,
      )
      for (const t of topicRows) {
        const list = topicsByBill.get(t.bill_number) ?? []
        list.push(t.topic)
        topicsByBill.set(t.bill_number, list)
      }
    }
    return rows.map((r) => ({ ...r, topics: topicsByBill.get(r.bill_number) ?? [] }))
  },

  billListTotal({ biennium, search, onlyActive = false, committee, governorStage, topics }) {
    const { where, params } = buildBillListFilters({ biennium, search, onlyActive, committee, governorStage, topics })
    const row = one<{ total: number }>(
      `
      WITH gov_outcomes AS (
        SELECT bv.biennium, bv.bill_number,
          MAX(CASE WHEN o.outcome_type = 'governor_vetoed'       THEN 1 ELSE 0 END) AS vetoed,
          MAX(CASE WHEN o.outcome_type = 'governor_partial_veto' THEN 1 ELSE 0 END) AS partial_veto,
          MAX(CASE WHEN o.outcome_type = 'governor_signed'       THEN 1 ELSE 0 END) AS signed
        FROM bills bv
        JOIN bill_outcomes o ON o.biennium = bv.biennium AND o.bill_id = bv.bill_id
        WHERE bv.biennium = @biennium
        GROUP BY bv.biennium, bv.bill_number
      )
      SELECT COUNT(DISTINCT b.bill_number) AS total
      FROM bills b
      LEFT JOIN gov_outcomes go ON go.biennium = b.biennium AND go.bill_number = b.bill_number
      WHERE ${where.join(' AND ')}
      `,
      params,
    )
    return row?.total ?? 0
  },

  billDetailCore({ biennium, billNumber, includeTextAssets = false }) {
    const variants = all<any>(
      `
      SELECT bill_id, short_description, long_description, legal_title, introduced_date, active
      FROM bills
      WHERE biennium = @biennium AND bill_number = @bill_number
      ORDER BY bill_id
      `,
      { biennium, bill_number: billNumber },
    )
    if (!variants.length) return null

    const statusEventsHasChamber = tableHasColumn('bill_status_events', 'status_chamber')
    let statusEvents = all<any>(
      `
      SELECT bill_id, action_date, status, history_line${
        statusEventsHasChamber ? ', status_chamber' : ', NULL AS status_chamber'
      }
      , ingested_at
      FROM bill_status_events
      WHERE biennium = @biennium
        AND bill_id IN (SELECT bill_id FROM bills WHERE biennium = @biennium AND bill_number = @bill_number)
      ORDER BY action_date, history_line, COALESCE(ingested_at, ''), bill_id
      `,
      { biennium, bill_number: billNumber },
    )
    statusEvents = dedupeStatusEventsForDisplay(statusEvents).map(({ ingested_at: _ingestedAt, ...row }) => row)
    const categories = all<any>(
      `
      SELECT action_date, category, history_text, agency
      FROM bill_categories
      WHERE biennium = @biennium AND bill_number = @bill_number
      ORDER BY action_date
      `,
      { biennium, bill_number: billNumber },
    )
    const sponsors = all<any>(
      `
      SELECT
        s.sponsor_id,
        s.sponsor_name,
        s.sponsor_entity_type,
        s.sponsor_type,
        s.is_primary,
        l.legislator_photo_link AS sponsor_photo_link
      FROM sponsors s
      LEFT JOIN legislators l
        ON l.legislator_id = s.sponsor_id
       AND l.biennium = s.biennium
       AND s.sponsor_entity_type = 'legislator'
      WHERE s.biennium = @biennium
        AND s.bill_id IN (SELECT bill_id FROM bills WHERE biennium = @biennium AND bill_number = @bill_number)
      ORDER BY s.sponsor_entity_type, s.sponsor_type, s.sponsor_name
      `,
      { biennium, bill_number: billNumber },
    )
    const rollCallSessions = all<any>(
      `
      SELECT
        rc.roll_call_key,
        rc.vote_date,
        rc.agency,
        rc.motion,
        rc.sequence_number,
        COALESCE(rc.yea_count, 0) AS yea,
        COALESCE(rc.nay_count, 0) AS nay,
        COALESCE(rc.absent_count, 0) AS absent,
        COALESCE(rc.excused_count, 0) AS excused
      FROM roll_calls rc
      WHERE rc.biennium = @biennium
        AND rc.bill_id IN (SELECT bill_id FROM bills WHERE biennium = @biennium AND bill_number = @bill_number)
      ORDER BY COALESCE(rc.vote_date, '') DESC, COALESCE(rc.sequence_number, 0) DESC, CASE COALESCE(rc.agency, '')
        WHEN 'House' THEN 0
        WHEN 'Senate' THEN 1
        ELSE 2
      END
      `,
      { biennium, bill_number: billNumber },
    )
    const voteSessionRows = rollCallSessions as Array<{
      roll_call_key: string
      vote_date: string | null
      agency: string | null
      motion: string | null
      sequence_number: number | null
      yea: number
      nay: number
      absent: number
      excused: number
    }>
    let voteSessions: any[] = voteSessionRows.map((rc) => ({
      ...rc,
      other: 0,
      total: Number(rc.yea ?? 0) + Number(rc.nay ?? 0) + Number(rc.absent ?? 0) + Number(rc.excused ?? 0),
      votes: [],
    }))
    if (voteSessionRows.length) {
      const placeholders = voteSessionRows.map((_, i) => `@rc_${i}`).join(', ')
      const voteParams: Record<string, unknown> = { biennium }
      voteSessionRows.forEach((rc, i) => { voteParams[`rc_${i}`] = rc.roll_call_key })
      const voteRows = all<any>(
        `
        SELECT
          v.roll_call_key,
          v.member_id,
          COALESCE(l.long_name, v.name) AS name,
          v.vote,
          l.party
        FROM votes v
        LEFT JOIN legislators l
          ON l.legislator_id = v.member_id
         AND l.biennium = @biennium
        WHERE v.roll_call_key IN (${placeholders})
        ORDER BY v.roll_call_key, CASE LOWER(COALESCE(v.vote, ''))
          WHEN 'yea' THEN 0
          WHEN 'nay' THEN 1
          WHEN 'absent' THEN 2
          WHEN 'excused' THEN 3
          ELSE 4
        END, COALESCE(l.long_name, v.name)
        `,
        voteParams,
      )
      const byRollCall = new Map<string, any[]>()
      for (const row of voteRows) {
        const key = String(row.roll_call_key)
        ;(byRollCall.get(key) ?? byRollCall.set(key, []).get(key)!).push({
          member_id: row.member_id ?? null,
          name: row.name ?? null,
          vote: row.vote ?? null,
          party: row.party ?? null,
        })
      }
      voteSessions = voteSessions.map((session) => {
        const votes = byRollCall.get(String(session.roll_call_key)) ?? []
        const other = votes.reduce((count, v) => {
          const val = String(v.vote ?? '').toLowerCase()
          return ['yea', 'nay', 'absent', 'excused'].includes(val) ? count : count + 1
        }, 0)
        return {
          ...session,
          votes,
          other,
          total: Number(session.yea ?? 0) + Number(session.nay ?? 0) + Number(session.absent ?? 0) + Number(session.excused ?? 0) + other,
        }
      })
    }
    const voteSummary = voteSessions.map(({ votes, roll_call_key, ...rest }) => rest)
    let documents = all<any>(
      `
      SELECT bill_id, document_class, name, htm_url, pdf_url
      FROM documents
      WHERE biennium = @biennium
        AND bill_id IN (SELECT bill_id FROM bills WHERE biennium = @biennium AND bill_number = @bill_number)
      ORDER BY document_class, name
      `,
      { biennium, bill_number: billNumber },
    )
    documents = uniqueBy(
      documents,
      (d) => [
        String(d.document_class ?? ''),
        String(d.name ?? ''),
        String(d.htm_url ?? ''),
        String(d.pdf_url ?? ''),
      ].join('|'),
    )
    let amendmentsMeta = all<any>(
      `
      SELECT bill_id, name, floor_number, sponsor_name, type, description, floor_action, floor_action_date, htm_url, pdf_url
      FROM amendments
      WHERE biennium = @biennium
        AND bill_id IN (SELECT bill_id FROM bills WHERE biennium = @biennium AND bill_number = @bill_number)
      ORDER BY COALESCE(floor_action_date, ''), name, bill_id
      `,
      { biennium, bill_number: billNumber },
    )
    amendmentsMeta = uniqueBy(
      amendmentsMeta,
      (a) => [
        String(a.name ?? ''),
        String(a.htm_url ?? ''),
        String(a.pdf_url ?? ''),
        String(a.bill_id ?? ''),
      ].join('|'),
    )
    const outcome = one<{ governor_stage: string }>(
      `
      SELECT governor_stage
      FROM v_bill_latest_outcomes
      WHERE biennium = @biennium AND bill_number = @bill_number
      LIMIT 1
      `,
      { biennium, bill_number: billNumber },
    )

    let fullBillText: string | null = null
    let sourceTextLinks: any[] = []
    let amendmentDiffs: any[] = []
    let versionDiffs: any[] = []
    let textVersions: any[] = []
    let textAssetsLoaded = false

    if (includeTextAssets && tableExists('bill_text_versions') && tableExists('bill_text_diffs')) {
      textVersions = all<any>(
        `
        SELECT source_type, source_key, source_label, source_url, extracted_text, extracted_at, bill_id
        FROM bill_text_versions
        WHERE biennium = @biennium
          AND bill_id IN (SELECT bill_id FROM bills WHERE biennium = @biennium AND bill_number = @bill_number)
        ORDER BY bill_id, CASE source_type WHEN 'document' THEN 0 ELSE 1 END, source_label
        `,
        { biennium, bill_number: billNumber },
      )

      const versionByKey = new Map<string, any>()
      for (const tv of textVersions) versionByKey.set(String(tv.source_key), tv)

      const uniqueBillDocVersions = uniqueBy(
        textVersions.filter((tv) => tv.source_type === 'document' && tv.extracted_text),
        (tv) => [String(tv.source_label ?? ''), String(tv.source_url ?? ''), String(tv.extracted_text ?? '')].join('|'),
      ).sort((a, b) => billDocVersionOrderKey(a).localeCompare(billDocVersionOrderKey(b)))

      const versionRankByKey = new Map<string, number>()
      uniqueBillDocVersions.forEach((tv, i) => versionRankByKey.set(String(tv.source_key), i))

      sourceTextLinks = textVersions.map((tv) => ({
        source_type: tv.source_type,
        source_key: tv.source_key,
        bill_id: tv.bill_id,
        source_class: tv.source_type === 'document' ? 'Bill' : 'Amendment',
        source_label: tv.source_label,
        htm_url: typeof tv.source_url === 'string' && tv.source_url.endsWith('.htm') ? tv.source_url : null,
        pdf_url: typeof tv.source_url === 'string' && tv.source_url.endsWith('.pdf') ? tv.source_url : null,
      }))

      const baseDoc = uniqueBillDocVersions[0] ?? textVersions.find((tv) => tv.source_type === 'document' && tv.extracted_text)
      fullBillText = baseDoc?.extracted_text ?? null

      const persistedDiffs = all<any>(
        `
        SELECT bill_id, from_source_key, to_source_key, diff_text, generated_at
        FROM bill_text_diffs
        WHERE biennium = @biennium
          AND bill_id IN (SELECT bill_id FROM bills WHERE biennium = @biennium AND bill_number = @bill_number)
        ORDER BY bill_id, generated_at DESC
        `,
        { biennium, bill_number: billNumber },
      )

      for (const d of persistedDiffs) {
        const fromV = versionByKey.get(String(d.from_source_key))
        const toV = versionByKey.get(String(d.to_source_key))
        if (!toV) continue
        if (fromV?.source_type === 'document' && toV.source_type === 'document') {
          const fromRank = versionRankByKey.get(String(d.from_source_key))
          const toRank = versionRankByKey.get(String(d.to_source_key))
          if (fromRank == null || toRank == null || fromRank >= toRank) continue
          versionDiffs.push({
            bill_id: d.bill_id,
            from_source_key: d.from_source_key,
            to_source_key: d.to_source_key,
            from_label: fromV?.source_label,
            to_label: toV?.source_label,
            diff_text: d.diff_text,
            generated_at: d.generated_at,
            _from_rank: fromRank,
            _to_rank: toRank,
          })
          continue
        }
        if (toV.source_type === 'amendment') {
          amendmentDiffs.push({
            bill_id: d.bill_id,
            amendment_source_key: d.to_source_key,
            amendment_label: toV.source_label,
            base_source_key: d.from_source_key,
            base_source_label: fromV?.source_label,
            diff_text: d.diff_text,
            generated_at: d.generated_at,
          })
        }
      }

      versionDiffs = uniqueBy(
        versionDiffs,
        (d) => [
          String(d.from_label ?? d.from_source_key ?? ''),
          String(d.to_label ?? d.to_source_key ?? ''),
          String(d.diff_text ?? ''),
        ].join('|'),
      ).sort((a, b) => {
        const aFrom = Number(a._from_rank ?? 0)
        const bFrom = Number(b._from_rank ?? 0)
        if (aFrom !== bFrom) return aFrom - bFrom
        const aTo = Number(a._to_rank ?? 0)
        const bTo = Number(b._to_rank ?? 0)
        return aTo - bTo
      }).map(({ _from_rank, _to_rank, ...rest }) => rest)

      amendmentDiffs = uniqueBy(
        amendmentDiffs,
        (d) => [
          String(d.amendment_label ?? d.amendment_source_key ?? ''),
          String(d.base_source_label ?? d.base_source_key ?? ''),
          String(d.diff_text ?? ''),
        ].join('|'),
      )

      textAssetsLoaded = textVersions.some((tv) => !!tv.extracted_text) || persistedDiffs.length > 0
    }

    return {
      biennium,
      bill_number: billNumber,
      governor_stage: outcome?.governor_stage ?? 'Has not reached governor',
      variants,
      status_events: statusEvents,
      categories,
      sponsors,
      vote_summary: voteSummary,
      vote_sessions: voteSessions,
      documents,
      amendments_meta: amendmentsMeta,
      full_bill_text: fullBillText,
      source_text_links: sourceTextLinks,
      amendment_diffs: amendmentDiffs,
      version_diffs: versionDiffs,
      text_versions: textVersions,
      text_assets_loaded: textAssetsLoaded,
      ...(() => {
        const generated = getAiSummary('bill', `${biennium}:${billNumber}`)
        return {
          ai_summary: generated?.summary ?? 'AI summary not yet generated for this bill.',
          ai_summary_meta: generated
            ? { model: generated.model, generated_at: generated.generated_at }
            : null,
        }
      })(),
    } satisfies BillDetail
  },

  legislators({ biennium, limit, offset, search, chamber, party, district }) {
    const where: string[] = ['l.biennium = @biennium']
    const params: Record<string, unknown> = { biennium, limit, offset }
    if (search?.trim()) {
      where.push('(l.name LIKE @q OR l.long_name LIKE @q)')
      params.q = `%${search.trim()}%`
    }
    if (chamber?.trim()) {
      where.push('l.agency = @chamber')
      params.chamber = chamber.trim()
    }
    if (party?.trim()) {
      where.push('l.party = @party')
      params.party = party.trim()
    }
    if (district?.trim()) {
      where.push('l.district = @district')
      params.district = district.trim()
    }
    return all<LegislatorListItem>(
      `
      WITH sponsor_counts AS (
        SELECT
          s.sponsor_id AS legislator_id,
          COUNT(DISTINCT s.bill_id) AS sponsored_bills,
          COUNT(DISTINCT CASE
            WHEN s.is_primary = 1 OR LOWER(COALESCE(s.sponsor_type, '')) = 'primary' THEN s.bill_id
          END) AS prime_sponsored,
          COUNT(DISTINCT CASE
            WHEN NOT (s.is_primary = 1 OR LOWER(COALESCE(s.sponsor_type, '')) = 'primary') THEN s.bill_id
          END) AS co_sponsored
        FROM sponsors s
        WHERE s.biennium = @biennium
          AND s.sponsor_entity_type = 'legislator'
        GROUP BY s.sponsor_id
      ),
      vote_counts AS (
        SELECT v.member_id AS legislator_id, COUNT(*) AS total_votes
        FROM votes v
        JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
        WHERE rc.biennium = @biennium
        GROUP BY v.member_id
      ),
      committee_counts AS (
        SELECT cm.legislator_id, COUNT(DISTINCT cm.committee_id) AS committees
        FROM committee_memberships cm
        WHERE cm.biennium = @biennium
        GROUP BY cm.legislator_id
      )
      SELECT
        l.legislator_id,
        l.long_name,
        l.agency,
        l.party,
        l.district,
        COALESCE(sc.sponsored_bills, 0) AS sponsored_bills,
        COALESCE(sc.prime_sponsored, 0) AS prime_sponsored,
        COALESCE(sc.co_sponsored, 0) AS co_sponsored,
        COALESCE(vc.total_votes, 0) AS total_votes,
        COALESCE(cc.committees, 0) AS committees
      FROM legislators l
      LEFT JOIN sponsor_counts sc ON sc.legislator_id = l.legislator_id
      LEFT JOIN vote_counts vc ON vc.legislator_id = l.legislator_id
      LEFT JOIN committee_counts cc ON cc.legislator_id = l.legislator_id
      WHERE ${where.join(' AND ')}
      ORDER BY prime_sponsored DESC, sponsored_bills DESC, total_votes DESC, l.long_name
      LIMIT @limit OFFSET @offset
      `,
      params,
    )
  },

  legislatorDetail({ legislatorId }) {
    const profile = one<any>(
      `
      WITH latest_profile AS (
        SELECT
          l.legislator_id,
          l.biennium,
          l.name,
          l.long_name,
          l.agency,
          l.party,
          l.district,
          l.legislator_photo_link,
          l.phone,
          l.email
        FROM legislators l
        WHERE l.legislator_id = @legislator_id
        ORDER BY l.biennium DESC
        LIMIT 1
      )
      SELECT
        lp.legislator_id,
        lp.biennium,
        lp.name,
        lp.long_name,
        lp.agency,
        lp.party,
        lp.district,
        lp.legislator_photo_link,
        lp.phone,
        lp.email,
        COALESCE((
          SELECT COUNT(DISTINCT s.bill_id)
          FROM sponsors s
          WHERE s.sponsor_id = lp.legislator_id
            AND s.biennium = lp.biennium
            AND s.sponsor_entity_type = 'legislator'
        ), 0) AS sponsored_bills,
        COALESCE((
          SELECT COUNT(DISTINCT s.biennium)
          FROM sponsors s
          WHERE s.sponsor_id = lp.legislator_id
            AND s.sponsor_entity_type = 'legislator'
        ), 0) AS sponsor_biennia,
        COALESCE((
          SELECT COUNT(*)
          FROM votes v
          JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
          WHERE v.member_id = lp.legislator_id
            AND rc.biennium = lp.biennium
        ), 0) AS total_votes,
        COALESCE((
          SELECT COUNT(DISTINCT cm.committee_id)
          FROM committee_memberships cm
          WHERE cm.legislator_id = lp.legislator_id
            AND cm.biennium = lp.biennium
        ), 0) AS committees
      FROM latest_profile lp
      `,
      { legislator_id: legislatorId },
    )
    if (!profile) return null

    const billsOverTime = all<any>(
      `
      SELECT b.introduced_date AS date, COUNT(*) AS bills
      FROM sponsors s
      JOIN bills b ON b.biennium = s.biennium AND b.bill_id = s.bill_id
      WHERE s.sponsor_id = @legislator_id
        AND s.biennium = @biennium
        AND b.introduced_date IS NOT NULL
      GROUP BY b.introduced_date
      ORDER BY b.introduced_date
      `,
      { legislator_id: legislatorId, biennium: profile.biennium },
    )

    const voteBreakdown = all<any>(
      `
      SELECT v.vote, COUNT(*) AS votes
      FROM votes v
      JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
      WHERE v.member_id = @legislator_id
        AND rc.biennium = @biennium
      GROUP BY vote
      ORDER BY votes DESC
      `,
      { legislator_id: legislatorId, biennium: profile.biennium },
    )

    let voteActivity = all<any>(
      `
      SELECT
        rc.vote_date,
        v.vote,
        rc.agency,
        rc.bill_id,
        b.bill_number,
        rc.motion,
        rc.sequence_number,
        b.short_description,
        b.legal_title
      FROM votes v
      JOIN roll_calls rc ON rc.roll_call_key = v.roll_call_key
      LEFT JOIN bills b ON b.biennium = rc.biennium AND b.bill_id = rc.bill_id
      WHERE v.member_id = @legislator_id
        AND rc.biennium = @biennium
      ORDER BY rc.vote_date DESC, rc.sequence_number DESC, rc.bill_id
      LIMIT 500
      `,
      { legislator_id: legislatorId, biennium: profile.biennium },
    )
    const voteBillIds = Array.from(new Set(
      voteActivity.map((r) => String(r.bill_id ?? '').trim()).filter(Boolean),
    ))
    if (voteBillIds.length) {
      const placeholders = voteBillIds.map((_, i) => `@abill_${i}`).join(', ')
      const amendParams: Record<string, unknown> = { biennium: profile.biennium }
      voteBillIds.forEach((id, i) => { amendParams[`abill_${i}`] = id })
      const amendmentRows = all<AmendmentMatchRow>(
        `
        SELECT bill_id, name, floor_number, sponsor_name, description, htm_url, pdf_url
        FROM amendments
        WHERE biennium = @biennium
          AND bill_id IN (${placeholders})
          AND (htm_url IS NOT NULL OR pdf_url IS NOT NULL)
        `,
        amendParams,
      )
      const byBill = new Map<string, AmendmentMatchRow[]>()
      for (const row of amendmentRows) {
        const key = String(row.bill_id ?? '')
        if (!key) continue
        const list = byBill.get(key) ?? []
        list.push(row)
        byBill.set(key, list)
      }
      voteActivity = voteActivity.map((row) => {
        const billKey = String(row.bill_id ?? '')
        const match = findAmendmentMatchForMotion(row.motion, byBill.get(billKey) ?? [])
        return {
          ...row,
          amendment_name: match?.name ?? null,
          amendment_floor_number: match?.floor_number ?? null,
          amendment_sponsor_name: match?.sponsor_name ?? null,
          amendment_description: match?.description ?? null,
          amendment_htm_url: match?.htm_url ?? null,
          amendment_pdf_url: match?.pdf_url ?? null,
        }
      })
    } else {
      voteActivity = voteActivity.map((row) => ({
        ...row,
        amendment_name: null,
        amendment_floor_number: null,
        amendment_sponsor_name: null,
        amendment_description: null,
        amendment_htm_url: null,
        amendment_pdf_url: null,
      }))
    }

    const sponsoredBills = all<any>(
      `
      SELECT b.biennium, b.bill_number, b.bill_id, s.sponsor_type, s.is_primary, b.short_description, b.legal_title, b.introduced_date
      FROM sponsors s
      JOIN bills b ON b.biennium = s.biennium AND b.bill_id = s.bill_id
      WHERE s.sponsor_id = @legislator_id
        AND s.biennium = @biennium
        AND s.sponsor_entity_type = 'legislator'
      ORDER BY b.introduced_date DESC
      LIMIT 300
      `,
      { legislator_id: legislatorId, biennium: profile.biennium },
    )

    const committees = all<any>(
      `
      SELECT
        c.committee_id,
        c.agency,
        c.name,
        cm.role
      FROM committee_memberships cm
      LEFT JOIN committees c
        ON c.committee_id = cm.committee_id
       AND c.biennium = cm.biennium
      WHERE cm.legislator_id = @legislator_id
        AND cm.biennium = @biennium
      ORDER BY
        CASE WHEN cm.role IS NULL OR cm.role = '' THEN 1 ELSE 0 END,
        cm.role,
        c.agency,
        c.name
      `,
      { legislator_id: legislatorId, biennium: profile.biennium },
    )

    const legislatorSummary = getAiSummary('legislator', String(legislatorId))
    return {
      profile,
      bills_over_time: billsOverTime,
      vote_breakdown: voteBreakdown,
      vote_activity: voteActivity,
      committees,
      sponsored_bills: sponsoredBills,
      ai_summary: legislatorSummary?.summary ?? null,
      ai_summary_meta: legislatorSummary
        ? { model: legislatorSummary.model, generated_at: legislatorSummary.generated_at }
        : null,
    } satisfies LegislatorDetail
  },

  committees({ biennium, limit, offset, search }) {
    const where: string[] = ['c.biennium = @biennium']
    const params: Record<string, unknown> = { biennium, limit, offset }
    if (search?.trim()) {
      where.push('(c.name LIKE @q OR c.long_name LIKE @q)')
      params.q = `%${search.trim()}%`
    }
    return all<CommitteeListItem>(
      `
      WITH membership_counts AS (
        SELECT committee_id, COUNT(*) AS memberships
        FROM committee_memberships
        WHERE biennium = @biennium
        GROUP BY committee_id
      ),
      meeting_counts AS (
        SELECT committee_id, COUNT(DISTINCT agenda_id) AS meetings
        FROM committee_meeting_committees
        WHERE biennium = @biennium
        GROUP BY committee_id
      ),
      item_counts AS (
        SELECT cmc.committee_id, COUNT(cmi.item_key) AS hearing_items
        FROM committee_meeting_committees cmc
        JOIN committee_meeting_items cmi ON cmi.agenda_id = cmc.agenda_id
        WHERE cmc.biennium = @biennium
        GROUP BY cmc.committee_id
      )
      SELECT
        c.committee_id,
        c.agency,
        c.name,
        COALESCE(mc.memberships, 0) AS memberships,
        COALESCE(mtc.meetings, 0) AS meetings,
        COALESCE(ic.hearing_items, 0) AS hearing_items
      FROM committees c
      LEFT JOIN membership_counts mc ON mc.committee_id = c.committee_id
      LEFT JOIN meeting_counts mtc ON mtc.committee_id = c.committee_id
      LEFT JOIN item_counts ic ON ic.committee_id = c.committee_id
      WHERE ${where.join(' AND ')}
      ORDER BY meetings DESC, hearing_items DESC, c.name
      LIMIT @limit OFFSET @offset
      `,
      params,
    )
  },

  committeeDetail({ committeeId }) {
    const profile = one<any>(
      `
      WITH latest_profile AS (
        SELECT
          c.committee_id,
          c.biennium,
          c.agency,
          c.name,
          c.long_name,
          c.acronym
        FROM committees c
        WHERE c.committee_id = @committee_id
        ORDER BY c.biennium DESC
        LIMIT 1
      )
      SELECT
        lp.committee_id,
        lp.biennium,
        lp.agency,
        lp.name,
        lp.long_name,
        lp.acronym,
        COALESCE((
          SELECT COUNT(*)
          FROM committee_memberships cm
          WHERE cm.committee_id = lp.committee_id
            AND cm.biennium = lp.biennium
        ), 0) AS memberships,
        COALESCE((
          SELECT COUNT(DISTINCT cmc.agenda_id)
          FROM committee_meeting_committees cmc
          WHERE cmc.committee_id = lp.committee_id
            AND cmc.biennium = lp.biennium
        ), 0) AS meetings,
        COALESCE((
          SELECT COUNT(cmi.item_key)
          FROM committee_meeting_committees cmc
          JOIN committee_meeting_items cmi
            ON cmi.agenda_id = cmc.agenda_id
           AND cmi.biennium = cmc.biennium
          WHERE cmc.committee_id = lp.committee_id
            AND cmc.biennium = lp.biennium
        ), 0) AS hearing_items
      FROM latest_profile lp
      `,
      { committee_id: committeeId },
    )
    if (!profile) return null

    const members = all<any>(
      `
      SELECT cm.legislator_id, l.long_name, l.party, l.district, l.legislator_photo_link
      FROM committee_memberships cm
      LEFT JOIN legislators l
        ON l.legislator_id = cm.legislator_id
       AND l.biennium = cm.biennium
      WHERE cm.committee_id = @committee_id
        AND cm.biennium = @biennium
      ORDER BY l.party, l.long_name
      `,
      { committee_id: committeeId, biennium: profile.biennium },
    )

    const meetings = all<any>(
      `
      SELECT cm.meeting_date, cm.cancelled, cm.agenda_id, cm.committee_type,
             COUNT(cmi.item_key) AS items
      FROM committee_meetings cm
      LEFT JOIN committee_meeting_committees cmc
        ON cmc.agenda_id = cm.agenda_id
       AND cmc.biennium = cm.biennium
      LEFT JOIN committee_meeting_items cmi
        ON cmi.agenda_id = cm.agenda_id
       AND cmi.biennium = cm.biennium
      WHERE cmc.committee_id = @committee_id
        AND cmc.biennium = @biennium
        AND cm.biennium = @biennium
      GROUP BY cm.agenda_id, cm.meeting_date, cm.cancelled, cm.committee_type
      ORDER BY cm.meeting_date DESC
      LIMIT 300
      `,
      { committee_id: committeeId, biennium: profile.biennium },
    )

    const hearingTypes = all<any>(
      `
      SELECT cmi.hearing_type, COUNT(*) AS items
      FROM committee_meeting_items cmi
      JOIN committee_meeting_committees cmc
        ON cmc.agenda_id = cmi.agenda_id
       AND cmc.biennium = cmi.biennium
      WHERE cmc.committee_id = @committee_id
        AND cmc.biennium = @biennium
      GROUP BY cmi.hearing_type
      ORDER BY items DESC
      `,
      { committee_id: committeeId, biennium: profile.biennium },
    )

    // Attach the bills on each meeting's agenda so "is my bill being heard?"
    // is answerable from the committee page.
    const meetingBills = new Map<number, Array<{ bill_id: string | null; bill_number: number | null; hearing_type: string | null; short_description: string | null }>>()
    if (meetings.length) {
      const agendaPlaceholders = meetings.map((_, i) => `@agenda_${i}`).join(', ')
      const itemParams: Record<string, unknown> = { biennium: profile.biennium }
      meetings.forEach((m, i) => { itemParams[`agenda_${i}`] = m.agenda_id })
      const itemRows = all<any>(
        `
        SELECT DISTINCT cmi.agenda_id, cmi.bill_id, cmi.bill_number, cmi.hearing_type, b.short_description
        FROM committee_meeting_items cmi
        LEFT JOIN bills b
          ON b.biennium = cmi.biennium AND b.bill_id = cmi.bill_id
        WHERE cmi.biennium = @biennium
          AND cmi.agenda_id IN (${agendaPlaceholders})
          AND cmi.bill_number IS NOT NULL
        ORDER BY cmi.agenda_id, cmi.bill_number
        `,
        itemParams,
      )
      for (const row of itemRows) {
        const list = meetingBills.get(row.agenda_id) ?? []
        list.push({
          bill_id: row.bill_id ?? null,
          bill_number: row.bill_number ?? null,
          hearing_type: row.hearing_type ?? null,
          short_description: row.short_description ?? null,
        })
        meetingBills.set(row.agenda_id, list)
      }
    }
    const meetingsWithBills = meetings.map((m) => ({
      ...m,
      bills: meetingBills.get(m.agenda_id) ?? [],
    }))

    return {
      profile,
      members,
      meetings: meetingsWithBills,
      hearing_types: hearingTypes,
    } satisfies CommitteeDetail
  },

  dataFreshness() {
    const lastIngest = tableExists('ingest_runs')
      ? one<{ finished_at: string | null }>(
          `SELECT MAX(finished_at) AS finished_at FROM ingest_runs WHERE status = 'success'`,
        )
      : null
    const latestAction = one<{ action_date: string | null }>(
      `SELECT MAX(action_date) AS action_date FROM bill_status_events WHERE action_date <= date('now', '+1 day')`,
    )
    return {
      last_ingest_finished: lastIngest?.finished_at ?? null,
      latest_action_date: latestAction?.action_date ?? null,
    }
  },
}
