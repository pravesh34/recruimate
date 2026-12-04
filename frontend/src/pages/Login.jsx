import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, BrainCircuit, Loader2, ShieldCheck } from 'lucide-react'
import { ScoringHalo } from '../components/scene'
import { useAuth } from '../services/auth'
import { apiError } from '../services/api'
import api from '../services/api'

const DEMO_ACCOUNTS = [
  { email: 'candidate1@example.com', name: 'Aarav Sharma', role: 'AI/ML undergraduate' },
  { email: 'candidate2@example.com', name: 'Diya Patel', role: 'Data scientist' },
  { email: 'candidate3@example.com', name: 'Arjun Menon', role: 'Backend engineer' },
  { email: 'candidate4@example.com', name: 'Ishita Rao', role: 'MLOps engineer' },
  { email: 'candidate5@example.com', name: 'Kabir Nair', role: 'LLM engineer' },
]
const DEMO_PASSWORD = 'RecruiMate@123'

export default function Login() {
  const { user, loading, authEnabled, login, register, completeRegistration } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [verificationRequired, setVerificationRequired] = useState(false)
  const [verificationCode, setVerificationCode] = useState('')
  const [emailOtpEnabled, setEmailOtpEnabled] = useState(false)

  useEffect(() => {
    api.authStatus().then((status) => setEmailOtpEnabled(Boolean(status?.verification?.email))).catch(() => {})
  }, [])

  if (!loading && !authEnabled) return <Navigate to="/" replace />
  if (!loading && user) return <Navigate to="/" replace />

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        const result = await register(email, password, displayName)
        if (result?.verification_required) {
          setVerificationRequired(true)
          setError('')
          return
        }
      }
      navigate('/', { replace: true })
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  async function submitVerification(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await completeRegistration(email, verificationCode, password, displayName)
      navigate('/', { replace: true })
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  async function useDemo(account) {
    setError('')
    setBusy(true)
    try {
      await login(account.email, DEMO_PASSWORD)
      navigate('/', { replace: true })
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  const inputClass = 'input py-2.5'

  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-2">
      {/* Left: the product's promise over a live WebGL sphere. */}
      <section data-theme="dark" className="relative flex min-h-[420px] flex-col justify-between overflow-hidden bg-black p-8 text-white lg:min-h-screen lg:p-12">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[64%] [mask-image:linear-gradient(to_bottom,black_70%,transparent)]" aria-hidden>
          <ScoringHalo className="h-full w-full" labels={false} />
        </div>
        <div className="relative flex items-center gap-3 animate-fade-up">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5">
            <BrainCircuit className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="title-4 text-white">RecruiMate</p>
            <p className="caption-5 text-white/50">AI career coach</p>
          </div>
        </div>
        <div className="relative max-w-[680px] animate-rise">
          <h1 className="heading-3 bg-gradient-to-r from-white to-ink-500 bg-clip-text text-transparent sm:heading-2">
            Know why you are not
            <br /> getting the job.
            <br /> Then fix it.
          </h1>
          <p className="body-3 mt-4 max-w-md text-white/60">
            Match your resume to real postings, see the evidence behind every score, and practise interviews that get scored on six dimensions.
          </p>
          <ul className="mt-8 flex flex-wrap gap-2">
            {['Explainable match score', 'Skill gap roadmap', 'Scored mock interviews'].map((item, i) => (
              <li
                key={item}
                className="caption-4 animate-fade-up rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white/70 backdrop-blur"
                style={{ animationDelay: `${300 + i * 80}ms` }}
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Right: sign in. */}
      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md animate-fade-up" style={{ animationDelay: '120ms' }}>
          <h2 className="heading-5 text-ink-900">{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</h2>
          <p className="body-6 mt-1 text-ink-500">Your resumes, analyses and interview history are private to your account.</p>

          <div className="relative mt-6 grid grid-cols-2 rounded-xl bg-ink-100 p-1" role="tablist">
            <span
              aria-hidden
              className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-surface shadow-card transition-transform duration-500"
              style={{ transform: mode === 'login' ? 'translateX(0)' : 'translateX(100%)' }}
            />
            {[
              ['login', 'Sign in'],
              ['register', 'Create account'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                onClick={() => setMode(key)}
                className={`relative z-10 rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-300 ${
                  mode === key ? 'text-ink-900' : 'text-ink-500 hover:text-ink-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="mt-4 animate-fade-up rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {verificationRequired ? (
            <form onSubmit={submitVerification} className="mt-6 space-y-4">
              <p className="body-6 text-ink-600">Enter the 6 digit code sent to {email}, then choose a password.</p>
              <div>
                <label className="label" htmlFor="otp">Email verification code</label>
                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  required
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className={`${inputClass} font-mono tracking-widest`}
                />
              </div>
              <div>
                <label className="label" htmlFor="new-password">Create password</label>
                <input
                  id="new-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="8 or more characters, upper, lower, digit"
                  className={inputClass}
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Verify and continue
              </button>
            </form>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              {mode === 'register' && (
                <div className="animate-fade-up">
                  <label className="label" htmlFor="name">Full name</label>
                  <input
                    id="name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className={inputClass}
                  />
                </div>
              )}
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClass}
                />
              </div>
              {!(mode === 'register' && emailOtpEnabled) && (
                <div>
                  <label className="label" htmlFor="password">Password</label>
                  <input
                    id="password"
                    type="password"
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? '8 or more characters, upper, lower, digit' : 'Your password'}
                    className={inputClass}
                  />
                </div>
              )}
              <button type="submit" disabled={busy} className="btn-primary group w-full py-2.5">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {mode === 'login' ? 'Sign in' : 'Create account'}
                {!busy && <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />}
              </button>
            </form>
          )}

          <div className="mt-8">
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-ink-200" />
              <p className="caption-4 flex items-center gap-1.5 text-ink-500">
                <ShieldCheck className="h-3.5 w-3.5" /> Or try a demo account
              </p>
              <span className="h-px flex-1 bg-ink-200" />
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account, i) => (
                <li key={account.email} className="animate-fade-up" style={{ animationDelay: `${200 + i * 60}ms` }}>
                  <button
                    type="button"
                    onClick={() => useDemo(account)}
                    disabled={busy}
                    className="group flex w-full items-center gap-3 rounded-xl border border-ink-200 bg-surface px-3 py-2 text-left transition-[transform,border-color] duration-300 hover:-translate-y-0.5 hover:border-ink-300 active:scale-[0.98] disabled:opacity-50"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-xs font-semibold text-ink-700 transition-colors duration-300 group-hover:bg-brand-50 group-hover:text-brand-700">
                      {account.name.split(' ').map((p) => p[0]).join('')}
                    </span>
                    <span className="min-w-0">
                      <span className="title-5 block truncate text-ink-900">{account.name}</span>
                      <span className="caption-5 block truncate text-ink-500">{account.role}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="caption-5 mt-3 text-center text-ink-400">
              Demo password <span className="font-mono text-ink-500">{DEMO_PASSWORD}</span>
            </p>
          </div>

          <p className="caption-5 mt-8 text-center text-ink-400">
            Data stays on your device. See the{' '}
            <Link to="/settings" className="font-semibold text-brand-600 hover:text-brand-700">
              privacy settings
            </Link>{' '}
            for details.
          </p>
        </div>
      </section>
    </div>
  )
}
