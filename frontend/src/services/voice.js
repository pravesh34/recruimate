import api from './api'

// ---------------------------------------------------------------- speaking
// The interviewer speaks with a Pocket TTS voice rendered by the backend. Each turn is split
// into short sentence groups: the first plays as soon as it is ready while the next ones are
// rendered, so there is no long silence before the interviewer starts talking. If Pocket TTS
// is unavailable, the browser's own speechSynthesis takes over.
let currentAudio = null
let speakToken = 0

export function stopSpeaking() {
  speakToken += 1
  if (currentAudio) {
    currentAudio.pause()
    URL.revokeObjectURL(currentAudio.src)
    currentAudio = null
  }
  if (window.speechSynthesis) window.speechSynthesis.cancel()
}

function cleanForSpeech(text) {
  return String(text || '')
    .replace(/\*\*|__|`|#+\s/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

// Sentence groups of up to ~220 characters: short enough to render fast, long enough to sound natural.
export function speechChunks(text, max = 220) {
  const sentences = cleanForSpeech(text).match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || []
  const chunks = []
  let current = ''
  for (const sentence of sentences.map((x) => x.trim()).filter(Boolean)) {
    // The first chunk is kept short so the interviewer starts talking almost immediately.
    const limit = chunks.length === 0 ? 90 : max
    if (current && (current + ' ' + sentence).length > limit) {
      chunks.push(current)
      current = sentence
    } else {
      current = current ? `${current} ${sentence}` : sentence
    }
  }
  if (current) chunks.push(current)
  return chunks
}

function playBlob(blob, token) {
  return new Promise((resolve) => {
    if (token !== speakToken) return resolve()
    const audio = new Audio(URL.createObjectURL(blob))
    currentAudio = audio
    const done = () => {
      URL.revokeObjectURL(audio.src)
      if (currentAudio === audio) currentAudio = null
      resolve()
    }
    audio.onended = done
    audio.onerror = done
    audio.play().catch(done)
  })
}

function browserSpeak(text, token) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis || token !== speakToken) return resolve()
    const u = new SpeechSynthesisUtterance(text)
    u.rate = 1
    u.onend = resolve
    u.onerror = resolve
    window.speechSynthesis.speak(u)
  })
}

// Resolves when the interviewer has finished speaking (or was stopped).
export async function speak(text, voice) {
  stopSpeaking()
  const token = speakToken
  const chunks = speechChunks(text)
  if (!chunks.length) return
  const render = (chunk) => api.voiceSpeak(chunk.slice(0, 2000), voice).catch(() => null)
  let next = render(chunks[0])
  for (let i = 0; i < chunks.length; i += 1) {
    const blob = await next
    if (token !== speakToken) return
    next = i + 1 < chunks.length ? render(chunks[i + 1]) : null
    if (blob) await playBlob(blob, token)
    else await browserSpeak(chunks[i], token)
    if (token !== speakToken) return
  }
}

export function warmUpVoice(voice) {
  api.voiceWarmup(voice).catch(() => {})
}

// ---------------------------------------------------------------- listening
// Speech-to-text runs in the browser (Web Speech API). Chrome, Edge and Safari
// support it; the browser asks for microphone permission on first use.
export function speechRecognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
}

export function createRecognizer({ onText, onEnd, onError, lang = 'en-US' }) {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!Ctor) return null
  const rec = new Ctor()
  rec.lang = lang
  rec.continuous = true
  rec.interimResults = true
  let finalText = ''
  rec.onresult = (event) => {
    let interim = ''
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const chunk = event.results[i][0].transcript
      if (event.results[i].isFinal) finalText += `${chunk.trim()} `
      else interim += chunk
    }
    onText?.((finalText + interim).trim())
  }
  rec.onerror = (event) => onError?.(event.error)
  rec.onend = () => onEnd?.()
  return rec
}

export async function requestMicPermission() {
  if (!navigator.mediaDevices?.getUserMedia) return true
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  stream.getTracks().forEach((t) => t.stop())
  return true
}
