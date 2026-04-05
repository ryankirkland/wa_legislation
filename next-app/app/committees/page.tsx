import Link from 'next/link'
import { getDataClient } from '@/lib/data-client'
import { AgencyBadge } from '@/components/Badges'

type Props = {
  searchParams?: Promise<{ biennium?: string; q?: string }>
}

export const metadata = {
  title: 'Committees',
  description: 'Committee activity and hearing metrics for Washington state legislation.',
}

export const revalidate = 300

export default async function CommitteesPage({ searchParams }: Props) {
  const client = getDataClient()
  const biennia = client.listBiennia()
  const sp = searchParams ? await searchParams : {}
  const selected = sp?.biennium && biennia.includes(sp.biennium) ? sp.biennium : (biennia[0] ?? '2025-26')
  const query = (sp?.q ?? '').trim()
  const rows = client.committees({ biennium: selected, search: query, limit: 400, offset: 0 })

  return (
    <>
      <h1>Committees</h1>
      <div className="toolbar">
        <form method="get" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label htmlFor="biennium">Biennium</label>
          <select id="biennium" name="biennium" defaultValue={selected}>
            {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <label htmlFor="q" className="sr-only">Search committees</label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search committee name..."
            style={{ minWidth: 240 }}
          />
          <button type="submit">Go</button>
        </form>
      </div>

      <div className="card">
        <div className="table-wrap"><table><thead><tr><th>Name</th><th>Agency</th><th>Members</th><th>Meetings</th><th>Items</th></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.committee_id}>
              <td><Link href={`/committees/${r.committee_id}`}>{r.name ?? `Committee ${r.committee_id}`}</Link></td>
              <td><AgencyBadge agency={r.agency} /></td>
              <td>{r.memberships}</td>
              <td>{r.meetings}</td>
              <td>{r.hearing_items}</td>
            </tr>
          ))}
        </tbody></table></div>
      </div>
    </>
  )
}
