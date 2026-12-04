import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CalendarClock,
  ListChecks,
  Loader2,
  Plus,
  BriefcaseBusiness,
  Trash2,
} from 'lucide-react'
import api, { apiError } from '../services/api'
import { ErrorBanner, useConfirm } from './ui'

const STATUS_ORDER = ['new', 'shortlisted', 'applied', 'interview', 'offer', 'rejected', 'closed']
const STATUS_LABELS = {
  new: 'New',
  shortlisted: 'Shortlisted',
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  closed: 'Closed',
}

function EntryCard({ entry, onPatch, onDelete, busyId }) {
  const [notes, setNotes] = useState(entry.notes || '')
  const [openNotes, setOpenNotes] = useState(false)
  const busy = busyId === entry.id

  async function patch(payload) {
    return onPatch(entry.id, payload)
  }

  const due = entry.next_action_at && new Date(entry.next_action_at) <= new Date()

  return (
    <li className={`rounded-2xl border bg-surface p-3.5 shadow-soft ${busy ? 'opacity-60' : ''} ${due ? 'border-amber-300' : 'border-ink-100'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink-900">{entry.title || 'Untitled role'}</p>
          <p className="mt-0.5 truncate text-xs text-ink-500">
            {entry.company || '—'}
            {entry.source && entry.source !== 'manual' ? ` · via ${entry.source}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {entry.url && (
            <a
              href={entry.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-600 hover:text-brand-700"
              title="Open posting"
            >
              Apply <ArrowUpRight className="h-3 w-3" />
            </a>
          )}
          <button
            type="button"
            onClick={() => onDelete(entry.id)}
            className="rounded-lg p-1.5 text-ink-300 hover:bg-red-50 hover:text-red-500"
            title="Remove from pipeline"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <select
          value={entry.status}
          onChange={(e) => patch({ status: e.target.value })}
          className="rounded-lg border border-ink-200 bg-surface px-2 py-1 text-xs font-semibold text-ink-700 focus:border-brand-500 focus:outline-none"
        >
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-1 text-xs font-semibold text-ink-500">
          <CalendarClock className={`h-3.5 w-3.5 ${due ? 'text-amber-500' : ''}`} />
          <input
            type="date"
            value={entry.next_action_at ? entry.next_action_at.slice(0, 10) : ''}
            onChange={(e) => patch({ next_action_at: e.target.value })}
            className="rounded-lg border border-ink-200 px-2 py-1 text-xs text-ink-700 focus:border-brand-500 focus:outline-none"
          />
        </label>

        <button
          type="button"
          onClick={() => setOpenNotes((v) => !v)}
          className="text-xs font-semibold text-brand-600 hover:text-brand-700"
        >
          {openNotes ? 'Hide notes' : entry.notes ? 'Notes ✓' : '+ Notes'}
        </button>
      </div>

      {openNotes && (
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== entry.notes && patch({ notes })}
          rows={3}
          placeholder="Recruiter name, next step, referral info…"
          className="mt-2 w-full rounded-xl border border-ink-200 px-3 py-2 text-xs text-ink-800 focus:border-brand-500 focus:outline-none"
        />
      )}

      {due && (
        <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700">
          Follow-up due: {new Date(entry.next_action_at).toLocaleDateString()}
        </p>
      )}
    </li>
  )
}

export default function Pipeline() {
  const confirm = useConfirm()
  const [state, setState] = useState({ entries: [], summary: {}, due: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(0)
  const [poolJobs, setPoolJobs] = useState([])
  const [poolLoading, setPoolLoading] = useState(false)
  const [addFromPoolOpen, setAddFromPoolOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.listPipeline()
      setState(data)
    } catch (e) {
      setError(apiError(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    let alive = true
    setPoolLoading(true)
    api
      .listPool()
      .then((d) => {
        if (alive) setPoolJobs(d.jobs || [])
      })
      .catch(() => {
        if (alive) setPoolJobs([])
      })
      .finally(() => {
        if (alive) setPoolLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  async function patch(id, payload) {
    setBusyId(id)
    setError('')
    try {
      const updated = await api.updatePipelineEntry(id, payload)
      setState((s) => ({
        ...s,
        entries: s.entries.map((e) => (e.id === id ? updated : e)),
        summary: { ...s.summary, [updated.status]: (s.summary[updated.status] || 0) + 1 },
      }))
      load()
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusyId(0)
    }
  }

  async function remove(id) {
    if (!(await confirm({ title: 'Remove this job from your pipeline?', message: 'Its stage, notes and follow up date will be deleted. The job stays in your target pool.', confirmLabel: 'Remove job', danger: true }))) return
    setBusyId(id)
    try {
      await api.deletePipelineEntry(id)
      setState((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) }))
      load()
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusyId(0)
    }
  }

  async function addPoolJobToPipeline(job) {
    setBusyId(job.id)
    setError('')
    try {
      await api.trackJob({
        job_id: job.id,
        title: job.title,
        company: job.company || '',
        url: job.url || '',
        source: job.source || 'pool',
        status: 'new',
        notes: '',
      })
      setAddFromPoolOpen(false)
      load()
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusyId(0)
    }
  }

  const grouped = useMemo(() => {
    const by = {}
    for (const entry of state.entries) (by[entry.status] ||= []).push(entry)
    return by
  }, [state.entries])

  const total = state.entries.length

  return (
    <section id="application-pipeline" className="scroll-mt-6 space-y-5">
      {error && <ErrorBanner message={error} />}

      <div className="card">
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
              <ListChecks className="h-4 w-4 text-ink-500" /> Application tracker
            </h2>
            <p className="mt-0.5 text-xs text-ink-500">Track stages, next steps, notes and follow-ups in one place.</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setAddFromPoolOpen((v) => !v)}
              aria-expanded={addFromPoolOpen}
              className="btn-primary btn-sm"
            >
              <Plus className="h-3.5 w-3.5" /> {addFromPoolOpen ? 'Close' : 'Add from pool'}
            </button>
            <Link to="/jobs" className="btn-secondary btn-sm">
              <BriefcaseBusiness className="h-3.5 w-3.5" /> Find jobs
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-4 border-y border-ink-200 sm:grid-cols-7">
          {STATUS_ORDER.map((s, i) => (
            <div
              key={s}
              className={`px-3 py-2.5 ${i ? 'border-l border-ink-200' : ''} ${i === 4 ? 'max-sm:border-l-0' : ''} ${i >= 4 ? 'max-sm:border-t' : ''}`}
            >
              <p className="text-xs text-ink-500">{STATUS_LABELS[s]}</p>
              <p className="text-base font-semibold tabular-nums text-ink-900">{state.summary?.[s] || 0}</p>
            </div>
          ))}
        </div>

        {addFromPoolOpen && (
          <div className="border-b border-ink-200 bg-ink-50/60 px-5 py-3 sm:px-6">
            <p className="mb-1 text-xs font-medium text-ink-600">Pick a job from your target pool to start tracking it</p>
            {poolLoading ? (
              <p className="py-2 text-xs text-ink-500">Loading pool jobs…</p>
            ) : poolJobs.length === 0 ? (
              <p className="py-2 text-xs text-ink-500">
                Your pool is empty. Import or add jobs on the{' '}
                <Link to="/jobs" className="font-medium text-brand-600 hover:underline">Job search</Link> page first.
              </p>
            ) : (
              <ul className="divide-y divide-ink-200">
                {poolJobs.map((job) => (
                  <li key={job.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink-800">{job.title || 'Untitled role'}</p>
                      <p className="text-xs text-ink-500">
                        {[job.company, job.location].filter(Boolean).join(' · ')}
                        {job.fit_score ? ` · ${Math.round(job.fit_score)}% fit` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addPoolJobToPipeline(job)}
                      disabled={busyId === job.id}
                      className="btn-secondary btn-sm shrink-0"
                    >
                      {busyId === job.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                      Add
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {!loading && total === 0 && (
          <p className="px-5 py-4 text-sm text-ink-500 sm:px-6">
            Nothing tracked yet. When you decide to apply for a job in your pool, add it here to track its stage, notes and
            follow-up date.
          </p>
        )}
      </div>

      {loading ? (
        <p className="px-1 text-sm text-ink-500">Loading your tracked applications…</p>
      ) : state.due?.length > 0 && (
        <div className="card card-pad border-amber-200 bg-amber-50/60">
          <h3 className="flex items-center gap-2 text-sm font-bold text-amber-800">
            <CalendarClock className="h-4 w-4" /> Follow-ups due ({state.due.length})
          </h3>
          <ul className="mt-2 space-y-1">
            {state.due.map((d) => (
              <li key={d.id} className="text-xs text-amber-800">
                {d.title} {d.company ? `@ ${d.company}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!loading && total > 0 && (
        <div className="space-y-6">
          {STATUS_ORDER.filter((s) => grouped[s]?.length).map((status) => (
            <section key={status}>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-ink-800">
                {STATUS_LABELS[status]}
                <span className="rounded-full bg-ink-50 px-2 py-0.5 text-xs font-semibold text-ink-500">
                  {grouped[status].length}
                </span>
              </h3>
              <ul className="space-y-2.5">
                {grouped[status].map((entry) => (
                  <EntryCard
                    key={entry.id}
                    entry={entry}
                    onPatch={patch}
                    onDelete={remove}
                    busyId={busyId}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  )
}
