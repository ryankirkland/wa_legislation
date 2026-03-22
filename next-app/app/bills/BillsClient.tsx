'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { BillFeedItem } from '@/lib/data-client/types'

type BillsResponse = { items: BillFeedItem[] }
type MetaResponse = { biennia: string[] }
type FiltersResponse = { committees: string[] }

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return res.json() as Promise<T>
}

function deriveLegislativeStage(row: BillFeedItem): string {
  const status = (row.current_status ?? '').trim()
  const history = (row.current_history_line ?? '').trim()
  const gov = (row.governor_stage ?? '').trim()
  const text = `${status} ${history}`.toLowerCase()

  if (/^c\s+\d+\s+l\s+\d+$/i.test(status) || /chapter \d+,\s*\d{4} laws\./i.test(history)) {
    return 'Session Law'
  }
  if (/governor signed|governor vetoed|partial veto/i.test(history) || /^governor /i.test(gov)) {
    return 'Governor Acted'
  }
  if (/delivered to governor/i.test(history)) {
    return "On Governor's Desk"
  }
  if (/speaker signed|president signed|concurred in .*amendments/i.test(history)) {
    return 'Passed Legislature'
  }
  if (/third reading,\s*passed|passed final passage/i.test(history)) {
    return 'Passed Chamber'
  }
  if (
    /rules|second reading|2nd reading|third reading|consent calendar|floor file/i.test(text)
  ) {
    return 'On Floor Calendar'
  }
  if (
    /first reading,\s*referred to|executive action taken by committee|(^|\s)(majority|minority);/i.test(history)
  ) {
    return 'In Committee'
  }
  if (row.introduced_date) return 'Introduced'
  return 'Unknown'
}

export function BillsClient() {
  const [biennia, setBiennia] = useState<string[]>([])
  const [biennium, setBiennium] = useState('2025-26')
  const [searchInput, setSearchInput] = useState('')
  const [q, setQ] = useState('')
  const [committee, setCommittee] = useState('')
  const [governorStage, setGovernorStage] = useState('')
  const [onlyActive, setOnlyActive] = useState(false)
  const [rows, setRows] = useState<BillFeedItem[]>([])
  const [committees, setCommittees] = useState<string[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    fetchJson<MetaResponse>('/api/meta').then((res) => {
      if (cancelled) return
      setBiennia(res.biennia ?? [])
      if (res.biennia?.length) setBiennium((prev) => (res.biennia.includes(prev) ? prev : res.biennia[0]))
    }).catch((e) => {
      if (!cancelled) setError(String(e))
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const t = window.setTimeout(() => setQ(searchInput), 250)
    return () => window.clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    if (!biennium) return
    let cancelled = false
    fetchJson<FiltersResponse>(`/api/bills/filters?biennium=${encodeURIComponent(biennium)}`)
      .then((res) => { if (!cancelled) setCommittees(res.committees ?? []) })
      .catch((e) => { if (!cancelled) setError(String(e)) })
    return () => { cancelled = true }
  }, [biennium])

  useEffect(() => {
    if (!biennium) return
    let cancelled = false
    setError('')
    const params = new URLSearchParams({ biennium, limit: '200' })
    const term = q.trim()
    if (term.length >= 2) params.set('q', term)
    if (committee) params.set('committee', committee)
    if (governorStage) params.set('governor_stage', governorStage)
    if (onlyActive) params.set('only_active', 'true')
    fetchJson<BillsResponse>(`/api/bills?${params.toString()}`)
      .then((res) => { if (!cancelled) setRows(res.items ?? []) })
      .catch((e) => { if (!cancelled) setError(String(e)) })
    return () => { cancelled = true }
  }, [biennium, q, committee, governorStage, onlyActive])

  return (
    <>
      <h1>Bills</h1>
      {error ? <p className="muted" style={{ color: '#b83280' }}>{error}</p> : null}

      <div className="toolbar">
        <select value={biennium} onChange={(e) => setBiennium(e.target.value)}>
          {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search bills" />
        <select value={committee} onChange={(e) => setCommittee(e.target.value)}>
          <option value="">All committees</option>
          {committees.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={governorStage} onChange={(e) => setGovernorStage(e.target.value)}>
          <option value="">All governor stages</option>
          <option>Governor Signed</option>
          <option>Governor Vetoed</option>
          <option>Governor Partial Veto</option>
          <option>Has not reached governor</option>
        </select>
        <label><input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} /> Active only</label>
      </div>

      <div className="card">
        <h3>Bill results ({rows.length})</h3>
        <div className="table-wrap"><table><thead><tr><th>Bill</th><th>Stage</th><th>Status</th><th>History</th><th>Description</th></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={`${r.biennium}-${r.bill_number}`}>
              <td><Link href={`/bills/${r.biennium}/${r.bill_number}`}>{r.bill_id}</Link></td>
              <td>{deriveLegislativeStage(r)}</td>
              <td>{r.current_status}</td>
              <td>{r.current_history_line}</td>
              <td>{r.short_description}</td>
            </tr>
          ))}
        </tbody></table></div>
      </div>
    </>
  )
}
