import { Suspense, lazy, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BrainCircuit, Eye, EyeOff, Loader2 } from 'lucide-react'
import { MatchField, ScoringHalo } from '../components/scene'
import { useAuth } from '../services/auth'
import { LoadingBlock } from '../components/ui'

// When the backend has real accounts switched on, the original sign in page takes over.
const RealLogin = lazy(() => import('./Login'))

// Display only: these pages show the sign in and sign up experience. No credentials are sent
// or stored anywhere; submitting simply opens the workspace.
export default function Auth({ mode = 'login' }) {
  const { authEnabled, loading } = useAuth()
  if (loading) return <LoadingBlock label="Loading" />
  if (authEnabled) {
    return (
      <Suspense fallback={<LoadingBlock label="Loading" />}>
        <RealLogin />
      </Suspense>
    )
  }
  return <PreviewAuth key={mode} mode={mode} />
}

function useDebounced(value, delay) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}

function PreviewAuth({ mode }) {
  const signup = mode === 'signup'
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const roleLabel = useDebounced(role.trim() || 'Your next role', 700)

  useEffect(() => {
    const previous = document.title
    document.title = signup ? 'Create your workspace · RecruiMate' : 'Log in · RecruiMate'
    return () => {
      document.title = previous
    }
  }, [signup])

  function submit(event) {
    event.preventDefault()
    setBusy(true)
    window.setTimeout(() => navigate('/', { replace: true }), 900)
  }

  const input =
    'w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 outline-none transition-colors duration-300 focus:border-brand-400/60 focus:bg-white/[0.05] focus:ring-4 focus:ring-brand-400/10'

  return (
    <div className="min-h-screen bg-black text-ink-900 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {/* Form */}
      <main className="relative flex min-h-screen flex-col px-6 py-6 sm:px-12">
        <div className="flex items-center justify-between">
          <Link to="/welcome" className="flex items-center gap-2 text-sm text-white/60 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          <span className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5">
              <BrainCircuit className="h-3.5 w-3.5 text-white" />
            </span>
            <span className="body-4 text-white">RecruiMate</span>
          </span>
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="display-title heading-4 animate-fade-up">
            {signup ? 'Start mapping your way in.' : 'Welcome back.'}
          </h1>
          <p className="body-6 mt-3 animate-fade-up text-ink-600 [animation-delay:80ms]">
            {signup
              ? 'Create a workspace, add your resume, and see how you line up against the roles you want.'
              : 'Pick up where you left off: your matches, gap plan and interview history.'}
          </p>

          <form onSubmit={submit} className="stagger mt-8 space-y-4" noValidate>
            {signup && (
              <label className="block">
                <span className="caption-4 text-white/60">Name</span>
                <input className={`${input} mt-1.5`} value={name} onChange={(e) => setName(e.target.value)} placeholder="How should we greet you?" autoComplete="off" />
              </label>
            )}
            <label className="block">
              <span className="caption-4 text-white/60">Email</span>
              <input className={`${input} mt-1.5`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="off" />
            </label>
            <label className="block">
              <span className="caption-4 flex justify-between text-white/60">
                Password
                {!signup && <span className="text-white/30">Forgot it? Coming soon</span>}
              </span>
              <span className="relative mt-1.5 block">
                <input
                  className={`${input} pr-10`}
                  type={show ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={signup ? 'At least 8 characters' : 'Your password'}
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-white/40 hover:text-white"
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>
            {signup && (
              <label className="block">
                <span className="caption-4 text-white/60">Role you are aiming for</span>
                <input className={`${input} mt-1.5`} value={role} onChange={(e) => setRole(e.target.value)} placeholder="For example, Data Engineer" autoComplete="off" />
                <span className="caption-5 mt-1.5 block text-white/35">Watch the field on the right take its name.</span>
              </label>
            )}
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {busy ? 'Opening your workspace' : signup ? 'Create workspace' : 'Log in'}
              {!busy && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="body-6 mt-6 text-center text-ink-600">
            {signup ? 'Already have a workspace? ' : 'New to RecruiMate? '}
            <Link to={signup ? '/login' : '/signup'} className="font-semibold text-white underline-offset-4 hover:underline">
              {signup ? 'Log in' : 'Create one'}
            </Link>
          </p>
          <p className="caption-5 mt-8 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-center text-white/40">
            Preview: accounts are not connected yet. Nothing you type here is sent or saved.
          </p>
        </div>
      </main>

      {/* Visual */}
      <aside aria-hidden data-theme="dark" className="relative hidden overflow-hidden border-l border-white/[0.06] bg-panel lg:block">
        {signup ? (
          <MatchField
            className="absolute inset-0"
            data={{
              role: roleLabel,
              score: 35,
              matched: ['Python', 'SQL', 'Git'],
              missing: ['Your first gap', 'Your second gap', 'Your third gap'],
              skills: ['Python', 'SQL', 'Git', 'Projects', 'Teamwork', 'Testing', 'Linux'],
            }}
          />
        ) : (
          <ScoringHalo className="absolute inset-0" />
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-10">
          <p className="heading-5 max-w-md text-white">
            {signup ? 'Every skill you have is a bridge. Every gap, a route.' : 'Your interviewer is warmed up.'}
          </p>
          <p className="body-6 mt-2 max-w-md text-white/50">
            {signup
              ? 'Once your resume is in, this field is drawn from your real profile.'
              : 'Six scoring arcs, one per dimension, ready for your next practice round.'}
          </p>
        </div>
      </aside>
    </div>
  )
}
