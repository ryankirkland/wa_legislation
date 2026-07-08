'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { BillFeedItem } from '@/lib/data-client/types'
import { StageBadge } from '@/components/Badges'
import { TopicFilter, type TopicOption } from '@/components/TopicFilter'
import { TopicTagList } from '@/components/TopicTagList'
import { BillIdDisplay } from '@/components/BillIdDisplay'
import { LegTermTooltip } from '@/components/LegTermTooltip'

type BillsResponse = { items: BillFeedItem[]; total: number; limit: number; offset: number }

const PAGE_SIZE = 100
type MetaResponse = { biennia: string[] }
type FiltersResponse = { committees: string[]; topics: TopicOption[] }

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return res.json() as Promise<T>
}

// Cache topic tags per bill number to avoid redundant fetches
const topicCache = new Map<string, string[]>()

export function BillsClient() {
  const [biennia, setBiennia] = useState<string[]>([])
  const [biennium, setBiennium] = useState('2025-26')
  const [searchInput, setSearchInput] = useState('')
  const [q, setQ] = useState('')
  const [committee, setCommittee] = useState('')
  const [governorStage, setGovernorStage] = useState('')
  const [selectedTopics, setSelectedTopics] = useState<string[]>([])
  const [onlyActive, setOnlyActive] = useState(false)
  const [rows, setRows] = useState<BillFeedItem[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [committees, setCommittees] = useState<string[]>([])
  const [topicOptions, setTopicOptions] = useState<TopicOption[]>([])
  const [billTopics, setBillTopics] = useState<Record<string, string[]>>({})
  const [error, setError] = useState('')

  // Load biennia
  useEffect(() => {
    let cancelled = false
    fetchJson<MetaResponse>('/api/meta').then((res) => {
      if (cancelled) return
      setBiennia(res.biennia ?? [])
      if (res.biennia?.length) setBiennium((prev) => (res.biennia.includes(prev) ? prev : res.biennia[0]))
    }).catch((e) => { if (!cancelled) setError(String(e)) })
    return () => { cancelled = true }
  }, [])

  // Debounce search input
  useEffect(() => {
    const t = window.setTimeout(() => setQ(searchInput), 250)
    return () => window.clearTimeout(t)
  }, [searchInput])

  // Load filter options when biennium changes
  useEffect(() => {
    if (!biennium) return
    let cancelled = false
    fetchJson<FiltersResponse>(`/api/bills/filters?biennium=${encodeURIComponent(biennium)}`)
      .then((res) => {
        if (cancelled) return
        setCommittees(res.committees ?? [])
        setTopicOptions(res.topics ?? [])
      })
      .catch((e) => { if (!cancelled) setError(String(e)) })
    return () => { cancelled = true }
  }, [biennium])

  // Reset to page 1 whenever a filter changes
  useEffect(() => {
    setOffset(0)
  }, [biennium, q, committee, governorStage, selectedTopics, onlyActive])

  // Fetch bills when any filter or page changes
  useEffect(() => {
    if (!biennium) return
    let cancelled = false
    setError('')
    const params = new URLSearchParams({ biennium, limit: String(PAGE_SIZE), offset: String(offset) })
    const term = q.trim()
    if (term.length >= 2) params.set('q', term)
    if (committee) params.set('committee', committee)
    if (governorStage) params.set('governor_stage', governorStage)
    if (onlyActive) params.set('only_active', 'true')
    if (selectedTopics.length > 0) params.set('topics', selectedTopics.join(','))
    fetchJson<BillsResponse>(`/api/bills?${params.toString()}`)
      .then((res) => {
        if (cancelled) return
        setRows(res.items ?? [])
        setTotal(res.total ?? (res.items?.length ?? 0))
      })
      .catch((e) => { if (!cancelled) setError(String(e)) })
    return () => { cancelled = true }
  }, [biennium, q, committee, governorStage, selectedTopics, onlyActive, offset])

  // Fetch topic tags for visible bills (batched, cached)
  useEffect(() => {
    if (!biennium || !rows.length) return
    let cancelled = false
    const missing = rows.filter((r) => {
      const key = `${biennium}-${r.bill_number}`
      return !topicCache.has(key)
    })
    if (!missing.length) {
      // All cached — update state from cache
      const snapshot: Record<string, string[]> = {}
      rows.forEach((r) => {
        const key = `${biennium}-${r.bill_number}`
        snapshot[key] = topicCache.get(key) ?? []
      })
      setBillTopics(snapshot)
      return
    }
    // Fetch missing in parallel (up to 50 at a time to avoid overwhelming)
    const batch = missing.slice(0, 50)
    Promise.all(
      batch.map((r) =>
        fetchJson<{ topics: string[] }>(
          `/api/bills/${encodeURIComponent(biennium)}/${r.bill_number}/topics`
        ).then((res) => ({ bill_number: r.bill_number, topics: res.topics ?? [] }))
         .catch(() => ({ bill_number: r.bill_number, topics: [] }))
      )
    ).then((results) => {
      if (cancelled) return
      results.forEach(({ bill_number, topics }) => {
        topicCache.set(`${biennium}-${bill_number}`, topics)
      })
      const snapshot: Record<string, string[]> = {}
      rows.forEach((r) => {
        const key = `${biennium}-${r.bill_number}`
        snapshot[key] = topicCache.get(key) ?? []
      })
      setBillTopics(snapshot)
    })
    return () => { cancelled = true }
  }, [biennium, rows])

  return (
    <>
      <h1>Bills</h1>
      {error ? <p className="muted" style={{ color: '#b83280' }}>{error}</p> : null}

      <div className="toolbar">
        <LegTermTooltip term="biennium" underline={false}>
          <select value={biennium} onChange={(e) => { setBiennium(e.target.value); setSelectedTopics([]) }}>
            {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </LegTermTooltip>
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

      <TopicFilter
        topics={topicOptions}
        selected={selectedTopics}
        onChange={setSelectedTopics}
      />

      <div className="card">
        <h3>
          {total > 0
            ? `Bills ${total <= PAGE_SIZE ? `(${total.toLocaleString('en-US')})` : `— showing ${(offset + 1).toLocaleString('en-US')}–${Math.min(offset + rows.length, total).toLocaleString('en-US')} of ${total.toLocaleString('en-US')}`}`
            : 'Bills (0)'}
        </h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>BILL</th>
                <th>STAGE</th>
                <th>DESCRIPTION</th>
                <th>TOPICS</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const key = `${biennium}-${r.bill_number}`
                const tags = billTopics[key] ?? []
                return (
                  <tr key={key}>
                    <td><Link href={`/bills/${r.biennium}/${r.bill_number}`}><BillIdDisplay billId={r.bill_id} /></Link></td>
                    <td><StageBadge row={r} /></td>
                    <td>{r.short_description}</td>
                    <td>
                      <TopicTagList topics={tags} biennium={biennium} max={2} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {total > PAGE_SIZE ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            >
              ← Previous
            </button>
            <span className="muted" style={{ fontSize: 13 }}>
              Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
            </span>
            <button
              type="button"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => setOffset(offset + PAGE_SIZE)}
            >
              Next →
            </button>
          </div>
        ) : null}
      </div>
    </>
  )
}
