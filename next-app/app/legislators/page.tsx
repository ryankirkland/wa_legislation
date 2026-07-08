import Link from 'next/link'
import { getDataClient } from '@/lib/data-client'
import { PartyBadge } from '@/components/Badges'
import { FindMyLegislators } from '@/components/FindMyLegislators'

type Props = {
  searchParams?: Promise<{ biennium?: string; q?: string; chamber?: string; party?: string; district?: string }>
}

export const metadata = {
  title: 'Legislators',
  description: 'Legislator activity and sponsorship statistics for Washington state legislation.',
}

export const revalidate = 300

export default async function LegislatorsPage({ searchParams }: Props) {
  const client = getDataClient()
  const biennia = client.listBiennia()
  const sp = searchParams ? await searchParams : {}
  const selected = sp?.biennium && biennia.includes(sp.biennium) ? sp.biennium : (biennia[0] ?? '2025-26')
  const query = (sp?.q ?? '').trim()
  const chamber = ['House', 'Senate'].includes(sp?.chamber ?? '') ? sp!.chamber! : ''
  const party = (sp?.party ?? '').trim()
  const district = (sp?.district ?? '').trim()
  const rows = client.legislators({
    biennium: selected,
    search: query,
    chamber: chamber || null,
    party: party || null,
    district: district || null,
    limit: 400,
    offset: 0,
  })

  return (
    <>
      <h1>Legislators</h1>
      <div style={{ marginBottom: 12 }}>
        <FindMyLegislators />
      </div>
      <div className="toolbar">
        <form method="get" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label htmlFor="biennium">Biennium</label>
          <select id="biennium" name="biennium" defaultValue={selected}>
            {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <label htmlFor="chamber" className="sr-only">Chamber</label>
          <select id="chamber" name="chamber" defaultValue={chamber}>
            <option value="">All chambers</option>
            <option value="House">House</option>
            <option value="Senate">Senate</option>
          </select>
          <label htmlFor="party" className="sr-only">Party</label>
          <select id="party" name="party" defaultValue={party}>
            <option value="">All parties</option>
            <option value="D">Democrat</option>
            <option value="R">Republican</option>
          </select>
          <label htmlFor="district" className="sr-only">District</label>
          <input
            id="district"
            name="district"
            type="text"
            inputMode="numeric"
            defaultValue={district}
            placeholder="District #"
            style={{ width: 90 }}
          />
          <label htmlFor="q" className="sr-only">Search legislators</label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search legislator name..."
            style={{ minWidth: 240 }}
          />
          <button type="submit">Go</button>
        </form>
      </div>

      <div className="card">
        <h3>Legislators ({rows.length})</h3>
        <div className="table-wrap"><table><thead><tr><th>Name</th><th>Chamber</th><th>Party</th><th>District</th><th title="Bills where this legislator is the prime sponsor">Prime Sponsor</th><th title="Bills co-sponsored (secondary sponsor)">Co-Sponsored</th><th>Votes</th><th>Committees</th></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.legislator_id}>
              <td><Link href={`/legislators/${r.legislator_id}`}>{r.long_name ?? `Legislator ${r.legislator_id}`}</Link></td>
              <td>{r.agency}</td>
              <td><PartyBadge party={r.party} /></td>
              <td>{r.district}</td>
              <td>{r.prime_sponsored}</td>
              <td>{r.co_sponsored}</td>
              <td>{r.total_votes}</td>
              <td>{r.committees}</td>
            </tr>
          ))}
          {!rows.length ? <tr><td colSpan={8}>No legislators match these filters.</td></tr> : null}
        </tbody></table></div>
      </div>
    </>
  )
}
