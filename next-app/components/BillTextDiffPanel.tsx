'use client'

import { useEffect, useMemo, useState } from 'react'
import { AmendmentTable } from '@/components/AmendmentTable'
import { SideBySideDiff } from '@/components/SideBySideDiff'

type BillDetailTextPayload = {
  text_assets_loaded: boolean
  version_diffs: any[]
  amendment_diffs: any[]
  text_versions: any[]
  source_text_links: any[]
  amendments_meta: any[]
}

type VersionDiff = {
  from_source_key?: string
  to_source_key?: string
  from_label?: string
  to_label?: string
  diff_text: string
}

function versionLabelRank(label?: string): number {
  const text = String(label ?? '')
  const hyphenCount = (text.match(/-/g) ?? []).length
  const prefixComplexity = text.replace(/\d+/g, '').length
  return hyphenCount * 10 + prefixComplexity
}

function sortVersionLabels(labels: string[]): string[] {
  return [...labels].sort((a, b) => {
    const ra = versionLabelRank(a)
    const rb = versionLabelRank(b)
    if (ra !== rb) return ra - rb
    return a.localeCompare(b)
  })
}

function findVersionDiff(diffs: any[], beforeLabel: string, afterLabel: string): VersionDiff | null {
  const items = diffs as VersionDiff[]
  return items.find((d) => (d.from_label ?? '') === beforeLabel && (d.to_label ?? '') === afterLabel) ?? null
}

export function BillTextDiffPanel({
  biennium,
  billNumber,
  versionLabels,
}: {
  biennium: string
  billNumber: number
  versionLabels: string[]
}) {
  const orderedVersionLabels = useMemo(() => sortVersionLabels(versionLabels.filter(Boolean)), [versionLabels])
  const [beforeLabel, setBeforeLabel] = useState(orderedVersionLabels[0] ?? '')
  const [afterLabel, setAfterLabel] = useState(orderedVersionLabels[1] ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [payload, setPayload] = useState<BillDetailTextPayload | null>(null)

  const beforeIndex = orderedVersionLabels.indexOf(beforeLabel)
  const afterOptions = useMemo(
    () => orderedVersionLabels.filter((_, idx) => idx !== beforeIndex && (beforeIndex < 0 || idx > beforeIndex)),
    [orderedVersionLabels, beforeIndex],
  )
  const fallbackAfterOptions = useMemo(
    () => orderedVersionLabels.filter((label) => label !== beforeLabel),
    [orderedVersionLabels, beforeLabel],
  )

  useEffect(() => {
    if (!orderedVersionLabels.length) return
    if (!beforeLabel || !orderedVersionLabels.includes(beforeLabel)) {
      setBeforeLabel(orderedVersionLabels[0] ?? '')
      return
    }
    const validAfter = afterOptions.length ? afterOptions : fallbackAfterOptions
    if (!afterLabel || !validAfter.includes(afterLabel)) {
      setAfterLabel(validAfter[0] ?? '')
    }
  }, [orderedVersionLabels, beforeLabel, afterLabel, afterOptions, fallbackAfterOptions])

  async function load() {
    if (loading) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/bills/${biennium}/${billNumber}?include_text_assets=true`, { cache: 'no-store' })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.detail ?? `Failed to load text assets (${res.status})`)
      setPayload(body as BillDetailTextPayload)
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load text assets')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!beforeLabel || !afterLabel || payload || loading) return
    void load()
  }, [beforeLabel, afterLabel, payload, loading])

  const selectedVersionDiff = payload ? findVersionDiff(payload.version_diffs, beforeLabel, afterLabel) : null

  return (
    <>
      <div className="card" style={{ marginTop: 12, padding: 12 }}>
        <h3>Bill Version Diff</h3>
        <p className="muted">
          Choose the bill text versions to compare. The page stays fast because text artifacts load only after a version pair is selected.
        </p>
        {orderedVersionLabels.length < 2 ? (
          <p className="muted">No bill text version documents found to compare.</p>
        ) : (
          <>
            <div className="toolbar" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto 1fr', gap: 8 }}>
              <label htmlFor="diff-before-select">Before</label>
              <select
                id="diff-before-select"
                value={beforeLabel}
                onChange={(e) => setBeforeLabel(e.target.value)}
              >
                {orderedVersionLabels.map((label) => (
                  <option key={`before-${label}`} value={label}>{label}</option>
                ))}
              </select>
              <label htmlFor="diff-after-select">After</label>
              <select
                id="diff-after-select"
                value={afterLabel}
                onChange={(e) => setAfterLabel(e.target.value)}
              >
                {(afterOptions.length ? afterOptions : fallbackAfterOptions).map((label) => (
                  <option key={`after-${label}`} value={label}>{label}</option>
                ))}
              </select>
            </div>
            {loading && !payload ? <p className="muted" style={{ marginTop: 8 }}>Loading text and diff artifacts...</p> : null}
            {error ? <p className="muted" style={{ color: '#b83280', marginTop: 8 }}>{error}</p> : null}
            {payload && !payload.text_assets_loaded ? (
              <p className="muted" style={{ marginTop: 8 }}>No precomputed artifacts are available yet for this bill.</p>
            ) : null}
            {payload && payload.text_assets_loaded && !selectedVersionDiff ? (
              <p className="muted" style={{ marginTop: 8 }}>
                No stored diff found for <code>{beforeLabel}</code> {'->'} <code>{afterLabel}</code>.
              </p>
            ) : null}
            {payload && payload.text_assets_loaded && selectedVersionDiff ? (
              <div style={{ marginTop: 8 }}>
                <SideBySideDiff diffText={selectedVersionDiff.diff_text} />
              </div>
            ) : null}
          </>
        )}
      </div>

      {!payload ? (
        <p className="muted" style={{ marginTop: 10 }}>
          Amendment diffs will appear after text artifacts are loaded.
        </p>
      ) : (
        <>
          <p className="muted">
            {payload.text_assets_loaded
              ? 'Text and diff artifacts loaded from pipeline-generated SQLite tables.'
              : 'No text/diff artifacts found yet for this bill. Run the text pipeline to precompute them.'}
          </p>

          <div className="card" style={{ marginTop: 10, padding: 12 }}>
            <h3>Amendments</h3>
            <p className="muted">
              Amendment metadata table with links to the amendment text documents.
            </p>
            <AmendmentTable
              textVersions={payload.text_versions}
              sourceTextLinks={payload.source_text_links ?? []}
              amendmentsMeta={payload.amendments_meta ?? []}
            />
          </div>
        </>
      )}
    </>
  )
}
