import { NextRequest, NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const biennium = req.nextUrl.searchParams.get('biennium')
  const limitRaw = req.nextUrl.searchParams.get('limit')
  const limit = Math.min(Math.max(Number(limitRaw ?? 20) || 20, 1), 200)

  if (!biennium) {
    return NextResponse.json({ detail: 'biennium is required' }, { status: 400 })
  }

  return NextResponse.json(getDataClient().homeSummary({ biennium, limit }))
}
