import { appDb, initAppTables } from '@/lib/app-sqlite-db'
import { requireUserFromRequestHeaders } from '@/lib/auth-server'

export const runtime = 'nodejs'

export async function POST() {
  initAppTables()
  try {
    const user = await requireUserFromRequestHeaders()
    appDb().prepare('DELETE FROM app_sessions WHERE token = @token').run({ token: user.token })
    return Response.json({ ok: true })
  } catch (err: any) {
    return Response.json({ detail: err?.message ?? 'Unauthorized' }, { status: err?.status ?? 401 })
  }
}
