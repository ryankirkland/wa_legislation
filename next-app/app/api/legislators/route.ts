import { NextRequest, NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const biennium = req.nextUrl.searchParams.get('biennium')
  if (!biennium) return NextResponse.json({ detail: 'biennium is required' }, { status: 400 })

  const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get('limit') ?? 200) || 200, 1), 500)
  const offset = Math.max(Number(req.nextUrl.searchParams.get('offset') ?? 0) || 0, 0)

  return NextResponse.json({
    items: getDataClient().legislators({ biennium, limit, offset }),
  })
}
