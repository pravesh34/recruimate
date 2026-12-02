import api from './api'

// ---------------------------------------------------------------- speaking
// The interviewer speaks with a macOS voice rendered by the backend (`say`).
// If that is unavailable we fall back to the browser's speechSynthesis.
let currentAudio = null

export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause()
    URL.revokeObjectURL(currentAudio.src)
    currentAudio = null
  }
  if (window.speechSynthesis) window.speechSynthesis.cancel()
}

export async function speak(text, voice) {
  stopSpeaking()
  const clean = String(text || '').replace(/\*\*/g, '').trim()
  if (!clean) return
  try {
    const blob = await api.voiceSpeak(clean, voice)
    const audio = new Audio(URL.createObjectURL(blob))
    currentAudio = audio
    await audio.play()
    await new Promise((resolve) => { audio.onended = resolve; audio.onerror = resolve })
  } catch {
    if (!window.speechSynthesis) return
    await new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(clean)
      u.onend = resolve
      u.onerror = resolve
      window.speechSynthesis.speak(u)
    })
  }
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
