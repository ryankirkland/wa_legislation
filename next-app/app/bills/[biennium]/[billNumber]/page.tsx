import Link from 'next/link'
import type { Metadata } from 'next'
import { getDataClient } from '@/lib/data-client'
import { FollowButton } from '@/components/FollowButton'
import { BillDetailTabs } from '@/components/BillDetailTabs'
import { BillWorkflowTimeline } from '@/components/BillWorkflowTimeline'
import type { CommitteeRef } from '@/components/CommitteeLinkedText'
import { deriveBillWorkflowTimeline } from '@/lib/bill-timeline'
import { TopicTagList } from '@/components/TopicTagList'
import { BillIdDisplay } from '@/components/BillIdDisplay'

type Props = { params: Promise<{ biennium: string; billNumber: string }> }

type BillStatusEventRow = {
  status: string | null
  history_line: string | null
  status_chamber?: string | null
}

type BillVariantRow = {
  bill_id: string | null
}

function inferOriginChamberFromVariants(variants: BillVariantRow[]): 'House' | 'Senate' {
  const base = variants
    .map((v) => (v.bill_id ?? '').trim().toUpperCase())
    .filter(Boolean)
    .sort((a, b) => a.length - b.length || a.localeCompare(b))[0] ?? ''
  if (base.includes('SB')) return 'Senate'
  return 'House'
}

function inferChamberFromStatusEvent(event: BillStatusEventRow): 'House' | 'Senate' | 'Unknown' {
  if (event.status_chamber === 'House' || event.status_chamber === 'Senate') return event.status_chamber
  const status = (event.status ?? '').trim()
  const history = (event.history_line ?? '').trim()
  const hay = `${status} ${history}`.toLowerCase()

  if (hay.includes('speaker signed')) return 'House'
  if (hay.includes('president signed')) return 'Senate'
  if (hay.includes('house')) return 'House'
  if (hay.includes('senate')) return 'Senate'

  // WA status codes frequently prefix with H/S (e.g., "H2nd Reading", "H Rules", "S Rules X")
  if (/^H/i.test(status)) return 'House'
  if (/^S/i.test(status)) return 'Senate'

  return 'Unknown'
}

function isPassageHistory(historyLine: string | null | undefined): boolean {
  const h = (historyLine ?? '').toLowerCase()
  return h.includes('third reading, passed') || h.includes('passed final passage')
}

function isReferralHistory(historyLine: string | null | undefined): boolean {
  const h = (historyLine ?? '').toLowerCase()
  return h.includes('first reading') && h.includes('referred to')
}

function isPostLegislativeEvent(historyLine: string | null | undefined): boolean {
  const h = (historyLine ?? '').toLowerCase()
  return (
    h.includes('delivered to governor') ||
    h.includes('governor signed') ||
    h.includes('governor vetoed') ||
    h.includes('partial veto') ||
    h.includes('chapter ') ||
    h.includes('effective date')
  )
}

function isLegislativeStageEvent(historyLine: string | null | undefined): boolean {
  const h = (historyLine ?? '').toLowerCase()
  return (
    isReferralHistory(h) ||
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
    h.includes('passed final passage')
  )
}

function inferStatusHistoryChambers(
  events: BillStatusEventRow[],
  variants: BillVariantRow[],
): Array<'House' | 'Senate' | 'Unknown'> {
  const origin = inferOriginChamberFromVariants(variants)
  const opposite = origin === 'House' ? 'Senate' : 'House'
  let currentChamber: 'House' | 'Senate' = origin
  let originPassedSeen = false
  let oppositeStarted = false

  return events.map((event) => {
    const explicit = inferChamberFromStatusEvent(event)
    const history = (event.history_line ?? '').trim()
    let chamber: 'House' | 'Senate' | 'Unknown' = 'Unknown'

    const isCrossoverReferral =
      explicit === 'Unknown' &&
      !oppositeStarted &&
      originPassedSeen &&
      isReferralHistory(history)

    if (explicit !== 'Unknown') {
      chamber = explicit
      if (!isPostLegislativeEvent(history)) {
        currentChamber = explicit
      }
      if (explicit === opposite && isReferralHistory(history)) {
        oppositeStarted = true
      }
    } else if (isCrossoverReferral) {
      chamber = opposite
      currentChamber = opposite
      oppositeStarted = true
    } else if (!isPostLegislativeEvent(history) && isLegislativeStageEvent(history)) {
      chamber = currentChamber
    }

    if (isPassageHistory(history) && chamber === origin) {
      originPassedSeen = true
    }

    return chamber
  })
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const resolved = await params
  const billNumber = Number(resolved.billNumber)
  if (!Number.isFinite(billNumber)) return { title: 'Bill Not Found' }
  const detail = getDataClient().billDetailCore({ biennium: resolved.biennium, billNumber })
  if (!detail) return { title: 'Bill Not Found' }
  const title = detail.variants[0]?.short_description || `Bill ${resolved.billNumber}`
  return {
    title: `${detail.biennium} ${detail.bill_number}: ${title}`,
    description: `Washington state bill ${detail.biennium} #${detail.bill_number} with status history, sponsors, and vote summary.`,
  }
}

