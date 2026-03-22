'use client'

import { useMemo } from 'react'

type TextVersion = {
  source_type?: string
  source_key?: string
  source_label?: string
  source_url?: string | null
  extracted_text?: string | null
  bill_id?: string
}

type SourceLink = {
  source_type?: string
  source_label?: string
  htm_url?: string | null
  pdf_url?: string | null
  bill_id?: string
}

type AmendmentMeta = {
  bill_id?: string
  name?: string | null
  floor_number?: number | null
  sponsor_name?: string | null
  type?: string | null
  description?: string | null
  floor_action?: string | null
  floor_action_date?: string | null
  htm_url?: string | null
  pdf_url?: string | null
}

type AmendmentRow = {
  name: string
  billId?: string
  number?: number | null
  sponsor?: string | null
  type?: string | null
  description?: string | null
  action?: string | null
  actionDate?: string | null
  amendmentDate?: string | null
  htmUrl?: string | null
  pdfUrl?: string | null
}

function uniqueBy<T>(items: T[], keyFn: (item: T) => string): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const key = keyFn(item)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

function parseHeaderFields(extractedText: string): {
  number?: number
  sponsor?: string
  action?: string
  actionDate?: string
  inferredType?: string
  inferredDescription?: string
} {
  const lines = extractedText.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 40)
  let number: number | undefined
  let sponsor: string | undefined
  let action: string | undefined
  let actionDate: string | undefined
  let inferredType: string | undefined
  let inferredDescription: string | undefined

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^-+\s*[HS]\s+AMD\b/i.test(line) || /^-\s*[HS]\s*AMD\b/i.test(line)) {
      inferredType = 'Floor'
      const maybeNum = lines[i + 1]
      if (maybeNum && /^\d+$/.test(maybeNum)) number = Number(maybeNum)
      continue
    }
    const sponsorMatch = line.match(/^By\s+(?:Representative|Senator)\s+(.+)$/i)
    if (sponsorMatch && !sponsor) {
      sponsor = sponsorMatch[1].trim()
      continue
    }
    const actionMatch = line.match(
      /^(WITHDRAWN|ADOPTED|NOT ADOPTED|FAILED ADOPTION|FAILED|DENIED|RULED OUT OF ORDER|OUT OF ORDER|REFERRED|PASSED)(?:\s+(\d{2}\/\d{2}\/\d{4}))?$/i,
    )
    if (actionMatch && !action) {
      const raw = actionMatch[1].toUpperCase()
      action =
        raw === 'NOT ADOPTED' ? 'Not Adopted' :
        raw === 'FAILED ADOPTION' ? 'Failed Adoption' :
        raw === 'RULED OUT OF ORDER' ? 'Ruled Out Of Order' :
        raw === 'OUT OF ORDER' ? 'Out Of Order' :
        raw.charAt(0) + raw.slice(1).toLowerCase()
      actionDate = actionMatch[2]
      continue
    }
    if (!inferredDescription && /^On page\s+\d+/i.test(line)) {
      inferredDescription = line
    }
  }

  return { number, sponsor, action, actionDate, inferredType, inferredDescription }
}

function labelRank(label: string): number {
  const hyphenCount = (label.match(/-/g) ?? []).length
  const alphaWeight = label.replace(/\d+/g, '').length
  return hyphenCount * 10 + alphaWeight
}

function formatAction(action?: string | null, date?: string | null): string {
  const a = (action ?? '').trim()
  const d = (date ?? '').trim()
  if (a && d) return `${a} ${d}`
  if (a) return a
  if (d) return d
  return 'Unknown'
}

