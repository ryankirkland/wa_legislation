import { NextRequest, NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ biennium: string; billNumber: string }> },
) {
  const { biennium, billNumber } = await ctx.params
  const num = Number(billNumber)
  if (!Number.isFinite(num)) return NextResponse.json({ detail: 'Invalid bill number' }, { status: 400 })
  const topics = getDataClient().billTopicTags(biennium, num)
  return NextResponse.json({ topics })
}
