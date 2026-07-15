import Link from 'next/link'
import { FollowButton } from '@/components/FollowButton'
import { LegislatorVoteActivityTable } from '@/components/LegislatorVoteActivityTable'
import { AiSummaryPlaceholder } from '@/components/AiSummaryPlaceholder'
import { LinkifiedSummary } from '@/components/LinkifiedSummary'

type Props = { params: Promise<{ legislatorId: string }> }

export async function generateMetadata({ params }: Props) {
  const { legislatorId } = await params
  return {
    title: `Legislator ${legislatorId}`,
    description: `Legislator sponsorship and voting detail.`,
  }
}

export default async function LegislatorDetailPage({ params }: Props) {
  const { legislatorId } = await params
  const id = Number(legislatorId)
  if (!Number.isFinite(id)) return <p>Invalid legislator id.</p>
  const { getDataClient } = await import('@/lib/data-client')
  const data = getDataClient().legislatorDetail({ legislatorId: id })
  if (!data) return <p>Legislator not found.</p>
  const latestSponsoredBill = data.sponsored_bills[0] ?? null
  const latestVotedBill = data.vote_activity[0] ?? null

  return (
    <>
      <h1>{data.profile.long_name ?? `Legislator ${legislatorId}`}</h1>
      <FollowButton entityType="legislator" entityKey={String(id)} label="legislator" />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(220px, 280px) minmax(0, 1.8fr)',
          gap: 12,
          alignItems: 'stretch',
          marginTop: 12,
        }}
      >
        <div
          style={{
            border: '1px solid rgba(15, 23, 32, 0.08)',
            background: '#fff',
            minHeight: 240,
            display: 'flex',
            alignItems: 'stretch',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {data.profile.legislator_photo_link ? (
              <img
                src={data.profile.legislator_photo_link}
                alt={data.profile.long_name ? `${data.profile.long_name} photo` : `Legislator ${legislatorId} photo`}
                style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center' }}
              />
          ) : (
            <p className="muted" style={{ alignSelf: 'center' }}>No photo available.</p>
          )}
        </div>
        <div className="card">
          <h3>Summary</h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <div>
              <div className="muted" style={{ fontSize: 12 }}>District</div>
              <div>{data.profile.district ?? 'Unknown'}</div>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12 }}>Party</div>
              <div>{data.profile.party ?? 'Unknown'}</div>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12 }}>Chamber</div>
              <div>{data.profile.agency ?? 'Unknown'}</div>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12 }}>Biennium</div>
              <div>{data.profile.biennium ?? 'Unknown'}</div>
            </div>
          </div>

          {(data.profile.phone || data.profile.email) ? (
            <div style={{ marginBottom: 12 }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Contact</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                {data.profile.phone ? (
                  <a href={`tel:${data.profile.phone.replace(/[^\d+]/g, '')}`}>{data.profile.phone}</a>
                ) : null}
                {data.profile.email ? (
                  <a href={`mailto:${data.profile.email}`}>{data.profile.email}</a>
                ) : null}
              </div>
            </div>
          ) : null}

          <div style={{ marginBottom: 12 }}>
            <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Committees</div>
            {data.committees.length ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {data.committees.map((c, i) => (
                  <Link
                    key={`${c.committee_id}-${i}`}
                    href={`/committees/${c.committee_id}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      border: '1px solid rgba(15, 23, 32, 0.08)',
                      padding: '4px 8px',
                      textDecoration: 'none',
                      color: 'inherit',
                      background: '#fff',
                    }}
                  >
                    <span>{c.name ?? `Committee ${c.committee_id}`}</span>
                    {c.role ? <span className="muted" style={{ fontSize: 12 }}>({c.role})</span> : null}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ margin: 0 }}>No committee memberships recorded for this biennium.</p>
            )}
          </div>

          <div className="grid two" style={{ gap: 8 }}>
            <div>
              <h4 style={{ marginBottom: 8 }}>Last Bill Sponsored</h4>
              <div className="card" style={{ margin: 0 }}>
                {latestSponsoredBill ? (
                  <article className="news-card">
                    <div className="news-meta">
                      <span className="news-tag">
                        {`Primary Sponsor? ${latestSponsoredBill.is_primary ? 'Yes' : 'No'}`}
                      </span>
                      <span style={{ textAlign: 'right' }}>
                        <Link href={`/bills/${latestSponsoredBill.biennium}/${latestSponsoredBill.bill_number}`}>
                          {latestSponsoredBill.bill_id}
                        </Link>
                        <span className="muted" style={{ display: 'block' }}>
                          {latestSponsoredBill.introduced_date ?? 'Unknown date'}
                        </span>
                      </span>
                    </div>
                    <p className="news-summary" style={{ marginTop: 8, marginBottom: 0 }}>
                      {latestSponsoredBill.legal_title ?? latestSponsoredBill.short_description ?? 'No bill title available'}
                    </p>
                  </article>
                ) : (
                  <p className="muted" style={{ marginBottom: 0 }}>No sponsored bills recorded.</p>
                )}
              </div>
            </div>
            <div>
              <h4 style={{ marginBottom: 8 }}>Last Bill Voted On</h4>
              <div className="card" style={{ margin: 0 }}>
                {latestVotedBill ? (
                  <article className="news-card">
                    <div className="news-meta">
                      <span className="news-tag">{`Vote: ${latestVotedBill.vote ?? 'Unknown'}`}</span>
                      <span style={{ textAlign: 'right' }}>
                        {latestVotedBill.bill_number != null ? (
                          <Link href={`/bills/${data.profile.biennium ?? '2025-26'}/${latestVotedBill.bill_number}`}>
                            {latestVotedBill.bill_id ?? `Bill ${latestVotedBill.bill_number}`}
                          </Link>
                        ) : (
                          (latestVotedBill.bill_id ?? 'Unknown bill')
                        )}
                        <span className="muted" style={{ display: 'block' }}>
                          {latestVotedBill.vote_date ?? 'Unknown date'}
                        </span>
                      </span>
                    </div>
                    <p className="news-summary" style={{ marginTop: 8, marginBottom: 0 }}>
                      {latestVotedBill.legal_title ?? latestVotedBill.short_description ?? 'No bill title available'}
                    </p>
                  </article>
                ) : (
                  <p className="muted" style={{ marginBottom: 0 }}>No vote activity recorded.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        {data.ai_summary && data.ai_summary_meta ? (
          <div className="card">
            <h3>AI Summary</h3>
            <LinkifiedSummary text={data.ai_summary} biennium={data.profile.biennium ?? '2025-26'} />
            <p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>
              AI-generated ({data.ai_summary_meta.model}, {data.ai_summary_meta.generated_at.slice(0, 10)}).
              Describes the legislative record only; may contain errors.
            </p>
          </div>
        ) : (
          <AiSummaryPlaceholder
            contextLabel={data.profile.long_name ?? `legislator ${legislatorId}`}
            prompts={[
              'Voting pattern summary by chamber and issue area',
              'Top sponsorship themes and frequent policy topics',
              'Notable bipartisan or caucus-aligned voting patterns',
              'Recent activity highlights based on votes and sponsored bills',
            ]}
          />
        )}
      </div>

      <LegislatorVoteActivityTable biennium={data.profile.biennium} rows={data.vote_activity} />

      <div className="grid two" style={{ marginTop: 12 }}>
        <div className="card">
          <h3>Sponsorship Timeline</h3>
          <div className="table-wrap"><table><thead><tr><th>Date</th><th>Bills</th></tr></thead><tbody>
            {data.bills_over_time.map((r, i) => (
              <tr key={`${r.date}-${i}`}><td>{r.date}</td><td>{r.bills}</td></tr>
            ))}
            {!data.bills_over_time.length ? <tr><td colSpan={2}>No timeline data</td></tr> : null}
          </tbody></table></div>
        </div>
        <div className="card">
          <h3>Sponsored Bills</h3>
          <div className="table-wrap"><table><thead><tr><th>Bill</th><th>Date</th><th>Description</th></tr></thead><tbody>
            {data.sponsored_bills.map((b) => (
              <tr key={`${b.biennium}-${b.bill_id}`}>
                <td><Link href={`/bills/${b.biennium}/${b.bill_number}`}>{b.bill_id}</Link></td>
                <td>{b.introduced_date}</td>
                <td>{b.short_description}</td>
              </tr>
            ))}
          </tbody></table></div>
        </div>
      </div>
    </>
  )
}