export function AmendmentTable({
  textVersions,
  sourceTextLinks,
  amendmentsMeta,
}: {
  textVersions: TextVersion[]
  sourceTextLinks: SourceLink[]
  amendmentsMeta: AmendmentMeta[]
}) {
  const rows = useMemo(() => {
    const amendmentLinks = uniqueBy(
      sourceTextLinks.filter((l) => l.source_type === 'amendment' && l.source_label),
      (l) => [
        String(l.source_label ?? ''),
        String(l.htm_url ?? ''),
        String(l.pdf_url ?? ''),
      ].join('|'),
    )

    const headerByLabel = new Map<string, ReturnType<typeof parseHeaderFields>>()
    for (const tv of textVersions) {
      if (tv.source_type !== 'amendment') continue
      const label = String(tv.source_label ?? '')
      if (!label || headerByLabel.has(label)) continue
      const text = String(tv.extracted_text ?? '')
      if (!text.trim()) continue
      headerByLabel.set(label, parseHeaderFields(text))
    }

    const metaByLabel = new Map<string, AmendmentMeta>()
    for (const meta of amendmentsMeta) {
      const label = String(meta.name ?? '')
      if (!label) continue
      const existing = metaByLabel.get(label)
      if (!existing) {
        metaByLabel.set(label, meta)
        continue
      }
      const existingScore =
        Number(existing.floor_number != null) +
        Number(!!existing.sponsor_name) +
        Number(!!existing.type) +
        Number(!!existing.description) +
        Number(!!existing.floor_action) +
        Number(!!existing.floor_action_date)
      const nextScore =
        Number(meta.floor_number != null) +
        Number(!!meta.sponsor_name) +
        Number(!!meta.type) +
        Number(!!meta.description) +
        Number(!!meta.floor_action) +
        Number(!!meta.floor_action_date)
      if (nextScore > existingScore) metaByLabel.set(label, meta)
    }

    const out: AmendmentRow[] = amendmentLinks.map((link) => {
      const name = String(link.source_label)
      const meta = metaByLabel.get(name)
      const parsed = headerByLabel.get(name)
      return {
        name,
        billId: link.bill_id ?? meta?.bill_id,
        number: meta?.floor_number ?? parsed?.number,
        sponsor: meta?.sponsor_name ?? parsed?.sponsor ?? null,
        type: meta?.type ?? parsed?.inferredType ?? null,
        description: meta?.description ?? parsed?.inferredDescription ?? null,
        action: meta?.floor_action ?? parsed?.action ?? null,
        actionDate: meta?.floor_action_date ?? parsed?.actionDate ?? null,
        amendmentDate: meta?.floor_action_date ?? parsed?.actionDate ?? null,
        htmUrl: link.htm_url ?? meta?.htm_url ?? null,
        pdfUrl: link.pdf_url ?? meta?.pdf_url ?? null,
      }
    })

    out.sort((a, b) => {
      const ad = a.actionDate ?? ''
      const bd = b.actionDate ?? ''
      if (ad !== bd) return bd.localeCompare(ad)
      const ar = labelRank(a.name)
      const br = labelRank(b.name)
      if (ar !== br) return ar - br
      return a.name.localeCompare(b.name)
    })

    return out
  }, [textVersions, sourceTextLinks, amendmentsMeta])

  if (!rows.length) return <p className="muted">No amendment links found.</p>

  return (
    <div className="table-wrap" style={{ maxHeight: 650 }}>
      <table>
        <thead>
          <tr>
            <th>Amendment</th>
            <th>Number</th>
            <th>Sponsor</th>
            <th>Type</th>
            <th>Description</th>
            <th>Amendment Date</th>
            <th>Status Date</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.name}|${row.htmUrl ?? ''}|${row.pdfUrl ?? ''}`}>
              <td>
                {row.htmUrl ? <a href={row.htmUrl} target="_blank" rel="noreferrer">{row.name}</a> : row.name}
                {row.pdfUrl ? <> <a href={row.pdfUrl} target="_blank" rel="noreferrer">PDF</a></> : null}
              </td>
              <td>
                {row.number != null ? (
                  row.htmUrl || row.pdfUrl ? (
                    <a href={row.htmUrl ?? row.pdfUrl ?? '#'} target="_blank" rel="noreferrer">
                      {row.number}
                    </a>
                  ) : (
                    row.number
                  )
                ) : ''}
              </td>
              <td>{row.sponsor ?? ''}</td>
              <td>{row.type ?? ''}</td>
              <td>{row.description ?? ''}</td>
              <td>{row.amendmentDate ?? ''}</td>
              <td>{row.actionDate ?? ''}</td>
              <td>{formatAction(row.action, row.actionDate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
