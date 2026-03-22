import { NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ committeeId: string }> },
) {
  const { committeeId } = await ctx.params
  const id = Number(committeeId)
  if (!Number.isFinite(id)) return NextResponse.json({ detail: 'Invalid committee id' }, { status: 400 })

  const data = getDataClient().committeeDetail({ committeeId: id })
  if (!data) return NextResponse.json({ detail: 'Committee not found' }, { status: 404 })
  return NextResponse.json(data)
}
