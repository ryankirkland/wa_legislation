'use client'

// Static glossary: term → plain-English definition
export const LEG_GLOSSARY: Record<string, string> = {
  HB:    'House Bill — introduced in the House of Representatives',
  SB:    'Senate Bill — introduced in the Senate',
  SHB:   'Substitute House Bill — revised version approved by a House committee',
  SSB:   'Substitute Senate Bill — revised version approved by a Senate committee',
  '2SHB':'Second Substitute House Bill — revised twice in House committee',
  '2SSB':'Second Substitute Senate Bill — revised twice in Senate committee',
  ESHB:  'Engrossed Substitute House Bill — substitute bill with all adopted floor amendments incorporated',
  ESSB:  'Engrossed Substitute Senate Bill — substitute bill with all adopted floor amendments incorporated',
  E2SHB: 'Engrossed Second Substitute House Bill — most amended form; second substitute + floor amendments',
  E2SSB: 'Engrossed Second Substitute Senate Bill — most amended form; second substitute + floor amendments',
  EHB:   'Engrossed House Bill — original bill with all adopted floor amendments incorporated',
  ESB:   'Engrossed Senate Bill — original bill with all adopted floor amendments incorporated',
  HCR:   'House Concurrent Resolution — non-binding measure passed by both chambers',
  SCR:   'Senate Concurrent Resolution — non-binding measure passed by both chambers',
  HJM:   'House Joint Memorial — formal message to Congress or another body',
  SJM:   'Senate Joint Memorial — formal message to Congress or another body',
  HJR:   'House Joint Resolution — proposes a constitutional amendment or ratification',
  SJR:   'Senate Joint Resolution — proposes a constitutional amendment or ratification',
  HR:    'House Resolution — applies to House business only',
  SR:    'Senate Resolution — applies to Senate business only',
  SGA:   'Senate Gubernatorial Appointment — governor-nominated appointment requiring Senate confirmation',
  biennium: 'The two-year legislative cycle (e.g. 2025-26 covers the 2025 and 2026 legislative sessions)',
}

type Props = {
  children: React.ReactNode
  tip?: string
  term?: string
  /** Show dotted underline (default true) */
  underline?: boolean
}

/**
 * Renders children with a CSS tooltip on hover/focus.
 * Supply either `tip` (explicit text) or `term` (looks up LEG_GLOSSARY).
 */
export function LegTermTooltip({ children, tip, term, underline = true }: Props) {
  const text = tip ?? (term ? LEG_GLOSSARY[term] : undefined)
  if (!text) return <>{children}</>
  return (
    <span className={`leg-tooltip${underline ? ' leg-tooltip--underline' : ''}`} data-tip={text} tabIndex={0} role="img" aria-label={text}>
      {children}
    </span>
  )
}
