import { useState, useRef, useEffect, useCallback } from 'react'
import { Bot, MessageSquare, Send, X, Zap, Sparkles, ShieldCheck } from 'lucide-react'
import { classNames, fmtDateTime } from '../services/utils'
import api from '../services/api'
import Markdown from './Markdown'

const SUGGESTIONS = [
  'What can RecruiMate do for me?',
  'How is my data handled?',
  'How does compatibility scoring work?',
  'Can I use it offline?',
  'How do I get started?',
  'What should I learn next for my latest match?',
  'How can I improve my resume?',
]

export default function ChatbotWidget({ openByDefault = false }) {
  const [open, setOpen] = useState(openByDefault)
  const [introDone, setIntroDone] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [selfInfo, setSelfInfo] = useState(null)
  const [helperStatus, setHelperStatus] = useState('checking')
  const [useMyData, setUseMyData] = useState(() => localStorage.getItem('rm.chat.useMyData') !== 'false')
  const [provider, setProvider] = useState('')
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
        use_my_data: useMyData,
      })
      setProvider(res.provider || '')
      addMessage('assistant', res.reply?.content || "I'm not sure how to answer that.", { kind: 'chat' })
    } catch (error) {
      const detail = error?.response?.data?.detail
      addMessage('assistant', typeof detail === 'string' ? detail : "I couldn't reach the helper service. Please check that the RecruiMate backend is running, then try again.", { kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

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
        <div className="fixed inset-0 z-[55]" role="dialog" aria-label="RecruiMate helper">
          <div className="absolute inset-0 bg-ink-900/20" onClick={() => setOpen(false)} />
          <div className="absolute bottom-4 right-4 flex h-[min(600px,calc(100dvh-2rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-lift">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-ink-200 px-4 py-3">
              <div className="flex items-center gap-2.5 flex-1">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-white">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-900 truncate">RecruiMate helper</p>
                  <p className="text-[10px] text-ink-500 truncate">
                    {provider ? (provider === 'heuristic' ? 'Offline answers — add an API key in Settings' : `AI answers via ${provider}`) : 'Career prep assistant'}
                  </p>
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
            <label className="flex items-center gap-2 border-b border-ink-100 bg-ink-50 px-4 py-1.5 text-[11px] text-ink-600">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-brand-600"
                checked={useMyData}
                onChange={(e) => { setUseMyData(e.target.checked); localStorage.setItem('rm.chat.useMyData', String(e.target.checked)) }}
              />
              Use my data (resume, latest match, roadmap, interview scores) for personal answers
            </label>

            {/* Conversation: the intro card sits at the top until the first message, so replies are always visible. */}
            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
              {!introDone && selfInfo && messages.length === 0 && (
                <div className="rounded-xl border border-ink-200 p-3">
                  <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-ink-800">
                    <Sparkles className="h-3.5 w-3.5 text-brand-600" /> {selfInfo.name}
                  </p>
                  <p className="mb-2 text-[11px] leading-relaxed text-ink-600">{selfInfo.summary}</p>
                  <ul className="grid gap-1">
                    {(selfInfo.capabilities || []).map((cap, i) => (
                      <li key={i} className="flex items-center gap-1.5 text-[11px] text-ink-600">
                        <Zap className="h-3 w-3 shrink-0 text-brand-500" />
                        <span className="truncate">{cap}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-ink-500">
                    <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-500" /> {selfInfo.disclaimer}
                  </p>
                </div>
              )}
              {messages.length === 0 && (introDone || !selfInfo) && (
                <p className="text-center text-sm font-medium text-ink-700">Ask me anything about RecruiMate.</p>
              )}
              {messages.map((msg) => {
                const isAssistant = msg.role === 'assistant'
                const isError = msg.meta?.kind === 'error'
                return (
                  <div key={msg.id} className={classNames('flex gap-2.5', !isAssistant && 'flex-row-reverse')}>
                    <span
                      className={classNames(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                        isAssistant ? (isError ? 'bg-red-50 text-red-600' : 'bg-brand-100 text-brand-700') : 'bg-ink-800 text-white',
                      )}
                    >
                      {isAssistant ? <Bot className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                    </span>
                    <div className={classNames('max-w-[85%]', !isAssistant && 'text-right')}>
                      <div
                        className={classNames(
                          'inline-block rounded-2xl px-3 py-2 text-left text-[12.5px] leading-relaxed',
                          isAssistant
                            ? isError
                              ? 'rounded-tl-md border border-red-100 bg-red-50 text-red-700'
                              : 'rounded-tl-md bg-ink-50 text-ink-800'
                            : 'rounded-tr-md bg-ink-800 text-white',
                        )}
                      >
                        {isAssistant ? <Markdown text={msg.content} /> : <span className="whitespace-pre-line">{msg.content}</span>}
                      </div>
                      <p className="mt-1 text-[10px] text-ink-400">{fmtDateTime(msg.created_at)}</p>
                    </div>
                  </div>
                )
              })}
              {busy && (
                <div className="flex items-center gap-2 text-[11px] text-ink-500">
                  <div className="h-3 w-3 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
                  Typing…
                </div>
              )}
              {messages.length === 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-ink-500">Try asking:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTIONS.map((s, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => send(s)}
                        disabled={busy}
                        className="rounded-full border border-ink-200 bg-white px-2.5 py-1 text-[11px] font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-700"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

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
                  type="button"
                  onClick={() => send()}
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
