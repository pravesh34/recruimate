import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BrainCircuit,
  Check,
  FileSearch,
  Mic,
  Route as RouteIcon,
  ScanText,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { MatchField, ScoringHalo } from '../components/scene'
import { Reveal, TaglineReveal, ThemeToggle } from '../components/ui'

// Illustrative data for the hero. Labelled as a sample on the page; not a real candidate.
const SAMPLE = {
  role: 'Backend Engineer',
  matched: ['Python', 'SQL', 'REST APIs', 'PostgreSQL', 'Git'],
  missing: ['Docker', 'System Design', 'Redis', 'CI/CD', 'Kubernetes'],
  skills: ['Python', 'SQL', 'REST APIs', 'PostgreSQL', 'Git', 'Flask', 'Linux', 'JavaScript', 'Pandas', 'Testing', 'HTML'],
}
const coverage = (learned) =>
  Math.round(((SAMPLE.matched.length + learned.length) / (SAMPLE.matched.length + SAMPLE.missing.length)) * 100)

const BENEFITS = [
  {
    icon: ScanText,
    title: 'A match score with receipts',
    body: 'Every matched skill points to the line in your resume that proves it. Every gap is named, not hinted at.',
  },
  {
    icon: RouteIcon,
    title: 'A route through your gaps',
    body: 'Missing skills become a ranked plan, so you learn the one that moves your score the most first.',
  },
  {
    icon: Wand2,
    title: 'A resume tuned to each job',
    body: 'Rewrite bullets for a specific role using evidence you already have. Nothing gets invented.',
  },
  {
    icon: Mic,
    title: 'Interviews you can replay',
    body: 'Practice questions built from the job, then see each answer scored on six dimensions.',
  },
]

const STEPS = [
  { title: 'Drop in your resume', body: 'RecruiMate reads your skills, projects and experience into a profile you can check.' },
  { title: 'Pick a role you want', body: 'Paste a job or search for one. Your profile is mapped against what it asks for.' },
  { title: 'Close the distance', body: 'Work the gap plan, tailor your resume, and rehearse until the interview feels familiar.' },
]

const FAQ = [
  {
    id: 'faq-key',
    q: 'Do I need an AI key to use it?',
    a: 'No. A built in scoring engine works without one. Add a provider key in Settings when you want richer written feedback.',
  },
  {
    id: 'faq-data',
    q: 'Where does my resume go?',
    a: 'RecruiMate runs on your own machine and stores data locally. If you connect an AI provider, the text it needs is sent to that provider only.',
  },
  {
    id: 'faq-score',
    q: 'How is the match score worked out?',
    a: 'Required and preferred skills, relevant experience and supporting evidence are scored separately, then weighted into one number. You can open each part.',
  },
  {
    id: 'faq-fake',
    q: 'Will it add skills I do not have?',
    a: 'No. Tailoring only rephrases evidence already in your resume. Gaps stay gaps until you close them.',
  },
  {
    id: 'faq-interview',
    q: 'What does a mock interview look like?',
    a: 'You get questions written for the role, answer by typing, and receive scores for technical accuracy, depth, clarity, problem solving, relevance and completeness.',
  },
  {
    id: 'faq-delete',
    q: 'Can I delete everything?',
    a: 'Yes. Settings has a single action that removes every resume, analysis, interview and credential stored on the device.',
  },
]

function Logo() {
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5">
        <BrainCircuit className="h-3.5 w-3.5 text-white" />
      </span>
      <span className="body-4 text-white">RecruiMate</span>
    </span>
  )
}

