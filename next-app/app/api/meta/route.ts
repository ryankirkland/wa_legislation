import { NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

export async function GET() {
  return NextResponse.json({ biennia: getDataClient().listBiennia() })
}
