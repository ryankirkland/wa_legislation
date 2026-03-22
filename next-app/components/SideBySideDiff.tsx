import type { ReactNode } from 'react'

type DiffRow = {
  kind: 'hunk' | 'line'
  hunkHeader?: string
  leftNo?: number
  rightNo?: number
  leftText?: string
  rightText?: string
  leftClass?: 'ctx' | 'del' | 'empty'
  rightClass?: 'ctx' | 'add' | 'empty'
}

type IntralineParts = {
  prefix: string
  changed: string
  suffix: string
}

type InlineFragment = {
  text: string
  changed: boolean
}

const LCS_TOKEN_CELL_BUDGET = 80_000
const LCS_MAX_TOKENS_PER_SIDE = 500

function prefixSuffixIntralineParts(text: string, other: string): IntralineParts {
  if (text === other) return { prefix: text, changed: '', suffix: '' }

  let start = 0
  const maxPrefix = Math.min(text.length, other.length)
  while (start < maxPrefix && text[start] === other[start]) start += 1

  let endText = text.length - 1
  let endOther = other.length - 1
  while (endText >= start && endOther >= start && text[endText] === other[endOther]) {
    endText -= 1
    endOther -= 1
  }

  return {
    prefix: text.slice(0, start),
    changed: text.slice(start, endText + 1),
    suffix: text.slice(endText + 1),
  }
}

function tokenizeForLcs(text: string): string[] {
  // Order matters: preserve legal clause markers and parenthesized abbreviations as single tokens.
  return text.match(
    /\s+|\([A-Za-z0-9][A-Za-z0-9.\-\/]*\)|[A-Za-z]+(?:[-'][A-Za-z]+)*|\d+(?:\.\d+)*|[^\w\s]/g,
  ) ?? []
}

function fragmentsFromPrefixSuffix(text: string, other: string): InlineFragment[] {
  const parts = prefixSuffixIntralineParts(text, other)
  const out: InlineFragment[] = []
  if (parts.prefix) out.push({ text: parts.prefix, changed: false })
  if (parts.changed) out.push({ text: parts.changed, changed: true })
  if (parts.suffix) out.push({ text: parts.suffix, changed: false })
  if (!out.length) out.push({ text, changed: false })
  return out
}

function tokensToFragments(tokens: string[], matched: boolean[]): InlineFragment[] {
  const out: InlineFragment[] = []
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    const changed = !matched[i] && !/^\s+$/.test(token)
    const prev = out[out.length - 1]
    if (prev && prev.changed === changed) {
      prev.text += token
    } else {
      out.push({ text: token, changed })
    }
  }
  if (!out.length) out.push({ text: '', changed: false })
  return out
}

function tokenLcsIntraline(leftText: string, rightText: string): {
  left: InlineFragment[]
  right: InlineFragment[]
} {
  if (leftText === rightText) {
    const same = [{ text: leftText, changed: false }]
    return { left: same, right: same }
  }

  const leftTokens = tokenizeForLcs(leftText)
  const rightTokens = tokenizeForLcs(rightText)
  const cellBudget = leftTokens.length * rightTokens.length

  if (
    !leftTokens.length ||
    !rightTokens.length ||
    leftTokens.length > LCS_MAX_TOKENS_PER_SIDE ||
    rightTokens.length > LCS_MAX_TOKENS_PER_SIDE ||
    cellBudget > LCS_TOKEN_CELL_BUDGET
  ) {
    return {
      left: fragmentsFromPrefixSuffix(leftText, rightText),
      right: fragmentsFromPrefixSuffix(rightText, leftText),
    }
  }

  const rows = leftTokens.length + 1
  const cols = rightTokens.length + 1
  const dp: Uint16Array[] = Array.from({ length: rows }, () => new Uint16Array(cols))

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      if (leftTokens[i - 1] === rightTokens[j - 1]) {
        dp[i][j] = (dp[i - 1][j - 1] + 1) as number
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]) as number
      }
    }
  }

  const leftMatched = new Array(leftTokens.length).fill(false)
  const rightMatched = new Array(rightTokens.length).fill(false)
  let i = leftTokens.length
  let j = rightTokens.length

  while (i > 0 && j > 0) {
    if (leftTokens[i - 1] === rightTokens[j - 1]) {
      leftMatched[i - 1] = true
      rightMatched[j - 1] = true
      i -= 1
      j -= 1
      continue
    }
    if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1
    } else {
      j -= 1
    }
  }

  return {
    left: tokensToFragments(leftTokens, leftMatched),
    right: tokensToFragments(rightTokens, rightMatched),
  }
}

