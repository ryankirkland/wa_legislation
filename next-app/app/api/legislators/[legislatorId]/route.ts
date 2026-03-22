import { NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ legislatorId: string }> },
) {
  const { legislatorId } = await ctx.params
  const id = Number(legislatorId)
  if (!Number.isFinite(id)) return NextResponse.json({ detail: 'Invalid legislator id' }, { status: 400 })

  const data = getDataClient().legislatorDetail({ legislatorId: id })
  if (!data) return NextResponse.json({ detail: 'Legislator not found' }, { status: 404 })
  return NextResponse.json(data)
}
