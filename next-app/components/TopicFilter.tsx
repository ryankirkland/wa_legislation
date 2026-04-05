'use client'

export type TopicOption = { topic: string; bill_count: number }

interface Props {
  topics: TopicOption[]
  selected: string[]
  onChange: (topics: string[]) => void
}

export function TopicFilter({ topics, selected, onChange }: Props) {
  if (!topics.length) return null

  function toggle(topic: string) {
    if (selected.includes(topic)) {
      onChange(selected.filter((t) => t !== topic))
    } else {
      onChange([...selected, topic])
    }
  }

  return (
    <div className="topic-filter">
      <span className="topic-filter-label">Topics</span>
      <div className="topic-pill-row">
        {topics.map(({ topic, bill_count }) => {
          const active = selected.includes(topic)
          return (
            <button
              key={topic}
              type="button"
              onClick={() => toggle(topic)}
              className={active ? 'topic-pill topic-pill-active' : 'topic-pill'}
              title={`${bill_count} bills`}
            >
              {topic}
              {active && (
                <span className="topic-pill-x" aria-hidden>×</span>
              )}
            </button>
          )
        })}
        {selected.length > 0 && (
          <button
            type="button"
            className="topic-clear-btn"
            onClick={() => onChange([])}
          >
            Clear topics
          </button>
        )}
      </div>
    </div>
  )
}
