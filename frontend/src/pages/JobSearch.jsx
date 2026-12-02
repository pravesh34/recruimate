import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Briefcase, Lightbulb, Sparkles, Upload } from 'lucide-react'
import api, { apiError } from '../services/api'
import JobMatchRanking from '../components/JobMatchRanking'
import JobSearchPanel from '../components/JobSearchPanel'
import { EmptyState, ErrorBanner, LoadingBlock } from '../components/ui'

export default function JobSearch() {
  const [resume, setResume] = useState(null)
  const [resumes, setResumes] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [poolSize, setPoolSize] = useState(null)
  const [insights, setInsights] = useState(null)
  const [buildingPlan, setBuildingPlan] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    Promise.all([
      api.getResume().catch(() => null),
      api.listResumes().catch(() => []),
      api.listPool().catch(() => null),
    ])
      .then(([latest, list, pool]) => {
        setResume(latest)
        const items = Array.isArray(list) ? list : []
        setResumes(items)
        const id = latest?.id ?? items[0]?.id ?? null
        setSelectedId(id)
        if (pool && typeof pool.total === 'number') setPoolSize(pool.total)
      })
      .catch((e) => setError(apiError(e)))
      .finally(() => setLoading(false))
  }, [])

  async function refreshPool() {
    try {
      const pool = await api.listPool()
      if (pool && typeof pool.total === 'number') setPoolSize(pool.total)
    } catch {
      /* the count is cosmetic — ignore failures */
    }
  }

  useEffect(() => {
    if (!selectedId) return
    let alive = true
    api
      .poolInsights(selectedId)
      .then((d) => alive && setInsights(d))
      .catch(() => alive && setInsights(null))
    return () => {
      alive = false
    }
  }, [selectedId, poolSize])

  async function buildCombinedPlan() {
    setBuildingPlan(true)
    setError('')
    try {
      const gap = await api.generateGapForPool({ resume_id: selectedId })
      navigate(`/skill-gap?gap=${gap.id}`)
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBuildingPlan(false)
    }
  }

  if (loading) return <LoadingBlock label="Loading your resume…" />

  const hasResume = Boolean(resume?.id || resume?.profile?.name || resumes.length)
  const activeResume = resumes.find((r) => r.id === selectedId) || resume

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} />}

      <div className="hero-panel">
        <div className="relative max-w-2xl">
          <p className="flex items-center gap-2 text-xs font-medium text-ink-600">
            <Sparkles className="h-3.5 w-3.5" /> Job search
          </p>
          <h2 className="mt-2">
            Your target job pool, ranked against your resume.
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            Pull real postings from live job boards into your personal pool, then let RecruiMate score
            every one against your extracted evidence — skills, projects, education and experience.
          </p>
          {hasResume && (
            <p className="mt-3 text-xs text-ink-500">
              Scoring against <span className="font-semibold text-ink-900">{activeResume?.filename || 'your latest resume'}</span>
              {typeof poolSize === 'number' && <> · {poolSize} job{poolSize === 1 ? '' : 's'} in your pool</>}
            </p>
          )}
        </div>
      </div>

      <JobSearchPanel onImported={refreshPool} />

      {hasResume && resumes.length > 1 && (
        <div className="card card-pad">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="section-title">Which resume should we score against?</h3>
              <p className="mt-0.5 text-xs text-ink-500">
                Switch profiles to re-rank the pool against different evidence.
              </p>
            </div>
            <select
              value={selectedId ?? ''}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              className="rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
            >
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.filename || `Resume #${r.id}`}
                  {r.id === resume?.id ? ' (latest)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {hasResume ? (
        <JobMatchRanking resumeId={selectedId ?? resume?.id} limit={20} refreshKey={poolSize} />
      ) : (
        <EmptyState
          icon={Upload}
          title="Upload a resume first"
          description="The ranking is driven by your extracted profile. Upload a PDF, DOCX or TXT resume and every posting gets scored against it."
          action={
            <Link to="/resume" className="btn-primary">
              <Upload className="h-4 w-4" /> Upload resume
            </Link>
          }
        />
      )}

      <AddJobManually poolSize={poolSize} onAdded={refreshPool} />

      {insights?.jobs_scored > 0 && (
        <div className="card card-pad">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Lightbulb className="h-4 w-4" />
              </span>
              <div>
                <h3 className="section-title">Learn one skill, unlock more jobs</h3>
                <p className="mt-0.5 text-xs text-ink-500">
                  Gaps aggregated across all {insights.jobs_scored} pool jobs · average fit{' '}
                  {insights.average_score}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={buildCombinedPlan}
              disabled={buildingPlan}
              className="btn-primary btn-sm shrink-0"
            >
              {buildingPlan ? 'Building…' : 'Build combined plan'}
            </button>
          </div>
          <ul className="space-y-2">
            {(insights.skill_unlocks || []).slice(0, 5).map((u) => (
              <li key={u.skill} className="flex items-center justify-between gap-3 rounded-xl bg-ink-50/60 px-3 py-2">
                <div className="min-w-0">
                  <span className="text-sm font-semibold text-ink-900">{u.skill}</span>
                  {u.partial && (
                    <span className="ml-2 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      partial credit
                    </span>
                  )}
                </div>
                <span className="shrink-0 text-xs font-bold text-brand-700">
                  unlocks {u.unlocks} job{u.unlocks === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function AddJobManually({ poolSize, onAdded }) {
  const [mode, setMode] = useState('text')
  const [text, setText] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [added, setAdded] = useState(null)

  const ready = mode === 'text' ? text.trim().length >= 40 : /^https?:\/\/\S+$/i.test(url.trim())

  async function submit(e) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError('')
    setAdded(null)
    try {
      const res = await api.addToPool(mode === 'text' ? { description: text.trim() } : { url: url.trim() })
      setAdded(res.job)
      setText('')
      setUrl('')
      await onAdded?.()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card card-pad" onSubmit={submit}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ink-200 text-ink-600">
            <Briefcase className="h-4 w-4" />
          </span>
          <div>
            <h3 className="section-title">Add a job manually</h3>
            <p className="mt-0.5 text-xs text-ink-500">
              Paste a description or a public posting link. It joins your pool and the ranking above updates.
            </p>
          </div>
        </div>
        <div className="flex rounded-lg border border-ink-200 p-0.5 text-xs font-medium" role="tablist">
          {[
            ['text', 'Paste text'],
            ['url', 'From link'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              onClick={() => setMode(key)}
              className={`rounded-md px-2.5 py-1 ${mode === key ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'text' ? (
        <textarea
          className="input min-h-[140px] resize-y"
          placeholder={'Junior Backend Engineer\nAcme | Bengaluru | Full-time\n\nRequirements\n- Python, FastAPI, PostgreSQL…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Job description"
        />
      ) : (
        <input
          className="input"
          type="url"
          placeholder="https://company.com/careers/backend-engineer"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-label="Job posting link"
        />
      )}

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {added && (
        <p className="mt-2 text-xs text-emerald-700">
          Added “{added.title}”{added.company ? ` at ${added.company}` : ''} to your pool.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-500">
          {typeof poolSize === 'number'
            ? `${poolSize} job${poolSize === 1 ? '' : 's'} in your target pool.`
            : 'Every job you add stays in your pool.'}
          {mode === 'text' && text.trim().length > 0 && text.trim().length < 40 && ' Paste at least 40 characters.'}
        </p>
        <button type="submit" className="btn-primary" disabled={!ready || busy}>
          {busy ? 'Adding…' : 'Add to pool'}
        </button>
      </div>
    </form>
  )
}
