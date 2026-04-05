import Link from 'next/link'

interface Props {
  topics: string[]
  biennium: string
  /** Max tags to show before truncating. Defaults to 3. */
  max?: number
  /** If true, tags are clickable links to filtered bills page */
  linked?: boolean
}

export function TopicTagList({ topics, biennium, max = 3, linked = true }: Props) {
  if (!topics.length) return null

  const visible = topics.slice(0, max)
  const overflow = topics.length - max

  return (
    <span className="topic-tag-list">
      {visible.map((topic) =>
        linked ? (
          <Link
            key={topic}
            href={`/bills?biennium=${encodeURIComponent(biennium)}&topics=${encodeURIComponent(topic)}`}
            className="topic-tag"
            title={`Browse all ${topic} bills`}
          >
            {topic}
          </Link>
        ) : (
          <span key={topic} className="topic-tag">{topic}</span>
        )
      )}
      {overflow > 0 && (
        <span className="topic-tag topic-tag-overflow">+{overflow}</span>
      )}
    </span>
  )
}
