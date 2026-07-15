import Link from 'next/link'
import { Fragment } from 'react'

// Matches WA bill references like "HB 1553", "2SHB 1217", "ESSB 5975", "HR 4715".
const BILL_REF = /\b((?:\d?E?\d?S{0,2})?(?:HB|SB|HR|SR|HCR|SCR|HJM|SJM|HJR|SJR)\s?\d{4})\b/g

/** Renders AI summary text: splits paragraphs and turns bill references into
 *  links to the bill page. Done at render time so the model only has to emit
 *  plain "HB 1234"-style text. */
export function LinkifiedSummary({ text, biennium }: { text: string; biennium: string }) {
  const paragraphs = text.split(/\n\n+/).filter((p) => p.trim())
  return (
    <>
      {paragraphs.map((para, pi) => {
        const parts = para.split(BILL_REF)
        return (
          <p key={pi} style={{ marginBottom: pi === paragraphs.length - 1 ? 6 : 10 }}>
            {parts.map((part, i) => {
              if (i % 2 === 1) {
                const number = part.match(/\d{4}$/)?.[0]
                if (number) {
                  return (
                    <Link key={i} href={`/bills/${biennium}/${number}`} style={{ textDecoration: 'underline', textUnderlineOffset: 2 }}>
                      {part}
                    </Link>
                  )
                }
              }
              return <Fragment key={i}>{part}</Fragment>
            })}
          </p>
        )
      })}
    </>
  )
}
