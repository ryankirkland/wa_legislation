'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'

type NotificationItem = {
  notification_id: number
  entity_type: string
  entity_key: string
  biennium: string | null
  bill_number: number | null
  event_summary: string
  action_date: string | null
  created_at: string
  read_at: string | null
}

type NotificationsResponse = { items: NotificationItem[]; unread: number }

function notificationHref(item: NotificationItem): string | null {
  if (item.entity_type === 'bill' && item.biennium && item.bill_number != null) {
    return `/bills/${item.biennium}/${item.bill_number}`
  }
  return null
}

function billLabel(item: NotificationItem): string {
  if (item.entity_type === 'bill' && item.biennium && item.bill_number != null) {
    return `Bill ${item.bill_number} (${item.biennium})`
  }
  return item.entity_key
}

export function NotificationsClient() {
  const { token, user } = useAuth()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    if (!token) {
      setItems([])
      setUnread(0)
      return
    }
    setLoading(true)
    setError('')
    fetch('/api/notifications', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.detail ?? 'Failed to load notifications')
        return res.json() as Promise<NotificationsResponse>
      })
      .then((body) => {
        if (cancelled) return
        setItems(body.items)
        setUnread(body.unread)
      })
      .catch((err: any) => {
        if (cancelled) return
        setError(err?.message ?? 'Failed to load notifications')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [token])

  async function markAllRead() {
    if (!token) return
    try {
      await fetch('/api/notifications', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
      setItems((prev) => prev.map((i) => ({ ...i, read_at: i.read_at ?? new Date().toISOString() })))
      setUnread(0)
    } catch {}
  }

  if (!user) {
    return (
      <p className="muted">
        <Link href="/login">Log in</Link> to see activity on the bills you follow.
      </p>
    )
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <p className="muted" style={{ margin: 0 }}>
          {unread > 0 ? `${unread} unread` : 'All caught up'} · updates appear after each data refresh
        </p>
        {unread > 0 ? (
          <button type="button" onClick={markAllRead}>Mark all read</button>
        ) : null}
      </div>

      {loading ? <p className="muted">Loading notifications…</p> : null}
      {error ? <p className="muted" style={{ color: '#b83280' }}>{error}</p> : null}
      {!loading && !items.length ? (
        <p className="muted" style={{ marginBottom: 0 }}>
          Nothing yet. Follow a bill from its detail page and you&apos;ll see its activity here after the next data refresh.
        </p>
      ) : null}

      {items.length ? (
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table>
            <thead><tr><th>Bill</th><th>What happened</th><th>Action date</th></tr></thead>
            <tbody>
              {items.map((item) => {
                const href = notificationHref(item)
                return (
                  <tr key={item.notification_id} style={item.read_at ? { opacity: 0.65 } : undefined}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {href ? <Link href={href}>{billLabel(item)}</Link> : billLabel(item)}
                      {!item.read_at ? <span title="Unread" style={{ color: 'var(--evergreen, #05472a)', marginLeft: 6 }}>●</span> : null}
                    </td>
                    <td>{item.event_summary}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{item.action_date ?? ''}</td>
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
