import Link from 'next/link'
import { getDataClient } from '@/lib/data-client'
import { PartyBadge } from '@/components/Badges'

type Props = {
  searchParams?: Promise<{ biennium?: string; q?: string }>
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
  const rows = client.legislators({ biennium: selected, search: query, limit: 400, offset: 0 })

  return (
    <>
      <h1>Legislators</h1>
      <div className="toolbar">
        <form method="get" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label htmlFor="biennium">Biennium</label>
          <select id="biennium" name="biennium" defaultValue={selected}>
            {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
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
        <div className="table-wrap"><table><thead><tr><th>Name</th><th>Party</th><th>District</th><th>Sponsored</th><th>Votes</th><th>Committees</th></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.legislator_id}>
              <td><Link href={`/legislators/${r.legislator_id}`}>{r.long_name ?? `Legislator ${r.legislator_id}`}</Link></td>
              <td><PartyBadge party={r.party} /></td>
              <td>{r.district}</td>
              <td>{r.sponsored_bills}</td>
              <td>{r.total_votes}</td>
              <td>{r.committees}</td>
            </tr>
          ))}
        </tbody></table></div>
      </div>
    </>
  )
}
