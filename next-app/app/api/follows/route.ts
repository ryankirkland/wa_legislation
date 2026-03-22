import { appDb, initAppTables } from '@/lib/app-sqlite-db'
import { requireUserFromRequestHeaders } from '@/lib/auth-server'
import { nowIso } from '@/lib/security'

export const runtime = 'nodejs'

const ENTITY_TYPES = new Set(['bill', 'legislator', 'committee', 'category'])

type FollowBody = { entity_type?: string; entity_key?: string }

export async function GET() {
  initAppTables()
  try {
    const user = await requireUserFromRequestHeaders()
    const rows = appDb().prepare(`
      SELECT entity_type, entity_key, created_at
      FROM app_follows
      WHERE user_id = @user_id
      ORDER BY created_at DESC
    `).all({ user_id: user.user_id })
    return Response.json(rows)
  } catch (err: any) {
    return Response.json({ detail: err?.message ?? 'Unauthorized' }, { status: err?.status ?? 401 })
  }
}

export async function POST(req: Request) {
  initAppTables()
  try {
    const user = await requireUserFromRequestHeaders()
    let body: FollowBody
    try {
      body = await req.json()
    } catch {
      return Response.json({ detail: 'Invalid JSON body' }, { status: 400 })
    }
    const entityType = String(body.entity_type ?? '')
    const entityKey = String(body.entity_key ?? '').trim()
    if (!ENTITY_TYPES.has(entityType) || !entityKey) {
      return Response.json({ detail: 'Invalid follow payload' }, { status: 422 })
    }

    const db = appDb()
    db.prepare(`
      INSERT OR IGNORE INTO app_follows (user_id, entity_type, entity_key, created_at)
      VALUES (@user_id, @entity_type, @entity_key, @created_at)
    `).run({
      user_id: user.user_id,
      entity_type: entityType,
      entity_key: entityKey,
      created_at: nowIso(),
    })
    const row = db.prepare(`
      SELECT entity_type, entity_key, created_at
      FROM app_follows
      WHERE user_id = @user_id AND entity_type = @entity_type AND entity_key = @entity_key
    `).get({
      user_id: user.user_id,
      entity_type: entityType,
      entity_key: entityKey,
    })
    return Response.json(row)
  } catch (err: any) {
    return Response.json({ detail: err?.message ?? 'Unauthorized' }, { status: err?.status ?? 401 })
  }
}

export async function DELETE(req: Request) {
  initAppTables()
  try {
    const user = await requireUserFromRequestHeaders()
    const url = new URL(req.url)
    const entityType = url.searchParams.get('entity_type') ?? ''
    const entityKey = url.searchParams.get('entity_key') ?? ''
    if (!ENTITY_TYPES.has(entityType) || !entityKey) {
      return Response.json({ detail: 'Invalid follow key' }, { status: 422 })
    }
    appDb().prepare(`
      DELETE FROM app_follows
      WHERE user_id = @user_id AND entity_type = @entity_type AND entity_key = @entity_key
    `).run({
      user_id: user.user_id,
      entity_type: entityType,
      entity_key: entityKey,
    })
    return Response.json({ ok: true })
  } catch (err: any) {
    return Response.json({ detail: err?.message ?? 'Unauthorized' }, { status: err?.status ?? 401 })
  }
}
