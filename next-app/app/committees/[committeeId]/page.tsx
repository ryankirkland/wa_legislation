import Link from 'next/link'
import { FollowButton } from '@/components/FollowButton'
import { AiSummaryPlaceholder } from '@/components/AiSummaryPlaceholder'

type Props = { params: Promise<{ committeeId: string }> }

export async function generateMetadata({ params }: Props) {
  const { committeeId } = await params
  return {
    title: `Committee ${committeeId}`,
    description: 'Committee members, meetings, and hearing activity.',
  }
}

export default async function CommitteeDetailPage({ params }: Props) {
  const { committeeId } = await params
  const id = Number(committeeId)
  if (!Number.isFinite(id)) return <p>Invalid committee id.</p>
  const { getDataClient } = await import('@/lib/data-client')
  const data = getDataClient().committeeDetail({ committeeId: id })
  if (!data) return <p>Committee not found.</p>

  return (
    <>
      <h1>{data.profile.name ?? `Committee ${committeeId}`}</h1>
      <p className="muted">
        {[
          data.profile.agency ? `Agency: ${data.profile.agency}` : '',
          data.profile.acronym ? `Acronym: ${data.profile.acronym}` : '',
          `Meetings: ${data.profile.meetings}`,
          `Items: ${data.profile.hearing_items}`,
        ].filter(Boolean).join(' | ')}
      </p>
      <FollowButton entityType="committee" entityKey={String(id)} label="committee" />

      <div style={{ marginTop: 12, marginBottom: 12 }}>
        <AiSummaryPlaceholder
          contextLabel={data.profile.name ?? `committee ${committeeId}`}
          prompts={[
            'Committee focus areas based on hearings and agenda items',
            'Recent meeting activity trends and cancellations',
            'Most common hearing types and policy throughput',
            'Upcoming likely areas of attention based on recent patterns',
          ]}
        />
      </div>

      <div className="grid two">
        <div className="card">
          <h3>Members</h3>
          {data.members.length ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                gap: 10,
              }}
            >
              {data.members.map((m) => (
                <Link
                  key={m.legislator_id}
                  href={`/legislators/${m.legislator_id}`}
                  style={{
                    display: 'block',
                    border: '1px solid rgba(15, 23, 32, 0.08)',
                    background: '#fff',
                    padding: 8,
                    textDecoration: 'none',
                    color: 'inherit',
                  }}
                >
                  <div style={{ marginBottom: 6, minHeight: 40 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.2 }}>
                      {m.long_name ?? `Legislator ${m.legislator_id}`}
                    </div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      {[m.party ?? 'Unknown', m.district ? `District ${m.district}` : null].filter(Boolean).join(' | ')}
                    </div>
                  </div>
                  {m.legislator_photo_link ? (
                    <img
                      src={m.legislator_photo_link}
                      alt={`${m.long_name ?? `Legislator ${m.legislator_id}`} photo`}
                      style={{
                        display: 'block',
                        width: '100%',
                        aspectRatio: '3 / 4',
                        objectFit: 'cover',
                        objectPosition: 'top center',
                        border: '1px solid rgba(15, 23, 32, 0.08)',
                      }}
                    />
                  ) : (
                    <div
                      className="muted"
                      style={{
                        width: '100%',
                        aspectRatio: '3 / 4',
                        border: '1px solid rgba(15, 23, 32, 0.08)',
                        background: 'rgba(15, 23, 32, 0.02)',
                        display: 'grid',
                        placeItems: 'center',
                        textAlign: 'center',
                        fontSize: 12,
                        padding: 8,
                      }}
                    >
                      No photo
                    </div>
                  )}
                </Link>
              ))}
            </div>
          ) : (
            <p className="muted" style={{ marginBottom: 0 }}>No members found</p>
          )}
        </div>
        <div className="card">
          <h3>Hearing Type Mix</h3>
          <div className="table-wrap"><table><thead><tr><th>Hearing Type</th><th>Items</th></tr></thead><tbody>
            {data.hearing_types.map((h, i) => (
              <tr key={`${h.hearing_type}-${i}`}><td>{h.hearing_type ?? 'Unknown'}</td><td>{h.items}</td></tr>
            ))}
            {!data.hearing_types.length ? <tr><td colSpan={2}>No hearing type data</td></tr> : null}
          </tbody></table></div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <h3>Meetings</h3>
        <div className="table-wrap"><table><thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Status</th><th>Bills on Agenda</th></tr></thead><tbody>
          {data.meetings.map((m) => {
            const dt = m.meeting_date ? new Date(m.meeting_date) : null
            const dateStr = dt && !Number.isNaN(dt.getTime())
              ? dt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
              : (m.meeting_date ?? 'Unknown')
            const timeStr = dt && !Number.isNaN(dt.getTime())
              ? dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
              : ''
            return (
              <tr key={m.agenda_id} style={m.cancelled ? { opacity: 0.55 } : undefined}>
                <td style={{ whiteSpace: 'nowrap' }}>{dateStr}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{timeStr}</td>
                <td>{m.committee_type}</td>
                <td>{m.cancelled ? 'Cancelled' : 'Held'}</td>
                <td>
                  {m.bills.length ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {m.bills.map((b, i) => (
                        <Link
                          key={`${m.agenda_id}-${b.bill_number}-${i}`}
                          href={`/bills/${data.profile.biennium}/${b.bill_number}`}
                          title={[b.short_description, b.hearing_type ? `(${b.hearing_type})` : null].filter(Boolean).join(' ')}
                          style={{
                            display: 'inline-block',
                            border: '1px solid rgba(15, 23, 32, 0.12)',
                            padding: '1px 6px',
                            fontSize: 12,
                            textDecoration: 'none',
                          }}
                        >
                          {b.bill_id ?? `#${b.bill_number}`}
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <span className="muted" style={{ fontSize: 12 }}>
                      {m.items > 0 ? `${m.items} non-bill item${m.items === 1 ? '' : 's'} (work session)` : 'No agenda items'}
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody></table></div>
      </div>
    </>
  )
}
