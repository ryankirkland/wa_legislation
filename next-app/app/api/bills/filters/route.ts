import { NextRequest, NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const biennium = req.nextUrl.searchParams.get('biennium')
  if (!biennium) return NextResponse.json({ detail: 'biennium is required' }, { status: 400 })
  const client = getDataClient()
  return NextResponse.json({
    committees: client.listCommitteesForFilter(biennium),
    topics: client.listTopicsForFilter(biennium),
  })
}
