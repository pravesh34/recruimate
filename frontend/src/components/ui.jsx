import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, ArrowUpRight, Moon, Sun } from 'lucide-react'
import { classNames, scoreTone } from '../services/utils'
import { toggleTheme, useTheme } from '../services/theme'

const EASE_OUT = (t) => 1 - Math.pow(1 - t, 4)

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

// Sun / moon button that switches between the dark and the mist-blue light theme.
export function ThemeToggle({ className = '' }) {
  const theme = useTheme()
  const next = theme === 'light' ? 'dark' : 'light'
  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={`Switch to ${next} mode`}
      aria-label={`Switch to ${next} mode`}
      className={classNames('rounded-md p-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white', className)}
    >
      {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
    </button>
  )
}

// Counts from the previous value to the new one on a decelerating curve.
export function useCountUp(target, duration = 900) {
  const [value, setValue] = useState(prefersReducedMotion() ? target : 0)
  const from = useRef(0)
  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target)
      return undefined
    }
    const start = performance.now()
    const begin = from.current
    let frame
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration)
      setValue(begin + (target - begin) * EASE_OUT(t))
      if (t < 1) frame = requestAnimationFrame(tick)
      else from.current = target
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])
  return value
}

// Renders a number that counts up. Non numeric values ("—", "n/a") render unchanged;
// strings such as "42%" animate the number and keep the suffix.
export function CountUp({ value, decimals }) {
  const match = typeof value === 'string' ? value.match(/^(-?\d+(?:\.\d+)?)(.*)$/) : null
  const numeric = typeof value === 'number' ? value : match ? Number(match[1]) : null
  const rest = match ? match[2] : ''
  const places = decimals ?? (Number.isInteger(numeric) ? 0 : 1)
  const current = useCountUp(numeric ?? 0)
  if (numeric === null) return <>{value}</>
  return (
    <>
      {current.toFixed(places)}
      {rest}
    </>
  )
}

// Adds .is-visible to an element with .reveal the first time it enters the viewport.
export function useReveal() {
  const ref = useRef(null)
  useEffect(() => {
    const node = ref.current
    if (!node) return undefined
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      node.classList.add('is-visible')
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          }
        })
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return ref
}