function Nav() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <header className="fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <nav
        aria-label="Primary"
        className={`flex w-full max-w-3xl items-center justify-between rounded-full border px-2 py-2 pl-4 backdrop-blur-xl transition-colors duration-500 ${
          scrolled ? 'border-white/10 bg-black/70' : 'border-white/[0.06] bg-white/[0.03]'
        }`}
      >
        <Link to="/welcome" aria-label="RecruiMate home">
          <Logo />
        </Link>
        <div className="hidden items-center gap-1 md:flex">
          {[
            ['#how', 'How it works'],
            ['#features', 'Features'],
            ['#interview', 'Interviews'],
            ['#faq', 'FAQ'],
          ].map(([href, label]) => (
            <a key={href} href={href} className="rounded-full px-3 py-1.5 text-sm text-white/60 transition-colors hover:bg-white/5 hover:text-white">
              {label}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle className="rounded-full p-2" />
          <Link to="/login" className="rounded-full px-3 py-1.5 text-sm text-white/70 transition-colors hover:text-white">
            Log in
          </Link>
          <Link to="/signup" className="btn-primary rounded-full px-4 py-1.5 text-sm">
            Get started
          </Link>
        </div>
      </nav>
    </header>
  )
}

function Hero() {
  const [learned, setLearned] = useState([])
  const [auto, setAuto] = useState(true)
  const score = coverage(learned)
  const toggle = (skill) => {
    setAuto(false)
    setLearned((list) => (list.includes(skill) ? list.filter((s) => s !== skill) : [...list, skill]))
  }

  // Until someone clicks, the sample plays itself: gaps close one by one, then it starts over.
  useEffect(() => {
    if (!auto || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const id = window.setInterval(() => {
      setLearned((list) => (list.length >= SAMPLE.missing.length ? [] : [...list, SAMPLE.missing[list.length]]))
    }, 1700)
    return () => window.clearInterval(id)
  }, [auto])

  return (
    <section className="relative pt-32 sm:pt-40" aria-labelledby="hero-title">
      <div className="mx-auto max-w-[680px] px-6 text-center">
        <p className="caption-4 mx-auto inline-flex animate-fade-up items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-white/70">
          <Sparkles className="h-3.5 w-3.5 text-brand-400" /> Your resume and the role, mapped in space
        </p>
        <h1 id="hero-title" className="display-title heading-3 mt-6 animate-fade-up sm:heading-1 [animation-delay:80ms]">
          See the exact distance between you and the job.
        </h1>
        <p className="body-3 mx-auto mt-5 max-w-xl animate-fade-up text-ink-600 [animation-delay:160ms]">
          RecruiMate maps your skills against a role, shows what connects and what falls short, then coaches you across.
        </p>
        <div className="mt-8 flex animate-fade-up flex-wrap items-center justify-center gap-3 [animation-delay:240ms]">
          <Link to="/signup" className="btn-primary px-5 py-2.5">
            Map my resume <ArrowRight className="h-4 w-4" />
          </Link>
          <a href="#how" className="btn-secondary px-5 py-2.5">
            How it works
          </a>
        </div>
        <p className="caption-5 mt-5 animate-fade-up text-ink-500 [animation-delay:320ms]">
          Free to run locally. Works without an AI key.
        </p>
      </div>

      {/* The Match Field: an interactive sample. */}
      <div className="relative mx-auto mt-10 max-w-6xl px-2 sm:px-6">
        <div data-theme="dark" className="relative overflow-hidden rounded-3xl border border-white/[0.07] bg-panel">
          <MatchField
            data={SAMPLE}
            live={{ score, learned }}
            className="h-[420px] w-full sm:h-[560px]"
            label={`Sample match field for a ${SAMPLE.role}. ${SAMPLE.matched.length + learned.length} of ${
              SAMPLE.matched.length + SAMPLE.missing.length
            } requirements connected.`}
          />
          <div className="pointer-events-none absolute left-4 top-4 sm:left-6 sm:top-6">
            <p className="caption-4 text-white/50">Sample candidate · requirement coverage</p>
            <p className="numeral text-5xl text-white sm:text-6xl">
              {score}
              <span className="ml-1 text-sm font-normal tracking-normal text-white/40">/100</span>
            </p>
          </div>
          <div className="absolute inset-x-0 bottom-0 border-t border-white/[0.06] bg-black/60 p-4 backdrop-blur-xl sm:p-5">
            <p className="caption-4 text-white/60">{auto ? 'Closing gaps on its own. Click one to take over.' : 'Learn a gap and watch it connect.'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SAMPLE.missing.map((skill) => {
                const on = learned.includes(skill)
                return (
                  <button
                    key={skill}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(skill)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-500 ${
                      on
                        ? 'border-brand-400/50 bg-brand-400/15 text-brand-800'
                        : 'border-gold/40 bg-gold/[0.08] text-gold-soft hover:bg-gold/15'
                    }`}
                  >
                    {on ? <Check className="h-3 w-3" /> : <span className="h-2 w-2 rounded-full border border-current" />}
                    {skill}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function ProblemSolution() {
  return (
    <section className="mx-auto mt-32 max-w-6xl px-6" aria-labelledby="problem-title">
      <div className="grid gap-12 md:grid-cols-2">
        <Reveal>
          <p className="caption-3 text-gold-soft">The problem</p>
          <h2 id="problem-title" className="heading-4 mt-3 text-white">
            Job posts list what they want. Resumes list what you did. Nobody measures the space between.
          </h2>
          <p className="body-6 mt-4 text-ink-600">So you apply, hear nothing, and guess.</p>
        </Reveal>
        <Reveal delay={120}>
          <p className="caption-3 text-brand-400">The answer</p>
          <h2 className="heading-4 mt-3 text-white">RecruiMate measures it, then helps you close it.</h2>
          <ul className="mt-5 space-y-3">
            {[
              'Every requirement is either connected to evidence or flagged as a gap.',
              'Gaps are ranked by how much closing them moves your match.',
              'Interview practice is built from the same role, so prep stays focused.',
            ].map((line) => (
              <li key={line} className="body-6 flex gap-3 text-ink-700">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400 shadow-[0_0_8px_2px_rgba(60,155,255,0.6)]" />
                {line}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  )
}

function Benefits() {
  return (
    <section id="features" className="mx-auto mt-32 max-w-6xl scroll-mt-28 px-6" aria-labelledby="features-title">
      <Reveal className="max-w-[680px]">
        <p className="caption-3 text-brand-400">What you get</p>
        <h2 id="features-title" className="display-title heading-4 mt-3 sm:heading-3">
          Four tools, one picture of where you stand.
        </h2>
      </Reveal>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {BENEFITS.map((b, i) => (
          <Reveal key={b.title} delay={i * 80} className="card card-hover p-6">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
              <b.icon className="h-4 w-4 text-brand-400" />
            </span>
            <h3 className="body-1 mt-5 text-white">{b.title}</h3>
            <p className="body-6 mt-2 text-ink-600">{b.body}</p>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

function HowItWorks() {
  return (
    <section id="how" className="mx-auto mt-32 max-w-6xl scroll-mt-28 px-6" aria-labelledby="how-title">
      <Reveal className="max-w-[680px]">
        <p className="caption-3 text-brand-400">How it works</p>
        <h2 id="how-title" className="display-title heading-4 mt-3 sm:heading-3">
          Three steps from resume to ready.
        </h2>
      </Reveal>
      <ol className="relative mt-12 grid gap-10 md:grid-cols-3 md:gap-6">
        <span aria-hidden className="absolute left-0 right-0 top-5 hidden h-px bg-gradient-to-r from-brand-400/60 via-white/10 to-transparent md:block" />
        {STEPS.map((step, i) => (
          <Reveal as="li" key={step.title} delay={i * 120} className="relative">
            <span className="numeral relative flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black text-sm text-white">
              {i + 1}
            </span>
            <h3 className="body-1 mt-5 text-white">{step.title}</h3>
            <p className="body-6 mt-2 max-w-xs text-ink-600">{step.body}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}

const DEMO_SCORES = [78, 52, 84, 61, 70, 46]
const DIMENSIONS = ['Technical accuracy', 'Depth', 'Clarity', 'Problem solving', 'Relevance', 'Completeness']

function InterviewShowcase() {
  const [phase, setPhase] = useState('idle')
  function run() {
    setPhase('busy')
    window.setTimeout(() => setPhase('scored'), 1800)
  }
  return (
    <section id="interview" className="mx-auto mt-32 max-w-6xl scroll-mt-28 px-6" aria-labelledby="interview-title">
      <div data-theme="dark" className="relative overflow-hidden rounded-3xl border border-white/[0.07] bg-panel">
        <div className="grid items-center md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <Reveal className="relative z-10 p-8 sm:p-12">
            <p className="caption-3 text-violet-700">Mock interviews</p>
            <h2 id="interview-title" className="heading-4 mt-3 text-white sm:heading-3">
              An interviewer that shows its scoring.
            </h2>
            <p className="body-6 mt-4 max-w-md text-ink-600">
              Six arcs, one per dimension. They sweep while an answer is judged, then settle at its score.
            </p>
            <button type="button" onClick={run} disabled={phase === 'busy'} className="btn-secondary mt-6">
              <Mic className="h-4 w-4" />
              {phase === 'busy' ? 'Evaluating sample answer' : phase === 'scored' ? 'Evaluate again' : 'Evaluate a sample answer'}
            </button>
            {phase === 'scored' && (
              <dl className="mt-6 grid max-w-sm animate-fade-up grid-cols-2 gap-x-6 gap-y-2">
                {DIMENSIONS.map((d, i) => (
                  <div key={d} className="flex items-baseline justify-between border-b border-white/[0.06] pb-1">
                    <dt className="caption-5 text-ink-500">{d}</dt>
                    <dd className="numeral text-sm text-white">{DEMO_SCORES[i]}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="caption-5 mt-4 text-ink-500">Sample scores for illustration.</p>
          </Reveal>
          <div className="relative h-[360px] md:h-[520px]">
            <ScoringHalo
              className="h-full w-full"
              busy={phase === 'busy'}
              scores={phase === 'scored' ? DEMO_SCORES : null}
            />
          </div>
        </div>
      </div>
    </section>
  )
}

function Tagline() {
  return (
    <section className="mx-auto mt-40 max-w-4xl px-6" aria-label="Our promise">
      <TaglineReveal
        className="heading-4 text-center sm:heading-2"
        parts={[
          'Stop guessing why the answer was no.',
          { text: 'Measure the gap, close it,', accent: true },
          'and walk in knowing you fit.',
        ]}
      />
    </section>
  )
}

function Faq() {
  return (
    <section id="faq" className="mx-auto mt-40 max-w-[680px] scroll-mt-28 px-6" aria-labelledby="faq-title">
      <Reveal>
        <p className="caption-3 text-brand-400">FAQ</p>
        <h2 id="faq-title" className="display-title heading-4 mt-3 sm:heading-3">
          Questions, answered plainly.
        </h2>
      </Reveal>
      <div className="mt-8 divide-y divide-white/[0.07] border-y border-white/[0.07]">
        {FAQ.map((item) => (
          <details key={item.id} id={item.id} className="group py-4">
            <summary className="body-4 flex cursor-pointer list-none items-center justify-between gap-4 text-white [&::-webkit-details-marker]:hidden">
              {item.q}
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 text-white/60 transition-transform duration-500 group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="body-6 mt-3 text-ink-600">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

function FinalCta() {
  return (
    <section className="mx-auto mt-32 max-w-6xl px-6" aria-labelledby="cta-title">
      <Reveal className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-panel px-6 py-16 text-center sm:py-20">
        <FileSearch className="mx-auto h-6 w-6 text-brand-400" />
        <h2 id="cta-title" className="display-title heading-4 mx-auto mt-5 max-w-[680px] sm:heading-2">
          Find out how close you already are.
        </h2>
        <p className="body-6 mx-auto mt-4 max-w-md text-ink-600">
          Free, local, and deleted in one step whenever you want.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/signup" className="btn-primary px-5 py-2.5">
            Create my workspace <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/login" className="btn-secondary px-5 py-2.5">
            I already have one
          </Link>
        </div>
      </Reveal>
    </section>
  )
}

function Footer() {
  return (
    <footer className="mx-auto mt-24 flex max-w-6xl flex-col items-start justify-between gap-4 border-t border-white/[0.07] px-6 py-10 sm:flex-row sm:items-center">
      <Logo />
      <nav aria-label="Footer" className="flex flex-wrap gap-5 text-sm text-white/50">
        <a href="#faq-data" className="hover:text-white">Privacy</a>
        <a href="#faq-delete" className="hover:text-white">Your data</a>
        <span title="Terms are not published yet" className="cursor-default">Terms (soon)</span>
        <Link to="/" className="hover:text-white">Open the app</Link>
      </nav>
    </footer>
  )
}

export default function Landing() {
  useEffect(() => {
    const previous = document.title
    document.title = 'RecruiMate · See the distance between you and the job'
    return () => {
      document.title = previous
    }
  }, [])
  return (
    <div className="min-h-screen overflow-x-clip bg-black text-ink-900">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-black">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        <ProblemSolution />
        <Benefits />
        <HowItWorks />
        <InterviewShowcase />
        <Tagline />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}
