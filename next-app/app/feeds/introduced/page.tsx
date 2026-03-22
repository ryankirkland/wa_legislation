import Link from 'next/link'
import { SponsorLinks } from '@/components/SponsorLinks'
import { getDataClient } from '@/lib/data-client'

type Props = {
  searchParams?: Promise<{ biennium?: string }>
}

export const metadata = {
  title: 'Introduced Bills Feed',
  description: 'Recent Washington state bills introduced by biennium.',
}

export const revalidate = 300

export default async function IntroducedFeedPage({ searchParams }: Props) {
  const client = getDataClient()
  const biennia = client.listBiennia()
  const sp = searchParams ? await searchParams : {}
  const selected = sp?.biennium && biennia.includes(sp.biennium) ? sp.biennium : (biennia[0] ?? '2025-26')
  const data = client.homeSummary({ biennium: selected, limit: 200 })

  return (
    <>
      <h1>Introduced Bills Feed</h1>
      <div className="toolbar">
        <form method="get" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label htmlFor="biennium">Biennium</label>
          <select id="biennium" name="biennium" defaultValue={selected}>
            {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <button type="submit">Go</button>
        </form>
      </div>

      <div className="card feed-scroll-wrap">
        <div className="news-feed feed-scroll">
          {data.latest_introduced.map((item) => (
            <article key={`${item.bill_id}-${item.action_date}`} className="news-card">
              <div className="news-meta">
                <span className="news-tag news-tag-alt">Introduced</span>
                <span className="muted">{item.action_date ?? 'Unknown date'}</span>
              </div>
              <h3 className="news-headline">
                <Link href={`/bills/${selected}/${item.bill_number}`}>{item.bill_id}: {item.bill_name}</Link>
              </h3>
              <p className="news-summary">{item.bill_summary}</p>
              <p className="news-sponsors"><strong>Sponsors:</strong> <SponsorLinks items={item.sponsor_items} /></p>
            </article>
          ))}
          {!data.latest_introduced.length ? <p className="muted">No introduced bills found for this biennium.</p> : null}
        </div>
      </div>
    </>
  )
}
