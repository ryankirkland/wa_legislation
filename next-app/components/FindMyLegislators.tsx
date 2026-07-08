'use client'

import Link from 'next/link'
import { useState } from 'react'
import { PartyBadge } from '@/components/Badges'

type LookupResult = {
  matched_address: string
  district: number
  biennium: string
  legislators: Array<{
    legislator_id: number
    long_name: string | null
    agency: string | null
    party: string | null
    district: string | null
  }>
}

export function FindMyLegislators() {
  const [address, setAddress] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<LookupResult | null>(null)

  async function lookup(e: React.FormEvent) {
    e.preventDefault()
    if (!address.trim()) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const res = await fetch(`/api/district-lookup?address=${encodeURIComponent(address.trim())}`)
      const body = await res.json()
      if (!res.ok) throw new Error(body?.detail ?? `Lookup failed (${res.status})`)
      setResult(body as LookupResult)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const senators = result?.legislators.filter((l) => l.agency === 'Senate') ?? []
  const reps = result?.legislators.filter((l) => l.agency === 'House') ?? []

  return (
    <div className="card">
      <h3>Find Your Legislators</h3>
      <form onSubmit={lookup} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Your street address, e.g. 1423 E Pine St, Seattle, WA"
          aria-label="Street address"
          style={{ flex: '1 1 280px', minWidth: 220 }}
        />
        <button type="submit" disabled={loading || !address.trim()}>
          {loading ? 'Looking up…' : 'Find'}
        </button>
      </form>
      <p className="muted" style={{ fontSize: 11, marginTop: 6, marginBottom: 0 }}>
        Your address is sent to the US Census geocoder to find your district and is never stored.
      </p>

      {error ? <p style={{ color: '#b83280', marginTop: 10, marginBottom: 0 }}>{error}</p> : null}

      {result ? (
        <div style={{ marginTop: 12 }}>
          <p style={{ marginBottom: 8 }}>
            <strong>Legislative District {result.district}</strong>
            <span className="muted" style={{ fontSize: 12 }}> · {result.matched_address}</span>
          </p>
          {result.legislators.length ? (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
              {[...senators, ...reps].map((l) => (
                <li key={l.legislator_id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <PartyBadge party={l.party} />
                  <Link href={`/legislators/${l.legislator_id}`}>{l.long_name ?? `Legislator ${l.legislator_id}`}</Link>
                  <span className="muted" style={{ fontSize: 12 }}>{l.agency}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted" style={{ marginBottom: 0 }}>
              No legislators found for district {result.district} in {result.biennium}.
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}
