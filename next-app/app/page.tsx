import Link from 'next/link'
import { getDataClient } from '@/lib/data-client'

export const revalidate = 300

const CAPITOL_PHOTO_URL =
  'https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/MK03168_Washington_State_Capitol_%28Olympia%29.jpg/1280px-MK03168_Washington_State_Capitol_%28Olympia%29.jpg'

function formatLatestActivityTag(status: string | null | undefined): string {
  const raw = (status ?? '').trim()
  if (!raw) return 'Status Update'

  const prefixMatch = raw.match(/^([HS])\s*(.+)$/i)
  if (prefixMatch) {
    const chamber = prefixMatch[1].toUpperCase() === 'H' ? 'House' : 'Senate'
    const rest = (prefixMatch[2] ?? '').trim()
    if (!rest) return chamber
    return `${chamber}: ${rest}`
  }

  return raw
}

export default function HomePage() {
  const client = getDataClient()
  const biennia = client.listBiennia()
  const biennium = biennia[0] ?? '2025-26'
  const recentActivity = client.latestBillActivity({ biennium })

  return (
    <section className="landing-split">
      <div className="landing-left">
        <div className="landing-copy">
          <p className="landing-kicker">Washington Legislature Tracker</p>
          <h1 className="landing-title">Search Washington Bills, Legislators, and Committees</h1>
          <p className="landing-subtitle">
            Find bill status, sponsors, votes, amendments, and legislative activity across Washington state in one searchable interface.
          </p>
          <form action="/search" method="get" className="landing-search">
            <label htmlFor="landing-biennium" className="sr-only">Biennium</label>
            <select id="landing-biennium" name="biennium" defaultValue={biennium}>
              {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <label htmlFor="landing-q" className="sr-only">Search</label>
            <input
              id="landing-q"
              name="q"
              type="search"
              minLength={2}
              required
              placeholder="Try: HB 2320, Schoesler, Appropriations"
              autoFocus
            />
            <button type="submit">Search</button>
          </form>
          <div className="landing-or" aria-hidden="true">Or</div>
          <div className="landing-auth-actions">
            <Link href="/login" className="landing-auth-btn">Login</Link>
            <Link href="/signup" className="landing-auth-btn landing-auth-btn-secondary">Sign Up</Link>
          </div>
        </div>
      </div>
      <div className="landing-right">
        <img
          src={CAPITOL_PHOTO_URL}
          alt=""
          className="landing-capitol-photo"
        />
        {recentActivity ? (
          <div className="landing-photo-overlay">
            <div className="card landing-activity-card">
              <p className="landing-activity-label">Latest Bill Activity</p>
              <div className="news-meta" style={{ marginBottom: 6 }}>
                <span className="news-tag">
                  {formatLatestActivityTag(recentActivity.status)}
                </span>
                <span className="muted">{recentActivity.action_date ?? 'Unknown date'}</span>
              </div>
              <h3 className="news-headline" style={{ marginTop: 0 }}>
                <Link href={`/bills/${biennium}/${recentActivity.bill_number}`}>
                  {recentActivity.bill_id}: {recentActivity.bill_name ?? 'Bill activity'}
                </Link>
              </h3>
              <p className="news-summary" style={{ marginBottom: 0 }}>
                {recentActivity.history_line ?? recentActivity.bill_summary ?? 'Open bill details to view the latest action and documents.'}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
