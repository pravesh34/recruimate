import { useEffect, useRef, useState } from 'react'
import { Bot, CornerDownLeft, Loader2, Mic, MicOff, Send, Sparkles, User, Volume2, VolumeX } from 'lucide-react'
import api from '../services/api'
import {
  createRecognizer,
  requestMicPermission,
  speak,
  speechRecognitionSupported,
  stopSpeaking,
} from '../services/voice'
import { classNames, fmtDateTime, scoreTone } from '../services/utils'
import { SCORE_DIMENSIONS } from '../services/utils'
import { ProgressBar } from './ui'
import Markdown from './Markdown'

export default function InterviewChat({ session, onAnswer, busy, evaluation }) {
  const [answer, setAnswer] = useState('')
  const scrollRef = useRef(null)
  const messages = session?.messages || []
  const active = session?.status === 'active'

  // ---- voice: interviewer speaks (macOS `say`), candidate answers by mic
  const [voiceOn, setVoiceOn] = useState(() => localStorage.getItem('rm.voice.on') === 'true')
  const [voices, setVoices] = useState([])
  const [voice, setVoice] = useState(() => localStorage.getItem('rm.voice.name') || '')
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState('')
  const recognizerRef = useRef(null)
  const spokenRef = useRef('')
  const baseAnswerRef = useRef('')

  useEffect(() => {
    api.voiceList().then((res) => {
      setVoices(res.voices || [])
      setVoice((v) => v || res.default || '')
    }).catch(() => {})
    return () => { stopSpeaking(); recognizerRef.current?.abort?.() }
  }, [])

  // Speak each new interviewer message once.
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')
  useEffect(() => {
    if (!voiceOn || !lastAssistant) return
    const key = lastAssistant.id || lastAssistant.content
    if (spokenRef.current === key) return
    spokenRef.current = key
    speak(lastAssistant.content, voice)
  }, [voiceOn, lastAssistant?.id, lastAssistant?.content, voice])

  function toggleVoice() {
    const next = !voiceOn
    setVoiceOn(next)
    localStorage.setItem('rm.voice.on', String(next))
    if (!next) stopSpeaking()
    else if (lastAssistant) { spokenRef.current = lastAssistant.id || lastAssistant.content; speak(lastAssistant.content, voice) }
  }

  async function toggleMic() {
    setMicError('')
    if (listening) { recognizerRef.current?.stop(); return }
    try {
      await requestMicPermission()
    } catch {
      setMicError('Microphone permission was denied. Allow it in the browser address bar and try again.')
      return
    }
    stopSpeaking()
    baseAnswerRef.current = answer ? `${answer.trim()} ` : ''
    const rec = createRecognizer({
      onText: (text) => setAnswer(baseAnswerRef.current + text),
      onEnd: () => setListening(false),
      onError: (err) => { if (err !== 'no-speech' && err !== 'aborted') setMicError(`Mic error: ${err}`) },
    })
    if (!rec) { setMicError('Speech recognition is not supported in this browser. Use Chrome, Edge or Safari.'); return }
    recognizerRef.current = rec
    rec.start()
    setListening(true)
  }

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages.length, busy])

  useEffect(() => {
    setAnswer('')
  }, [session?.current_question?.id, session?.current_question?.question, session?.status])

  function submit() {
    if (listening) recognizerRef.current?.stop()
    if (!answer.trim() || busy || !active) return
    onAnswer(answer.trim())
    setAnswer('')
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
            <button
              type="button"
              onClick={toggleVoice}
              className={classNames('chip gap-1', voiceOn && 'bg-brand-100 text-brand-700')}
              title={voiceOn ? 'Interviewer voice on' : 'Interviewer voice off'}
            >
              {voiceOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              Voice
            </button>
            {voiceOn && voices.length > 0 && (
              <select
                className="rounded-md border border-ink-200 bg-surface px-1.5 py-0.5 text-xs"
                value={voice}
                onChange={(e) => { setVoice(e.target.value); localStorage.setItem('rm.voice.name', e.target.value) }}
                aria-label="Interviewer voice"
              >
                {voices.map((v) => <option key={v.name} value={v.name}>{v.name} · {v.locale}</option>)}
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
        {busy && (
          <div className="flex items-center gap-2 text-xs text-ink-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Evaluating your answer…
          </div>
        )}
      </div>

      {evaluation && (() => {
        // Stored evaluations nest scores under `scores`; fresh ones may be flat.
        const scores = evaluation.scores || evaluation
        const overall = Number(scores.overall ?? evaluation.overall) || 0
        return (
        <div className="animate-fade-up border-t border-ink-100 bg-ink-50/60 px-5 py-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-ink-700">Answer feedback</p>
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
          <textarea
            className="input min-h-[96px] resize-y"
            placeholder={listening ? 'Listening… speak your answer' : 'Type or speak your answer as you would in an interview…'}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit()
            }}
            disabled={busy}
          />
          {micError && <p className="mt-1 text-xs text-red-600">{micError}</p>}
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-xs text-ink-400">
              <CornerDownLeft className="h-3 w-3" /> Ctrl/⌘ + Enter to send
            </span>
            <div className="flex items-center gap-2">
            {speechRecognitionSupported() && (
              <button
                type="button"
                className={classNames('btn-secondary', listening && 'border-red-300 bg-red-50 text-red-700')}
                onClick={toggleMic}
                disabled={busy}
                aria-pressed={listening}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {listening ? 'Stop' : 'Answer by voice'}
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
