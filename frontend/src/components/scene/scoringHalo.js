// Scoring Halo: RecruiMate's interviewer. Six arcs, one per scoring dimension, ring a soft
// core. While you answer, particles stream inward (your words arriving); while an answer is
// being evaluated the stream speeds up and the arcs sweep and charge to their scores.
import * as THREE from 'three'
import {
  COLORS,
  createLabel,
  createPointCloud,
  createPointMaterial,
  createRenderer,
  disposeScene,
  markDirty,
  prefersReducedMotion,
} from './shared'

const DIMENSIONS = ['Technical', 'Depth', 'Clarity', 'Problem solving', 'Relevance', 'Completeness']
const ARC_POINTS = 54
const STREAM = 320
const RADIUS = 2.4

export function createScoringHalo(canvas, data = {}) {
  const reduced = prefersReducedMotion()
  const renderer = createRenderer(canvas)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100)
  camera.position.set(0, 0, 11)

  const halo = new THREE.Group()
  halo.rotation.x = -0.95
  scene.add(halo)
  const material = createPointMaterial()

  const state = {
    busy: false,
    scores: null,
    energy: 0,
    fills: DIMENSIONS.map(() => 0.35),
    showLabels: data.labels !== false,
  }

  // Core.
  const core = createPointCloud(2, material)
  core.color.array.set([COLORS.blue.r, COLORS.blue.g, COLORS.blue.b, COLORS.ice.r, COLORS.ice.g, COLORS.ice.b])
  core.size.array.set([6.5, 1.8])
  core.alpha.array.set([0.55, 1])
  markDirty(core, 'color', 'size', 'alpha', 'position')
  halo.add(core.points)

  // Arcs.
  const arcs = createPointCloud(DIMENSIONS.length * ARC_POINTS, material)
  const span = (Math.PI * 2) / DIMENSIONS.length
  for (let k = 0; k < DIMENSIONS.length; k++) {
    for (let i = 0; i < ARC_POINTS; i++) {
      const a = k * span + 0.08 + (i / (ARC_POINTS - 1)) * (span - 0.16)
      arcs.position.array.set([Math.cos(a) * RADIUS, Math.sin(a) * RADIUS, 0], (k * ARC_POINTS + i) * 3)
    }
  }
  markDirty(arcs, 'position')
  halo.add(arcs.points)

  // Thin guide circle under the arcs.
  const guide = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0, 0, RADIUS + 0.35, RADIUS + 0.35).getPoints(128).map((p) => new THREE.Vector3(p.x, p.y, 0))),
    new THREE.LineBasicMaterial({ color: '#3C9BFF', transparent: true, opacity: 0.12, depthWrite: false }),
  )
  halo.add(guide)

  // Dimension labels, outside each arc.
  const labels = DIMENSIONS.map((name, k) => {
    const sprite = createLabel(name, { color: '#9FB3CC', height: 0.24, opacity: 0.85 })
    const a = k * span + span / 2
    sprite.position.set(Math.cos(a) * (RADIUS + 0.75), Math.sin(a) * (RADIUS + 0.75), 0)
    sprite.center.set(0.5, 0.5)
    sprite.visible = state.showLabels
    halo.add(sprite)
    return sprite
  })

  // Inbound stream.
  const stream = createPointCloud(STREAM, material)
  const seeds = Array.from({ length: STREAM }, () => ({
    angle: Math.random() * Math.PI * 2,
    t: Math.random(),
    speed: 0.08 + Math.random() * 0.12,
    wobble: Math.random() * Math.PI * 2,
    z: (Math.random() - 0.5) * 1.2,
  }))
  for (let i = 0; i < STREAM; i++) {
    stream.color.array.set([COLORS.ice.r, COLORS.ice.g, COLORS.ice.b], i * 3)
    stream.size.array[i] = 0.12 + Math.random() * 0.16
  }
  markDirty(stream, 'color', 'size')
  halo.add(stream.points)

  const start = performance.now()
  let last = start
  const dimColor = new THREE.Color('#1E3A5F')
  const c = new THREE.Color()

  function render(now = performance.now()) {
    const t = (now - start) / 1000
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    state.energy += ((state.busy ? 1 : 0) - state.energy) * Math.min(1, dt * 3)

    // Arc fill: real scores when given, a slow breath when idle, a sweep while evaluating.
    for (let k = 0; k < DIMENSIONS.length; k++) {
      let target
      if (state.scores) target = Math.max(0.02, Math.min(1, (Number(state.scores[k]) || 0) / 100))
      else if (state.busy) target = 0.5 + 0.5 * Math.sin(t * 4 + k * 1.1)
      else target = 0.3 + 0.12 * Math.sin(t * 0.8 + k)
      state.fills[k] += (target - state.fills[k]) * Math.min(1, dt * 2.5)
      for (let i = 0; i < ARC_POINTS; i++) {
        const idx = k * ARC_POINTS + i
        const lit = i / (ARC_POINTS - 1) <= state.fills[k]
        c.copy(lit ? COLORS.blue : dimColor)
        if (lit && i / (ARC_POINTS - 1) > state.fills[k] - 0.06) c.lerp(COLORS.ice, 0.8)
        arcs.color.array.set([c.r, c.g, c.b], idx * 3)
        arcs.size.array[idx] = lit ? 0.42 : 0.26
        arcs.alpha.array[idx] = lit ? 1 : 0.6
      }
    }
    markDirty(arcs, 'color', 'size', 'alpha')

    // Stream: particles spiral in from the edge and fade at the core.
    const speedUp = 1 + state.energy * 3
    for (let i = 0; i < STREAM; i++) {
      const s = seeds[i]
      if (!reduced) s.t += s.speed * dt * speedUp
      if (s.t > 1) {
        s.t -= 1
        s.angle = Math.random() * Math.PI * 2
      }
      const r = THREE.MathUtils.lerp(6.5, 0.25, s.t)
      const a = s.angle + s.t * 1.4 + Math.sin(t + s.wobble) * 0.05
      stream.position.array.set([Math.cos(a) * r, Math.sin(a) * r, s.z * (1 - s.t)], i * 3)
      stream.alpha.array[i] = Math.sin(Math.PI * s.t) * (0.35 + state.energy * 0.5)
    }
    markDirty(stream, 'position', 'alpha')

    core.size.array[0] = 6.5 + state.energy * 3 + Math.sin(t * 2) * 0.4
    core.alpha.array[0] = 0.5 + state.energy * 0.3
    markDirty(core, 'size', 'alpha')
    halo.rotation.z = reduced ? 0 : t * 0.05
    labels.forEach((l) => (l.material.rotation = 0))
    material.uniforms.uTime.value = reduced ? 0 : t
    renderer.render(scene, camera)
  }

  function resize(w, h) {
    renderer.setSize(Math.max(1, w), Math.max(1, h), false)
    camera.aspect = Math.max(1, w) / Math.max(1, h)
    camera.position.z = camera.aspect < 1 ? 15 : 11
    camera.updateProjectionMatrix()
    material.uniforms.uFocus.value = camera.position.z
  }

  return {
    render,
    resize,
    set(live = {}) {
      state.busy = Boolean(live.busy)
      state.scores = live.scores || null
    },
    dispose() {
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
