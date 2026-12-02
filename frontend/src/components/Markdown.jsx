// Minimal, safe Markdown for LLM replies: builds React elements only (no innerHTML).
// Supports paragraphs, #/##/### headings, -/*/• and 1. lists, **bold**, *italic*, `code`.

function inline(text, keyPrefix) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g)
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={key} className="font-semibold">{part.slice(2, -2)}</strong>
    if (/^`[^`]+`$/.test(part)) return <code key={key} className="rounded bg-ink-100 px-1 py-0.5 text-[0.92em]">{part.slice(1, -1)}</code>
    if (/^\*[^*].*\*$/.test(part) || /^_[^_].*_$/.test(part)) return <em key={key}>{part.slice(1, -1)}</em>
    return part
  })
}

export default function Markdown({ text = '', className = '' }) {
  const lines = String(text).replace(/\r/g, '').split('\n')
  const blocks = []
  let list = null

  const flush = () => {
    if (list) blocks.push(list)
    list = null
  }

  lines.forEach((raw, idx) => {
    const line = raw.trimEnd()
    const bullet = line.match(/^\s*(?:[-*•])\s+(.*)$/)
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/)
    const heading = line.match(/^\s*#{1,4}\s+(.*)$/)
    if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol'
      if (!list || list.type !== type) { flush(); list = { type, items: [], key: `l${idx}` } }
      list.items.push(bullet ? bullet[1] : numbered[2])
      return
    }
    flush()
    if (!line.trim()) return
    if (heading) blocks.push({ type: 'h', text: heading[1], key: `h${idx}` })
    else blocks.push({ type: 'p', text: line, key: `p${idx}` })
  })
  flush()

  return (
    <div className={`space-y-1.5 ${className}`}>
      {blocks.map((b) => {
        if (b.type === 'h') return <p key={b.key} className="font-semibold">{inline(b.text, b.key)}</p>
        if (b.type === 'p') return <p key={b.key}>{inline(b.text, b.key)}</p>
        const Tag = b.type
        return (
          <Tag key={b.key} className={`${b.type === 'ul' ? 'list-disc' : 'list-decimal'} space-y-1 pl-4`}>
            {b.items.map((item, i) => <li key={`${b.key}-${i}`}>{inline(item, `${b.key}-${i}`)}</li>)}
          </Tag>
        )
      })}
    </div>
  )
}
