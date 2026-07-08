'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { BillTextDiffPanel } from '@/components/BillTextDiffPanel'
import { AmendmentMotionPopover } from '@/components/AmendmentMotionPopover'
import { CommitteeLinkedText, type CommitteeRef } from '@/components/CommitteeLinkedText'

type TabKey = 'history' | 'versions' | 'documents' | 'voting'

type Props = {
  biennium: string
  billNumber: number
  versionLabels: string[]
  committeeRefs: CommitteeRef[]
  statusHistory: Array<{
    bill_id: string
    action_date: string | null
    chamber: string
    history_line: string | null
  }>
  variants: Array<{
    bill_id: string
    introduced_date: string | null
    active: number | null
    short_description: string | null
  }>
  documents: Array<{
    bill_id: string
    document_class: string | null
    name: string | null
    htm_url: string | null
    pdf_url: string | null
  }>
  voteSummary: Array<{
    vote_date: string | null
    agency: string | null
    motion: string | null
    sequence_number: number | null
    yea: number
    nay: number
    absent: number
    excused: number
    other: number
    total: number
  }>
  voteSessions: Array<{
    roll_call_key: string
    vote_date: string | null
    agency: string | null
    motion: string | null
    sequence_number: number | null
    yea: number
    nay: number
    absent: number
    excused: number
    other: number
    total: number
    votes: Array<{
      member_id: number | null
      name: string | null
      vote: string | null
      party: string | null
    }>
  }>
  amendmentsMeta: Array<{
    name: string | null
    floor_number: number | null
    sponsor_name: string | null
    description: string | null
    htm_url: string | null
    pdf_url: string | null
  }>
}

/** "D 30 · R 19" party split for one vote value in a session, or '' if no
 *  party data is available. */
function partySplit(
  votes: Array<{ vote: string | null; party: string | null }>,
  kind: 'yea' | 'nay',
): string {
  const counts: Record<string, number> = {}
  for (const v of votes) {
    if (String(v.vote ?? '').toLowerCase() !== kind) continue
    const p = (v.party ?? '').trim()
    if (!p) return '' // party unknown for some member — don't show a partial split
    counts[p] = (counts[p] ?? 0) + 1
  }
  const parts = Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([p, n]) => `${p} ${n}`)
  return parts.length ? ` (${parts.join(' · ')})` : ''
}

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'history', label: 'History' },
  { key: 'versions', label: 'Versions' },
  { key: 'documents', label: 'Documents' },
  { key: 'voting', label: 'Voting' },
]

function normalizeDocLabel(value: string | null | undefined): string {
  return (value ?? '').toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9.-]/g, '')
}

function candidateDocLabelsFromBillId(billId: string | null | undefined): string[] {
  const raw = (billId ?? '').trim().toUpperCase()
  const number = raw.match(/\b(\d{3,5})\b/)?.[1]
  if (!number) return []

  const prefix = raw.replace(/\s*\d{3,5}\b.*$/, '').replace(/\s+/g, '')
  const engrossed = /^E/.test(prefix)
  const substituteMatch = prefix.match(/^E?(\d+)?S(?:HB|SB)$/)
  const substituteCount = substituteMatch ? Number(substituteMatch[1] ?? '1') : 0

  let base = number
  if (substituteCount > 0) base += `-S${substituteCount > 1 ? substituteCount : ''}`

  const labels = new Set<string>([base])
  if (engrossed) {
    labels.add(`${base}.E`)
    labels.add(`${base}-E`)
  }
  return Array.from(labels)
}

function normalizeMotionText(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/\bpg\b/g, 'page')
    .replace(/\bln\b/g, 'line')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function amendmentHref(a: Props['amendmentsMeta'][number]): string | null {
  return a.htm_url ?? a.pdf_url ?? null
}

