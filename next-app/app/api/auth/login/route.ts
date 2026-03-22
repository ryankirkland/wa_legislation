import { appDb, initAppTables } from '@/lib/app-sqlite-db'
import { generateToken, nowIso, sessionExpiryIso, verifyPassword } from '@/lib/security'

export const runtime = 'nodejs'

type LoginBody = { email?: string; password?: string }

export async function POST(req: Request) {
  initAppTables()
  let body: LoginBody
  try {
    body = await req.json()
  } catch {
    return Response.json({ detail: 'Invalid JSON body' }, { status: 400 })
  }

  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  const db = appDb()
  const row = db.prepare(`
    SELECT user_id, email, password_hash
    FROM app_users
    WHERE email = @email
  `).get({ email }) as { user_id: number; email: string; password_hash: string } | undefined

  if (!row || !verifyPassword(password, row.password_hash)) {
    return Response.json({ detail: 'Invalid credentials' }, { status: 401 })
  }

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

  return Response.json({ token, user_id: row.user_id, email: row.email })
}