export default async function BillDetailPage({ params }: Props) {
  const resolved = await params
  const billNumber = Number(resolved.billNumber)
  if (!Number.isFinite(billNumber)) return <p>Invalid bill number.</p>

  const data = getDataClient().billDetailCore({ biennium: resolved.biennium, billNumber, includeTextAssets: false })
  if (!data) return <p>Bill not found.</p>
  const topicTags = getDataClient().billTopicTags(resolved.biennium, billNumber)
  const committeeRefs: CommitteeRef[] = getDataClient()
    .committees({ biennium: data.biennium, limit: 1000, offset: 0 })
    .filter((c) => !!c.name)
    .map((c) => ({ committee_id: c.committee_id, name: c.name! }))

  const title = data.variants[0]?.short_description ?? `Bill ${resolved.billNumber}`
  const canonicalVariant = data.variants.find((v) => v.active) ?? data.variants[0]
  const displayBillId =
    data.variants
      .map((v) => v.bill_id?.trim())
      .filter((v): v is string => !!v)
      .sort((a, b) => a.length - b.length || a.localeCompare(b))[0] ?? `Bill ${data.bill_number}`
  const longDescription =
    data.variants.map((v) => v.long_description?.trim()).find((v): v is string => !!v) ?? null
  const legalTitle =
    data.variants.map((v) => v.legal_title?.trim()).find((v): v is string => !!v) ?? null
  const subheading = legalTitle
  const workflowStages = deriveBillWorkflowTimeline(data)
  const inferredStatusChambers = inferStatusHistoryChambers(data.status_events, data.variants)
  const versionLabels = Array.from(new Set(
    data.documents
      .filter((d) => {
        const klass = (d.document_class ?? '').trim().toLowerCase()
        return klass === 'bills' || klass === 'bill'
      })
      .map((d) => d.name)
      .filter((x): x is string => !!x),
  ))
  const statusHistory = data.status_events.map((e, i) => ({
    bill_id: e.bill_id,
    action_date: e.action_date,
    chamber: inferredStatusChambers[i],
    history_line: e.history_line,
  }))
  const dedupedSponsors = Array.from(
    new Map(
      data.sponsors
        .filter((s) => s.sponsor_name)
        .map((s) => {
          const key = [
            String(s.sponsor_entity_type ?? ''),
            String(s.sponsor_id ?? ''),
            String(s.sponsor_name ?? ''),
          ].join('|')
          return [key, s] as const
        }),
    ).values(),
  ).sort((a, b) => {
    const aPrimary = Number(!!(a.is_primary || String(a.sponsor_type ?? '').toLowerCase() === 'primary'))
    const bPrimary = Number(!!(b.is_primary || String(b.sponsor_type ?? '').toLowerCase() === 'primary'))
    if (aPrimary !== bPrimary) return bPrimary - aPrimary
    return String(a.sponsor_name ?? '').localeCompare(String(b.sponsor_name ?? ''))
  })
  const primarySponsor =
    dedupedSponsors.find((s) => s.is_primary || String(s.sponsor_type ?? '').toLowerCase() === 'primary') ?? null

  function sponsorHref(s: (typeof dedupedSponsors)[number]): string | null {
    if (!s.sponsor_id) return null
    const entity = String(s.sponsor_entity_type ?? '').toLowerCase()
    if (entity === 'legislator') return `/legislators/${s.sponsor_id}`
    if (entity === 'committee') return `/committees/${s.sponsor_id}`
    return null
  }

  function renderSponsorLink(s: (typeof dedupedSponsors)[number]) {
    const href = sponsorHref(s)
    const name = s.sponsor_name ?? 'Unknown sponsor'
    return href ? <Link href={href}>{name}</Link> : <>{name}</>
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ minWidth: 0, flex: '1 1 auto' }}>
          <h1><BillIdDisplay billId={displayBillId} />: {longDescription ?? title}</h1>
          {subheading ? <h2 className="muted" style={{ marginTop: -4, marginBottom: 8 }}>{subheading}</h2> : null}
          <p className="muted" style={{ marginBottom: topicTags.length ? 6 : 8 }}>
            {data.biennium} #{data.bill_number}
            {canonicalVariant?.bill_id ? ` | ${canonicalVariant.bill_id}` : ''}
          </p>
          {topicTags.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <TopicTagList topics={topicTags} biennium={data.biennium} max={topicTags.length} />
            </div>
          )}
        </div>
        <div style={{ flexShrink: 0, paddingTop: 2 }}>
          <FollowButton entityType="bill" entityKey={`${data.biennium}:${data.bill_number}`} label="bill" />
        </div>
      </div>

      <div className="card" style={{ marginTop: 12, marginBottom: 12 }}>
        <h3>AI Summary</h3>
        <p className="muted" style={{ marginBottom: 0 }}>
          {data.ai_summary && !/not available|not generated/i.test(data.ai_summary)
            ? data.ai_summary
            : 'AI summary placeholder: this section will provide a plain-language summary of the bill, likely impacts, and key changes between versions once generation is enabled in the pipeline.'}
        </p>
      </div>

      <BillWorkflowTimeline stages={workflowStages} biennium={data.biennium} committees={committeeRefs} />

      <div className="card" style={{ marginTop: 12, marginBottom: 12 }}>
        <h3>Sponsors</h3>
        {dedupedSponsors.length ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
              gap: 10,
            }}
          >
            {dedupedSponsors.map((s) => {
              const isPrimary = !!(s.is_primary || String(s.sponsor_type ?? '').toLowerCase() === 'primary')
              const label = s.sponsor_type && String(s.sponsor_type).toLowerCase() !== 'primary'
                ? String(s.sponsor_type)
                : null
              const photo = s.sponsor_photo_link
              return (
                <div
                  key={`${s.sponsor_entity_type}-${s.sponsor_id}-${s.sponsor_name}`}
                  style={{
                    border: `1px solid ${isPrimary ? 'rgba(5, 71, 42, 0.22)' : 'rgba(15, 23, 32, 0.08)'}`,
                    background: '#fff',
                    padding: 8,
                  }}
                >
                  <div style={{ marginBottom: 6, minHeight: 38 }}>
                    <div style={{ fontWeight: 700, lineHeight: 1.2, fontSize: 13 }}>
                      {renderSponsorLink(s)}
                    </div>
                    {isPrimary ? (
                      <div className="muted" style={{ fontSize: 11, color: 'var(--evergreen)' }}>Primary Sponsor</div>
                    ) : label ? (
                      <div className="muted" style={{ fontSize: 11 }}>{label}</div>
                    ) : null}
                  </div>
                  {photo ? (
                    <img
                      src={photo}
                      alt={`${s.sponsor_name ?? 'Sponsor'} photo`}
                      style={{
                        display: 'block',
                        width: '100%',
                        aspectRatio: '3 / 4',
                        objectFit: 'cover',
                        objectPosition: 'top center',
                        border: '1px solid rgba(15, 23, 32, 0.08)',
                      }}
                    />
                  ) : (
                    <div
                      className="muted"
                      style={{
                        width: '100%',
                        aspectRatio: '3 / 4',
                        border: '1px solid rgba(15, 23, 32, 0.08)',
                        display: 'grid',
                        placeItems: 'center',
                        textAlign: 'center',
                        padding: 8,
                        background: 'rgba(15, 23, 32, 0.02)',
                        fontSize: 12,
                      }}
                    >
                      No photo
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : <p className="muted" style={{ marginBottom: 0 }}>No sponsors recorded.</p>}
      </div>

      <BillDetailTabs
        biennium={data.biennium}
        billNumber={data.bill_number}
        versionLabels={versionLabels}
        committeeRefs={committeeRefs}
        statusHistory={statusHistory}
        variants={data.variants}
        documents={data.documents}
        voteSummary={data.vote_summary}
        voteSessions={data.vote_sessions}
        amendmentsMeta={data.amendments_meta}
      />

      <p style={{ marginTop: 12 }}><Link href="/bills">Back to bills</Link></p>
    </>
  )
}
