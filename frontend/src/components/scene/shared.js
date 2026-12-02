// Shared helpers for RecruiMate's own three.js scenes.
import * as THREE from 'three'

export const COLORS = {
  blue: new THREE.Color('#3C9BFF'),
  ice: new THREE.Color('#EAF4FF'),
  amber: new THREE.Color('#F5A524'),
  dim: new THREE.Color('#5A6B85'),
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4)

// Evenly spread points on a sphere (Fibonacci lattice).
export function fibonacciSphere(count, radius) {
  const points = []
  for (let i = 0; i < count; i++) {
    const y = count === 1 ? 0 : 1 - (i / (count - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const theta = i * 2.399963
    points.push(new THREE.Vector3(Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius))
  }
  return points
}

// Soft glowing points. kind 0 = glow dot, kind 1 = hollow ring (used for gaps).
export function createPointMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      // Distance in focus; points further away dim, which gives the scenes depth.
      uFocus: { value: 12 },
    },
    vertexShader: /* glsl */ `
      attribute float size;
      attribute vec3 color;
      attribute float kind;
      attribute float phase;
      attribute float alpha;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uFocus;
      varying vec3 vColor;
      varying float vKind;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float pulse = 0.88 + 0.12 * sin(uTime * 2.2 + phase);
        gl_PointSize = size * uPixelRatio * pulse * (300.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
        vColor = color;
        vKind = kind;
        vAlpha = alpha * (kind > 0.5 ? 0.6 + 0.4 * sin(uTime * 3.0 + phase) : 1.0);
        vAlpha *= mix(1.0, 0.35, smoothstep(uFocus - 1.0, uFocus + 5.0, -mv.z));
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vKind;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        if (vKind < 0.5) {
          float glow = pow(smoothstep(0.5, 0.0, d), 1.8);
          float core = smoothstep(0.14, 0.0, d);
          gl_FragColor = vec4(vColor * (glow + core * 1.4), (glow + core) * vAlpha);
        } else {
          float ring = smoothstep(0.07, 0.0, abs(d - 0.3));
          float halo = smoothstep(0.5, 0.2, d) * 0.18;
          gl_FragColor = vec4(vColor, (ring + halo) * vAlpha);
        }
      }
    `,
  })
}

// A Points cloud whose attributes can be rewritten every frame.
export function createPointCloud(count, material) {
  const geometry = new THREE.BufferGeometry()
  const attr = (name, size) => {
    const a = new THREE.BufferAttribute(new Float32Array(count * size), size)
    a.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, a)
    return a
  }
  const cloud = {
    position: attr('position', 3),
    color: attr('color', 3),
    size: attr('size', 1),
    kind: attr('kind', 1),
    phase: attr('phase', 1),
    alpha: attr('alpha', 1),
  }
  for (let i = 0; i < count; i++) {
    cloud.phase.array[i] = Math.random() * Math.PI * 2
    cloud.alpha.array[i] = 1
  }
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  return { points, geometry, ...cloud, count }
}

export function markDirty(cloud, ...names) {
  names.forEach((n) => (cloud[n].needsUpdate = true))
}

// Text label as a camera facing sprite, drawn once on a canvas.
export function createLabel(text, { color = '#EAF4FF', weight = 500, height = 0.3, opacity = 1 } = {}) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const fontSize = 64
  const font = `${weight} ${fontSize}px Geist, ui-sans-serif, system-ui, sans-serif`
  ctx.font = font
  const width = Math.ceil(ctx.measureText(text).width) + 24
  canvas.width = width
  canvas.height = fontSize * 1.5
  ctx.font = font
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 12, canvas.height / 2)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1)
  sprite.center.set(0.5, 0)
  return sprite
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)
  return renderer
}

export function disposeScene(scene) {
  scene.traverse((obj) => {
    obj.geometry?.dispose?.()
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []
    mats.forEach((m) => {
      m.map?.dispose?.()
      m.dispose?.()
    })
  })
}