function renderInlineFragments(
  fragments: InlineFragment[],
  sideClass: 'ctx' | 'del' | 'add' | 'empty' | undefined,
): ReactNode {
  if (sideClass === 'empty') return ''
  if (sideClass !== 'del' && sideClass !== 'add') {
    return fragments.map((f) => f.text).join('')
  }
  const inlineClass = sideClass === 'del' ? 'diff-inline diff-inline-del' : 'diff-inline diff-inline-add'
  return (
    <>
      {fragments.map((f, idx) => (
        f.changed
          ? <span key={idx} className={inlineClass}>{f.text}</span>
          : <span key={idx}>{f.text}</span>
      ))}
    </>
  )
}

function parseUnifiedDiff(diffText: string): DiffRow[] {
  const lines = diffText.split('\n')
  const rows: DiffRow[] = []

  let oldLine = 0
  let newLine = 0
  let pendingDel: Array<{ no: number; text: string }> = []
  let pendingAdd: Array<{ no: number; text: string }> = []
  let inHunk = false

  const flushPending = () => {
    if (!pendingDel.length && !pendingAdd.length) return
    const n = Math.max(pendingDel.length, pendingAdd.length)
    for (let i = 0; i < n; i += 1) {
      const del = pendingDel[i]
      const add = pendingAdd[i]
      rows.push({
        kind: 'line',
        leftNo: del?.no,
        rightNo: add?.no,
        leftText: del?.text ?? '',
        rightText: add?.text ?? '',
        leftClass: del ? 'del' : 'empty',
        rightClass: add ? 'add' : 'empty',
      })
    }
    pendingDel = []
    pendingAdd = []
  }

  for (const line of lines) {
    if (line.startsWith('--- ') || line.startsWith('+++ ')) {
      continue
    }
    if (line.startsWith('@@')) {
      flushPending()
      const m = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
      if (m) {
        oldLine = Number(m[1])
        newLine = Number(m[2])
        inHunk = true
      }
      rows.push({ kind: 'hunk', hunkHeader: line })
      continue
    }
    if (!inHunk) continue
    if (line.startsWith('\\')) continue

    const marker = line[0]
    const text = line.slice(1)

    if (marker === ' ') {
      flushPending()
      rows.push({
        kind: 'line',
        leftNo: oldLine,
        rightNo: newLine,
        leftText: text,
        rightText: text,
        leftClass: 'ctx',
        rightClass: 'ctx',
      })
      oldLine += 1
      newLine += 1
      continue
    }

    if (marker === '-') {
      pendingDel.push({ no: oldLine, text })
      oldLine += 1
      continue
    }

    if (marker === '+') {
      pendingAdd.push({ no: newLine, text })
      newLine += 1
      continue
    }
  }

  flushPending()
  return rows
}

export function SideBySideDiff({ diffText }: { diffText: string }) {
  const rows = parseUnifiedDiff(diffText)

  if (!rows.length) {
    return <pre className="diff-raw">{diffText}</pre>
  }

  return (
    <div className="diff-view">
      <div className="diff-scroll">
        <table className="diff-table">
          <thead>
            <tr>
              <th>Line</th>
              <th>Before</th>
              <th>After</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              if (row.kind === 'hunk') {
                return (
                  <tr key={`hunk-${i}`} className="diff-row diff-row-hunk">
                    <td colSpan={3}>
                      <code>{row.hunkHeader}</code>
                    </td>
                  </tr>
                )
              }
              const displayNo = row.leftNo ?? row.rightNo ?? ''
              const pairedIntraline = row.leftClass === 'del' && row.rightClass === 'add'
              const leftText = row.leftText ?? ''
              const rightText = row.rightText ?? ''
              const pair = pairedIntraline ? tokenLcsIntraline(leftText, rightText) : null
              return (
                <tr key={`line-${i}`} className="diff-row">
                  <td className={`diff-num ${row.leftClass === 'empty' && row.rightClass === 'empty' ? 'is-empty' : ''}`}>{displayNo}</td>
                  <td className={`diff-cell ${row.leftClass ? `is-${row.leftClass}` : ''}`}>
                    <code>{pair ? renderInlineFragments(pair.left, row.leftClass) : leftText}</code>
                  </td>
                  <td className={`diff-cell ${row.rightClass ? `is-${row.rightClass}` : ''}`}>
                    <code>{pair ? renderInlineFragments(pair.right, row.rightClass) : rightText}</code>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
