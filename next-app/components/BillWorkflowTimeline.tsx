'use client'

import { useEffect, useState } from 'react'
import type { BillWorkflowStage } from '@/lib/bill-timeline'
import { CommitteeLinkedText, type CommitteeRef } from '@/components/CommitteeLinkedText'

const TIMELINE_STATUS_CHAR_LIMIT = 45

function stageLabel(stage: BillWorkflowStage): string {
  return stage.chamber ? `${stage.chamber}: ${stage.label}` : stage.label
}

function stageDateLabel(stage: BillWorkflowStage): string {
  if (stage.date) return stage.date
  return stage.state === 'gap' ? 'No recorded action' : 'Not yet reached'
}

function truncateStatus(value: string): { preview: string; truncated: boolean } {
  const text = value.trim()
  if (text.length <= TIMELINE_STATUS_CHAR_LIMIT) return { preview: text, truncated: false }
  return {
    preview: `${text.slice(0, TIMELINE_STATUS_CHAR_LIMIT).trimEnd()}...`,
    truncated: true,
  }
}

export function BillWorkflowTimeline({
  stages,
  biennium,
  committees,
}: {
  stages: BillWorkflowStage[]
  biennium: string
  committees: CommitteeRef[]
}) {
  const [openStageKey, setOpenStageKey] = useState<string | null>(null)
  useEffect(() => {
    if (!openStageKey) return

    function onPointerDown(event: MouseEvent) {
      const target = event.target
      if (!(target instanceof Element)) return
      const popoverEl = target.closest('.timeline-status-popover')
      if (popoverEl) return
      setOpenStageKey(null)
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenStageKey(null)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [openStageKey])

  return (
    <div className="card bill-workflow-shell" style={{ marginTop: 12, marginBottom: 12 }}>
      <h3>Legislative Timeline</h3>
      <div className="bill-workflow-scroll">
        <ol className="bill-workflow" aria-label="Bill legislative timeline">
          {stages.map((stage, index) => {
            const fullStatus = (stage.shortStatus ?? '').trim() || stageDateLabel(stage)
            const { preview, truncated } = truncateStatus(fullStatus)
            return (
              <li
                key={stage.key}
                className={`bill-workflow-stage bill-workflow-stage-${stage.state}`}
                aria-current={stage.state === 'current' ? 'step' : undefined}
              >
                {index > 0 ? <span className="bill-workflow-line" aria-hidden="true" /> : null}
                <span className="bill-workflow-dot" aria-hidden="true" />
                <div className="bill-workflow-card">
                  <p className="bill-workflow-stage-label">{stageLabel(stage)}</p>
                  <p className="bill-workflow-stage-date">{stageDateLabel(stage)}</p>
                  <div className="bill-workflow-stage-status">
                    <CommitteeLinkedText text={preview} biennium={biennium} committees={committees} />
                    {truncated ? (
                      <>
                        {' '}
                        <span className="timeline-status-popover">
                          <button
                            type="button"
                            className="timeline-status-more"
                            aria-expanded={openStageKey === stage.key}
                            aria-haspopup="dialog"
                            onClick={() => setOpenStageKey((prev) => (prev === stage.key ? null : stage.key))}
                          >
                            See more
                          </button>
                          {openStageKey === stage.key ? (
                            <div className="timeline-status-popover-panel" role="dialog" aria-label="Full timeline status text">
                              <div className="timeline-status-popover-box">
                                <p className="bill-workflow-stage-label">{stageLabel(stage)}</p>
                                <p className="bill-workflow-stage-date">{stageDateLabel(stage)}</p>
                                <p className="timeline-status-popover-text">
                                  <CommitteeLinkedText text={fullStatus} biennium={biennium} committees={committees} />
                                </p>
                              </div>
                            </div>
                          ) : null}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
