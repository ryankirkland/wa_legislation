import { LegTermTooltip, LEG_GLOSSARY } from './LegTermTooltip'

// Prefixes in longest-first order so E2SHB matches before ESHB
const KNOWN_PREFIXES = [
  'E2SHB', 'E2SSB', 'ESHB', 'ESSB', 'EHB', 'ESB',
  '2SHB', '2SSB',
  'SHB', 'SSB',
  'HCR', 'SCR', 'HJM', 'SJM', 'HJR', 'SJR',
  'SGA', 'HR', 'SR', 'HB', 'SB',
]

function extractPrefix(billId: string): { prefix: string; rest: string } | null {
  const upper = billId.toUpperCase()
  for (const p of KNOWN_PREFIXES) {
    if (upper.startsWith(p) && (billId[p.length] === ' ' || billId[p.length] === undefined)) {
      return { prefix: billId.slice(0, p.length), rest: billId.slice(p.length) }
    }
  }
  return null
}

type Props = { billId: string; className?: string }

/**
 * Renders a bill ID with a tooltip on the prefix part.
 * Example: "2SHB 1491" → [2SHB tooltip] + " 1491"
 */
export function BillIdDisplay({ billId, className }: Props) {
  const parts = extractPrefix(billId)
  if (!parts || !LEG_GLOSSARY[parts.prefix.toUpperCase()]) {
    return <span className={className}>{billId}</span>
  }
  return (
    <span className={className}>
      <LegTermTooltip term={parts.prefix.toUpperCase()}>{parts.prefix}</LegTermTooltip>
      {parts.rest}
    </span>
  )
}
