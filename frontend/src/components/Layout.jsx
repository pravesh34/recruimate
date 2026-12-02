import { useEffect, useState } from 'react'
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
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-900">
        <BrainCircuit className="h-4 w-4 text-white" />
      </div>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-ink-900">RecruiMate</p>
        <p className="text-[11px] text-ink-500">AI career coach</p>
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
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex h-full flex-col border-r border-ink-200 bg-white">
      <div className="flex items-center justify-between px-4 py-4">
        <Logo />
        <button
          onClick={onNavigate}
          className="rounded-md p-1.5 text-ink-500 hover:bg-ink-100 lg:hidden"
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
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-ink-200 p-3">
        <AiStatus onNavigate={onNavigate} />
        <div className="mt-2 flex items-center gap-2 px-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-700">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink-900">{displayName}</p>
            <p className="truncate text-[11px] text-ink-500">{user?.email || 'Local & private'}</p>
          </div>
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-md p-1.5 text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Layout() {
  const [open, setOpen] = useState(false)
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
    <div className="min-h-screen lg:flex">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 lg:block">
        <Sidebar />
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 animate-fade-up shadow-2xl">
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-30 border-b border-ink-200 bg-white/90 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <button
              className="rounded-md p-2 text-ink-600 hover:bg-ink-100 lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[15px] font-semibold text-ink-900">
                {meta.title}
              </h1>
              <p className="hidden truncate text-xs text-ink-500 sm:block">{meta.subtitle}</p>
            </div>
            <NavLink to="/profile" className="btn-primary btn-sm hidden sm:inline-flex">
              <FileText className="h-3.5 w-3.5" /> Upload resume
            </NavLink>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-6xl px-4 pb-6 text-center text-[11px] leading-relaxed text-ink-500 sm:px-6 lg:px-8">
          RecruiMate provides preparation support, not hiring decisions. Your resume is processed by this app’s backend; when an external AI provider is enabled, relevant text may be sent to that provider.
        </footer>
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
      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-ink-600 transition-colors hover:bg-ink-100"
    >
      <span className={classNames('h-2 w-2 rounded-full', routes === null ? 'bg-ink-300' : ai ? 'bg-emerald-500' : 'bg-amber-500')} />
      <span className="truncate">
        {routes === null ? 'Checking AI…' : ai ? `AI on · ${live.length}/${entries.length} agents` : 'Offline mode (no API key)'}
      </span>
      <span className="ml-auto truncate text-ink-400">{providers.join(' · ') || 'AI provider'}</span>
    </NavLink>
  )
}
