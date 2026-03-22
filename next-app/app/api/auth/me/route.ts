import { initAppTables } from '@/lib/app-sqlite-db'
import { requireUserFromRequestHeaders } from '@/lib/auth-server'

export const runtime = 'nodejs'

export async function GET() {
  initAppTables()
  try {
    const user = await requireUserFromRequestHeaders()
    return Response.json({ user_id: user.user_id, email: user.email })
  } catch (err: any) {
    return Response.json({ detail: err?.message ?? 'Unauthorized' }, { status: err?.status ?? 401 })
  }
}
