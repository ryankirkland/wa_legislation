import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getDataClient } from '@/lib/data-client'
import { PartyBadge, AgencyBadge } from '@/components/Badges'

type Props = {
  searchParams?: Promise<{ biennium?: string; q?: string }>
}

export const metadata = {
  title: 'Search',
  description: 'Search Washington bills, legislators, and committees.',
}

export const revalidate = 60

function normalize(s: string | null | undefined): string {
  return (s ?? '').trim().toLowerCase()
}

function maybeRedirectExactMatch(
  biennium: string,
  query: string,
  results: ReturnType<ReturnType<typeof getDataClient>['search']>,
) {
  const q = normalize(query)
  if (!q) return

  const exactBills = results.bills.filter((b) => normalize(b.bill_id) === q || String(b.bill_number) === q)
  if (exactBills.length) {
    const byBillNumber = Array.from(new Set(exactBills.map((b) => b.bill_number)))
    if (byBillNumber.length === 1) {
      redirect(`/bills/${biennium}/${byBillNumber[0]}`)
    }
  }

  const exactLegislators = results.legislators.filter((l) => normalize(l.long_name) === q)
  if (exactLegislators.length === 1) {
    redirect(`/legislators/${exactLegislators[0].legislator_id}`)
  }

  const exactCommittees = results.committees.filter((c) => normalize(c.name) === q)
  if (exactCommittees.length === 1) {
    redirect(`/committees/${exactCommittees[0].committee_id}`)
  }

  const total =
    results.bills.length + results.legislators.length + results.committees.length
  if (total === 1) {
    if (results.bills.length === 1) {
      redirect(`/bills/${biennium}/${results.bills[0].bill_number}`)
    }
    if (results.legislators.length === 1) {
      redirect(`/legislators/${results.legislators[0].legislator_id}`)
    }
    if (results.committees.length === 1) {
      redirect(`/committees/${results.committees[0].committee_id}`)
    }
  }
}

/** Render an FTS snippet whose highlights are delimited with [[ and ]].
 *  Splitting client-side avoids dangerouslySetInnerHTML on bill text. */
function renderSnippet(snippet: string) {
  const parts = snippet.split(/\[\[|\]\]/)
  return parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : <span key={i}>{part}</span>))
}

export default async function SearchPage({ searchParams }: Props) {
  const client = getDataClient()
  const biennia = client.listBiennia()
  const sp = searchParams ? await searchParams : {}
  const biennium = sp?.biennium && biennia.includes(sp.biennium) ? sp.biennium : (biennia[0] ?? '2025-26')
  const query = (sp?.q ?? '').trim()
  const results = query.length >= 2 ? client.search({ biennium, q: query, limit: 50 }) : null
  if (results && query.length >= 2) {
    maybeRedirectExactMatch(biennium, query, results)
  }

  return (
    <>
      <h1>Search</h1>
      <div className="toolbar">
        <form method="get" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label htmlFor="biennium">Biennium</label>
          <select id="biennium" name="biennium" defaultValue={biennium}>
            {biennia.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            minLength={2}
            placeholder="bill number/id, legislator name, or committee name..."
            style={{ minWidth: 280 }}
          />
          <button type="submit">Search</button>
        </form>
      </div>

      {!query ? <p className="muted">Enter at least 2 characters to search.</p> : null}
      {query && query.length < 2 ? <p className="muted">Search requires at least 2 characters.</p> : null}

      {results ? (
        <div className="grid two">
          <section className="card">
            <h3>Bills ({results.bills.length})</h3>
            <div className="table-wrap"><table><thead><tr><th>Bill</th><th>Description</th></tr></thead><tbody>
              {results.bills.map((b) => (
                <tr key={`${b.bill_id}-${b.bill_number}`}>
                  <td>
                    <Link href={`/bills/${biennium}/${b.bill_number}`}>{b.bill_id}</Link>
                    {b.variants > 1 && (
                      <span className="variant-badge" title={`${b.variants} versions of this bill`}>+{b.variants - 1}</span>
                    )}
                  </td>
                  <td>{b.short_description}</td>
                </tr>
              ))}
              {!results.bills.length ? <tr><td colSpan={2}>No bill matches</td></tr> : null}
            </tbody></table></div>
          </section>

          {results.text_matches.length > 0 ? (
            <section className="card">
              <h3>Matches in Bill Text ({results.text_matches.length})</h3>
              <p className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                Bills whose full text mentions your search, even when the title doesn&apos;t.
              </p>
              <div className="table-wrap"><table><thead><tr><th>Bill</th><th>Excerpt</th></tr></thead><tbody>
                {results.text_matches.map((m) => (
                  <tr key={`text-${m.bill_number}`}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <Link href={`/bills/${biennium}/${m.bill_number}`}>{m.bill_id}</Link>
                      {m.short_description ? (
                        <div className="muted" style={{ fontSize: 12 }}>{m.short_description}</div>
                      ) : null}
                    </td>
                    <td style={{ fontSize: 13 }}>{m.snippet ? renderSnippet(m.snippet) : null}</td>
                  </tr>
                ))}
              </tbody></table></div>
            </section>
          ) : null}

          <section className="card">
            <h3>Legislators ({results.legislators.length})</h3>
            <div className="table-wrap"><table><thead><tr><th>Name</th><th>Party</th><th>District</th></tr></thead><tbody>
              {results.legislators.map((l) => (
                <tr key={l.legislator_id}>
                  <td><Link href={`/legislators/${l.legislator_id}`}>{l.long_name ?? l.legislator_id}</Link></td>
                  <td><PartyBadge party={l.party} /></td>
                  <td>{l.district}</td>
                </tr>
              ))}
              {!results.legislators.length ? <tr><td colSpan={3}>No legislator matches</td></tr> : null}
            </tbody></table></div>
          </section>

          <section className="card">
            <h3>Committees ({results.committees.length})</h3>
            <div className="table-wrap"><table><thead><tr><th>Agency</th><th>Name</th></tr></thead><tbody>
              {results.committees.map((c) => (
                <tr key={c.committee_id}>
                  <td><AgencyBadge agency={c.agency} /></td>
                  <td><Link href={`/committees/${c.committee_id}`}>{c.name ?? c.committee_id}</Link></td>
                </tr>
              ))}
              {!results.committees.length ? <tr><td colSpan={2}>No committee matches</td></tr> : null}
            </tbody></table></div>
          </section>
        </div>
      ) : null}
    </>
  )
}
