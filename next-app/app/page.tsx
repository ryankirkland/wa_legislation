import Link from 'next/link'
import { getDataClient } from '@/lib/data-client'
import { SponsorLinks } from '@/components/SponsorLinks'
import { BillIdDisplay } from '@/components/BillIdDisplay'
import { LegTermTooltip } from '@/components/LegTermTooltip'
import { FindMyLegislators } from '@/components/FindMyLegislators'

export const revalidate = 300

const CAPITOL_PHOTO_URL =
  'https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/MK03168_Washington_State_Capitol_%28Olympia%29.jpg/1280px-MK03168_Washington_State_Capitol_%28Olympia%29.jpg'

function fmt(n: number) {
  return n.toLocaleString('en-US')
}

function fmtDate(iso: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso.includes('T') ? iso : `${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

export default function HomePage() {
  const client = getDataClient()
  const biennia = client.listBiennia()
  const biennium = biennia[0] ?? '2025-26'
  const stats = client.sessionStats(biennium)
  const summary = client.homeSummary({ biennium, limit: 5 })
  const freshness = client.dataFreshness()
  const lastIngest = fmtDate(freshness.last_ingest_finished)
  const latestAction = fmtDate(freshness.latest_action_date)

  const govFeed = summary.governor_feed.slice(0, 5)
  const introduced = summary.latest_introduced.slice(0, 5)

  return (
    <>
      {/* ── Hero ───────────────────────────────────────────── */}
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
          <img src={CAPITOL_PHOTO_URL} alt="" className="landing-capitol-photo" />
          {govFeed[0] ? (
            <div className="landing-photo-overlay">
              <div className="card landing-activity-card">
                <p className="landing-activity-label">Latest Governor Action</p>
                <div className="news-meta" style={{ marginBottom: 6 }}>
                  <span className="news-tag">{govFeed[0].action}</span>
                  <span className="muted">{govFeed[0].action_date ?? 'Unknown date'}</span>
                </div>
                <h3 className="news-headline" style={{ marginTop: 0 }}>
                  <Link href={`/bills/${biennium}/${govFeed[0].bill_number}`}>
                    <BillIdDisplay billId={govFeed[0].bill_id} />: {govFeed[0].bill_name ?? 'Bill activity'}
                  </Link>
                </h3>
                <p className="news-summary" style={{ marginBottom: 0 }}>
                  {govFeed[0].bill_summary ?? 'Open bill details to view the latest action and documents.'}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* ── Session Stats Banner ────────────────────────────── */}
      <section className="home-stats-banner">
        <div className="home-stats-inner">
          <div className="home-stat">
            <span className="home-stat-num">{fmt(stats.total_bills)}</span>
            <span className="home-stat-label">
              Bills in&nbsp;
              <LegTermTooltip term="biennium">{biennium} session</LegTermTooltip>
            </span>
          </div>
          <div className="home-stat-divider" />
          <div className="home-stat">
            <span className="home-stat-num home-stat-num--green">{fmt(stats.bills_signed)}</span>
            <span className="home-stat-label">Signed by governor</span>
          </div>
          <div className="home-stat-divider" />
          <div className="home-stat">
            <span className="home-stat-num home-stat-num--amber">{fmt(stats.bills_vetoed)}</span>
            <span className="home-stat-label">Vetoed</span>
          </div>
          <div className="home-stat-divider" />
          <div className="home-stat">
            <span className="home-stat-num">{fmt(stats.introduced_this_week)}</span>
            <span className="home-stat-label">Introduced this week</span>
          </div>
          {stats.upcoming_meetings > 0 ? (
            <>
              <div className="home-stat-divider" />
              <div className="home-stat">
                <span className="home-stat-num">{fmt(stats.upcoming_meetings)}</span>
                <span className="home-stat-label">Committee meetings this week</span>
              </div>
            </>
          ) : null}
        </div>
        {(latestAction || lastIngest) ? (
          <p
            className="muted"
            style={{ textAlign: 'center', fontSize: 12, margin: '8px 0 0' }}
          >
            {latestAction ? `Latest legislative action: ${latestAction}` : null}
            {latestAction && lastIngest ? ' · ' : null}
            {lastIngest ? `Data last updated: ${lastIngest}` : null}
          </p>
        ) : null}
      </section>

      {/* ── Find Your Legislators ───────────────────────────── */}
      <section style={{ marginTop: 16 }}>
        <FindMyLegislators />
      </section>

      {/* ── Activity Strips ─────────────────────────────────── */}
      <section className="home-feeds">

        {/* Governor Actions */}
        <div className="home-feed-col">
          <div className="home-feed-header">
            <h2 className="home-feed-title">Recent Governor Actions</h2>
            <Link href="/feeds/governor" className="home-feed-see-all">See all →</Link>
          </div>
          <div className="home-feed-list">
            {govFeed.map((item) => (
              <article key={`${item.bill_id}-${item.action_date}`} className="home-feed-item">
                <div className="news-meta">
                  <span className={`news-tag ${item.outcome_type === 'governor_signed' ? '' : 'news-tag-warn'}`}>
                    {item.action}
                  </span>
                  <span className="muted">{item.action_date ?? '—'}</span>
                </div>
                <h3 className="home-feed-headline">
                  <Link href={`/bills/${biennium}/${item.bill_number}`}>
                    <BillIdDisplay billId={item.bill_id} />: {item.bill_name}
                  </Link>
                </h3>
                {item.sponsor_items.length > 0 && (
                  <p className="home-feed-sponsors"><SponsorLinks items={item.sponsor_items} /></p>
                )}
              </article>
            ))}
            {!govFeed.length && <p className="muted">No governor actions yet this session.</p>}
          </div>
        </div>

        {/* Recently Introduced */}
        <div className="home-feed-col">
          <div className="home-feed-header">
            <h2 className="home-feed-title">Recently Introduced</h2>
            <Link href="/feeds/introduced" className="home-feed-see-all">See all →</Link>
          </div>
          <div className="home-feed-list">
            {introduced.map((item) => (
              <article key={`${item.bill_id}-${item.action_date}`} className="home-feed-item">
                <div className="news-meta">
                  <span className="news-tag news-tag-alt">Introduced</span>
                  <span className="muted">{item.action_date ?? '—'}</span>
                </div>
                <h3 className="home-feed-headline">
                  <Link href={`/bills/${biennium}/${item.bill_number}`}>
                    <BillIdDisplay billId={item.bill_id} />: {item.bill_name}
                  </Link>
                </h3>
                {item.sponsor_items.length > 0 && (
                  <p className="home-feed-sponsors"><SponsorLinks items={item.sponsor_items} /></p>
                )}
              </article>
            ))}
            {!introduced.length && <p className="muted">No bills introduced recently.</p>}
          </div>
        </div>

      </section>
    </>
  )
}
