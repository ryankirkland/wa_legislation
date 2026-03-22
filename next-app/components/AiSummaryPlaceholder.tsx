type Props = {
  title?: string
  contextLabel?: string
  prompts: string[]
}

export function AiSummaryPlaceholder({ title = 'AI Summary', contextLabel, prompts }: Props) {
  return (
    <div className="card">
      <h3>{title}</h3>
      <p className="muted" style={{ marginBottom: 12 }}>
        Placeholder section for future generated summaries.
        {contextLabel ? ` Planned output for ${contextLabel}.` : ''}
      </p>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {prompts.map((prompt) => (
          <li key={prompt} style={{ marginBottom: 6 }}>
            {prompt}
          </li>
        ))}
      </ul>
    </div>
  )
}
