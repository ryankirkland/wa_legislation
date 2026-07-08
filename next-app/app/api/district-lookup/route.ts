import { NextRequest, NextResponse } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

const CENSUS_GEOCODER = 'https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress'
const WA_STATE_FIPS = '53'

// Basic per-IP throttle since this route proxies a third-party service.
// Dev-grade by design: in-memory, resets on restart.
const RATE_LIMIT = 10
const RATE_WINDOW_MS = 60_000
const hits = new Map<string, number[]>()

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  return recent.length > RATE_LIMIT
}

type CensusGeography = { BASENAME?: string; NAME?: string; STATE?: string }

function findLayer(geographies: Record<string, CensusGeography[]>, needle: string): CensusGeography | null {
  // Census prefixes layer names with a vintage year (e.g. "2024 State
  // Legislative Districts - Upper"), so match by substring.
  for (const [key, rows] of Object.entries(geographies)) {
    if (key.includes(needle) && rows.length) return rows[0]
  }
  return null
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const address = (q.get('address') ?? '').trim()
  if (address.length < 8) {
    return NextResponse.json({ detail: 'Enter a full street address, e.g. "1423 E Pine St, Seattle, WA"' }, { status: 422 })
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  if (rateLimited(ip)) {
    return NextResponse.json({ detail: 'Too many lookups — try again in a minute.' }, { status: 429 })
  }

  const client = getDataClient()
  const biennia = client.listBiennia()
  const bienniumParam = q.get('biennium')
  const biennium = bienniumParam && biennia.includes(bienniumParam) ? bienniumParam : (biennia[0] ?? '2025-26')

  const url = new URL(CENSUS_GEOCODER)
  url.searchParams.set('address', address)
  url.searchParams.set('benchmark', 'Public_AR_Current')
  url.searchParams.set('vintage', 'Current_Current')
  url.searchParams.set('format', 'json')

  let payload: any
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    // The address is forwarded to the US Census geocoder for district
    // resolution only; it is not logged or stored anywhere in this app.
    const res = await fetch(url, { signal: controller.signal })
    clearTimeout(timer)
    if (!res.ok) throw new Error(`geocoder status ${res.status}`)
    payload = await res.json()
  } catch {
    return NextResponse.json({ detail: 'District lookup service is unavailable right now — try again shortly, or use the district filter on the Legislators page.' }, { status: 502 })
  }

  const match = payload?.result?.addressMatches?.[0]
  if (!match) {
    return NextResponse.json({ detail: 'Address not found. Include street, city, and WA (e.g. "1423 E Pine St, Seattle, WA").' }, { status: 404 })
  }

  const geographies: Record<string, CensusGeography[]> = match.geographies ?? {}
  const upper = findLayer(geographies, 'State Legislative Districts - Upper')
  const lower = findLayer(geographies, 'State Legislative Districts - Lower')
  const layer = upper ?? lower
  if (!layer?.BASENAME) {
    return NextResponse.json({ detail: 'Could not determine a legislative district for that address.' }, { status: 404 })
  }
  if (layer.STATE && layer.STATE !== WA_STATE_FIPS) {
    return NextResponse.json({ detail: 'That address is outside Washington state.' }, { status: 422 })
  }

  const district = String(parseInt(layer.BASENAME, 10))
  const legislators = client.legislators({ biennium, district, limit: 10, offset: 0 })

  return NextResponse.json({
    matched_address: match.matchedAddress ?? address,
    district: Number(district),
    biennium,
    legislators: legislators.map((l) => ({
      legislator_id: l.legislator_id,
      long_name: l.long_name,
      agency: l.agency,
      party: l.party,
      district: l.district,
    })),
  })
}
