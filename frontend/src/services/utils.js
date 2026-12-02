// The API stores UTC without a timezone suffix ("2026-12-02T16:43:00");
// treat such strings as UTC so they display in the viewer's local time.
export function parseApiDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value)) {
    return new Date(`${value}Z`)
  }
  return new Date(value)
}

export function fmtDate(value, opts = {}) {
  if (!value) return '—'
  const date = parseApiDate(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: opts.year === false ? undefined : 'numeric',
  })
}

export function fmtDateTime(value) {
  if (!value) return '—'
  const date = parseApiDate(value)
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Same bands as the backend compatibility engine (ScoringService.verdict), so a score
// always gets the same label everywhere: Strong 80+, Good 65+, Moderate 50+, Stretch 35+, Low.
export function scoreTone(score) {
  if (score >= 80) return { text: 'text-emerald-700', bg: 'bg-emerald-50', ring: '#14AE5C', label: 'Strong' }
  if (score >= 65) return { text: 'text-emerald-600', bg: 'bg-emerald-50', ring: '#3BC47C', label: 'Good' }
  if (score >= 50) return { text: 'text-brand-600', bg: 'bg-brand-50', ring: '#0A6CD4', label: 'Moderate' }
  if (score >= 35) return { text: 'text-amber-600', bg: 'bg-amber-50', ring: '#E8A400', label: 'Stretch' }
  return { text: 'text-red-600', bg: 'bg-red-50', ring: '#E5484D', label: 'Low' }
}

export function initials(name = '') {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'RM'
  )
}

export function classNames(...values) {
  return values.filter(Boolean).join(' ')
}

export function truncate(text = '', length = 140) {
  return text.length > length ? `${text.slice(0, length).trim()}…` : text
}

export function prettySkill(skill = '') {
  return skill.replace(/\b\w/g, (c) => c.toUpperCase())
}

export const QUESTION_TYPE_META = {
  technical: { label: 'Technical', className: 'chip-blue' },
  project: { label: 'Project', className: 'chip-violet' },
  hr: { label: 'HR', className: 'chip-green' },
  behavioural: { label: 'Behavioural', className: 'chip-amber' },
  problem_solving: { label: 'Problem solving', className: 'chip-red' },
}

export const SCORE_DIMENSIONS = [
  { key: 'technical_accuracy', label: 'Technical accuracy' },
  { key: 'conceptual_understanding', label: 'Conceptual depth' },
  { key: 'communication', label: 'Communication' },
  { key: 'problem_solving', label: 'Problem solving' },
  { key: 'relevance', label: 'Relevance' },
  { key: 'completeness', label: 'Completeness' },
]
