'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'

type User = { user_id: number; email: string }
type AuthState = {
  token: string | null
  user: User | null
  login: (token: string, user: User) => void
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

async function authFetch<T>(url: string, opts?: RequestInit, token?: string | null): Promise<T> {
  const headers = new Headers(opts?.headers ?? {})
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (opts?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const res = await fetch(url, { ...opts, headers })
  if (!res.ok) {
    let detail = `Request failed: ${res.status}`
    try {
      const body = await res.json()
      if (body?.detail) detail = body.detail
    } catch {}
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    setToken(window.localStorage.getItem('auth_token'))
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!token) {
      setUser(null)
      return
    }
    authFetch<User>('/api/auth/me', undefined, token)
      .then((u) => { if (!cancelled) setUser(u) })
      .catch(() => {
        if (cancelled) return
        window.localStorage.removeItem('auth_token')
        setToken(null)
        setUser(null)
      })
    return () => { cancelled = true }
  }, [token])

  const value = useMemo<AuthState>(() => ({
    token,
    user,
    login: (newToken, newUser) => {
      window.localStorage.setItem('auth_token', newToken)
      setToken(newToken)
      setUser(newUser)
    },
    logout: async () => {
      try {
        await authFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token)
      } catch {}
      window.localStorage.removeItem('auth_token')
      setToken(null)
      setUser(null)
    },
  }), [token, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
