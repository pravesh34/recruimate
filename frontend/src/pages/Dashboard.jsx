import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Briefcase,
  FileText,
  Check,
  Mic,
  Route,
  Search,
  Target,
  TrendingUp,
  Upload,
} from 'lucide-react'
import api, { apiError } from '../services/api'
import { fmtDate, scoreTone } from '../services/utils'
import JobMatchRanking from '../components/JobMatchRanking'
import PipelineManager from '../components/PipelineManager'
import { ScoreTrend } from '../components/SkillChart'
import { CountUp, EmptyState, ErrorBanner, LoadingBlock, ProgressBar, StatCard } from '../components/ui'
import { MatchField } from '../components/scene'

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .getDashboard()
      .then(setData)
      .catch((e) => setError(apiError(e)))
      .finally(() => setLoading(false))
  }, [])

  // The latest report's matched and missing skills drive the Match Field scene.
  const latestId = data?.latest_analysis?.id
  const [matchReport, setMatchReport] = useState(null)
  useEffect(() => {
    if (!latestId) return
    api.getCompatibility(latestId).then(setMatchReport).catch(() => setMatchReport(null))
  }, [latestId])

  if (loading) return <LoadingBlock label="Loading your workspace" />
  if (error) return <ErrorBanner message={error} />
  const candidate = data?.candidate || {}
  const stats = data?.stats || {}
  const hasResume = Boolean(candidate.resume_id)
  const latest = data?.latest_analysis
  const gap = data?.skill_gap
  const trend = (data?.compatibility_history || []).map((item) => ({
    label: fmtDate(item.created_at, { year: false }),
    score: item.score,
  }))

  return (
    <div className="stagger space-y-6">
      <section className="hero-panel">
        <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end">
          <div className="min-w-0">
            <h2>
              {hasResume ? (
                <>
                  {greeting()}, <em>{candidate.name?.split(' ')[0] || 'there'}</em>.
                </>
              ) : (
                <>
                  Let’s get you <em>interview ready</em>.
                </>
              )}
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-600">
              {hasResume
                ? candidate.headline || 'Add a job to see how your evidence maps to the role.'
                : 'Upload a resume. RecruiMate reads your evidence, compares it with real jobs and builds a practice plan.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {hasResume ? (
                <>
                  <Link to="/jobs" className="btn-primary">
                    <Search className="h-4 w-4" /> Find jobs for me
                  </Link>
                  <Link to="/mock-interview" className="btn-secondary">
                    <Mic className="h-4 w-4" /> Start mock interview
                  </Link>
                </>
              ) : (
                <Link to="/resume" className="btn-primary">
                  <Upload className="h-4 w-4" /> Upload your resume
                </Link>
              )}
            </div>
          </div>
          <ReadinessScale
            score={stats.analysis_count ? stats.latest_compatibility : null}
            average={stats.average_compatibility}
            count={stats.analysis_count || 0}
            jobTitle={latest?.job_title}
          />
        </div>
        {matchReport && (
          <MatchFieldPanel report={matchReport} skills={candidate.skills || []} />
        )}
      </section>

      <NextSteps stats={stats} hasResume={hasResume} />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FileText}
          label="Skills detected"
          value={candidate.skill_count || 0}
          help={hasResume ? `From ${candidate.resume_filename}` : 'Upload a resume to begin'}
        />
        <StatCard
          icon={Briefcase}
          label="Job analyses"
          value={stats.analysis_count || 0}
          help={`${stats.job_count || 0} descriptions parsed`}
          tone="violet"
        />
        <StatCard
          icon={Mic}
          label="Mock interviews"
          value={stats.interview_count || 0}
          help={stats.average_interview ? `Average ${stats.average_interview}/100` : stats.interview_count ? 'None completed yet' : 'No sessions yet'}
          tone="green"
        />
        <StatCard
          icon={Route}
          label="Roadmap progress"
          value={`${Math.round(stats.preparation_percent || 0)}%`}
          help={`${stats.tasks_completed || 0} of ${stats.tasks_total || 0} tasks complete`}
          tone="amber"
        />
      </section>

      {!hasResume ? (
        <EmptyState
          icon={FileText}
          title="Your dashboard will come alive after your first upload"
          description="Upload a PDF, DOCX or TXT resume."
          action={
            <Link to="/resume" className="btn-primary">
              <Upload className="h-4 w-4" /> Upload resume
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-5">
          <div className="space-y-6 xl:col-span-3">
            <div className="card card-pad">
              <div className="mb-4 flex items-start justify-between gap-3">
                <h3 className="section-title">Compatibility trend</h3>
                <Link to="/analytics" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                  Full analytics →
                </Link>
              </div>
              {trend.length > 1 ? (
                <ScoreTrend data={trend} />
              ) : (
                <EmptyState
                  compact
                  icon={TrendingUp}
                  title="One analysis so far"
                  description="Analyse another job description to start seeing a trend."
                  action={
                    <Link to="/compatibility" className="btn-secondary btn-sm">
                      Analyse a job
                    </Link>
                  }
                />
              )}
            </div>

            <JobMatchRanking resumeId={candidate.resume_id} />
          </div>

          <div className="space-y-6 xl:col-span-2">
            <div className="card card-pad">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="section-title">Skill gaps</h3>
                {gap && (
                  <Link to={`/skill-gap?gap=${gap.id}`} className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                    Roadmap →
                  </Link>
                )}
              </div>
              {gap ? (
                <>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-ink-600">Preparation progress</span>
                      <span className="font-semibold text-ink-700">{Math.round(gap.progress_percent)}%</span>
                    </div>
                    <ProgressBar value={gap.progress_percent} tone="bg-emerald-500" />
                  </div>
                  <ul className="mt-4 space-y-2">
                    {(gap.tasks || []).slice(0, 3).map((task) => (
                      <li key={task.id} className="flex items-start gap-2 text-xs text-ink-600">
                        <span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${task.completed ? 'bg-emerald-500' : 'bg-ink-300'}`} />
                        <span className={task.completed ? 'line-through text-ink-400' : ''}>{task.title}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="py-4 text-sm text-ink-500">Analyse a job to generate your roadmap.</p>
              )}
            </div>

            <div className="card card-pad">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="section-title">Interview performance</h3>
                <Link to="/analytics" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                  History →
                </Link>
              </div>
              {data.interview_history?.length ? (
                <div className="space-y-3">
                  {data.interview_history.slice(-4).reverse().map((session) => {
                    const tone = scoreTone(session.score)
                    return (
                      <Link key={session.id} to={`/mock-interview/${session.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-ink-50">
                        <span className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold ${tone.bg} ${tone.text}`}>
                          {Math.round(session.score)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink-800">{session.role}</p>
                          <p className="text-xs text-ink-400">{fmtDate(session.created_at)}</p>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-ink-300" />
                      </Link>
                    )
                  })}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-ink-50 p-3">
                  <p className="text-xs leading-relaxed text-ink-500">
                    No completed interviews yet. Practise your weakest area first.
                  </p>
                  <Link to="/mock-interview" className="btn-primary btn-sm shrink-0">Start</Link>
                </div>
              )}
            </div>

            {candidate.weaknesses?.length > 0 && (
              <div className="card card-pad">
                <h3 className="section-title">Resume watch-outs</h3>
                <ul className="mt-3 space-y-2">
                  {candidate.weaknesses.map((item, i) => (
                    <li key={i} className="flex gap-2 text-xs leading-relaxed text-ink-600">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Link to="/resume" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700">
                  Review suggestions <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      <PipelineManager />

    </div>
  )
}

const STEPS = [
  { key: 'resume', label: 'Upload your resume', to: '/resume' },
  { key: 'jobs', label: 'Add target jobs', to: '/jobs' },
  { key: 'match', label: 'Check compatibility', to: '/compatibility' },
  { key: 'gaps', label: 'Work on skill gaps', to: '/skill-gap' },
  { key: 'interview', label: 'Practise an interview', to: '/mock-interview' },
]

function NextSteps({ stats, hasResume }) {
  const done = {
    resume: hasResume,
    jobs: (stats.pool_count ?? stats.job_count ?? 0) > 0,
    match: (stats.analysis_count || 0) > 0,
    gaps: (stats.tasks_completed || 0) > 0,
    interview: (stats.interview_count || 0) > 0,
  }
  const next = STEPS.find((step) => !done[step.key])
  const doneCount = STEPS.filter((step) => done[step.key]).length
  // How far along the line is coloured: up to the last finished stop.
  const firstOpen = STEPS.findIndex((step) => !done[step.key])
  const lastDoneIndex = firstOpen === -1 ? STEPS.length - 1 : firstOpen - 1

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="next-steps-title">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="next-steps-title" className="section-title">
          Your route{next ? <span className="font-normal text-ink-500"> · next stop: {next.label.toLowerCase()}</span> : ' · complete'}
        </h3>
        <p className="text-xs tabular-nums text-ink-500">
          {doneCount} of {STEPS.length} stops
        </p>
      </div>
      <ol className="relative grid gap-4 sm:grid-cols-5 sm:gap-2">
        {/* The line: grey track with the travelled part in green (desktop: horizontal, phone: vertical). */}
        <span aria-hidden="true" className="absolute left-[11px] top-3 bottom-3 w-0.5 bg-ink-200 sm:left-[10%] sm:right-[10%] sm:top-[11px] sm:bottom-auto sm:h-0.5 sm:w-auto" />
        <span
          aria-hidden="true"
          className="absolute left-[11px] top-3 h-[calc((100%-1.5rem)*var(--f))] w-0.5 bg-emerald-500 transition-all sm:left-[10%] sm:top-[11px] sm:h-0.5 sm:w-[calc(80%*var(--f))]"
          style={{ '--f': Math.max(0, lastDoneIndex) / (STEPS.length - 1) }}
        />
        {STEPS.map((step, i) => {
          const isDone = done[step.key]
          const isNext = next?.key === step.key
          return (
            <li key={step.key} className="relative">
              <Link
                to={step.to}
                aria-current={isNext ? 'step' : undefined}
                className="group flex items-center gap-3 rounded-lg sm:flex-col sm:gap-2 sm:text-center"
              >
                <span
                  className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-4 ring-surface transition-transform group-hover:scale-110 ${
                    isDone
                      ? 'bg-emerald-500 text-onaccent'
                      : isNext
                        ? 'bg-brand-600 text-onaccent shadow-[0_0_0_4px_theme(colors.brand.100)]'
                        : 'border-2 border-ink-300 bg-surface text-ink-500'
                  }`}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span
                  className={`text-xs leading-snug ${
                    isNext ? 'font-semibold text-brand-700' : isDone ? 'text-ink-500' : 'text-ink-700'
                  } group-hover:underline`}
                >
                  {step.label}
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function greeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

// The same bands the compatibility engine uses (ScoringService.verdict / scoreTone).
const BANDS = [
  { from: 0, to: 35, label: 'Low', on: 'bg-red-500', off: 'bg-red-100' },
  { from: 35, to: 50, label: 'Stretch', on: 'bg-amber-500', off: 'bg-amber-100' },
  { from: 50, to: 65, label: 'Moderate', on: 'bg-brand-600', off: 'bg-brand-100' },
  { from: 65, to: 80, label: 'Good', on: 'bg-emerald-400', off: 'bg-emerald-100' },
  { from: 80, to: 100, label: 'Strong', on: 'bg-emerald-600', off: 'bg-emerald-100' },
]

// Match Field: your skills and the role's requirements as two constellations. Matched skills
// bridge across with light; missing requirements reach toward you and fall short.
function MatchFieldPanel({ report, skills }) {
  const r = report.report || {}
  const matched = (r.matched_skills || []).map((m) => m.skill)
  const missing = (r.missing_skills || []).map((m) => m.skill)
  const data = { role: report.job_title || 'Target role', score: report.overall_score, matched, missing, skills }
  return (
    <div data-theme="dark" className="relative -mx-6 -mb-6 mt-8 rounded-b-2xl border-t border-white/[0.06] bg-panel sm:-mx-10 sm:-mb-10">
      <MatchField
        data={data}
        className="h-[380px] w-full sm:h-[460px]"
        label={`Match field for ${data.role}: ${matched.length} matched skills, ${missing.length} missing.`}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6">
        <div className="flex flex-wrap gap-2">
          <span className="caption-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-ink-700 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-400 shadow-[0_0_8px_2px_rgba(60,155,255,0.7)]" /> {matched.length} matched, bridged
          </span>
          <span className="caption-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-ink-700 backdrop-blur">
            <span className="h-2 w-2 rounded-full border border-gold" /> {missing.length} gaps, still out of reach
          </span>
        </div>
      </div>
    </div>
  )
}

function ReadinessScale({ score, average, count, jobTitle }) {
  const has = typeof score === 'number'
  const value = has ? Math.max(0, Math.min(100, score)) : 0
  const tone = scoreTone(value)
  return (
    <div className="min-w-0">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-500">Latest match</p>
          <p className="numeral text-7xl text-ink-900">
            {has ? <CountUp value={Math.round(value)} /> : '—'}
            <span className="ml-1 text-sm font-normal tracking-normal text-ink-500">/100</span>
          </p>
        </div>
        <p className={`pb-2 text-right text-sm font-semibold ${has ? tone.text : 'text-ink-500'}`}>{has ? `${tone.label} match` : 'Not assessed yet'}</p>
      </div>
      <div className="relative mt-4" role="img" aria-label={has ? `Latest match ${Math.round(value)} of 100, ${tone.label}` : 'No match yet'}>
        <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
          {BANDS.map((band) => {
            const active = has && value >= band.from && (value < band.to || band.to === 100)
            return <span key={band.label} className={active ? band.on : band.off} style={{ width: `${band.to - band.from}%` }} />
          })}
        </div>
        {has && (
          <span aria-hidden className="pointer-events-none absolute inset-x-0 -top-1.5 h-5 animate-fade-up">
            <span
              className="absolute left-0 top-0 h-5 w-full transition-transform duration-700"
              style={{ transform: `translateX(${value}%)` }}
            >
              <span className="absolute left-0 top-0 h-5 w-[3px] -translate-x-1/2 rounded-full bg-ink-900 ring-2 ring-paper" />
            </span>
          </span>
        )}
        <div className="mt-2 flex text-xs text-ink-500">
          {BANDS.map((band) => (
            <span key={band.label} style={{ width: `${band.to - band.from}%` }} className="truncate pr-1">
              {band.label}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-3 border-t border-ink-200 pt-3 text-xs leading-relaxed text-ink-500">
        {has ? (
          <>
            For <span className="font-medium text-ink-800">{jobTitle || 'your latest job'}</span> · average {average || 0} across{' '}
            {count} {count === 1 ? 'analysis' : 'analyses'}
          </>
        ) : (
          'Compare your resume with a job to see where you stand.'
        )}
      </p>
    </div>
  )
}
