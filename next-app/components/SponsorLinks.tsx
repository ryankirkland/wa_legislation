import Link from 'next/link'

type SponsorItem = {
  sponsor_id: number
  sponsor_name: string
  sponsor_entity_type: string
}

export function SponsorLinks({ items }: { items: SponsorItem[] }) {
  if (!items?.length) return <>Not listed</>
  return (
    <>
      {items.map((s, idx) => {
        const isLegislator = s.sponsor_entity_type === 'legislator'
        const isCommittee = s.sponsor_entity_type === 'committee'
        const href = isLegislator ? `/legislators/${s.sponsor_id}` : isCommittee ? `/committees/${s.sponsor_id}` : ''
        return (
          <span key={`${s.sponsor_entity_type}-${s.sponsor_id}-${idx}`}>
            {href ? <Link href={href}>{s.sponsor_name}</Link> : s.sponsor_name}
            {idx < items.length - 1 ? ', ' : ''}
          </span>
        )
      })}
    </>
  )
}