export function Reveal({ as: Tag = 'div', className = '', delay = 0, children, ...rest }) {
  const ref = useReveal()
  return (
    <Tag ref={ref} className={classNames('reveal', className)} style={{ transitionDelay: `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  )
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h2 className="text-xl font-semibold tracking-tight text-ink-900 sm:text-2xl">{title}</h2>
        {description && <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function ScoreRing({ score = 0, size = 128, stroke = 10, label = 'match', onDark = false }) {
  const safe = Math.max(0, Math.min(100, Number(score) || 0))
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const tone = scoreTone(safe)
  const shown = useCountUp(safe, 1100)
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" style={{ stroke: onDark ? 'rgba(255,255,255,0.14)' : 'rgb(var(--c-ink-100))' }} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone.ring}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference - (shown / 100) * circumference}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={classNames('numeral', size >= 120 ? 'text-3xl' : 'text-xl', onDark ? 'text-white' : tone.text)}>
          {Math.round(shown)}
        </span>
        <span className={classNames('text-xs font-medium', onDark ? 'text-white/60' : 'text-ink-500')}>{label}</span>
      </div>
    </div>
  )
}

export function StatCard({ icon: Icon, label, value, help, tone = 'brand', suffix }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-600',
    violet: 'bg-violet-50 text-violet-600',
    amber: 'bg-amber-50 text-amber-600',
    ink: 'bg-ink-100 text-ink-600',
  }
  return (
    <div className="card card-hover p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-500">{label}</p>
          <p className="numeral mt-3 flex items-baseline gap-1 text-4xl text-ink-900">
            <CountUp value={value} />
            {suffix && <span className="text-sm font-medium tracking-normal text-ink-500">{suffix}</span>}
          </p>
          {help && <p className="mt-2 text-xs text-ink-500">{help}</p>}
        </div>
        {Icon && (
          <span className={classNames('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', tones[tone])}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
    </div>
  )
}

export function ProgressBar({ value = 0, tone = 'bg-brand-500', className = '' }) {
  return (
    <div className={classNames('h-2 w-full overflow-hidden rounded-full bg-ink-100', className)}>
      <div
        className={classNames('h-full w-full origin-left rounded-full transition-transform duration-700', tone)}
        style={{ transform: `scaleX(${Math.max(0, Math.min(100, Number(value) || 0)) / 100})` }}
      />
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action, compact = false }) {
  return (
    <div
      className={classNames(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-300 bg-ink-50/50 px-6 text-center',
        compact ? 'py-8' : 'py-12',
      )}
    >
      {Icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-ink-200 bg-surface text-ink-500">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-ink-800">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// Skeleton shaped like a page (or a block when compact) instead of a spinner.
export function LoadingBlock({ label = 'Loading', compact = false }) {
  if (compact) {
    return (
      <div role="status" aria-live="polite" className="space-y-3 py-6">
        <span className="sr-only">{label}</span>
        <div className="skeleton h-4 w-1/3" />
        <div className="skeleton h-3 w-full" />
        <div className="skeleton h-3 w-5/6" />
        <div className="skeleton h-3 w-2/3" />
      </div>
    )
  }
  return (
    <div role="status" aria-live="polite" className="animate-fade-up space-y-6">
      <span className="sr-only">{label}</span>
      <div className="card space-y-4 p-6 sm:p-8">
        <div className="skeleton h-3 w-40" />
        <div className="skeleton h-9 w-2/3 rounded-lg" />
        <div className="skeleton h-4 w-1/2" />
        <div className="flex gap-2 pt-2">
          <div className="skeleton h-9 w-36 rounded-lg" />
          <div className="skeleton h-9 w-40 rounded-lg" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card space-y-3 p-5">
            <div className="skeleton h-3 w-24" />
            <div className="skeleton h-9 w-16 rounded-lg" />
            <div className="skeleton h-3 w-32" />
          </div>
        ))}
      </div>
      <p className="caption-5 text-center text-ink-400">{label}</p>
    </div>
  )
}

export function ErrorBanner({ message, onDismiss }) {
  if (!message) return null
  return (
    <div className="mb-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1">{message}</p>
      {onDismiss && (
        <button onClick={onDismiss} className="text-xs font-semibold text-red-600 hover:underline">
          Dismiss
        </button>
      )}
    </div>
  )
}

export function SectionHeading({ title, description, action, className = '' }) {
  return (
    <div className={classNames('mb-4 flex items-start justify-between gap-3', className)}>
      <div>
        <h3 className="section-title">{title}</h3>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function Badge({ children, tone = 'ink', className = '' }) {
  const tones = {
    ink: 'border-ink-200 bg-ink-50 text-ink-600',
    blue: 'border-brand-200 bg-brand-50 text-brand-700',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    amber: 'border-amber-200 bg-amber-50 text-amber-700',
    red: 'border-red-200 bg-red-50 text-red-700',
    violet: 'border-violet-200 bg-violet-50 text-violet-700',
  }
  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function LinkArrow({ children, onClick, href }) {
  const content = (
    <>
      {children} <ArrowUpRight className="h-3.5 w-3.5" />
    </>
  )
  if (href) {
    return (
      <a href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700">
        {content}
      </a>
    )
  }
  return (
    <button onClick={onClick} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700">
      {content}
    </button>
  )
}

// In-app confirmation dialog, replacing window.confirm().
// Wrap the app in <ConfirmProvider>, then: const confirm = useConfirm(); if (!(await confirm({...}))) return
const ConfirmContext = createContext(null)

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null)
  const confirm = useCallback(
    (options) => new Promise((resolve) => setRequest({ ...options, resolve })),
    [],
  )
  const close = (answer) => {
    request?.resolve(answer)
    setRequest(null)
  }
  const confirmRef = useRef(null)
  useEffect(() => {
    if (!request) return undefined
    confirmRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && close(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 animate-fade-up bg-black/60 backdrop-blur-sm" onClick={() => close(false)} />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="relative w-full max-w-md animate-scale-in rounded-2xl border border-ink-200 bg-surface p-6 shadow-lift"
          >
            <div className="flex gap-4">
              <span
                className={classNames(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                  request.danger ? 'bg-red-50 text-red-600' : 'bg-brand-50 text-brand-600',
                )}
              >
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 id="confirm-title" className="title-2 text-ink-900">
                  {request.title}
                </h2>
                {request.message && <p className="body-6 mt-1 text-ink-500">{request.message}</p>}
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => close(false)}>
                {request.cancelLabel || 'Cancel'}
              </button>
              <button
                ref={confirmRef}
                type="button"
                className={request.danger ? 'btn bg-red-500 text-onaccent hover:bg-red-400' : 'btn-primary'}
                onClick={() => close(true)}
              >
                {request.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext)
  return confirm || ((options) => Promise.resolve(window.confirm(options?.title || 'Are you sure?')))
}

// Large statement that lights up word by word as it scrolls past a line 40% up the viewport.
// `parts` is a list of strings or { text, accent } objects; accented words light up in brand blue.
export function TaglineReveal({ parts, className = '' }) {
  const ref = useRef(null)
  const words = []
  parts.forEach((part) => {
    const text = typeof part === 'string' ? part : part.text
    const accent = typeof part === 'string' ? false : Boolean(part.accent)
    text.split(/\s+/).filter(Boolean).forEach((word) => words.push({ word, accent }))
  })
  useEffect(() => {
    const node = ref.current
    if (!node) return undefined
    const spans = node.querySelectorAll('[data-word]')
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      spans.forEach((span) => span.classList.add('is-lit'))
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add('is-lit')),
      { rootMargin: '0px 0px -40% 0px' },
    )
    spans.forEach((span) => observer.observe(span))
    return () => observer.disconnect()
  }, [words.length])
  return (
    <p ref={ref} className={classNames('heading-4 max-w-[680px] sm:heading-3', className)}>
      {words.map(({ word, accent }, i) => (
        <span key={i} data-word className={classNames('tagline-word', accent && 'tagline-accent')}>
          {word}{' '}
        </span>
      ))}
    </p>
  )
}
