'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'

type ChatMessage = { role: 'user' | 'assistant'; content: string }

export function AskAI() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pathname = usePathname()
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages, open])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const question = input.trim()
    if (!question || busy) return
    setError('')
    setInput('')
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: question }]
    setMessages([...nextMessages, { role: 'assistant', content: '' }])
    setBusy(true)

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages, path: pathname }),
      })
      if (!res.ok || !res.body) {
        const detail = (await res.json().catch(() => null))?.detail ?? `Request failed (${res.status})`
        throw new Error(detail)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const events = buffer.split('\n\n')
        buffer = events.pop() ?? ''
        for (const evt of events) {
          if (!evt.startsWith('data: ')) continue
          const payload = JSON.parse(evt.slice(6))
          if (payload.error) throw new Error(payload.error)
          if (payload.text) {
            setMessages((prev) => {
              const copy = prev.slice()
              copy[copy.length - 1] = {
                role: 'assistant',
                content: copy[copy.length - 1].content + payload.text,
              }
              return copy
            })
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setMessages((prev) => (prev[prev.length - 1]?.content === '' ? prev.slice(0, -1) : prev))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {open ? (
        <div className="askai-panel" role="dialog" aria-label="Ask AI about Washington legislation">
          <div className="askai-header">
            <span>Ask about WA legislation</span>
            <button type="button" className="askai-close" onClick={() => setOpen(false)} aria-label="Close">×</button>
          </div>
          <div className="askai-messages" ref={scrollRef}>
            {!messages.length ? (
              <p className="askai-hint">
                Ask about the bill or legislator you&apos;re viewing, or anything in the Washington legislature —
                e.g. &ldquo;What does this bill change?&rdquo; or &ldquo;Which rent bills became law?&rdquo;
              </p>
            ) : null}
            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'askai-msg askai-msg-user' : 'askai-msg askai-msg-assistant'}>
                {m.content || (busy && i === messages.length - 1 ? '…' : '')}
              </div>
            ))}
            {error ? <p className="askai-error">{error}</p> : null}
          </div>
          <form className="askai-inputrow" onSubmit={send}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question…"
              aria-label="Your question"
              maxLength={2000}
              autoFocus
            />
            <button type="submit" disabled={busy || !input.trim()}>{busy ? '…' : 'Send'}</button>
          </form>
          <p className="askai-disclaimer">AI-generated answers may contain errors. Verify against official sources.</p>
        </div>
      ) : null}
      <button
        type="button"
        className="askai-launcher"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close Ask AI' : 'Open Ask AI'}
      >
        {open ? '×' : 'Ask AI'}
      </button>
    </>
  )
}
