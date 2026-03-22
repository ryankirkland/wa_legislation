'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'

type FollowButtonProps = {
  entityType: 'bill' | 'legislator' | 'committee' | 'category'
  entityKey: string
  label?: string
}

type FollowItem = { entity_type: string; entity_key: string; created_at: string }

export function FollowButton({ entityType, entityKey, label }: FollowButtonProps) {
  const router = useRouter()
  const { token, user } = useAuth()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [isFollowing, setIsFollowing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [showAuthPrompt, setShowAuthPrompt] = useState(false)

  useEffect(() => {
    let cancelled = false
    setError('')
    if (!token) {
      setIsFollowing(false)
      setReady(true)
      return
    }
    setReady(false)
    fetch('/api/follows', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.detail ?? 'Failed to load follows')
        return res.json() as Promise<FollowItem[]>
      })
      .then((rows) => {
        if (cancelled) return
        setIsFollowing(rows.some((r) => r.entity_type === entityType && r.entity_key === entityKey))
        setReady(true)
      })
      .catch((err: any) => {
        if (cancelled) return
        setError(err?.message ?? 'Failed to load follow state')
        setReady(true)
      })
    return () => { cancelled = true }
  }, [token, entityType, entityKey])

  useEffect(() => {
    if (user) setShowAuthPrompt(false)
  }, [user])

  useEffect(() => {
    if (!showAuthPrompt) return
    function onPointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (!rootRef.current?.contains(target)) setShowAuthPrompt(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setShowAuthPrompt(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [showAuthPrompt])

  async function toggle() {
    if (!token) {
      setShowAuthPrompt(true)
      return
    }
    setLoading(true)
    setError('')
    try {
      if (isFollowing) {
        const qs = new URLSearchParams({ entity_type: entityType, entity_key: entityKey })
        const res = await fetch(`/api/follows?${qs.toString()}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.detail ?? 'Failed to unfollow')
        setIsFollowing(false)
      } else {
        const res = await fetch('/api/follows', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ entity_type: entityType, entity_key: entityKey }),
        })
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.detail ?? 'Failed to follow')
        setIsFollowing(true)
      }
      router.refresh()
    } catch (err: any) {
      setError(err?.message ?? 'Follow update failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div ref={rootRef} className="follow-button-wrap">
      <button className="follow-button-trigger" type="button" onClick={() => { void toggle() }} disabled={loading || !ready}>
        {!ready ? 'Loading...' : loading ? (isFollowing ? 'Unfollowing...' : 'Following...') : (isFollowing ? 'Unfollow' : `Follow ${label ?? entityType}`)}
      </button>
      {!user && showAuthPrompt ? (
        <div className="follow-auth-popover" role="dialog" aria-label="Sign in to follow">
          <div className="follow-auth-popover-title">Follow this {label ?? entityType}</div>
          <div className="muted">
            <Link href="/login">Log in</Link> or <Link href="/signup">sign up</Link> to save it to your followed items.
          </div>
        </div>
      ) : null}
      {error ? <div className="follow-error muted">{error}</div> : null}
    </div>
  )
}
