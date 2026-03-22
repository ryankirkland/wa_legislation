'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AmendmentMotionPopover } from '@/components/AmendmentMotionPopover'
import type { LegislatorDetail } from '@/lib/data-client/types'

type VoteFilter = 'all' | 'yea' | 'nay' | 'other'

function classifyVote(vote: string | null): VoteFilter {
  const normalized = (vote ?? '').trim().toLowerCase()
  if (normalized === 'yea' || normalized === 'yes') return 'yea'
  if (normalized === 'nay' || normalized === 'no') return 'nay'
  return 'other'
}

type Props = {
  biennium: string | null
  rows: LegislatorDetail['vote_activity']
}

export function LegislatorVoteActivityTable({ biennium, rows }: Props) {
  const [filter, setFilter] = useState<VoteFilter>('all')

  const filteredRows = rows.filter((row) => (filter === 'all' ? true : classifyVote(row.vote) === filter))

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="toolbar" style={{ justifyContent: 'space-between' }}>
        <div>
          <h3 style={{ marginBottom: 2 }}>Vote Activity</h3>
          <p className="muted" style={{ margin: 0 }}>
            Showing {filteredRows.length} of {rows.length} votes{biennium ? ` for ${biennium}` : ''}.
          </p>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="muted">Filter</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value as VoteFilter)}>
            <option value="all">All</option>
            <option value="yea">Yea</option>
            <option value="nay">Nay</option>
            <option value="other">Other</option>
          </select>
        </label>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Vote</th>
              <th>Chamber</th>
              <th>Bill</th>
              <th>Phase / Motion</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((v, i) => (
              <tr key={`${v.vote_date}-${v.bill_id}-${v.sequence_number ?? i}-${v.vote ?? ''}`}>
                <td>{v.vote_date}</td>
                <td><span className={`vote-pill ${classifyVote(v.vote)}`}>{v.vote ?? 'Unknown'}</span></td>
                <td>{v.agency}</td>
                <td>
                  {v.bill_number && v.bill_id && biennium ? (
                    <Link href={`/bills/${biennium}/${v.bill_number}`}>{v.bill_id}</Link>
                  ) : (
                    v.bill_id ?? 'Unknown'
                  )}
                </td>
                <td>
                  {v.amendment_htm_url || v.amendment_pdf_url ? (
                    <AmendmentMotionPopover
                      label={v.motion ?? '—'}
                      amendment={{
                        name: v.amendment_name,
                        floor_number: v.amendment_floor_number,
                        sponsor_name: v.amendment_sponsor_name,
                        description: v.amendment_description,
                        htm_url: v.amendment_htm_url,
                        pdf_url: v.amendment_pdf_url,
                      }}
                    />
                  ) : (
                    v.motion
                  )}
                </td>
                <td>{v.short_description}</td>
              </tr>
            ))}
            {!filteredRows.length ? <tr><td colSpan={6}>No vote activity found for this filter.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  )
}
