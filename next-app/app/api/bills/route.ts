import { NextRequest, NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const biennium = q.get('biennium')
  if (!biennium) return NextResponse.json({ detail: 'biennium is required' }, { status: 400 })

  const limit = Math.min(Math.max(Number(q.get('limit') ?? 200) || 200, 1), 500)
  const offset = Math.max(Number(q.get('offset') ?? 0) || 0, 0)
  const includeFilters = q.get('include_filters') === 'true'
  const onlyActive = q.get('only_active') === 'true'
  const search = q.get('q')
  const committee = q.get('committee')
  const governorStage = q.get('governor_stage')
  const topicsParam = q.get('topics')
  const topics = topicsParam ? topicsParam.split(',').map((t) => t.trim()).filter(Boolean) : null

  const client = getDataClient()
  const filterArgs = { biennium, search, onlyActive, committee, governorStage, topics }
  const payload: Record<string, unknown> = {
    items: client.billList({ ...filterArgs, limit, offset }),
    total: client.billListTotal(filterArgs),
    limit,
    offset,
  }
  if (includeFilters) payload.committees = client.listCommitteesForFilter(biennium)
  return NextResponse.json(payload)
}
