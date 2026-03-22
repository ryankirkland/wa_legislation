'use client'

import { useMemo, useState } from 'react'
import { SideBySideDiff } from '@/components/SideBySideDiff'

type DiffItem = {
  from_source_key?: string
  to_source_key?: string
  from_label?: string
  to_label?: string
  diff_text: string
}

function labelRank(label?: string): number {
  const text = String(label ?? '')
  // Approximate later versions by suffix complexity (e.g. 2320 < 2320-S < E2SHB patterns).
  const hyphenCount = (text.match(/-/g) ?? []).length
  const prefixComplexity = text.replace(/\d+/g, '').length
  return hyphenCount * 10 + prefixComplexity
}

function defaultDiffIndex(items: DiffItem[]): number {
  if (!items.length) return 0
  let best = 0
  let bestScore = -Infinity
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    const score = (labelRank(item.to_label) - labelRank(item.from_label)) * 1000 + i
    if (score > bestScore) {
      bestScore = score
      best = i
    }
  }
  return best
}

export function BillVersionDiffSelector({ diffs }: { diffs: DiffItem[] }) {
  const items = useMemo(() => diffs.filter((d) => !!d?.diff_text), [diffs])
  const [selected, setSelected] = useState(() => defaultDiffIndex(items))

  if (!items.length) return <p className="muted">No bill version diffs loaded.</p>
  const active = items[Math.min(selected, items.length - 1)]

  return (
    <div className="grid" style={{ gap: 10 }}>
      <div className="toolbar">
        <label htmlFor="version-diff-select">Compare versions</label>
        <select
          id="version-diff-select"
          value={String(Math.min(selected, items.length - 1))}
          onChange={(e) => setSelected(Number(e.target.value))}
        >
          {items.map((d, i) => (
            <option key={`${d.from_source_key}-${d.to_source_key}-${i}`} value={String(i)}>
              {(d.from_label ?? d.from_source_key) || 'Unknown'} {'->'} {(d.to_label ?? d.to_source_key) || 'Unknown'}
            </option>
          ))}
        </select>
      </div>
      <SideBySideDiff diffText={active.diff_text} />
    </div>
  )
}
