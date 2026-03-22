import { appDb, initAppTables } from '@/lib/app-sqlite-db'
import { generateToken, hashPassword, nowIso, sessionExpiryIso } from '@/lib/security'

export const runtime = 'nodejs'

type SignupBody = { email?: string; password?: string }

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export async function POST(req: Request) {
  initAppTables()
  let body: SignupBody
  try {
    body = await req.json()
  } catch {
    return Response.json({ detail: 'Invalid JSON body' }, { status: 400 })
  }

  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')

  if (!validEmail(email)) return Response.json({ detail: 'Invalid email' }, { status: 422 })
  if (password.length < 8 || password.length > 200) {
    return Response.json({ detail: 'Password must be 8-200 characters' }, { status: 422 })
  }

  const db = appDb()
  const existing = db.prepare('SELECT user_id FROM app_users WHERE email = @email').get({ email }) as { user_id: number } | undefined
  if (existing) return Response.json({ detail: 'Email already exists' }, { status: 409 })

  db.prepare(`
    INSERT INTO app_users (email, password_hash, created_at)
    VALUES (@email, @password_hash, @created_at)
  `).run({
    email,
    password_hash: hashPassword(password),
    created_at: nowIso(),
  })
  const row = db.prepare('SELECT user_id FROM app_users WHERE email = @email').get({ email }) as { user_id: number }
  const token = generateToken()
  db.prepare(`
    INSERT INTO app_sessions (token, user_id, created_at, expires_at)
    VALUES (@token, @user_id, @created_at, @expires_at)
  `).run({
    token,
    user_id: row.user_id,
    created_at: nowIso(),
    expires_at: sessionExpiryIso(),
  })

  return Response.json({ token, user_id: row.user_id, email })
}
