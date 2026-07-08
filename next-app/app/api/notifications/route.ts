import { appDb, initAppTables } from '@/lib/app-sqlite-db'
import { requireUserFromRequestHeaders, jsonError } from '@/lib/auth-server'
import { nowIso } from '@/lib/security'

export const runtime = 'nodejs'

export async function GET() {
  initAppTables()
  let user
  try {
    user = await requireUserFromRequestHeaders()
  } catch (err: any) {
    return jsonError(err?.message ?? 'Unauthorized', err?.status ?? 401)
  }

  const db = appDb()
  const rows = db.prepare(`
    SELECT notification_id, entity_type, entity_key, biennium, bill_number,
           event_summary, action_date, created_at, read_at
    FROM user_notifications
    WHERE user_id = @user_id
    ORDER BY created_at DESC, notification_id DESC
    LIMIT 200
  `).all({ user_id: user.user_id })

  const unread = db.prepare(`
    SELECT COUNT(*) AS n FROM user_notifications
    WHERE user_id = @user_id AND read_at IS NULL
  `).get({ user_id: user.user_id }) as { n: number }

  return Response.json({ items: rows, unread: unread.n })
}

export async function POST() {
  // Marks all of the user's notifications as read.
  initAppTables()
  let user
  try {
    user = await requireUserFromRequestHeaders()
  } catch (err: any) {
    return jsonError(err?.message ?? 'Unauthorized', err?.status ?? 401)
  }

  const db = appDb()
  db.prepare(`
    UPDATE user_notifications SET read_at = @now
    WHERE user_id = @user_id AND read_at IS NULL
  `).run({ user_id: user.user_id, now: nowIso() })

  return Response.json({ ok: true })
}
