import Link from 'next/link'
import type { ReactNode } from 'react'

export type CommitteeRef = {
  committee_id: number
  name: string
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildMatcher(committees: CommitteeRef[]): RegExp | null {
  const names = committees
    .map((c) => c.name?.trim())
    .filter((name): name is string => !!name)
    .sort((a, b) => b.length - a.length || a.localeCompare(b))
    .map(escapeRegex)
  if (!names.length) return null
  return new RegExp(names.join('|'), 'gi')
}

export function CommitteeLinkedText({
  text,
  biennium,
  committees,
}: {
  text: string | null | undefined
  biennium: string
  committees: CommitteeRef[]
}) {
  const raw = (text ?? '').trim()
  if (!raw) return null

  const matcher = buildMatcher(committees)
  if (!matcher) return <>{raw}</>

  const idByLower = new Map(
    committees.map((c) => [c.name.trim().toLowerCase(), c.committee_id] as const),
  )

  const parts: ReactNode[] = []
  let lastIndex = 0
  let found = false

  for (const match of raw.matchAll(matcher)) {
    const matched = match[0]
    const index = match.index ?? -1
    if (index < 0) continue
    if (index > lastIndex) parts.push(raw.slice(lastIndex, index))
    const committeeId = idByLower.get(matched.toLowerCase())
    if (committeeId) {
      found = true
      parts.push(
        <Link key={`${matched}-${index}-${committeeId}`} href={`/committees/${committeeId}?biennium=${encodeURIComponent(biennium)}`}>
          {matched}
        </Link>,
      )
    } else {
      parts.push(matched)
    }
    lastIndex = index + matched.length
  }

  if (lastIndex < raw.length) parts.push(raw.slice(lastIndex))
  if (!found) return <>{raw}</>
  return <>{parts}</>
}

