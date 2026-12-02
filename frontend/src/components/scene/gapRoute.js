// Gap Route: the skill gap roadmap as a road through space. You start at one end, the role
// waits at the other, and every gap is a gate on the way, in roadmap order. A gate's size is
// its estimated hours; finished gates turn blue and the light that marks you moves forward.
import * as THREE from 'three'
import {
  COLORS,
  createLabel,
  createPointCloud,
  createPointMaterial,
  createRenderer,
  disposeScene,
  easeOut,
  markDirty,
  prefersReducedMotion,
} from './shared'

const PATH_SAMPLES = 480
const RING_POINTS = 44
const FLOW = 70
const PENDING_SOFT = new THREE.Color('#A8772E')

export function createGapRoute(canvas, data = {}) {
  const reduced = prefersReducedMotion()
  const renderer = createRenderer(canvas)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100)
  const world = new THREE.Group()
  scene.add(world)
  const material = createPointMaterial()

  const steps = (data.steps || []).slice(0, 10)
  const n = steps.length
  const state = { done: steps.map((s) => Boolean(s.done)) }

  // ---- The road ---------------------------------------------------------
  const start = new THREE.Vector3(-7.5, -2.2, 2.5)
  const end = new THREE.Vector3(7.5, 2.2, -6.5)
  const controls = [start]
  for (let k = 1; k <= n; k++) {
    const t = k / (n + 1)
    const p = start.clone().lerp(end, t)
    p.z += (k % 2 ? 1 : -1) * 1.7 * (1 - t * 0.35)
    p.y += Math.sin(t * Math.PI * 2) * 0.5
    controls.push(p)
  }
  controls.push(end)
  const curve = new THREE.CatmullRomCurve3(controls, false, 'centripetal')
  const gateU = steps.map((_, k) => (k + 1) / (n + 1))

  const road = createPointCloud(PATH_SAMPLES, material)
  const roadU = []
  for (let i = 0; i < PATH_SAMPLES; i++) {
    const u = i / (PATH_SAMPLES - 1)
    roadU.push(u)
    const p = curve.getPoint(u)
    road.position.array.set([p.x, p.y, p.z], i * 3)
  }
  markDirty(road, 'position')
  world.add(road.points)

  // ---- Gates ------------------------------------------------------------
  const gates = steps.map((step, k) => {
    const u = gateU[k]
    const center = curve.getPoint(u)
    const tangent = curve.getTangent(u).normalize()
    // A gate stands across the road but is turned toward the viewer, so it reads as an opening.
    const across = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize()
    const normal = across.add(new THREE.Vector3(1.3, 0, 0)).normalize()
    const binormal = new THREE.Vector3(0, 1, 0)
    const hours = Math.max(1, Number(step.hours) || 4)
    const radius = 0.38 + (Math.min(hours, 20) / 20) * 0.5
    const below = k % 2 === 1
    const label = (color) => {
      const sprite = createLabel(`${k + 1}  ${step.skill}`, { color, height: 0.38, weight: 600 })
      // Alternate gates put their name below, so neighbours never collide.
      sprite.position.copy(center).add(new THREE.Vector3(0, below ? -radius - 0.62 : radius + 0.22, 0))
      world.add(sprite)
      return sprite
    }
    const hoursLabel = createLabel(`${Math.round(hours)}h`, { color: '#8F9BB0', height: 0.26, opacity: 0.8 })
    hoursLabel.position.copy(center).add(new THREE.Vector3(0, below ? radius + 0.18 : -radius - 0.42, 0))
    world.add(hoursLabel)
    return {
      center,
      normal,
      binormal,
      radius,
      high: step.priority === 'high',
      lit: state.done[k] ? 1 : 0,
      pendingLabel: label('#F5C46B'),
      doneLabel: label('#9CCBFF'),
      hoursLabel,
    }
  })
  const rings = createPointCloud(Math.max(1, n * RING_POINTS), material)
  for (let i = 0; i < rings.count; i++) rings.size.array[i] = 0.42
  markDirty(rings, 'size')
  world.add(rings.points)

  // Gate hearts: a hollow ring while pending, a solid light once done.
  const hearts = createPointCloud(Math.max(1, n), material)
  world.add(hearts.points)

  // ---- Endpoints, traveller and flow -------------------------------------
  const ends = createPointCloud(2, material)
  ends.position.array.set([start.x, start.y, start.z, end.x, end.y, end.z])
  ends.color.array.set([COLORS.ice.r, COLORS.ice.g, COLORS.ice.b, COLORS.blue.r, COLORS.blue.g, COLORS.blue.b])
  ends.size.array.set([3.2, 5.5])
  ends.alpha.array.set([0.5, 0.75])
  markDirty(ends, 'position', 'color', 'size', 'alpha')
  world.add(ends.points)
  const youLabel = createLabel('You', { color: '#FFFFFF', weight: 600, height: 0.36 })
  youLabel.position.copy(start).add(new THREE.Vector3(0, 0.55, 0))
  const roleLabel = createLabel(data.role || 'Target role', { color: '#FFFFFF', weight: 600, height: 0.36 })
  roleLabel.position.copy(end).add(new THREE.Vector3(0, 0.75, 0))
  world.add(youLabel, roleLabel)

  const traveller = createPointCloud(8, material)
  for (let i = 0; i < 8; i++) {
    traveller.color.array.set([COLORS.ice.r, COLORS.ice.g, COLORS.ice.b], i * 3)
    traveller.size.array[i] = i === 0 ? 2.4 : 0.9 - i * 0.08
  }
  markDirty(traveller, 'color', 'size')
  world.add(traveller.points)

  const flow = createPointCloud(FLOW, material)
  const flowSeeds = Array.from({ length: FLOW }, () => ({ u: Math.random(), speed: 0.05 + Math.random() * 0.05, off: Math.random() * 0.25 }))
  for (let i = 0; i < FLOW; i++) {
    flow.color.array.set([COLORS.blue.r, COLORS.blue.g, COLORS.blue.b], i * 3)
    flow.size.array[i] = 0.3 + Math.random() * 0.25
  }
  markDirty(flow, 'color', 'size')
  world.add(flow.points)

  const dust = createPointCloud(360, material)
  for (let i = 0; i < 360; i++) {
    dust.position.array.set([(Math.random() - 0.5) * 30, (Math.random() - 0.5) * 14, -Math.random() * 18 + 4], i * 3)
    dust.color.array.set([COLORS.dim.r, COLORS.dim.g, COLORS.dim.b], i * 3)
    dust.size.array[i] = 0.06 + Math.random() * 0.1
    dust.alpha.array[i] = 0.3 + Math.random() * 0.4
  }
  markDirty(dust, 'position', 'color', 'size', 'alpha')
  scene.add(dust.points)

  // ---- Animation --------------------------------------------------------
  const progressU = () => {
    // You stand at the last gate of an unbroken run of finished gates.
    let k = 0
    while (k < n && state.done[k]) k++
    return k === n ? 1 : k === 0 ? 0 : gateU[k - 1]
  }
  let travelU = progressU()
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  const t0 = performance.now()
  let last = t0
  const tmp = new THREE.Vector3()
  const c = new THREE.Color()

  function render(now = performance.now()) {
    const t = (now - t0) / 1000
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const intro = reduced ? 1 : easeOut(t / 2.4)
    travelU += (progressU() - travelU) * Math.min(1, dt * 2)

    // Road: drawn in during the intro, lit up to where you stand.
    for (let i = 0; i < PATH_SAMPLES; i++) {
      const u = roadU[i]
      const shown = u <= intro ? 1 : 0
      const lit = u <= travelU
      c.copy(lit ? COLORS.blue : COLORS.dim)
      road.color.array.set([c.r, c.g, c.b], i * 3)
      road.size.array[i] = lit ? 0.38 : 0.28
      road.alpha.array[i] = shown * (lit ? 0.95 : 0.6)
    }
    markDirty(road, 'color', 'size', 'alpha')

    gates.forEach((gate, k) => {
      gate.lit += ((state.done[k] ? 1 : 0) - gate.lit) * Math.min(1, dt * 3)
      const visible = gateU[k] <= intro + 0.02 ? 1 : 0
      const pending = gate.high ? COLORS.amber : PENDING_SOFT
      c.copy(pending).lerp(COLORS.blue, gate.lit)
      const spin = reduced ? 0 : t * (0.25 + 0.15 * (1 - gate.lit))
      for (let i = 0; i < RING_POINTS; i++) {
        const a = (i / RING_POINTS) * Math.PI * 2 + spin
        tmp.copy(gate.center).addScaledVector(gate.normal, Math.cos(a) * gate.radius).addScaledVector(gate.binormal, Math.sin(a) * gate.radius)
        const idx = k * RING_POINTS + i
        rings.position.array.set([tmp.x, tmp.y, tmp.z], idx * 3)
        rings.color.array.set([c.r, c.g, c.b], idx * 3)
        rings.alpha.array[idx] = visible * (0.55 + 0.45 * gate.lit)
      }
      hearts.position.array.set([gate.center.x, gate.center.y, gate.center.z], k * 3)
      hearts.color.array.set([c.r, c.g, c.b], k * 3)
      hearts.kind.array[k] = gate.lit > 0.5 ? 0 : 1
      hearts.size.array[k] = gate.lit > 0.5 ? 1.1 : 1.3
      hearts.alpha.array[k] = visible
      gate.doneLabel.material.opacity = visible * gate.lit
      gate.pendingLabel.material.opacity = visible * (1 - gate.lit)
      gate.hoursLabel.material.opacity = visible * 0.8
    })
    if (n) {
      markDirty(rings, 'position', 'color', 'alpha')
      markDirty(hearts, 'position', 'color', 'kind', 'size', 'alpha')
    }

    // The traveller (you) with a short trail behind it.
    for (let i = 0; i < 8; i++) {
      curve.getPoint(Math.max(0, travelU - i * 0.006), tmp)
      traveller.position.array.set([tmp.x, tmp.y, tmp.z], i * 3)
      traveller.alpha.array[i] = intro * (1 - i / 8)
    }
    markDirty(traveller, 'position', 'alpha')

    // Light flows along the part of the road you have already covered.
    for (let i = 0; i < FLOW; i++) {
      const s = flowSeeds[i]
      if (!reduced) s.u = (s.u + s.speed * dt) % 1
      const span = Math.max(travelU, 0.04)
      curve.getPoint(s.u * span, tmp)
      flow.position.array.set([tmp.x, tmp.y + Math.sin(t * 2 + i) * 0.04, tmp.z], i * 3)
      flow.alpha.array[i] = intro * Math.sin(Math.PI * s.u) * (travelU > 0 ? 0.8 : 0.25)
    }
    markDirty(flow, 'position', 'alpha')

    youLabel.material.opacity = intro
    roleLabel.material.opacity = intro

    pointer.x += (pointer.tx - pointer.x) * 0.05
    pointer.y += (pointer.ty - pointer.y) * 0.05
    world.rotation.y = (reduced ? 0 : Math.sin(t * 0.12) * 0.06) + pointer.x * 0.18
    world.rotation.x = pointer.y * 0.06
    material.uniforms.uTime.value = reduced ? 0 : t
    renderer.render(scene, camera)
  }

  function resize(w, h) {
    renderer.setSize(Math.max(1, w), Math.max(1, h), false)
    camera.aspect = Math.max(1, w) / Math.max(1, h)
    const far = camera.aspect < 1 ? 31 : camera.aspect < 1.6 ? 19 : 14
    camera.position.set(0, 3.4, far)
    camera.lookAt(0, -0.3, -2)
    camera.updateProjectionMatrix()
    material.uniforms.uFocus.value = far + 1
  }

  const onPointer = (event) => {
    const rect = canvas.getBoundingClientRect()
    pointer.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2
    pointer.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2
  }
  window.addEventListener('pointermove', onPointer, { passive: true })

  return {
    render,
    resize,
    set(live) {
      if (Array.isArray(live?.done)) state.done = steps.map((_, k) => Boolean(live.done[k]))
    },
    dispose() {
      window.removeEventListener('pointermove', onPointer)
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
