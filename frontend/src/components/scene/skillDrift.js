// Skill Drift: your own skills drifting through depth behind each page title, each linked to
// its nearest neighbours, like a constellation you carry from page to page.
import * as THREE from 'three'
import { createLabel, createPointCloud, createPointMaterial, createRenderer, disposeScene, markDirty, prefersReducedMotion } from './shared'

const FALLBACK = ['Python', 'SQL', 'React', 'System Design', 'Communication', 'APIs', 'Testing', 'Cloud', 'Data', 'Leadership', 'Git', 'Problem solving']

export function createSkillDrift(canvas, data = {}) {
  const reduced = prefersReducedMotion()
  const renderer = createRenderer(canvas)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
  camera.position.set(0, 0, 8)

  const tint = new THREE.Color(data.tint || '#3C9BFF')
  const names = (data.skills?.length ? data.skills : FALLBACK).slice(0, 26)
  const material = createPointMaterial()
  const nodes = createPointCloud(names.length, material)
  const items = names.map((name, i) => {
    const z = -1 - Math.random() * 9
    const item = {
      x: (Math.random() - 0.5) * 22,
      y: -0.4 + Math.random() * 3.2,
      z,
      speed: 0.12 + Math.random() * 0.18,
      sprite: createLabel(name, { color: '#C9D6E8', height: 0.3, opacity: 0.5 }),
    }
    item.sprite.center.set(0, 0.5)
    scene.add(item.sprite)
    nodes.color.array.set([tint.r, tint.g, tint.b], i * 3)
    nodes.size.array[i] = 0.5
    nodes.alpha.array[i] = 0.9
    return item
  })
  markDirty(nodes, 'color', 'size', 'alpha')
  scene.add(nodes.points)

  // Links to the two nearest neighbours, rebuilt every frame (small N).
  const maxLinks = names.length * 2
  const linkGeo = new THREE.BufferGeometry()
  linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxLinks * 6), 3))
  const links = new THREE.LineSegments(
    linkGeo,
    new THREE.LineBasicMaterial({ color: tint, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  links.frustumCulled = false
  scene.add(links)

  const pointer = { x: 0, tx: 0 }
  const onPointer = (e) => (pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2)
  window.addEventListener('pointermove', onPointer, { passive: true })

  const start = performance.now()
  let last = start
  const halfWidth = 11

  function render(now = performance.now()) {
    const t = (now - start) / 1000
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    items.forEach((item, i) => {
      if (!reduced) item.x += item.speed * dt
      if (item.x > halfWidth) item.x = -halfWidth
      const y = item.y + (reduced ? 0 : Math.sin(t * 0.4 + i) * 0.08)
      nodes.position.array.set([item.x, y, item.z], i * 3)
      item.sprite.position.set(item.x + 0.12, y, item.z)
      // Fade near the wrap edges and with depth.
      const edge = Math.min(1, (halfWidth - Math.abs(item.x)) / 3)
      const depth = THREE.MathUtils.mapLinear(item.z, -10, -1, 0.25, 1)
      item.sprite.material.opacity = 0.5 * edge * depth
      nodes.alpha.array[i] = 0.9 * edge * depth
    })
    markDirty(nodes, 'position', 'alpha')

    const arr = linkGeo.attributes.position.array
    let n = 0
    const pos = nodes.position.array
    for (let i = 0; i < items.length; i++) {
      let best = [-1, -1]
      let bestD = [Infinity, Infinity]
      for (let j = 0; j < items.length; j++) {
        if (i === j) continue
        const dx = pos[i * 3] - pos[j * 3]
        const dy = pos[i * 3 + 1] - pos[j * 3 + 1]
        const dz = pos[i * 3 + 2] - pos[j * 3 + 2]
        const d = dx * dx + dy * dy + dz * dz
        if (d < bestD[0]) {
          bestD = [d, bestD[0]]
          best = [j, best[0]]
        } else if (d < bestD[1]) {
          bestD[1] = d
          best[1] = j
        }
      }
      best.forEach((j, b) => {
        if (j < 0 || bestD[b] > 16) return
        arr.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]], n * 6)
        n++
      })
    }
    linkGeo.setDrawRange(0, n * 2)
    linkGeo.attributes.position.needsUpdate = true

    pointer.x += (pointer.tx - pointer.x) * 0.04
    camera.position.x = pointer.x * 0.6
    camera.lookAt(0, -0.6, -5)
    material.uniforms.uTime.value = reduced ? 0 : t
    renderer.render(scene, camera)
  }

  function resize(w, h) {
    renderer.setSize(Math.max(1, w), Math.max(1, h), false)
    camera.aspect = Math.max(1, w) / Math.max(1, h)
    camera.updateProjectionMatrix()
    material.uniforms.uFocus.value = 11
  }

  return {
    render,
    resize,
    dispose() {
      window.removeEventListener('pointermove', onPointer)
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
