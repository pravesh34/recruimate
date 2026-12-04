import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from './shared'

// Hosts one of RecruiMate's three.js scenes: sizes it to its box, runs the frame loop only
// while it is on screen and the tab is visible, and disposes everything on unmount.
// `factory(canvas, data)` must return { render(now), resize(w, h), dispose(), set?(data) }.
export default function SceneCanvas({ factory, data, live, className = '', label }) {
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const dataKey = JSON.stringify(data ?? null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    let scene
    try {
      scene = factory(canvas, data)
    } catch (error) {
      // WebGL unavailable: the page still works, it just has no scene.
      console.warn('[RecruiMate] scene disabled:', error)
      return undefined
    }
    sceneRef.current = scene
    const reduced = prefersReducedMotion()
    let frame = 0
    let visible = true

    const loop = (now) => {
      scene.render(now)
      frame = !reduced && visible && !document.hidden ? requestAnimationFrame(loop) : 0
    }
    const start = () => {
      if (!frame) frame = requestAnimationFrame(loop)
    }
    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect()
      scene.resize(rect.width, rect.height)
      scene.render(performance.now())
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas.parentElement)
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) start()
    })
    io.observe(canvas)
    const onVisibility = () => !document.hidden && visible && start()
    document.addEventListener('visibilitychange', onVisibility)
    resize()
    start()
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      scene.dispose()
      sceneRef.current = null
    }
    // Rebuild only when the data actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factory, dataKey])

  // Live values (such as "busy") that should not rebuild the scene.
  useEffect(() => {
    sceneRef.current?.set?.(live)
  })

  return (
    <div className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}
