import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  BrainCircuit,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessagesSquare,
  Mic,
  Route,
  Search,
  Settings,
  Target,
  UserRound,
  X,
} from 'lucide-react'
import { classNames } from '../services/utils'
import api from '../services/api'
import { useAuth } from '../services/auth'
import { LoadingBlock, ThemeToggle } from './ui'
import { SkillDrift } from './scene'

const NAV_GROUPS = [
  {
    label: null,
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Find a job',
    items: [
      { to: '/profile', label: 'My profile', icon: UserRound },
      { to: '/jobs', label: 'Job search', icon: Search },
      { to: '/compatibility', label: 'Job compatibility', icon: Target },
    ],
  },
  {
    label: 'Prepare',
    items: [
      { to: '/skill-gap', label: 'Skill gap & roadmap', icon: Route },
      { to: '/interview-prep', label: 'Interview prep', icon: MessagesSquare },
      { to: '/mock-interview', label: 'Mock interview', icon: Mic },
    ],
  },
  {
    label: 'Track',
    items: [
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

const TITLES = {
  '/': { title: 'Dashboard', subtitle: 'Your preparation at a glance' },
  '/jobs': { title: 'Job search', subtitle: 'Every posting ranked against your resume' },
  '/resume': { title: 'Resume analysis', subtitle: 'Extract, review and strengthen your resume' },
  '/profile': { title: 'My profile', subtitle: 'Your evidence, skills, pool and history' },
  '/compatibility': { title: 'Job compatibility', subtitle: 'See how your evidence maps to the role' },
  '/skill-gap': { title: 'Skill gap & roadmap', subtitle: 'Turn gaps into a focused learning plan' },
  '/interview-prep': { title: 'Interview prep', subtitle: 'A question bank built from your profile' },
  '/mock-interview': { title: 'Mock interview', subtitle: 'Practise one question at a time' },
  '/analytics': { title: 'Analytics', subtitle: 'Measure whether you are improving' },
  '/settings': { title: 'Settings', subtitle: 'Providers, routing and privacy' },
  '/tailor': { title: 'Tailor application', subtitle: 'Your real resume, reordered for one job' },
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5">
        <BrainCircuit className="h-4 w-4 text-white" />
      </div>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-white">RecruiMate</p>
        <p className="text-xs text-white/50">AI career coach</p>
      </div>
    </div>
  )
}

function Sidebar({ onNavigate }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const displayName = user?.display_name || 'Your workspace'
  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'RM'

  async function handleSignOut() {
    if (user) {
      await logout()
      navigate('/login', { replace: true })
      return
    }
    // Accounts are display only for now: signing out returns to the public site.
    navigate('/welcome')
  }

  return (
    <div className="flex h-full flex-col bg-black">
      <div className="flex items-center justify-between px-4 py-4">
        <Logo />
        <button
          onClick={onNavigate}
          className="rounded-md p-1.5 text-white/60 hover:bg-white/10 lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="scroll-thin flex-1 overflow-y-auto px-2 pb-4" aria-label="Main">
        {NAV_GROUPS.map((group, i) => (
          <div key={group.label || i}>
            {group.label && <p className="nav-section">{group.label}</p>}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) => classNames('nav-link', isActive && 'nav-link-active')}
                >
                  {({ isActive }) => (
                    <>
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                      {isActive && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-400 shadow-[0_0_8px_2px_rgba(60,155,255,0.6)]" />}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="m-2 rounded-xl border border-white/10 bg-white/5 p-2">
        <AiStatus onNavigate={onNavigate} />
        <div className="mt-2 flex items-center gap-2 px-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{displayName}</p>
            <p className="truncate text-xs text-white/50">{user?.email || 'Local & private'}</p>
          </div>
          <ThemeToggle className="text-white/50" />
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

// Masthead tint per area of the app.
const TINTS = {
  '/': '#3C9BFF',
  '/jobs': '#5AAAFF',
  '/compatibility': '#5AAAFF',
  '/skill-gap': '#F5A524',
  '/tailor': '#F5A524',
  '/profile': '#7DD3FC',
  '/resume': '#7DD3FC',
  '/interview-prep': '#B57BFF',
  '/mock-interview': '#B57BFF',
  '/analytics': '#34D399',
  '/settings': '#8F9BB0',
}

// The candidate's own skills feed the masthead constellation.
function useCandidateSkills() {
  const [skills, setSkills] = useState(null)
  useEffect(() => {
    let alive = true
    api
      .getDashboard()
      .then((d) => alive && setSkills(d?.candidate?.skills || []))
      .catch(() => alive && setSkills([]))
    return () => {
      alive = false
    }
  }, [])
  return skills
}

export default function Layout() {
  const [open, setOpen] = useState(false)
  const skills = useCandidateSkills()
  const location = useLocation()
  // Match nested routes too, e.g. /mock-interview/12 and /tailor/3.
  const base = '/' + (location.pathname.split('/')[1] || '')
  const meta = TITLES[location.pathname] || TITLES[base] || {
    title: 'RecruiMate',
    subtitle: 'Your AI career and interview coach',
  }

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-black lg:flex">
      <a
        href="#main"
        className="sr-only z-[70] rounded-lg bg-white px-3 py-2 text-sm font-semibold text-black focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 lg:block">
        <Sidebar />
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 animate-fade-up shadow-2xl">
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      {/* Content floats on a rounded sheet inset from the black frame. */}
      <div className="flex min-w-0 flex-1 flex-col lg:py-2 lg:pl-60 lg:pr-2">
        <div className="relative isolate flex min-h-screen flex-1 flex-col overflow-hidden bg-panel lg:min-h-[calc(100vh-16px)] lg:rounded-2xl lg:border lg:border-white/10">
          {/* Masthead scene: each area of the app has its own live ThreeUI backdrop, fading into the page. */}
          <div
            key={`scene-${base}`}
            aria-hidden
            className="scene-backdrop pointer-events-none absolute inset-x-0 top-0 -z-10 h-[360px] animate-fade-up"
            style={{
              // Fade out downward and toward the title on the left, so names never sit under it.
              maskImage: 'linear-gradient(to bottom, black 35%, transparent), linear-gradient(to right, transparent 30%, black 75%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 35%, transparent), linear-gradient(to right, transparent 30%, black 75%)',
              maskComposite: 'intersect',
              WebkitMaskComposite: 'source-in',
            }}
          >
            {skills && <SkillDrift skills={skills} tint={TINTS[base] || '#3C9BFF'} className="h-full w-full" />}
          </div>
          {/* Phone: compact dark bar with the menu. */}
          <header className="sticky top-0 z-30 flex items-center gap-3 bg-black px-4 py-3 lg:hidden">
            <button className="rounded-md p-2 text-white/70 hover:bg-white/10" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <Logo />
            <ThemeToggle className="ml-auto" />
          </header>

          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-8 sm:px-6 lg:px-10">
            {/* Page title: large, with the one page level action on the right. */}
            <div key={`title-${base}`} className="flex animate-rise flex-wrap items-end justify-between gap-4 pb-10 pt-16 lg:pt-24">
              <div className="min-w-0">
                <h1 className="heading-3 bg-gradient-to-r from-white to-ink-500 bg-clip-text text-transparent sm:heading-2">
                  {meta.title}
                </h1>
              </div>
              <NavLink to="/profile" className="btn-primary hidden sm:inline-flex">
                <FileText className="h-4 w-4" /> Upload resume
              </NavLink>
            </div>
            <Suspense fallback={<LoadingBlock label="Loading page" />}>
              <div key={location.pathname} className="animate-fade-up" style={{ animationDelay: '60ms' }}>
                <Outlet />
              </div>
            </Suspense>
          </main>
          <footer className="mx-auto w-full max-w-6xl px-4 pb-6 text-center text-xs leading-relaxed text-ink-400 sm:px-6 lg:px-10">
            Preparation support, not hiring decisions. With an external AI provider on, relevant text is sent to it.
          </footer>
        </div>
      </div>
    </div>
  )
}

// Live AI status: how many agents run on an LLM and which providers carry them.
function AiStatus({ onNavigate }) {
  const [routes, setRoutes] = useState(null)
  useEffect(() => {
    let alive = true
    api.getProviders().then((d) => { if (alive) setRoutes(d.effective_routes || {}) }).catch(() => alive && setRoutes({}))
    return () => { alive = false }
  }, [])
  const entries = Object.entries(routes || {})
  const live = entries.filter(([, r]) => r.provider !== 'heuristic')
  const providers = [...new Set(live.map(([, r]) => r.provider))]
  const ai = live.length > 0
  const title = entries.map(([agent, r]) => `${agent.replace(/_/g, ' ')}: ${r.provider}${r.model ? ` (${r.model})` : ''}`).join('\n')
  return (
    <NavLink
      to="/settings"
      onClick={onNavigate}
      title={title || 'Connect a model in Settings'}
      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-white/70 transition-colors hover:bg-white/10"
    >
      <span className={classNames('h-2 w-2 shrink-0 rounded-full', routes === null ? 'bg-ink-300' : ai ? 'bg-emerald-500' : 'bg-amber-500')} />
      <span className="min-w-0">
        <span className="block truncate text-white/80">
          {routes === null ? 'Checking AI' : ai ? `AI on · ${live.length}/${entries.length} agents` : 'Offline mode (no API key)'}
        </span>
        <span className="block truncate text-white/40">{providers.join(' · ') || 'Connect a provider'}</span>
      </span>
    </NavLink>
  )
}
