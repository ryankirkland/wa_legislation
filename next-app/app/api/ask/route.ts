import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { NextRequest } from 'next/server'
import { getDataClient } from '@/lib/data-client'

export const runtime = 'nodejs'

// Provider is auto-detected from which API key is set (override with
// ASK_AI_PROVIDER=openai|anthropic). Model swaps via ASK_AI_MODEL.
const ANTHROPIC_ALIASES: Record<string, string> = {
  opus: 'claude-opus-4-8',
  sonnet: 'claude-sonnet-5',
  haiku: 'claude-haiku-4-5',
  fable: 'claude-fable-5',
}
const OPENAI_ALIASES: Record<string, string> = {
  large: 'gpt-5.1',
  mini: 'gpt-5-mini',
  nano: 'gpt-5-nano',
}
const DEFAULT_MODELS: Record<string, string> = {
  anthropic: 'claude-opus-4-8',
  openai: 'gpt-5.1',
}

function resolveProvider(): 'openai' | 'anthropic' | null {
  const explicit = (process.env.ASK_AI_PROVIDER ?? '').trim().toLowerCase()
  if (explicit === 'openai' || explicit === 'anthropic') return explicit
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic'
  if (process.env.OPENAI_API_KEY) return 'openai'
  return null
}

function resolveModel(provider: 'openai' | 'anthropic'): string {
  const raw = (process.env.ASK_AI_MODEL ?? '').trim()
  if (!raw) return DEFAULT_MODELS[provider]
  const aliases = provider === 'anthropic' ? ANTHROPIC_ALIASES : OPENAI_ALIASES
  return aliases[raw.toLowerCase()] ?? raw
}

// Dev-grade per-IP throttle, same pattern as the district-lookup route.
const RATE_LIMIT = 10
const RATE_WINDOW_MS = 60_000
const hits = new Map<string, number[]>()
function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  return recent.length > RATE_LIMIT
}

// Static system prompt — frozen so provider-side prompt caching (explicit
// breakpoints on Anthropic, automatic prefix caching on OpenAI) stays warm
// across every conversation. Volatile content goes at the end of messages.
const SYSTEM_PROMPT = `You are the assistant for Local Lens, a Washington State legislature tracker. You answer questions about Washington bills, legislators, committees, and the legislative process.

Rules:
- Answer only questions about Washington State legislation, legislators, committees, and how the legislative process works. For anything else, briefly say it's outside what you can help with here.
- Ground answers in the provided page context and search results. If the data provided doesn't answer the question, say so plainly rather than guessing — and suggest where on the site to look (Bills, Legislators, Committees, or Search).
- Be neutral: describe legislation and voting records, never advocate for or against them.
- You are not a lawyer; if a question asks for legal advice, say the site provides legislative information only.
- Keep answers short: 1-3 sentences for simple lookups, a short paragraph for process explanations. Cite bill numbers so users can navigate to them.`

type ChatMessage = { role: 'user' | 'assistant'; content: string }

function condenseEvents(events: Array<{ action_date: string | null; history_line: string | null }>): string[] {
  const markers = ['first reading', 'third reading, passed', 'passed final passage', 'delivered to governor', 'governor signed', 'governor vetoed', 'partially vetoed', 'chapter ', 'effective date', 'adopted']
  return events
    .filter((e) => markers.some((m) => (e.history_line ?? '').toLowerCase().includes(m)))
    .slice(0, 12)
    .map((e) => `${e.action_date}: ${e.history_line}`)
}

/** Build context for the page the user is currently viewing. Stable per page,
 *  so it sits early in the message list where prefix caching can reuse it. */
function buildPageContext(path: string | null): string {
  if (!path) return ''
  const client = getDataClient()
  try {
    const billMatch = path.match(/^\/bills\/([\d-]+)\/(\d+)/)
    if (billMatch) {
      const detail = client.billDetailCore({ biennium: billMatch[1], billNumber: Number(billMatch[2]) })
      if (!detail) return ''
      const base = detail.variants[0]
      const sponsors = detail.sponsors.filter((s) => s.sponsor_name).slice(0, 8).map((s) => s.sponsor_name).join(', ')
      return [
        `The user is viewing bill ${base?.bill_id} (${detail.biennium}).`,
        `Title: ${base?.short_description ?? 'n/a'}`,
        `Description: ${base?.long_description ?? 'n/a'}`,
        `Sponsors: ${sponsors || 'n/a'}`,
        'Key history:',
        ...condenseEvents(detail.status_events).map((l) => `  - ${l}`),
        detail.ai_summary_meta ? `AI summary on page: ${detail.ai_summary}` : '',
      ].filter(Boolean).join('\n')
    }
    const legMatch = path.match(/^\/legislators\/(\d+)/)
    if (legMatch) {
      const detail = client.legislatorDetail({ legislatorId: Number(legMatch[1]) })
      if (!detail) return ''
      const bills = detail.sponsored_bills.slice(0, 15).map((b) => `${b.bill_id}: ${b.short_description}`).join('; ')
      return [
        `The user is viewing ${detail.profile.long_name} (${detail.profile.party}, District ${detail.profile.district}, ${detail.profile.agency}).`,
        `Committees: ${detail.committees.map((c) => c.name).filter(Boolean).join(', ') || 'n/a'}`,
        `Sponsored bills (sample): ${bills || 'n/a'}`,
      ].join('\n')
    }
    const comMatch = path.match(/^\/committees\/(\d+)/)
    if (comMatch) {
      const detail = client.committeeDetail({ committeeId: Number(comMatch[1]) })
      if (!detail) return ''
      return [
        `The user is viewing the ${detail.profile.agency} ${detail.profile.name} committee (${detail.profile.biennium}).`,
        `Members: ${detail.members.map((m) => m.long_name).filter(Boolean).slice(0, 30).join(', ')}`,
      ].join('\n')
    }
  } catch {
    return ''
  }
  return ''
}

