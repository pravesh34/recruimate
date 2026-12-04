import { useEffect, useRef, useState } from 'react'
import { Bot, Keyboard, Loader2, Mic, MicOff, Send, SkipForward, Sparkles, User, Volume2, VolumeX } from 'lucide-react'
import api from '../services/api'
import {
  createRecognizer,
  requestMicPermission,
  speak,
  speechRecognitionSupported,
  stopSpeaking,
  warmUpVoice,
} from '../services/voice'
import { classNames, fmtDateTime, scoreTone } from '../services/utils'
import { SCORE_DIMENSIONS } from '../services/utils'
import { ProgressBar } from './ui'
import Markdown from './Markdown'

const DEFAULT_VOICE = 'alba'
const VOICE_SUPPORTED = typeof window !== 'undefined' && speechRecognitionSupported()
const MIC_BLOCKED = 'Microphone access is blocked. Allow it from the address bar, or switch to typing.'

// The mock interview is voice-first, like a real call: the interviewer speaks each turn
// (Pocket TTS), then the mic opens by itself and your words appear in the answer box as you
// talk. Press Enter to send. Typing is one click away, and is used automatically where the
// browser has no speech recognition.
export default function InterviewChat({ session, onAnswer, busy, evaluation }) {
  const [answer, setAnswer] = useState('')
  const answerRef = useRef('')
  const scrollRef = useRef(null)
  const messages = session?.messages || []
  const active = session?.status === 'active'

  const [voiceOn, setVoiceOn] = useState(() => localStorage.getItem('rm.voice.on') !== 'false')
  const [mode, setMode] = useState(() =>
    VOICE_SUPPORTED && localStorage.getItem('rm.answer.mode') !== 'type' ? 'voice' : 'type',
  )
  const [voices, setVoices] = useState([])
  // Voice engine from the backend (TTS_ENGINE): "pocket", "browser" (the computer's own voice) or "off".
  const [engine, setEngine] = useState(null)
  const engineReadyRef = useRef(Promise.resolve('browser'))
  const [voice, setVoice] = useState(() => localStorage.getItem('rm.voice.name') || DEFAULT_VOICE)
  const [speaking, setSpeaking] = useState(false)
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState('')
  const [pausedForTyping, setPausedForTyping] = useState(false)

  const recognizerRef = useRef(null)
  const wantListenRef = useRef(false)
  const baseRef = useRef('')
  const permissionRef = useRef(false)
  const spokenRef = useRef('')
  const restartsRef = useRef([])
  // Live values for async callbacks.
  const live = useRef({})
  live.current = { active, busy, mode, voiceOn, voice }

  function updateAnswer(value) {
    answerRef.current = value
    setAnswer(value)
  }

  useEffect(() => {
    engineReadyRef.current = api.voiceList().then((res) => {
      const active = res.engine || (res.available ? 'pocket' : 'browser')
      setEngine(active)
      setVoices(res.voices || [])
      setVoice((v) => (res.voices?.some((x) => x.name === v) ? v : res.default || DEFAULT_VOICE))
      if (active === 'pocket') warmUpVoice(localStorage.getItem('rm.voice.name') || DEFAULT_VOICE)
      return active
    }).catch(() => {
      setEngine('browser')
      return 'browser'
    })
    return () => {
      stopSpeaking()
      stopListening()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- listening: the browser's speech recognition, typed live into the answer box
  function stopListening() {
    wantListenRef.current = false
    const rec = recognizerRef.current
    recognizerRef.current = null
    rec?.abort?.()
    setListening(false)
  }

  async function startListening() {
    if (!VOICE_SUPPORTED || wantListenRef.current) return
    setMicError('')
    setPausedForTyping(false)
    if (!permissionRef.current) {
      try {
        await requestMicPermission()
        permissionRef.current = true
      } catch {
        setMicError(MIC_BLOCKED)
        return
      }
    }
    stopSpeaking()
    setSpeaking(false)
    wantListenRef.current = true
    restartsRef.current = []
    const begin = () => {
      const current = answerRef.current.trim()
      baseRef.current = current ? `${current} ` : ''
      const rec = createRecognizer({
        onText: (text) => updateAnswer(baseRef.current + text),
        onEnd: () => {
          if (recognizerRef.current !== rec) return
          // Chrome ends recognition after a pause; keep the mic open until the answer is sent,
          // unless it keeps failing straight away.
          const now = Date.now()
          restartsRef.current = [...restartsRef.current.filter((t) => now - t < 4000), now]
          if (wantListenRef.current && restartsRef.current.length < 5) {
            try {
              begin()
              return
            } catch {
              // fall through
            }
          }
          wantListenRef.current = false
          recognizerRef.current = null
          setListening(false)
        },
        onError: (err) => {
          if (err === 'not-allowed' || err === 'service-not-allowed') {
            wantListenRef.current = false
            setMicError(MIC_BLOCKED)
          } else if (err !== 'no-speech' && err !== 'aborted') {
            setMicError(`Mic error: ${err}`)
          }
        },
      })
      if (!rec) {
        wantListenRef.current = false
        return
      }
      recognizerRef.current = rec
      rec.start()
      setListening(true)
    }
    begin()
  }

  // ---- speaking: each new interviewer turn is spoken once, then the mic opens
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')
  const lastTurn = messages
    .slice(messages.findLastIndex((m) => m.role === 'candidate') + 1)
    .filter((m) => m.role === 'assistant')
    .map((m) => m.content)
    .join('\n\n')
  const turnKey = lastAssistant ? String(lastAssistant.id || lastAssistant.content) : ''

  useEffect(() => {
    if (!turnKey || spokenRef.current === turnKey) return undefined
    spokenRef.current = turnKey
    let cancelled = false
    ;(async () => {
      stopListening()
      const activeEngine = await engineReadyRef.current
      if (cancelled) return
      if (live.current.voiceOn && activeEngine !== 'off') {
        setSpeaking(true)
        await speak(lastTurn, live.current.voice, activeEngine)
        if (cancelled) return
        setSpeaking(false)
      }
      const { active: isActive, busy: isBusy, mode: answerMode } = live.current
      if (!cancelled && isActive && !isBusy && answerMode === 'voice') startListening()
    })()
    return () => {
      cancelled = true
      spokenRef.current = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnKey])

  function toggleVoice() {
    const next = !voiceOn
    setVoiceOn(next)
    localStorage.setItem('rm.voice.on', String(next))
    if (!next) {
      stopSpeaking()
      setSpeaking(false)
      if (mode === 'voice' && active && !busy) startListening()
    }
  }

  function skipSpeaking() {
    stopSpeaking()
    setSpeaking(false)
    if (mode === 'voice' && active && !busy) startListening()
  }

  function chooseMode(next) {
    setMode(next)
    localStorage.setItem('rm.answer.mode', next)
    if (next === 'type') stopListening()
    else if (active && !busy && !speaking) startListening()
  }

  function chooseVoice(name) {
    setVoice(name)
    localStorage.setItem('rm.voice.name', name)
    if (engine === 'pocket') warmUpVoice(name)
  }

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages.length, busy])

  useEffect(() => {
    updateAnswer('')
  }, [session?.current_question?.id, session?.current_question?.question, session?.status])

  function submit() {
    const text = answerRef.current.trim()
    if (!text || live.current.busy || !live.current.active) return
    stopListening()
    stopSpeaking()
    setSpeaking(false)
    setPausedForTyping(false)
    onAnswer(text)
    updateAnswer('')
  }
  const submitRef = useRef(submit)
  submitRef.current = submit

  // Enter sends from anywhere on the page while answering by voice (no need to click the box).
  useEffect(() => {
    if (!active || mode !== 'voice') return undefined
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
      const tag = e.target?.tagName
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || tag === 'BUTTON' || e.target?.isContentEditable) return
      e.preventDefault()
      submitRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, mode])

  function onType(value) {
    // Typing while the mic is open would be overwritten by the live transcript, so pause it.
    if (listening) {
      stopListening()
      setPausedForTyping(true)
    }
    updateAnswer(value)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-ink-100 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-ink-400">Mock interview</p>
            <h3 className="text-sm font-semibold text-ink-900">{session?.role || 'Target role'}</h3>
          </div>
          <div className="flex items-center gap-2 text-xs text-ink-500">
            {engine !== 'off' && (
              <button
                type="button"
                onClick={toggleVoice}
                className={classNames('chip gap-1', voiceOn && 'bg-brand-100 text-brand-700')}
                title={voiceOn ? 'Interviewer speaks out loud (click to mute)' : 'Interviewer is muted (click to unmute)'}
                aria-pressed={voiceOn}
              >
                {voiceOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                Voice
              </button>
            )}
            {voiceOn && engine === 'pocket' && voices.length > 0 && (
              <select
                className="rounded-md border border-ink-200 bg-surface px-1.5 py-0.5 text-xs"
                value={voice}
                onChange={(e) => chooseVoice(e.target.value)}
                aria-label="Interviewer voice"
              >
                {voices.map((v) => <option key={v.name} value={v.name}>{v.label || v.name}</option>)}
              </select>
            )}
            <Sparkles className="h-3.5 w-3.5 text-brand-500" />
            {session?.provider || 'heuristic'}
            <span className="chip">{session?.progress?.answered || 0}/{session?.progress?.total || 0} answered</span>
          </div>
        </div>
        <ProgressBar value={session?.progress?.percent || 0} className="mt-3" />
      </div>

      <div ref={scrollRef} className="scroll-thin flex-1 space-y-4 overflow-y-auto px-5 py-5" style={{ maxHeight: 520 }}>
        {messages.map((message) => {
          if (message.role === 'system') return null
          const isAssistant = message.role === 'assistant'
          const isQuestion = message.meta?.kind === 'question' || message.meta?.kind === 'follow_up'
          return (
            <div key={message.id || `${message.role}-${message.content.slice(0, 20)}`} className={classNames('flex gap-2.5', !isAssistant && 'flex-row-reverse')}>
              <span
                className={classNames(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                  isAssistant ? 'bg-brand-100 text-brand-600' : 'bg-white text-black',
                )}
              >
                {isAssistant ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
              </span>
              <div className={classNames('max-w-[85%]', !isAssistant && 'text-right')}>
                <div
                  className={classNames(
                    'inline-block rounded-2xl px-4 py-2.5 text-left text-sm leading-relaxed',
                    isAssistant
                      ? isQuestion
                        ? 'rounded-tl-md border border-brand-100 bg-brand-50/70 font-medium text-ink-800'
                        : 'rounded-tl-md bg-ink-50 text-ink-600'
                      : 'rounded-tr-md bg-white text-black',
                  )}
                >
                  {isAssistant ? <Markdown text={message.content} /> : <span className="whitespace-pre-line">{message.content}</span>}
                </div>
                <p className="mt-1 text-xs text-ink-400">
                  {fmtDateTime(message.created_at)}
                  {message.meta?.kind === 'follow_up' && ' · follow-up'}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      {/* A real interviewer does not score you mid-interview: per-answer scores and tips
          appear only once the interview is complete (and in the report). */}
      {!active && evaluation && (() => {
        // Stored evaluations nest scores under `scores`; fresh ones may be flat.
        const scores = evaluation.scores || evaluation
        const overall = Number(scores.overall ?? evaluation.overall) || 0
        return (
        <div className="animate-fade-up border-t border-ink-100 bg-ink-50/60 px-5 py-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-ink-700">Feedback on your last answer</p>
            <span className={classNames('text-sm font-semibold tabular-nums', scoreTone(overall).text)}>
              {Math.round(overall)}/100
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-600">{evaluation.feedback}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SCORE_DIMENSIONS.map((dim) => (
              <div key={dim.key} className="rounded-lg bg-surface px-2.5 py-2">
                <p className="text-xs text-ink-400">{dim.label}</p>
                <p className="text-xs font-semibold text-ink-700">{Math.round(Number(scores[dim.key]) || 0)}</p>
              </div>
            ))}
          </div>
          {evaluation.suggestions?.length > 0 && (
            <ul className="mt-2 space-y-1">
              {evaluation.suggestions.slice(0, 3).map((tip, i) => (
                <li key={i} className="text-xs leading-relaxed text-ink-500">• {tip}</li>
              ))}
            </ul>
          )}
        </div>
        )
      })()}

      {active ? (
        <div className="border-t border-ink-100 p-4">
          <div className="mb-2 flex min-h-[28px] flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs" aria-live="polite">
              {busy ? (
                <span className="flex items-center gap-1.5 text-ink-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Interviewer is thinking…
                </span>
              ) : speaking ? (
                <>
                  <span className="flex items-center gap-1.5 font-medium text-brand-700">
                    <Volume2 className="h-3.5 w-3.5" /> Interviewer is speaking…
                  </span>
                  <button type="button" onClick={skipSpeaking} className="chip gap-1 hover:border-ink-300">
                    <SkipForward className="h-3 w-3" /> Skip
                  </button>
                </>
              ) : listening ? (
                <span className="flex items-center gap-2 font-medium text-red-700">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-60" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                  </span>
                  Listening, your words appear below
                </span>
              ) : mode === 'voice' ? (
                <span className="text-ink-500">
                  {pausedForTyping ? 'Mic paused while you type.' : 'Mic is paused.'}
                </span>
              ) : (
                <span className="text-ink-500">Type your answer.</span>
              )}
            </div>
            {VOICE_SUPPORTED && (
              <div role="radiogroup" aria-label="Answer with" className="inline-flex rounded-lg border border-ink-200 bg-ink-50 p-0.5">
                {[
                  { value: 'voice', label: 'Voice', icon: Mic },
                  { value: 'type', label: 'Type', icon: Keyboard },
                ].map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={mode === value}
                    onClick={() => chooseMode(value)}
                    className={classNames(
                      'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      mode === value ? 'bg-surface text-ink-900 shadow-card' : 'text-ink-500 hover:text-ink-800',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <textarea
            className={classNames('input min-h-[96px] resize-y', listening && 'border-red-300 ring-1 ring-red-200')}
            placeholder={
              mode === 'voice'
                ? listening
                  ? 'Start speaking…'
                  : 'Your spoken answer appears here. You can also edit it.'
                : 'Type your answer as you would say it in an interview…'
            }
            value={answer}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
            disabled={busy}
            aria-label="Your answer"
          />
          {micError && <p className="mt-1 text-xs text-red-600">{micError}</p>}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-ink-400">
              <kbd className="rounded border border-ink-200 bg-ink-50 px-1 font-sans">Enter</kbd> to send ·{' '}
              <kbd className="rounded border border-ink-200 bg-ink-50 px-1 font-sans">Shift + Enter</kbd> for a new line
            </span>
            <div className="flex items-center gap-2">
              {mode === 'voice' && (
                <button
                  type="button"
                  className={classNames('btn-secondary', listening && 'border-red-300 text-red-700')}
                  onClick={() => (listening ? stopListening() : startListening())}
                  disabled={busy}
                  aria-pressed={listening}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {listening ? 'Pause mic' : 'Resume mic'}
                </button>
              )}
              <button className="btn-primary" onClick={submit} disabled={busy || !answer.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send answer
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="border-t border-ink-100 px-5 py-4 text-center text-xs text-ink-500">
          This interview is complete. Open the report for detailed feedback.
        </div>
      )}
    </div>
  )
}
