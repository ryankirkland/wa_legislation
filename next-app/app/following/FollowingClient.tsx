'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'

type FollowItem = {
  entity_type: 'bill' | 'legislator' | 'committee' | 'category' | string
  entity_key: string
  created_at: string
}

function followHref(item: FollowItem): string | null {
  if (item.entity_type === 'bill') {
    const [biennium, billNumber] = item.entity_key.split(':')
    if (biennium && billNumber) return `/bills/${biennium}/${billNumber}`
    return null
  }
  if (item.entity_type === 'legislator') return `/legislators/${item.entity_key}`
  if (item.entity_type === 'committee') return `/committees/${item.entity_key}`
  return null
}

export function FollowingClient() {
  const { token, user } = useAuth()
  const [items, setItems] = useState<FollowItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    if (!token) {
      setItems([])
      return
    }
    setLoading(true)
    setError('')
    fetch('/api/follows', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.detail ?? 'Failed to load follows')
        return res.json() as Promise<FollowItem[]>
      })
      .then((rows) => {
        if (cancelled) return
        setItems(rows)
      })
      .catch((err: any) => {
        if (cancelled) return
        setError(err?.message ?? 'Failed to load follows')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [token])

  if (!user) {
    return <p className="muted"><Link href="/login">Log in</Link> to see followed bills, legislators, and committees.</p>
  }

  return (
    <div className="card">
      <h2>Following</h2>
      <p className="muted">{user.email}</p>
      {loading ? <p className="muted">Loading follows...</p> : null}
      {error ? <p className="muted" style={{ color: '#b83280' }}>{error}</p> : null}
      {!loading && !items.length ? <p className="muted">No follows yet. Visit a bill, legislator, or committee detail page to add one.</p> : null}
      {!!items.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Type</th><th>Entity</th><th>Created</th></tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const href = followHref(item)
                return (
                  <tr key={`${item.entity_type}:${item.entity_key}`}>
                    <td>{item.entity_type}</td>
                    <td>{href ? <Link href={href}>{item.entity_key}</Link> : item.entity_key}</td>
                    <td>{item.created_at}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}
