import { useState, useRef, useEffect, useCallback } from 'react'
import { Bot, MessageSquare, Send, X, Zap, Sparkles, ShieldCheck } from 'lucide-react'
import { classNames, fmtDateTime } from '../services/utils'
import api from '../services/api'

const SUGGESTIONS = [
  'What can RecruiMate do for me?',
  'How is my data handled?',
  'How does compatibility scoring work?',
  'Can I use it offline?',
  'How do I get started?',
  'Can you contact employers for me?',
]

export default function ChatbotWidget({ openByDefault = false }) {
  const [open, setOpen] = useState(openByDefault)
  const [introDone, setIntroDone] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [selfInfo, setSelfInfo] = useState(null)
  const [helperStatus, setHelperStatus] = useState('checking')
  const scrollRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  // Escape key closes the popup
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    api.chatbotSelf().then((info) => { setSelfInfo(info); setHelperStatus('ready') }).catch(() => setHelperStatus('offline'))
  }, [])

  const addMessage = useCallback((role, content, meta) => {
    setMessages((prev) => [
      ...prev,
      { id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2)}`, role, content, meta, created_at: new Date().toISOString() },
    ])
  }, [])

  const send = async (message = input) => {
    const text = message.trim()
    if (!text || busy) return
    setInput('')
    addMessage('user', text, { kind: 'chat' })
    setBusy(true)
    try {
      const res = await api.chatbotReply({
        message: text,
        history: messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
      })
      addMessage('assistant', res.reply?.content || "I'm not sure how to answer that.", { kind: 'chat' })
    } catch (error) {
      const detail = error?.response?.data?.detail
      addMessage('assistant', typeof detail === 'string' ? detail : "I couldn't reach the helper service. Please check that the RecruiMate backend is running, then try again.", { kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const handleKey = (e) => {
    if (e.key === 'Enter') send()
  }

  const toggleIntro = () => setIntroDone(!introDone)

  return (
    <>
      {/* Floating action button — hidden while the popup is open so it never covers the send button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-[28px] right-[28px] z-[60] flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg hover:bg-brand-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2"
          aria-label="Open RecruiMate helper"
          title="RecruiMate helper"
        >
          <MessageSquare className="h-5 w-5" />
          <span className="absolute bottom-[-6px] left-1/2 -translate-x-1/2 -z-10 h-[7px] w-[7px] rounded-full bg-red-500 animate-pulse" aria-hidden="true" />
        </button>
      )}

      {/* Popup panel */}
      {open && (
        <div className="fixed inset-0 z-[55]">
          <div className="absolute inset-0 bg-ink-900/40 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="absolute right-[16px] bottom-[16px] w-[340px] h-[520px] lg:w-[420px] lg:h-[640px] rounded-3xl border border-ink-200 bg-white shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 rounded-t-3xl bg-brand-50/60 px-4 py-3 border-b border-ink-100/50">
              <div className="flex items-center gap-2.5 flex-1">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-white">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-900 truncate">RecruiMate helper</p>
                  <p className="text-[10px] text-ink-500 truncate">Career prep assistant</p>
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Intro card */}
            {!introDone && selfInfo ? (
              <div className="p-3 border-b border-ink-50 bg-white/50">
                <div className="flex items-start gap-2 mb-2">
                  <Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-brand-500" />
                  <p className="text-xs font-semibold text-ink-700">{selfInfo.name}</p>
                </div>
                <p className="text-[11px] leading-relaxed text-ink-500 mb-2">{selfInfo.summary}</p>
                <div className="grid gap-1">
                  {(selfInfo.capabilities || []).map((cap, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[10.5px] text-ink-600">
                      <Zap className="h-3 w-3 shrink-0 text-brand-400" />
                      <span className="truncate">{cap}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center gap-2 text-[10px] text-ink-400">
                  <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-400" />
                  <span className="truncate">{selfInfo.disclaimer}</span>
                </div>
                <div className="mt-2 flex justify-end">
                  <button onClick={toggleIntro} className="text-[10px] font-semibold text-brand-600 underline underline-offset-2 hover:text-brand-700">
                    Got it
                  </button>
                </div>
              </div>
            ) : (
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 && !introDone ? (
                  <div className="flex flex-col items-center gap-2 text-center pt-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                      <Bot className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-ink-800">Hey there — ask me anything about RecruiMate.</p>
                    <p className="text-[11px] text-ink-400">I'll explain features, privacy and scoring.</p>
                  </div>
                ) : null}
                {messages.length === 0 && selfInfo && introDone && (
                  <p className="rounded-xl bg-brand-50 px-3 py-2 text-[11px] leading-relaxed text-brand-800">{selfInfo.summary} Chat history is sent to the configured AI provider when you use an external model.</p>
                )}
                {messages.map((msg) => {
                  const isAssistant = msg.role === 'assistant'
                  const isError = msg.meta?.kind === 'error'
                  return (
                    <div key={msg.id} className={classNames('flex gap-2.5', !isAssistant && 'flex-row-reverse')}>
                      <span
                        className={classNames(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                          isAssistant
                            ? isError
                              ? 'bg-red-50 text-red-600'
                              : 'bg-brand-100 text-brand-600'
                            : 'bg-ink-800 text-white',
                        )}
                      >
                        {isAssistant ? <Bot className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                      </span>
                      <div className={classNames('max-w-[88%]', !isAssistant && 'text-right')}>
                        <div
                          className={classNames(
                            'inline-block rounded-2xl px-3 py-2 text-[12px] leading-relaxed',
                            isAssistant
                              ? isError
                                ? 'rounded-tl-md bg-red-50 text-red-700 border border-red-100'
                                : 'rounded-tl-md bg-ink-50 text-ink-700'
                              : 'rounded-tr-md bg-ink-800 text-white',
                          )}
                        >
                          {msg.content}
                        </div>
                        <p className="mt-1 text-[9.5px] text-ink-400">{fmtDateTime(msg.created_at)}</p>
                      </div>
                    </div>
                  )
                })}
                {busy && (
                  <div className="flex items-center gap-2 text-[11px] text-ink-400">
                    <div className="h-3 w-3 rounded-full border-2 border-brand-200 border-t-brand-600 animate-spin" />
                    Typing…
                  </div>
                )}
                <div className="mt-2 space-y-1 px-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400 mb-1">Try asking:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTIONS.map((s, i) => (
                      <button
                        key={i}
                        onClick={() => send(s)}
                        disabled={busy}
                        className="rounded-full border border-ink-200 bg-white px-2.5 py-1 text-[11px] text-ink-600 font-medium hover:bg-brand-50 hover:text-brand-700"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Composer */}
            <div className="border-t border-ink-100 p-3 bg-white">
              <div className="relative">
                <input
                  ref={inputRef}
                  className="input pl-10 pr-10"
                  placeholder="Type a message…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKey}
                  disabled={busy}
                />
                <button
                  onClick={send}
                  disabled={busy || !input.trim()}
                  className="absolute right-2.5 top-2.5 text-xs font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
                >
                  Send
                </button>
                <button
                  className="absolute left-3 top-2.5 text-ink-400 hover:text-brand-600"
                  aria-label="Toggle intro"
                  title="Toggle info"
                  onClick={() => setIntroDone((p) => !p)}
                >
                  <Sparkles className="h-3 w-3" />
                </button>
              </div>
              <p className="mt-1 text-[9.5px] text-ink-400">{helperStatus === 'offline' ? 'Offline helper · common questions still work' : 'Enter to send · ' + (busy ? 'working…' : 'ready')}</p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
