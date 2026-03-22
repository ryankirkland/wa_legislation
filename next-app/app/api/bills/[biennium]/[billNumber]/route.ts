import { NextRequest, NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ biennium: string; billNumber: string }> },
) {
  const { biennium, billNumber } = await ctx.params
  const num = Number(billNumber)
  if (!Number.isFinite(num)) return NextResponse.json({ detail: 'Invalid bill number' }, { status: 400 })

  const includeTextAssets = req.nextUrl.searchParams.get('include_text_assets') === 'true'
  const data = getDataClient().billDetailCore({ biennium, billNumber: num, includeTextAssets })
  if (!data) return NextResponse.json({ detail: 'Bill not found' }, { status: 404 })

  if (includeTextAssets) {
    return NextResponse.json(data)
  }

  return NextResponse.json(data)
}
