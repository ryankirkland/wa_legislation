'use client'

import { useMemo, useState } from 'react'
import { SideBySideDiff } from '@/components/SideBySideDiff'

type AmendmentDiff = {
  amendment_source_key?: string
  amendment_label?: string
  base_source_key?: string
  base_source_label?: string
  diff_text: string
}

export function AmendmentDiffSelector({ diffs }: { diffs: AmendmentDiff[] }) {
  const items = useMemo(() => diffs.filter((d) => !!d?.diff_text), [diffs])
  const [selected, setSelected] = useState(0)

  if (!items.length) return <p className="muted">No amendment diffs loaded.</p>
  const active = items[Math.min(selected, items.length - 1)]

  return (
    <div className="grid" style={{ gap: 10 }}>
      <div className="toolbar">
        <label htmlFor="amendment-diff-select">Compare amendment</label>
        <select
          id="amendment-diff-select"
          value={String(Math.min(selected, items.length - 1))}
          onChange={(e) => setSelected(Number(e.target.value))}
        >
          {items.map((d, i) => (
            <option key={`${d.amendment_source_key}-${i}`} value={String(i)}>
              {(d.amendment_label ?? d.amendment_source_key) || 'Unknown amendment'}
              {d.base_source_label ? ` (vs ${d.base_source_label})` : ''}
            </option>
          ))}
        </select>
      </div>
      <SideBySideDiff diffText={active.diff_text} />
    </div>
  )
}
