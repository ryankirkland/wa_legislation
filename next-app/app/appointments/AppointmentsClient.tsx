'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import type { AppointmentItem } from '@/lib/data-client/types'
import { LegTermTooltip } from '@/components/LegTermTooltip'

type Props = {
  biennia: string[]
  initialBiennium: string
  appointments: AppointmentItem[]
  committees: string[]
}

const STATUS_OPTIONS = ['All statuses', 'Confirmed', 'Pending', 'Returned to Rules']

function StatusBadge({ status }: { status: AppointmentItem['confirmation_status'] }) {
  const cls =
    status === 'Confirmed'          ? 'appt-badge appt-badge--confirmed' :
    status === 'Returned to Rules'  ? 'appt-badge appt-badge--returned'  :
                                      'appt-badge appt-badge--pending'
  return <span className={cls}>{status}</span>
}

export function AppointmentsClient({ biennia, initialBiennium, appointments, committees }: Props) {
  const [biennium, setBiennium] = useState(initialBiennium)
  const [search, setSearch] = useState('')
  const [committee, setCommittee] = useState('')
  const [status, setStatus] = useState('')

  // Client-side filter (data already loaded server-side for current biennium)
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return appointments.filter((a) => {
      if (q && !a.nominee.toLowerCase().includes(q)) return false
      if (committee && a.committee !== committee) return false
      if (status && status !== 'All statuses' && a.confirmation_status !== status) return false
      return true
    })
  }, [appointments, search, committee, status])

  const confirmed = filtered.filter((a) => a.confirmation_status === 'Confirmed').length
  const pending   = filtered.filter((a) => a.confirmation_status === 'Pending').length
  const returned  = filtered.filter((a) => a.confirmation_status === 'Returned to Rules').length

  function handleBienniumChange(b: string) {
    setBiennium(b)
    // Navigate to reload server data for the new biennium
    window.location.href = `/appointments?biennium=${encodeURIComponent(b)}`
  }

  return (
    <>
      <div className="appt-header">
        <div>
          <h1>Gubernatorial Appointments</h1>
          <p className="muted appt-subhead">
            Governor-nominated positions requiring{' '}
            <LegTermTooltip tip="Senate Gubernatorial Appointments (SGAs) are individuals nominated by the governor to serve on state boards, commissions, and agencies. The Senate must hold a confirmation vote on each nominee.">
              Senate confirmation
            </LegTermTooltip>
            . These are distinct from legislation — nominees are referred to the relevant Senate committee, then voted on by the full Senate.
          </p>
        </div>
        <div className="appt-stat-row">
          <div className="appt-stat"><span className="appt-stat-num appt-stat--confirmed">{confirmed}</span><span className="appt-stat-label">Confirmed</span></div>
          <div className="appt-stat"><span className="appt-stat-num appt-stat--pending">{pending}</span><span className="appt-stat-label">Pending</span></div>
          <div className="appt-stat"><span className="appt-stat-num appt-stat--returned">{returned}</span><span className="appt-stat-label">Returned</span></div>
        </div>
      </div>

      <div className="toolbar">
        <select value={biennium} onChange={(e) => handleBienniumChange(e.target.value)}>
          {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search nominees…"
        />
        <select value={committee} onChange={(e) => setCommittee(e.target.value)}>
          <option value="">All committees</option>
          {committees.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s === 'All statuses' ? '' : s}>{s}</option>)}
        </select>
      </div>

      <div className="card">
        <h3>Nominees ({filtered.length})</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SGA #</th>
                <th>NOMINEE</th>
                <th>COMMITTEE</th>
                <th>STATUS</th>
                <th>VOTE</th>
                <th>DATE</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.bill_id}>
                  <td>
                    <Link href={`/bills/${biennium}/${a.bill_number}`} className="appt-id-link">
                      {a.bill_id}
                    </Link>
                  </td>
                  <td className="appt-nominee">
                    <Link href={`/bills/${biennium}/${a.bill_number}`}>{a.nominee}</Link>
                  </td>
                  <td className="appt-committee">{a.committee ?? '—'}</td>
                  <td><StatusBadge status={a.confirmation_status} /></td>
                  <td className="appt-vote">
                    {a.yeas != null
                      ? <span><span className="appt-yea">{a.yeas}–{a.nays ?? 0}</span></span>
                      : <span className="muted">—</span>}
                  </td>
                  <td className="muted appt-date">{a.confirmed_date ?? a.introduced_date ?? '—'}</td>
                </tr>
              ))}
              {!filtered.length && (
                <tr><td colSpan={6} className="muted" style={{ textAlign: 'center', padding: '24px 0' }}>No appointments match the current filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
