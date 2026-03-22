import { headers } from 'next/headers'
import { appDb, initAppTables } from '@/lib/app-sqlite-db'
import { nowIso } from '@/lib/security'

export type AuthUser = {
  user_id: number
  email: string
  token: string
}

function parseBearer(authorization: string | null): string | null {
  if (!authorization || !authorization.startsWith('Bearer ')) return null
  const token = authorization.slice(7).trim()
  return token || null
}

export function requireUserFromHeaderValue(authorization: string | null): AuthUser {
  initAppTables()
  const token = parseBearer(authorization)
  if (!token) {
    throw Object.assign(new Error('Missing or invalid Authorization header'), { status: 401 })
  }

  const db = appDb()
  const row = db.prepare(`
    SELECT s.token, s.user_id, s.expires_at, u.email
    FROM app_sessions s
    JOIN app_users u ON u.user_id = s.user_id
    WHERE s.token = @token
  `).get({ token }) as { token: string; user_id: number; expires_at: string; email: string } | undefined

  if (!row) {
    throw Object.assign(new Error('Invalid session'), { status: 401 })
  }

  const expires = new Date(row.expires_at)
  if (Number.isNaN(expires.getTime()) || expires.getTime() < Date.now()) {
    db.prepare('DELETE FROM app_sessions WHERE token = @token').run({ token })
    throw Object.assign(new Error('Session expired'), { status: 401 })
  }

  return { user_id: row.user_id, email: row.email, token: row.token }
}

export async function requireUserFromRequestHeaders(): Promise<AuthUser> {
  const h = await headers()
  return requireUserFromHeaderValue(h.get('authorization'))
}

export function jsonError(detail: string, status = 400) {
  return Response.json({ detail, now: nowIso() }, { status })
}