/** FTS retrieval for the latest question — volatile, so it's appended at the
 *  very end of the prompt where it can't invalidate the cached prefix. */
function buildRetrieval(question: string): string {
  try {
    const client = getDataClient()
    const biennium = client.listBiennia()[0] ?? '2025-26'
    const results = client.search({ biennium, q: question.slice(0, 100), limit: 6 })
    const lines: string[] = []
    for (const b of results.bills.slice(0, 4)) lines.push(`${b.bill_id} — ${b.short_description ?? ''}`)
    for (const m of results.text_matches.slice(0, 4)) {
      lines.push(`${m.bill_id} — ${m.short_description ?? ''}: ${(m.snippet ?? '').replace(/\[\[|\]\]/g, '')}`)
    }
    for (const l of results.legislators.slice(0, 3)) lines.push(`Legislator: ${l.long_name} (${l.party}, District ${l.district})`)
    if (!lines.length) return ''
    return `Search results from the ${biennium} session possibly relevant to the question:\n${lines.map((l) => `  - ${l}`).join('\n')}`
  } catch {
    return ''
  }
}

/** Common prompt assembly: page context on the first user turn, retrieval on
 *  the last. Returns plain-text contents usable by either provider. */
function assembleTurns(history: ChatMessage[], pageContext: string, retrieval: string): ChatMessage[] {
  return history.map((m, i) => {
    let content = m.content
    if (i === 0 && pageContext) content = `<page_context>\n${pageContext}\n</page_context>\n\n${content}`
    if (i === history.length - 1 && retrieval) content = `${content}\n\n<search_results>\n${retrieval}\n</search_results>`
    return { role: m.role, content }
  })
}

async function* anthropicDeltas(model: string, turns: ChatMessage[]): AsyncGenerator<string> {
  const anthropic = new Anthropic()
  const params = {
    model,
    max_tokens: 2048,
    system: [{ type: 'text' as const, text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' as const } }],
    messages: turns.map((t, i) => ({
      role: t.role,
      content: [
        i === 0
          ? { type: 'text' as const, text: t.content, cache_control: { type: 'ephemeral' as const } }
          : { type: 'text' as const, text: t.content },
      ],
    })),
  }
  const stream =
    model === 'claude-fable-5'
      ? new Anthropic().beta.messages.stream({
          ...params,
          betas: ['server-side-fallback-2026-06-01'],
          fallbacks: [{ model: 'claude-opus-4-8' }],
        } as never)
      : anthropic.messages.stream(params)
  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      yield event.delta.text
    }
  }
  const final = await stream.finalMessage()
  if (final.stop_reason === 'refusal') yield "I can't help with that request."
}

async function* openaiDeltas(model: string, turns: ChatMessage[]): AsyncGenerator<string> {
  const openai = new OpenAI()
  const stream = await openai.chat.completions.create({
    model,
    max_completion_tokens: 2048,
    stream: true,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      ...turns.map((t) => ({ role: t.role, content: t.content })),
    ],
  })
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content
    if (delta) yield delta
  }
}

export async function POST(req: NextRequest) {
  const provider = resolveProvider()
  if (!provider) {
    return Response.json(
      { detail: 'Ask AI is not configured (set OPENAI_API_KEY or ANTHROPIC_API_KEY).' },
      { status: 503 },
    )
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  if (rateLimited(ip)) {
    return Response.json({ detail: 'Too many questions — try again in a minute.' }, { status: 429 })
  }

  let body: { messages?: ChatMessage[]; path?: string }
  try {
    body = await req.json()
  } catch {
    return Response.json({ detail: 'Invalid JSON body' }, { status: 400 })
  }

  const history = (body.messages ?? [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }))
  if (!history.length || history[history.length - 1].role !== 'user') {
    return Response.json({ detail: 'Last message must be from the user.' }, { status: 422 })
  }

  const pageContext = buildPageContext(body.path ?? null)
  const retrieval = buildRetrieval(history[history.length - 1].content)
  const turns = assembleTurns(history, pageContext, retrieval)
  const model = resolveModel(provider)
  const deltas = provider === 'anthropic' ? anthropicDeltas(model, turns) : openaiDeltas(model, turns)

  const encoder = new TextEncoder()
  const readable = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
      try {
        for await (const text of deltas) {
          send({ text })
        }
        send({ done: true })
      } catch (err) {
        send({ error: err instanceof Error ? err.message : 'Stream failed' })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}
