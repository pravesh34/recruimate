import { useEffect, useState } from 'react'
import { ScoringHalo } from './scene'
import { classNames } from '../services/utils'

const WINDOWS_HINT = 'On Windows, check Settings > Privacy & security > Camera.'
const PROBLEMS = {
  NotFoundError: ['No camera found', 'Connect a webcam to see yourself here.'],
  NotAllowedError: ['Camera access is blocked', `Allow it for this site in your browser, then reload. ${WINDOWS_HINT}`],
  NotReadableError: ['Camera is unavailable', `Close other apps using it, then reload. ${WINDOWS_HINT}`],
  insecure: ['Camera is unavailable', 'Open RecruiMate on localhost or over HTTPS.'],
}
const FALLBACK = ['Camera is unavailable', 'Connect a webcam, then reload.']

// Self view from the computer's own camera. The video stays in the browser: nothing is recorded or sent.
function useCamera() {
  const [stream, setStream] = useState(null)
  const [problem, setProblem] = useState(null)

  useEffect(() => {
    const media = navigator.mediaDevices
    if (!media?.getUserMedia) {
      setProblem('insecure')
      return undefined
    }
    let current = null
    let pending = false
    let gone = false
    const stop = (s) => s?.getTracks().forEach((t) => t.stop())

    async function open() {
      if (pending || current?.active) return
      pending = true
      try {
        const next = await media.getUserMedia({ video: true })
        if (gone) return stop(next)
        current = next
        // Fires when the webcam is unplugged.
        next.getVideoTracks()[0].onended = () => {
          current = null
          setStream(null)
          open()
        }
        setStream(next)
        setProblem(null)
      } catch (error) {
        if (!gone) setProblem(error.name)
      } finally {
        pending = false
      }
    }

    open()
    media.addEventListener('devicechange', open) // picks up a webcam plugged in later
    return () => {
      gone = true
      media.removeEventListener('devicechange', open)
      stop(current)
    }
  }, [])

  return { stream, problem }
}

export default function CameraBlock({ busy, scores }) {
  const { stream, problem } = useCamera()
  const [title, hint] = PROBLEMS[problem] || FALLBACK

  return (
    <div data-theme="dark" className="relative h-56 overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
      {stream && (
        <video
          ref={(video) => {
            if (video && video.srcObject !== stream) video.srcObject = stream
          }}
          autoPlay
          muted
          playsInline
          aria-label="Your camera preview"
          className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />
      )}
      {!stream && (
        <div aria-hidden className={classNames('pointer-events-none absolute inset-0', problem && 'opacity-30')}>
          <ScoringHalo className="h-full w-full" labels={false} busy={busy} scores={scores} />
        </div>
      )}
      <div role="status" className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-5 text-center">
        {problem && !stream && (
          <>
            <p className="text-sm font-semibold text-white">{title}</p>
            <p className="mt-1 text-xs leading-relaxed text-white/70">{hint}</p>
          </>
        )}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent p-3">
        <span className="caption-3 text-white">{stream ? 'You' : 'Interviewer'}</span>
        <span aria-live="polite" className="caption-5 inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1 text-white/80 backdrop-blur">
          <span className={classNames('h-1.5 w-1.5 rounded-full', busy ? 'animate-pulse bg-amber-300' : 'bg-emerald-400')} />
          {busy ? 'Evaluating your answer' : 'Listening'}
        </span>
      </div>
    </div>
  )
}
