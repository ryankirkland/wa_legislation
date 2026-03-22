'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/AuthProvider'

type AuthResponse = { token: string; user_id: number; email: string }

export function SignupClient() {
  const router = useRouter()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.detail ?? 'Sign-up failed')
      const data = body as AuthResponse
      login(data.token, { user_id: data.user_id, email: data.email })
      router.push('/')
      router.refresh()
    } catch (err: any) {
      setError(err?.message ?? 'Sign-up failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="card" style={{ maxWidth: 440 }}>
      <h2>Create account</h2>
      <form onSubmit={onSubmit} className="grid">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8 chars)" required />
        {error ? <div className="muted" style={{ color: '#b83280' }}>{error}</div> : null}
        <button type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create account'}</button>
      </form>
    </div>
  )
}