export function BillDetailTabs(props: Props) {
  const [tab, setTab] = useState<TabKey>('history')

  const voteSessions = useMemo(() => props.voteSessions, [props.voteSessions])
  const versionDocsByLabel = useMemo(() => {
    const byLabel = new Map<string, Array<Props['documents'][number]>>()
    for (const doc of props.documents) {
      const klass = (doc.document_class ?? '').trim().toLowerCase()
      if (klass !== 'bills' && klass !== 'bill') continue
      const key = normalizeDocLabel(doc.name)
      if (!key) continue
      const list = byLabel.get(key) ?? []
      const already = list.some((existing) =>
        (existing.htm_url ?? '') === (doc.htm_url ?? '') &&
        (existing.pdf_url ?? '') === (doc.pdf_url ?? '') &&
        (existing.name ?? '') === (doc.name ?? ''),
      )
      if (!already) {
        list.push(doc)
        byLabel.set(key, list)
      }
    }
    return byLabel
  }, [props.documents])
  const amendmentLinkIndex = useMemo(() => {
    const items = props.amendmentsMeta.filter((a) => amendmentHref(a))
    return items.map((a) => ({
      row: a,
      num: a.floor_number ?? null,
      sponsor: String(a.sponsor_name ?? '').toLowerCase(),
      descNorm: normalizeMotionText(a.description),
      nameNorm: normalizeMotionText(a.name),
    }))
  }, [props.amendmentsMeta])

  function renderMotionCell(motion: string | null, fallbackSequence: number | null) {
    const label = motion ?? (fallbackSequence != null ? `Sequence ${fallbackSequence}` : '—')
    if (!motion) return label
    const motionNorm = normalizeMotionText(motion)
    const numMatch = motion.match(/\b(\d{2,5})\b/)
    const motionNumber = numMatch ? Number(numMatch[1]) : null
    let match = amendmentLinkIndex.find((a) => a.num != null && motionNumber != null && a.num === motionNumber) ?? null
    if (match && match.sponsor && !motionNorm.includes(match.sponsor.toLowerCase())) {
      const sameNum = amendmentLinkIndex.filter((a) => a.num != null && motionNumber != null && a.num === motionNumber)
      const sponsorFiltered = sameNum.find((a) => a.sponsor && motionNorm.includes(a.sponsor))
      if (sponsorFiltered) match = sponsorFiltered
    }
    if (!match && motionNumber != null) {
      const numCandidates = amendmentLinkIndex.filter((a) => a.num != null && a.num === motionNumber)
      match = numCandidates.find((a) => (a.sponsor && motionNorm.includes(a.sponsor)) || (a.descNorm && motionNorm.includes(a.descNorm))) ?? null
    }
    if (!match) {
      match = amendmentLinkIndex.find((a) => a.nameNorm && motionNorm === a.nameNorm) ?? null
    }

    const amendment = match?.row ?? null
    if (!amendment || !amendmentHref(amendment)) return label
    return <AmendmentMotionPopover label={label} amendment={amendment} />
  }

  return (
    <div className="card bill-tabs-shell" style={{ marginTop: 12 }}>
      <div className="bill-tabs-strip" role="tablist" aria-label="Bill detail sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? 'active' : undefined}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bill-tabs-panel" role="tabpanel">
        {tab === 'history' ? (
          <div className="table-wrap"><table><thead><tr><th>Date</th><th>Chamber</th><th>History</th></tr></thead><tbody>
            {props.statusHistory.map((e, i) => (
              <tr key={`${e.bill_id}-${e.action_date}-${i}`}>
                <td>{e.action_date}</td>
                <td>{e.chamber}</td>
                <td><CommitteeLinkedText text={e.history_line} biennium={props.biennium} committees={props.committeeRefs} /></td>
              </tr>
            ))}
            {!props.statusHistory.length ? <tr><td colSpan={3}>No history events.</td></tr> : null}
          </tbody></table></div>
        ) : null}

        {tab === 'versions' ? (
          <div className="bill-tab-stack">
            <div className="table-wrap"><table><thead><tr><th>Bill ID</th><th>Introduced</th><th>Active</th><th>Description</th><th>Text Links</th></tr></thead><tbody>
              {props.variants.map((v) => {
                const docs = candidateDocLabelsFromBillId(v.bill_id)
                  .flatMap((label) => versionDocsByLabel.get(normalizeDocLabel(label)) ?? [])
                const uniqueDocs = docs.filter((doc, idx) => docs.findIndex((d) =>
                  (d.htm_url ?? '') === (doc.htm_url ?? '') &&
                  (d.pdf_url ?? '') === (doc.pdf_url ?? '') &&
                  (d.name ?? '') === (doc.name ?? '')
                ) === idx)

                return (
                  <tr key={v.bill_id}>
                    <td>{v.bill_id}</td>
                    <td>{v.introduced_date}</td>
                    <td>{v.active ? 'Yes' : 'No'}</td>
                    <td>{v.short_description}</td>
                    <td>
                      {uniqueDocs.length ? uniqueDocs.map((doc, idx) => (
                        <span key={`${doc.name ?? 'doc'}-${idx}`}>
                          {doc.htm_url ? <a href={doc.htm_url} target="_blank" rel="noreferrer">HTML</a> : null}
                          {doc.htm_url && doc.pdf_url ? ' ' : null}
                          {doc.pdf_url ? <a href={doc.pdf_url} target="_blank" rel="noreferrer">PDF</a> : null}
                          {idx < uniqueDocs.length - 1 ? ' | ' : null}
                        </span>
                      )) : '—'}
                    </td>
                  </tr>
                )
              })}
              {!props.variants.length ? <tr><td colSpan={5}>No versions found.</td></tr> : null}
            </tbody></table></div>

            <BillTextDiffPanel biennium={props.biennium} billNumber={props.billNumber} versionLabels={props.versionLabels} />
          </div>
        ) : null}

        {tab === 'documents' ? (
          <div className="table-wrap"><table><thead><tr><th>Class</th><th>Name</th><th>Links</th></tr></thead><tbody>
            {props.documents.slice(0, 300).map((d, i) => (
              <tr key={`${d.bill_id}-${d.name}-${i}`}>
                <td>{d.document_class}</td>
                <td>{d.name}</td>
                <td>
                  {d.htm_url ? <a href={d.htm_url} target="_blank">HTML</a> : null}{' '}
                  {d.pdf_url ? <a href={d.pdf_url} target="_blank">PDF</a> : null}
                </td>
              </tr>
            ))}
            {!props.documents.length ? <tr><td colSpan={3}>No documents found.</td></tr> : null}
          </tbody></table></div>
        ) : null}

        {tab === 'voting' ? (
          <div className="bill-tab-stack">
            <div>
              <h3 style={{ marginBottom: 8 }}>Vote Sessions</h3>
              <div className="table-wrap"><table><thead><tr><th>Date</th><th>Chamber</th><th>Motion</th><th>Yea</th><th>Nay</th><th>Absent</th><th>Excused</th><th>Other</th><th>Total</th></tr></thead><tbody>
                {props.voteSummary.map((v, i) => (
                  <tr key={`${v.vote_date ?? ''}-${v.sequence_number ?? ''}-${v.agency ?? 'Unknown'}-${i}`}>
                    <td>{v.vote_date}</td>
                    <td>{v.agency ?? 'Unknown'}</td>
                    <td>{renderMotionCell(v.motion, v.sequence_number)}</td>
                    <td>{v.yea}</td>
                    <td>{v.nay}</td>
                    <td>{v.absent}</td>
                    <td>{v.excused}</td>
                    <td>{v.other}</td>
                    <td>{v.total}</td>
                  </tr>
                ))}
                {!props.voteSummary.length ? <tr><td colSpan={9}>No votes recorded</td></tr> : null}
              </tbody></table></div>
            </div>

            <div>
              <h3 style={{ marginBottom: 8 }}>Member Votes By Session</h3>
              <div className="bill-vote-session-list">
                {voteSessions.map((session) => (
                  <details key={session.roll_call_key} className="bill-vote-session">
                    <summary>
                      <span className="bill-vote-session-title">
                        {session.vote_date ?? 'Unknown date'} | {session.agency ?? 'Unknown chamber'} | {renderMotionCell(session.motion, session.sequence_number)}
                      </span>
                      <span className="bill-vote-session-meta">
                        Yea {session.yea}{partySplit(session.votes, 'yea')} · Nay {session.nay}{partySplit(session.votes, 'nay')} · Total {session.total}
                      </span>
                    </summary>
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Member</th><th>Party</th><th>Vote</th></tr></thead>
                        <tbody>
                          {session.votes.map((v, i) => (
                            <tr key={`${session.roll_call_key}-${v.member_id ?? v.name ?? 'member'}-${i}`}>
                              <td>
                                {v.member_id ? (
                                  <Link href={`/legislators/${v.member_id}`}>{v.name ?? `Legislator ${v.member_id}`}</Link>
                                ) : (
                                  v.name ?? 'Unknown member'
                                )}
                              </td>
                              <td>{v.party ?? ''}</td>
                              <td>{v.vote ?? 'Unknown'}</td>
                            </tr>
                          ))}
                          {!session.votes.length ? <tr><td colSpan={3}>No member vote rows found.</td></tr> : null}
                        </tbody>
                      </table>
                    </div>
                  </details>
                ))}
                {!voteSessions.length ? <p className="muted">No vote sessions recorded for this bill.</p> : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
