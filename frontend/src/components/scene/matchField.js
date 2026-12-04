// Match Field: RecruiMate's own scene. Your skills form one constellation, the role's
// requirements another. Every matched skill becomes a bridge of light with a pulse running
// across it; every missing requirement is an amber ring whose reach falls short. The two
// constellations sit closer together the higher the match score.
import * as THREE from 'three'
import {
  COLORS,
  createLabel,
  createPointCloud,
  createPointMaterial,
  createRenderer,
  disposeScene,
  easeOut,
  fibonacciSphere,
  markDirty,
  prefersReducedMotion,
} from './shared'

const BRIDGE_SEGMENTS = 56
const TRAIL = 7
const SHELL = 220
const CLUSTER_RADIUS = 1.75

const norm = (s) => String(s || '').trim().toLowerCase()

export function createMatchField(canvas, data) {
  const reduced = prefersReducedMotion()
  const renderer = createRenderer(canvas)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100)
  camera.position.set(0, 0.4, 12)

  const world = new THREE.Group()
  scene.add(world)

  // ---- Data -------------------------------------------------------------
  const matched = (data.matched || []).slice(0, 10)
  const missing = (data.missing || []).slice(0, 10)
  const matchedSet = new Set(matched.map(norm))
  const extraSkills = (data.skills || []).filter((s) => !matchedSet.has(norm(s))).slice(0, 22 - matched.length)
  const youSkills = [...matched, ...extraSkills]
  const roleReqs = [...matched, ...missing]
  const score = Math.max(0, Math.min(100, Number(data.score) || 0))

  // Matched skills sit on the side of each sphere that faces the other one.
  const youBase = arrange(youSkills, matched.length, +1)
  const roleBase = arrange(roleReqs, matched.length, -1)

  // ---- Nodes ------------------------------------------------------------
  const material = createPointMaterial()
  const nodeCount = youSkills.length + roleReqs.length
  const nodes = createPointCloud(nodeCount, material)
  youSkills.forEach((_, i) => {
    const isMatch = i < matched.length
    setNode(nodes, i, isMatch ? COLORS.ice : COLORS.dim, isMatch ? 1.05 : 0.6, 0, isMatch ? 1 : 0.8)
  })
  roleReqs.forEach((_, j) => {
    const i = youSkills.length + j
    const isMatch = j < matched.length
    // Gaps arrive in priority order: the first ones are larger and brighter.
    const rank = j - matched.length
    setNode(nodes, i, isMatch ? COLORS.blue : COLORS.amber, isMatch ? 1.1 : Math.max(0.9, 1.6 - rank * 0.1), isMatch ? 0 : 1, isMatch ? 1 : Math.max(0.45, 1 - rank * 0.08))
  })
  markDirty(nodes, 'color', 'size', 'kind', 'alpha')
  world.add(nodes.points)

  // Cluster cores: a soft light at the heart of each constellation.
  const cores = createPointCloud(2, material)
  setNode(cores, 0, COLORS.ice, 3.2, 0, 0.22)
  setNode(cores, 1, COLORS.blue, 3.2, 0, 0.28)
  markDirty(cores, 'color', 'size', 'kind', 'alpha')
  world.add(cores.points)

  // Each constellation has a body: a slowly turning shell of faint particles.
  const shellBase = []
  for (let i = 0; i < SHELL; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(CLUSTER_RADIUS * (0.55 + Math.random() * 0.5))
    shellBase.push(v)
  }
  const shells = createPointCloud(SHELL * 2, material)
  for (let i = 0; i < SHELL * 2; i++) {
    setNode(shells, i, i < SHELL ? COLORS.dim : COLORS.blue, 0.07 + Math.random() * 0.12, 0, 0.25 + Math.random() * 0.35)
  }
  markDirty(shells, 'color', 'size', 'kind', 'alpha')
  world.add(shells.points)

  // Orbit rings around each cluster.
  const ringGeo = new THREE.BufferGeometry().setFromPoints(
    new THREE.EllipseCurve(0, 0, CLUSTER_RADIUS + 0.45, CLUSTER_RADIUS + 0.45).getPoints(96).map((p) => new THREE.Vector3(p.x, 0, p.y)),
  )
  const ringMat = new THREE.LineBasicMaterial({ color: '#3C9BFF', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false })
  const youRing = new THREE.LineLoop(ringGeo, ringMat)
  const roleRing = new THREE.LineLoop(ringGeo, ringMat.clone())
  youRing.rotation.x = roleRing.rotation.x = 0.35
  world.add(youRing, roleRing)

  // ---- Bridges (matched) and reaches (missing) ---------------------------
  const bridges = matched.map((_, k) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BRIDGE_SEGMENTS * 3), 3))
    const colors = new Float32Array(BRIDGE_SEGMENTS * 3)
    for (let s = 0; s < BRIDGE_SEGMENTS; s++) {
      const c = COLORS.ice.clone().lerp(COLORS.blue, s / (BRIDGE_SEGMENTS - 1))
      colors.set([c.r, c.g, c.b], s * 3)
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    line.frustumCulled = false
    world.add(line)
    return { line, lift: 0.6 + Math.random() * 1.2, swing: (Math.random() - 0.5) * 1.6, phase: k / Math.max(1, matched.length) }
  })
  // Pulses with short light trails, two per bridge.
  const pulses = createPointCloud(Math.max(1, matched.length * 2 * TRAIL), material)
  for (let i = 0; i < pulses.count; i++) {
    const step = i % TRAIL
    setNode(pulses, i, COLORS.ice, 0.95 * (1 - step / TRAIL) + 0.15, 0, matched.length ? 1 : 0)
  }
  markDirty(pulses, 'color', 'size', 'kind', 'alpha')
  world.add(pulses.points)

  const reaches = missing.map(() => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * 3), 3))
    const line = new THREE.Line(
      geometry,
      new THREE.LineDashedMaterial({ color: '#F5A524', dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.4, depthWrite: false }),
    )
    line.frustumCulled = false
    world.add(line)
    return line
  })
  // 0 = still a gap, 1 = learned (the reach connects and turns blue).
  const closing = missing.map(() => 0)
  let learned = new Set()
  const gapColor = new THREE.Color()

  // ---- Labels -----------------------------------------------------------
  const labels = []
  const addLabel = (text, nodeIndex, opts) => {
    const sprite = createLabel(text, opts)
    world.add(sprite)
    labels.push({ sprite, nodeIndex, base: opts.opacity ?? 1 })
  }
  youSkills.forEach((s, i) => {
    if (i < matched.length) addLabel(s, i, { color: '#EAF4FF', height: 0.26 })
    else if (i < matched.length + 4) addLabel(s, i, { color: '#8F9BB0', height: 0.2, opacity: 0.75 })
  })
  roleReqs.forEach((s, j) => {
    const isMatch = j < matched.length
    // Matched requirements are already labelled on your side; label the gaps here.
    // Only the top six gaps get a name, so the role side stays readable.
    if (!isMatch && j - matched.length < 6) addLabel(s, youSkills.length + j, { color: '#F5C46B', height: 0.24 })
  })
  const youTitle = createLabel('You', { color: '#FFFFFF', weight: 600, height: 0.36 })
  const roleTitle = createLabel(data.role || 'Target role', { color: '#FFFFFF', weight: 600, height: 0.36 })
  world.add(youTitle, roleTitle)

  // ---- Ambient dust -----------------------------------------------------
  const dustCount = 420
  const dust = createPointCloud(dustCount, material)
  for (let i = 0; i < dustCount; i++) {
    dust.position.array.set([(Math.random() - 0.5) * 22, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12 - 2], i * 3)
    setNode(dust, i, COLORS.dim, 0.06 + Math.random() * 0.1, 0, 0.35 + Math.random() * 0.4)
  }
  markDirty(dust, 'position', 'color', 'size', 'kind', 'alpha')
  scene.add(dust.points)

  // ---- Layout and animation --------------------------------------------
  const gapFor = (value) => THREE.MathUtils.lerp(4.4, 2.0, Math.max(0, Math.min(100, value)) / 100)
  let goalGap = gapFor(score)
  let currentGap = goalGap
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  const tmp = new THREE.Vector3()
  const youCenter = new THREE.Vector3()
  const roleCenter = new THREE.Vector3()
  const start = performance.now()
  let width = 1
  let height = 1

  function nodeWorld(base, center, angle, out) {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    return out.set(base.x * c + base.z * s, base.y, -base.x * s + base.z * c).add(center)
  }

  function update(now) {
    const t = (now - start) / 1000
    const intro = reduced ? 1 : easeOut(t / 2.6)
    currentGap += (goalGap - currentGap) * 0.05
    const gap = THREE.MathUtils.lerp(9, currentGap, intro)
    youCenter.set(-gap, 0, 0)
    roleCenter.set(gap, 0, 0)
    const spin = reduced ? 0 : t * 0.12

    youSkills.forEach((_, i) => {
      nodeWorld(youBase[i], youCenter, spin, tmp)
      nodes.position.array.set([tmp.x, tmp.y, tmp.z], i * 3)
    })
    roleReqs.forEach((_, j) => {
      nodeWorld(roleBase[j], roleCenter, -spin, tmp)
      nodes.position.array.set([tmp.x, tmp.y, tmp.z], (youSkills.length + j) * 3)
    })
    markDirty(nodes, 'position')
    for (let i = 0; i < SHELL; i++) {
      nodeWorld(shellBase[i], youCenter, spin * 0.6, tmp)
      shells.position.array.set([tmp.x, tmp.y, tmp.z], i * 3)
      nodeWorld(shellBase[i], roleCenter, -spin * 0.6 + 1.3, tmp)
      shells.position.array.set([tmp.x, tmp.y, tmp.z], (SHELL + i) * 3)
    }
    markDirty(shells, 'position')
    cores.position.array.set([youCenter.x, youCenter.y, youCenter.z, roleCenter.x, roleCenter.y, roleCenter.z])
    markDirty(cores, 'position')
    youRing.position.copy(youCenter)
    roleRing.position.copy(roleCenter)
    youRing.rotation.y = spin
    roleRing.rotation.y = -spin

    // Bridges draw themselves in once the clusters are close, then carry pulses.
    const draw = reduced ? 1 : easeOut((t - 1.4) / 1.6)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const mid = new THREE.Vector3()
    bridges.forEach((bridge, k) => {
      a.fromArray(nodes.position.array, k * 3)
      b.fromArray(nodes.position.array, (youSkills.length + k) * 3)
      mid.addVectors(a, b).multiplyScalar(0.5)
      mid.y += bridge.lift
      mid.z += bridge.swing
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b)
      const arr = bridge.line.geometry.attributes.position.array
      for (let s = 0; s < BRIDGE_SEGMENTS; s++) {
        curve.getPoint(s / (BRIDGE_SEGMENTS - 1), tmp)
        arr[s * 3] = tmp.x
        arr[s * 3 + 1] = tmp.y
        arr[s * 3 + 2] = tmp.z
      }
      bridge.line.geometry.attributes.position.needsUpdate = true
      bridge.line.geometry.setDrawRange(0, Math.floor(BRIDGE_SEGMENTS * draw))
      // Two pulses per bridge travel from you to the role, each with a fading trail.
      for (let p = 0; p < 2; p++) {
        const head = reduced ? 0.5 : (t * 0.32 + bridge.phase + p * 0.5) % 1
        for (let tr = 0; tr < TRAIL; tr++) {
          const u = Math.max(0, head - tr * 0.018)
          curve.getPoint(u, tmp)
          const idx = (k * 2 + p) * TRAIL + tr
          pulses.position.array.set([tmp.x, tmp.y, tmp.z], idx * 3)
          pulses.alpha.array[idx] = draw * Math.sin(Math.PI * head) * (1 - tr / TRAIL)
        }
      }
    })
    if (bridges.length) markDirty(pulses, 'position', 'alpha')

    // Missing requirements reach toward you, but stop short.
    reaches.forEach((line, j) => {
      const node = youSkills.length + matched.length + j
      const idx = node * 3
      closing[j] += ((learned.has(norm(missing[j])) ? 1 : 0) - closing[j]) * 0.06
      const c = closing[j]
      a.fromArray(nodes.position.array, idx)
      const reach = THREE.MathUtils.lerp(0.28 + 0.06 * Math.sin(t * 1.6 + j), 0.9, c)
      b.copy(a).lerp(youCenter, reach * draw)
      gapColor.copy(COLORS.amber).lerp(COLORS.blue, c)
      line.material.color.copy(gapColor)
      line.material.opacity = 0.4 + c * 0.45
      line.material.dashSize = 0.12 + c * 20
      nodes.color.array.set([gapColor.r, gapColor.g, gapColor.b], idx)
      nodes.kind.array[node] = c > 0.5 ? 0 : 1
      nodes.size.array[node] = THREE.MathUtils.lerp(Math.max(0.9, 1.6 - j * 0.1), 1.2, c)
      const arr = line.geometry.attributes.position.array
      arr.set([a.x, a.y, a.z, b.x, b.y, b.z])
      line.geometry.attributes.position.needsUpdate = true
      line.computeLineDistances()
    })
    if (reaches.length) markDirty(nodes, 'color', 'kind', 'size')

    labels.forEach(({ sprite, nodeIndex, base }) => {
      sprite.position.fromArray(nodes.position.array, nodeIndex * 3)
      sprite.position.y += 0.14
      sprite.material.opacity = base * intro
    })
    youTitle.position.set(youCenter.x, CLUSTER_RADIUS + 0.9, 0)
    roleTitle.position.set(roleCenter.x, CLUSTER_RADIUS + 0.9, 0)
    youTitle.material.opacity = roleTitle.material.opacity = intro

    // Gentle drift plus pointer parallax.
    pointer.x += (pointer.tx - pointer.x) * 0.05
    pointer.y += (pointer.ty - pointer.y) * 0.05
    world.rotation.y = (reduced ? 0 : Math.sin(t * 0.15) * 0.18) + pointer.x * 0.28
    world.rotation.x = pointer.y * 0.14
    dust.points.rotation.y = reduced ? 0 : t * 0.01
    material.uniforms.uTime.value = reduced ? 0 : t
  }

  function render(now = performance.now()) {
    update(now)
    renderer.render(scene, camera)
  }

  function resize(w, h) {
    width = Math.max(1, w)
    height = Math.max(1, h)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    // Keep both constellations in frame on narrow screens.
    camera.position.z = camera.aspect < 1 ? 20 : camera.aspect < 1.5 ? 15 : 12
    camera.updateProjectionMatrix()
    material.uniforms.uFocus.value = camera.position.z
  }

  function onPointer(event) {
    const rect = canvas.getBoundingClientRect()
    pointer.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2
    pointer.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2
  }
  window.addEventListener('pointermove', onPointer, { passive: true })

  return {
    render,
    resize,
    // Live score: the constellations glide closer or apart without replaying the intro.
    set(live) {
      if (live && typeof live.score === 'number') goalGap = gapFor(live.score)
      if (live?.learned) learned = new Set(live.learned.map(norm))
    },
    dispose() {
      window.removeEventListener('pointermove', onPointer)
      disposeScene(scene)
      renderer.dispose()
    },
  }
}

function setNode(cloud, i, color, size, kind, alpha) {
  cloud.color.array.set([color.r, color.g, color.b], i * 3)
  cloud.size.array[i] = size
  cloud.kind.array[i] = kind
  cloud.alpha.array[i] = alpha
}

// Spread names on a sphere; the first `facing` of them go to the side pointing at the other cluster.
function arrange(items, facing, direction) {
  const lattice = fibonacciSphere(Math.max(items.length, 1) * 2, CLUSTER_RADIUS)
  lattice.sort((p, q) => direction * (q.x - p.x))
  // Sorted top to bottom on both sides, so bridges run roughly level and do not tangle.
  const front = lattice.slice(0, Math.max(facing, 0)).sort((p, q) => q.y - p.y)
  const rest = lattice.slice(facing).sort(() => Math.random() - 0.5)
  return items.map((_, i) => (i < facing ? front[i] : rest[i - facing]))
}
