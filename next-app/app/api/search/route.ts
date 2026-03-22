import { NextRequest, NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const biennium = q.get('biennium')
  const term = (q.get('q') ?? '').trim()
  if (!biennium) return NextResponse.json({ detail: 'biennium is required' }, { status: 400 })
  if (term.length < 2) return NextResponse.json({ detail: 'q must be at least 2 characters' }, { status: 400 })

  const limit = Math.min(Math.max(Number(q.get('limit') ?? 20) || 20, 1), 200)
  const data = getDataClient().search({ biennium, q: term, limit })
  return NextResponse.json(data)
}
