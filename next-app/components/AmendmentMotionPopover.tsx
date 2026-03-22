'use client'

import { useEffect, useState } from 'react'

type AmendmentMetaLite = {
  name?: string | null
  floor_number?: number | null
  sponsor_name?: string | null
  description?: string | null
  htm_url?: string | null
  pdf_url?: string | null
}

type Props = {
  label: string
  amendment: AmendmentMetaLite | null
}

export function AmendmentMotionPopover({ label, amendment }: Props) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!amendment || (!amendment.htm_url && !amendment.pdf_url)) {
    return <>{label}</>
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          appearance: 'none',
          background: 'none',
          border: 0,
          padding: 0,
          margin: 0,
          color: 'var(--evergreen)',
          textDecoration: 'underline',
          cursor: 'pointer',
          font: 'inherit',
          textAlign: 'left',
        }}
      >
        {label}
      </button>

      {open ? (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 120,
            background: 'rgba(15, 23, 32, 0.12)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Amendment details"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(640px, 100%)',
              background: '#fff',
              border: '1px solid rgba(15, 23, 32, 0.08)',
              boxShadow: '0 10px 28px rgba(15, 23, 32, 0.12)',
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
              <h4 style={{ margin: 0 }}>Amendment Vote Motion</h4>
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{
                  appearance: 'none',
                  border: '1px solid rgba(15, 23, 32, 0.12)',
                  background: '#fff',
                  padding: '4px 8px',
                  cursor: 'pointer',
                  font: 'inherit',
                }}
              >
                Close
              </button>
            </div>

            <div className="table-wrap" style={{ marginBottom: 10 }}>
              <table>
                <tbody>
                  <tr>
                    <th style={{ width: 140 }}>Motion</th>
                    <td>{label}</td>
                  </tr>
                  {amendment.name ? (
                    <tr>
                      <th>Amendment</th>
                      <td>{amendment.name}</td>
                    </tr>
                  ) : null}
                  {amendment.floor_number != null ? (
                    <tr>
                      <th>Number</th>
                      <td>{amendment.floor_number}</td>
                    </tr>
                  ) : null}
                  {amendment.sponsor_name ? (
                    <tr>
                      <th>Sponsor</th>
                      <td>{amendment.sponsor_name}</td>
                    </tr>
                  ) : null}
                  {amendment.description ? (
                    <tr>
                      <th>Description</th>
                      <td>{amendment.description}</td>
                    </tr>
                  ) : null}
                  <tr>
                    <th>Text</th>
                    <td>
                      {amendment.htm_url ? <a href={amendment.htm_url} target="_blank" rel="noreferrer">HTML</a> : null}
                      {amendment.htm_url && amendment.pdf_url ? ' ' : null}
                      {amendment.pdf_url ? <a href={amendment.pdf_url} target="_blank" rel="noreferrer">PDF</a> : null}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

