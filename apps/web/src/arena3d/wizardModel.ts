// Wizard character model (Dec 11, third art pass; plans/3d-arena.md "Art direction").
// Storybook look in the spirit of Wizard101 / FF Black Mage, kept simple and self-hosted:
// - Uniform base body and deep-shadowed head with glowing eyes (no faces, no skin, no body-type identity).
// - All 7 game elements (Fire, Ice, Water, Earth, Lightning, Angelic, Unholy), each with its own mix-and-matchable
//   robe attachment, hat, hand-painted cloth pattern, palette, and floating charge marker.
// - Everyone wears seamless SDF-sculpted cartoon mage gloves with prominent cuffs wrapping cleanly around the wrist
//   (zero square palms, zero slapped-on sausage fingers, zero ASL finger tracking).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { createSculptedGlove, type HandPose, type SculptedGlove } from './gloveMesh'

export type { HandPose }

export type Elem = 'F' | 'I' | 'W' | 'E' | 'L' | 'A' | 'U'
export const ELEMS: Elem[] = ['F', 'I', 'W', 'E', 'L', 'A', 'U']
export const ELEM_NAME: Record<Elem, string> = {
  F: 'Fire',
  I: 'Ice',
  W: 'Water',
  E: 'Earth',
  L: 'Lightning',
  A: 'Angelic',
  U: 'Unholy',
}
export const ELEM_COLOR: Record<Elem, string> = {
  F: '#ff6a3d',
  I: '#8fd8ff',
  W: '#3d8bff',
  E: '#b58a4c',
  L: '#ffe14d',
  A: '#6be38a',
  U: '#a05cd6',
}

export type RobeStyle = Elem
export type HatStyle = Elem
export type Pattern = Elem | 'plain'
export type EyeStyle = 'oval' | 'keen' | 'round' | 'happy' | 'narrow'
export type GloveStyle = 'gauntlet' | 'banded' | 'wrapped'

export type Look = {
  robe: RobeStyle
  hat: HatStyle | 'none' // none: bots bring their own hat or hair (botModels.ts)
  pattern: Pattern
  eyes: EyeStyle
  gloveStyle: GloveStyle
  main: string // robe and hat
  trim: string // hems, bands, patterns, glove trim
  second: string // cape, mantle, collar, sash
  eyeColor: string
  gloveColor: string
}

export const ROBES: RobeStyle[] = [...ELEMS]
export const HATS: HatStyle[] = [...ELEMS]
export const PATTERNS: Pattern[] = [...ELEMS, 'plain']
export const EYES: EyeStyle[] = ['oval', 'keen', 'round', 'happy', 'narrow']
export const GLOVE_STYLES: GloveStyle[] = ['gauntlet', 'banded', 'wrapped']

// ---------- shared resources ----------
const TIME = { value: 0 }
let toon = true
/** Toon (banded painted look; default) or soft standard shading. Applies to wizards built afterwards. */
export function setToon(on: boolean) {
  toon = on
}
const mkCanvas = (w: number, h: number) => {
  const c = (typeof document === 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas')) as HTMLCanvasElement
  c.width = w
  c.height = h
  return c
}
const TOON_RAMP = (() => {
  const d = new Uint8Array([92, 92, 92, 255, 162, 162, 162, 255, 224, 224, 224, 255, 255, 255, 255, 255])
  const t = new THREE.DataTexture(d, 4, 1)
  t.minFilter = THREE.NearestFilter
  t.magFilter = THREE.NearestFilter
  t.userData.cached = true
  t.needsUpdate = true
  return t
})()

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)

function drawStar(g: CanvasRenderingContext2D, x: number, y: number, r: number, pts = 5, inner = 0.44) {
  g.beginPath()
  for (let i = 0; i < pts * 2; i++) {
    const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2
    const rr = i % 2 ? r * inner : r
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
}

const texCache = new Map<string, THREE.CanvasTexture>()
/** Hand-painted cloth: soft folds, vertical light gradient, brush texture, and element-themed pattern + trim hem. */
export function cloth(main: string, trim: string, pattern: Pattern, hem: number, folds = 4): THREE.CanvasTexture {
  const key = `${main}|${trim}|${pattern}|${hem}|${folds}`
  const hit = texCache.get(key)
  if (hit) return hit
  const W = 256
  const H = 256
  const c = mkCanvas(W, H)
  const g = c.getContext('2d')!
  const r = rng(hash(key))
  g.fillStyle = main
  g.fillRect(0, 0, W, H)
  for (let x = 0; x < W; x += 2) {
    const f = Math.sin((x / W) * Math.PI * 2 * folds)
    g.fillStyle = f > 0 ? `rgba(255,244,225,${f * 0.08})` : `rgba(10,0,28,${-f * 0.16})`
    g.fillRect(x, 0, 2, H)
  }
  const grad = g.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, 'rgba(255,248,230,0.16)')
  grad.addColorStop(0.55, 'rgba(0,0,0,0)')
  grad.addColorStop(1, 'rgba(12,4,30,0.28)')
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < 260; i++) {
    const light = r() < 0.5
    g.fillStyle = light ? `rgba(255,250,238,${0.03 + r() * 0.045})` : `rgba(18,4,36,${0.035 + r() * 0.055})`
    g.beginPath()
    g.ellipse(r() * W, r() * H, 3 + r() * 8, 1 + r() * 2.2, (r() - 0.5) * 0.5 + Math.PI / 2, 0, Math.PI * 2)
    g.fill()
  }

  const top = H - hem * H
  g.fillStyle = trim
  g.strokeStyle = trim
  g.lineCap = 'round'
  g.lineJoin = 'round'

  if (pattern === 'F') {
    g.globalAlpha = 0.65
    for (let i = 0; i < 6; i++) {
      const cx = (i + 0.5) * (W / 6)
      const fh = 34 + (i % 2) * 18
      g.beginPath()
      g.moveTo(cx - 18, top + 2)
      g.quadraticCurveTo(cx - 10, top - fh * 0.5, cx + 2, top - fh)
      g.quadraticCurveTo(cx + 12, top - fh * 0.45, cx + 18, top + 2)
      g.closePath()
      g.fill()
    }
    g.globalAlpha = 0.5
    for (let i = 0; i < 14; i++) {
      g.beginPath()
      g.arc(r() * W, r() * (top - 36) + 12, 2 + r() * 3.5, 0, Math.PI * 2)
      g.fill()
    }
  } else if (pattern === 'I') {
    g.globalAlpha = 0.62
    g.lineWidth = 2.2
    for (let i = 0; i < 8; i++) {
      const cx = (i + 0.5) * (W / 4) - (i >= 4 ? W : 0) + (i >= 4 ? 26 : 0)
      const cy = i < 4 ? top - 45 : top - 115
      const rad = i < 4 ? 13 : 9
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI
        g.beginPath()
        g.moveTo(cx - Math.cos(a) * rad, cy - Math.sin(a) * rad)
        g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
        g.stroke()
      }
      drawStar(g, cx, cy, rad * 0.42, 4, 0.55)
    }
  } else if (pattern === 'W') {
    g.globalAlpha = 0.58
    g.lineWidth = 3.2
    for (const rowY of [top - 22, top - 44]) {
      g.beginPath()
      for (let x = 0; x <= W; x += 4) {
        const y = rowY + Math.sin((x / W) * Math.PI * 6 + rowY) * 8
        if (x === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
    }
    for (let i = 0; i < 7; i++) {
      const x = (i + 0.5) * (W / 7)
      const y = top - 82 - (i % 2) * 28
      g.beginPath()
      g.moveTo(x, y - 10)
      g.quadraticCurveTo(x + 8, y + 2, x, y + 8)
      g.quadraticCurveTo(x - 8, y + 2, x, y - 10)
      g.fill()
    }
  } else if (pattern === 'E') {
    g.globalAlpha = 0.55
    g.lineWidth = 3
    for (let i = 0; i < 4; i++) {
      const cx = (i + 0.5) * (W / 4)
      const cy = top - 34
      g.strokeRect(cx - 18, cy - 12, 36, 24)
      g.fillRect(cx - 8, cy - 5, 16, 10)
    }
    g.globalAlpha = 0.2
    for (let i = 0; i < 4; i++) g.fillRect(i * (W / 4) + 12, 0, 12, top - 56)
  } else if (pattern === 'L') {
    g.globalAlpha = 0.68
    g.lineWidth = 3
    for (let i = 0; i < 5; i++) {
      const x = (i + 0.5) * (W / 5)
      const y = top - 20 - (i % 2) * 46
      g.beginPath()
      g.moveTo(x + 4, y - 34)
      g.lineTo(x - 9, y - 12)
      g.lineTo(x + 5, y - 12)
      g.lineTo(x - 7, y + 12)
      g.stroke()
    }
    for (let i = 0; i < 8; i++) drawStar(g, r() * W, r() * (top - 30) + 12, 4 + r() * 4, 4, 0.3)
  } else if (pattern === 'A') {
    g.globalAlpha = 0.62
    for (let i = 0; i < 6; i++) {
      const x = (i + 0.5) * (W / 6)
      const y = top - 34 - (i % 2) * 48
      drawStar(g, x, y, i % 2 ? 12 : 8, 8, 0.35)
    }
    g.globalAlpha = 0.25
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(0, top - 10)
    g.lineTo(W, top - 10)
    g.stroke()
  } else if (pattern === 'U') {
    g.globalAlpha = 0.62
    g.lineWidth = 2.5
    for (let i = 0; i < 4; i++) {
      const cx = (i + 0.5) * (W / 4)
      const cy = top - 38 - (i % 2) * 34
      g.beginPath()
      g.arc(cx, cy, 11, 0, Math.PI * 2)
      g.stroke()
      g.beginPath()
      g.moveTo(cx, cy - 16)
      g.lineTo(cx, cy + 16)
      g.moveTo(cx - 12, cy)
      g.lineTo(cx + 12, cy)
      g.stroke()
    }
    g.globalAlpha = 0.24
    for (let i = 0; i < 6; i++) {
      const x = (i + 0.5) * (W / 6)
      g.fillRect(x - 2, top - 88, 4, 88)
    }
  }

  g.globalAlpha = 1
  if (hem > 0) {
    g.fillStyle = trim
    g.fillRect(0, top, W, H - top)
    g.fillStyle = 'rgba(0,0,0,0.26)'
    g.fillRect(0, top, W, 3)
    g.fillStyle = 'rgba(255,255,255,0.34)'
    g.fillRect(0, top + 4, W, 2)
    g.fillStyle = 'rgba(0,0,0,0.18)'
    const mid = (top + H) / 2 + 2
    const s = (H - top) * 0.23
    for (let x = 10; x < W; x += 24) {
      g.beginPath()
      g.moveTo(x, mid - s)
      g.lineTo(x + s, mid)
      g.lineTo(x, mid + s)
      g.lineTo(x - s, mid)
      g.closePath()
      g.fill()
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 4
  tex.userData.cached = true
  texCache.set(key, tex)
  return tex
}

/** Soft radial glow sprite texture for floating charge markers. */
const GLOW_TEX = (() => {
  const c = mkCanvas(64, 64)
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30)
  gr.addColorStop(0, 'rgba(255,255,255,0.95)')
  gr.addColorStop(0.35, 'rgba(255,255,255,0.5)')
  gr.addColorStop(0.75, 'rgba(255,255,255,0.12)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.userData.cached = true
  return tex
})()

/** Crisp 6-point snowflake sprite texture for Ice's cold aura. */
const SNOWFLAKE_TEX = (() => {
  const c = mkCanvas(64, 64)
  const g = c.getContext('2d')!
  g.translate(32, 32)
  g.strokeStyle = '#eefaff'
  g.lineWidth = 4
  g.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(ca * 24, sa * 24)
    g.stroke()
    // Little V-branches on each arm.
    const bx = ca * 15
    const by = sa * 15
    for (const s of [-0.6, 0.6]) {
      g.beginPath()
      g.moveTo(bx, by)
      g.lineTo(bx + Math.cos(a + s) * 8, by + Math.sin(a + s) * 8)
      g.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.userData.cached = true
  return tex
})()

/** Crisp 4-point star sparkle sprite texture for Angelic light motes. */
const SPARKLE_TEX = (() => {
  const c = mkCanvas(64, 64)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff9d6'
  drawStar(g, 32, 32, 28, 4, 0.24)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.userData.cached = true
  return tex
})()

/** Vertex sway: 'hem' ripples the bottom of a garment, 'tip' swings the top of a hat. Weight grows from y=a to y=b. */
function sway(m: THREE.Material, mode: 'hem' | 'tip', a: number, b: number, amp: number, phase: number) {
  const u = { uTime: TIME, uA: { value: a }, uB: { value: b }, uAmp: { value: amp }, uPh: { value: phase } }
  const move =
    mode === 'hem'
      ? 'float an = atan(transformed.z, transformed.x); transformed.xz += normalize(transformed.xz + 1e-4) * sin(tt * 2.2 + an * 3.0) * uAmp * sw; transformed.x += sin(tt * 1.2) * uAmp * 0.65 * sw;'
      : 'transformed.x += sin(tt * 1.6) * uAmp * sw; transformed.z += sin(tt * 1.1 + 1.0) * uAmp * 0.55 * sw;'
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader =
      'uniform float uTime, uA, uB, uAmp, uPh;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float sw = clamp((transformed.y - uA) / (uB - uA), 0.0, 1.0); sw *= sw;
        float tt = uTime + uPh;
        ${move}`,
      )
  }
  m.customProgramCacheKey = () => `wiz-sway-${mode}`
}

// ---------- geometry helpers ----------
const V2 = (r: number, y: number) => new THREE.Vector2(r, y)

/** Smooth lathe through [radius, height] control points (bottom to top); v runs evenly up the profile. */
export function lathe(ctrl: [number, number][], n = 22, seg = 28, phiStart = 0, phiLength = Math.PI * 2) {
  const pts = new THREE.SplineCurve(ctrl.map(([r, y]) => V2(r, y))).getSpacedPoints(n)
  return new THREE.LatheGeometry(pts, seg, phiStart, phiLength)
}

/** Tube along a curve whose radius tapers from r0 at base to a point; uv: u around, v along. */
export function taperTube(pts: [number, number, number][], r0: number, power: number, seg = 24, rad = 16) {
  const path = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  const geo = new THREE.TubeGeometry(path, seg, 1, rad, false)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const c = new THREE.Vector3()
  const p = new THREE.Vector3()
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    path.getPointAt(t, c)
    const r = r0 * Math.max(0.02, Math.pow(1 - t, power))
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j
      p.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c)
      pos.setXYZ(k, p.x, p.y, p.z)
      uv.setXY(k, j / rad, t)
    }
  }
  geo.computeVertexNormals()
  return geo
}

// ---------- sculpted connected 3D cartoon flame (Surface Nets smooth-union SDF + vertical fire gradient) ----------
function sdTaperFlame(px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number) {
  const pax = px - ax
  const pay = py - ay
  const paz = pz - az
  const bax = bx - ax
  const bay = by - ay
  const baz = bz - az
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)))
  const dx = pax - bax * h
  const dy = pay - bay * h
  const dz = paz - baz * h
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h)
}

function sminFlame(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** Single connected stylized 3D flame SDF: plump teardrop base + 6 spiraling rising tongues smoothly merged. */
function sdfFlame(x: number, y: number, z: number): number {
  // Warm plump teardrop core.
  let d = sdTaperFlame(x, y, z, 0, -0.12, 0, 0.02, 0.06, 0.01, 0.145, 0.085)
  // Main tall central S-curving flame tip.
  const main1 = sdTaperFlame(x, y, z, 0.01, 0.02, 0.01, -0.02, 0.16, 0.02, 0.095, 0.052)
  const main2 = sdTaperFlame(x, y, z, -0.02, 0.16, 0.02, 0.04, 0.29, -0.01, 0.052, 0.014)
  d = sminFlame(d, sminFlame(main1, main2, 0.04), 0.055)

  // 5 asymmetrical curling tongues rising smoothly out of the same connected body around all 360 degrees.
  const tongues: [number, number, number, number, number, number][] = [
    [0.0, 0.17, 0.11, 0.095, 0.062, 0.014],
    [1.25, 0.14, 0.1, 0.085, 0.056, 0.013],
    [2.5, 0.19, 0.11, 0.092, 0.06, 0.014],
    [3.8, 0.13, 0.1, 0.082, 0.055, 0.013],
    [5.05, 0.16, 0.105, 0.088, 0.058, 0.014],
  ]
  for (const [ang, topY, outR, midR, rBase, rTip] of tongues) {
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    const ca2 = Math.cos(ang + 0.42) // gentle spiral curl as each tongue rises
    const sa2 = Math.sin(ang + 0.42)
    const lower = sdTaperFlame(x, y, z, ca * 0.055, -0.06, sa * 0.055, ca * outR, topY * 0.45, sa * outR, rBase, rBase * 0.62)
    const upper = sdTaperFlame(x, y, z, ca * outR, topY * 0.45, sa * outR, ca2 * midR * 0.65, topY, sa2 * midR * 0.65, rBase * 0.62, rTip)
    d = sminFlame(d, sminFlame(lower, upper, 0.035), 0.05)
  }
  return d
}

function buildConnectedFlameGeo(): THREE.BufferGeometry {
  const minX = -0.24
  const maxX = 0.24
  const minY = -0.3
  const maxY = 0.34
  const minZ = -0.24
  const maxZ = 0.24
  const h = 0.022
  const nx = Math.ceil((maxX - minX) / h) + 1
  const ny = Math.ceil((maxY - minY) / h) + 1
  const nz = Math.ceil((maxZ - minZ) / h) + 1
  const sy = nx
  const sz = nx * ny
  const field = new Float32Array(nx * ny * nz)

  for (let k = 0; k < nz; k++) {
    const z = minZ + k * h
    for (let j = 0; j < ny; j++) {
      const y = minY + j * h
      const base = k * sz + j * sy
      for (let i = 0; i < nx; i++) field[base + i] = sdfFlame(minX + i * h, y, z)
    }
  }

  const edges: [number, number][] = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ]
  const off: [number, number, number][] = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ]
  const cellVert = new Int32Array(nx * ny * nz).fill(-1)
  const verts: number[] = []
  const cols: number[] = []
  const vals = new Float32Array(8)
  const cHot = new THREE.Color(0xfff4b0)
  const cMid = new THREE.Color(0xff981e)
  const cTip = new THREE.Color(0xff3812)
  const tmpC = new THREE.Color()

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const c0 = k * sz + j * sy + i
        vals[0] = field[c0]
        vals[1] = field[c0 + 1]
        vals[2] = field[c0 + sy]
        vals[3] = field[c0 + sy + 1]
        vals[4] = field[c0 + sz]
        vals[5] = field[c0 + sz + 1]
        vals[6] = field[c0 + sz + sy]
        vals[7] = field[c0 + sz + sy + 1]
        let mask = 0
        for (let b = 0; b < 8; b++) if (vals[b] < 0) mask |= 1 << b
        if (mask === 0 || mask === 255) continue

        let ax = 0
        let ay = 0
        let az = 0
        let n = 0
        for (const [a, b] of edges) {
          const va = vals[a]
          const vb = vals[b]
          if ((va < 0) === (vb < 0)) continue
          const t = va / (va - vb)
          ax += off[a][0] + (off[b][0] - off[a][0]) * t
          ay += off[a][1] + (off[b][1] - off[a][1]) * t
          az += off[a][2] + (off[b][2] - off[a][2]) * t
          n++
        }
        let vx = minX + (i + ax / n) * h
        let vy = minY + (j + ay / n) * h
        let vz = minZ + (k + az / n) * h
        // Project onto exact SDF=0.
        const e = 0.003
        const d0 = sdfFlame(vx, vy, vz)
        const gx = sdfFlame(vx + e, vy, vz) - sdfFlame(vx - e, vy, vz)
        const gy = sdfFlame(vx, vy + e, vz) - sdfFlame(vx, vy - e, vz)
        const gz = sdfFlame(vx, vy, vz + e) - sdfFlame(vx, vy, vz - e)
        const gl = Math.hypot(gx, gy, gz) || 1
        vx -= (d0 * gx) / gl
        vy -= (d0 * gy) / gl
        vz -= (d0 * gz) / gl

        cellVert[c0] = verts.length / 3
        verts.push(vx, vy, vz)

        // Bright yellow-white hot core near bottom-center -> vivid orange mid -> deep fiery red-orange tips.
        const hNorm = Math.max(0, Math.min(1, (vy + 0.22) / 0.48))
        const rNorm = Math.min(1, Math.hypot(vx, vz) / 0.16)
        const heat = Math.min(1, hNorm * 0.78 + rNorm * 0.32)
        if (heat < 0.45) tmpC.copy(cHot).lerp(cMid, heat / 0.45)
        else tmpC.copy(cMid).lerp(cTip, (heat - 0.45) / 0.55)
        cols.push(tmpC.r, tmpC.g, tmpC.b)
      }
    }
  }

  const indices: number[] = []
  const quad = (v0: number, v1: number, v2: number, v3: number, flip: boolean) => {
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return
    if (flip) indices.push(v0, v3, v2, v0, v2, v1)
    else indices.push(v0, v1, v2, v0, v2, v3)
  }
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const c = k * sz + j * sy + i
        const v = field[c] < 0
        if (v !== field[c + 1] < 0) quad(cellVert[c - sy - sz], cellVert[c - sz], cellVert[c], cellVert[c - sy], !v)
        if (v !== field[c + sy] < 0) quad(cellVert[c - 1 - sz], cellVert[c - 1], cellVert[c], cellVert[c - sz], !v)
        if (v !== field[c + sz] < 0) quad(cellVert[c - 1 - sy], cellVert[c - sy], cellVert[c], cellVert[c - 1], !v)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

let cachedFlameGeo: THREE.BufferGeometry | null = null
const flameGeo = () => (cachedFlameGeo ??= buildConnectedFlameGeo())

/** Procedural hand-painted earthy stone & cracked rock texture for the Earth charge cube. */
let cachedEarthTex: THREE.CanvasTexture | null = null
function earthStoneTex(): THREE.CanvasTexture {
  if (cachedEarthTex) return cachedEarthTex
  const W = 256
  const H = 256
  const c = mkCanvas(W, H)
  const g = c.getContext('2d')!
  const r = rng(hash('earth-stone-block-v1'))
  // Warm terracotta/sandstone base.
  g.fillStyle = '#9c7244'
  g.fillRect(0, 0, W, H)
  // Layered sedimentary rock bands and warm/cool earth patches.
  const tones = ['#7d5630', '#b58a4c', '#694728', '#c8a05c', '#5b6636', '#8a623a']
  for (let i = 0; i < 65; i++) {
    g.fillStyle = tones[Math.floor(r() * tones.length)]
    g.globalAlpha = 0.25 + r() * 0.35
    g.beginPath()
    g.ellipse(r() * W, r() * H, 12 + r() * 34, 8 + r() * 20, (r() - 0.5) * 0.8, 0, Math.PI * 2)
    g.fill()
  }
  // Subtle mineral grit & pebbles.
  for (let i = 0; i < 240; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(42,24,12,0.45)' : 'rgba(235,212,165,0.35)'
    g.globalAlpha = 1
    g.beginPath()
    g.arc(r() * W, r() * H, 1 + r() * 2.8, 0, Math.PI * 2)
    g.fill()
  }
  // Hand-painted branching rock cracks + sunlit upper crack bevel.
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (let i = 0; i < 9; i++) {
    let x = r() * W
    let y = r() * H
    const pts: [number, number][] = [[x, y]]
    for (let s = 0; s < 5; s++) {
      x += (r() - 0.5) * 62
      y += (r() - 0.5) * 62
      pts.push([x, y])
    }
    // Highlight rim next to crack.
    g.strokeStyle = 'rgba(235,205,150,0.45)'
    g.lineWidth = 3.5
    g.beginPath()
    pts.forEach(([px, py], idx) => (idx ? g.lineTo(px + 2, py + 2) : g.moveTo(px + 2, py + 2)))
    g.stroke()
    // Dark crevice.
    g.strokeStyle = 'rgba(38,22,10,0.75)'
    g.lineWidth = 2.4
    g.beginPath()
    pts.forEach(([px, py], idx) => (idx ? g.lineTo(px, py) : g.moveTo(px, py)))
    g.stroke()
  }
  // Subtle worn stone border frame around each cube face.
  g.strokeStyle = 'rgba(232,202,148,0.3)'
  g.lineWidth = 8
  g.strokeRect(4, 4, W - 8, H - 8)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.userData.cached = true
  cachedEarthTex = tex
  return tex
}

/** Lively rising fire motion shader: upward-traveling wave ripples, twisting tongues, and gentle flame stretch. */
function flameDance(m: THREE.Material) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = TIME
    sh.vertexShader =
      'uniform float uTime;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float fh = clamp((transformed.y + 0.18) / 0.48, 0.0, 1.0);
        float w = fh * fh;
        // Upward-traveling flame waves (subtract y so ripples rise toward the tips!).
        float wave1 = sin(uTime * 10.5 - transformed.y * 16.0);
        float wave2 = cos(uTime * 8.2 - transformed.y * 13.0 + transformed.x * 6.0);
        transformed.x += wave1 * 0.032 * w;
        transformed.z += wave2 * 0.028 * w;
        // Subtle organic tongue twist & breathing stretch.
        float twist = sin(uTime * 6.0 - transformed.y * 8.0) * 0.22 * w;
        float ct = cos(twist), st = sin(twist);
        float rx = transformed.x * ct - transformed.z * st;
        float rz = transformed.x * st + transformed.z * ct;
        transformed.x = rx;
        transformed.z = rz;
        float breathe = 1.0 + sin(uTime * 7.5) * 0.07 * fh;
        transformed.y *= breathe;
        transformed.xz *= 1.0 - (breathe - 1.0) * 0.45;`,
      )
  }
  m.customProgramCacheKey = () => 'wiz-flame-dance-v2'
}

// ---------- shared glove cuff & inner-arm geometries ----------
// Cuff wraps cleanly AROUND the outside of the wrist (r=0.28..0.44 in PALM units = 0.060..0.095 world units),
// while the dark inner shadow forearm is deliberately thinner (r=0.042 at wrist, 0.064 at shoulder) so the glove
// always sits outside the arm with zero overlap or poking through!
const CUFF_GAUNTLET_GEO = lathe(
  [
    [0.24, -0.34], // inner collar edge wrapping tightly around the shadow wrist
    [0.43, -0.35], // flared outer gauntlet rim
    [0.36, -0.17],
    [0.28, 0.02],
    [0.25, 0.14],
  ],
  12,
  20,
)
const CUFF_TRIM_GEO = new THREE.TorusGeometry(0.425, 0.042, 8, 24).rotateX(Math.PI / 2).translate(0, -0.33, 0)
const CUFF_BAND_GEO = lathe(
  [
    [0.23, -0.27],
    [0.34, -0.27],
    [0.3, -0.11],
    [0.27, 0.05],
    [0.25, 0.14],
  ],
  10,
  20,
)
const CUFF_BAND_RING1 = new THREE.TorusGeometry(0.34, 0.04, 8, 24).rotateX(Math.PI / 2).translate(0, -0.25, 0)
const CUFF_BAND_RING2 = new THREE.TorusGeometry(0.305, 0.032, 8, 24).rotateX(Math.PI / 2).translate(0, -0.11, 0)
// Thin dark shadow forearm (radius 0.042 at wrist < glove wrist 0.055; never pokes through the glove!).
const FOREARM_GEO = new THREE.CylinderGeometry(0.042, 0.064, 1, 12).translate(0, 0.5, 0)
const SHOULDER_CAP_GEO = new THREE.SphereGeometry(0.135, 14, 10)
// Smooth rounded wrist joint & subtle leather crease ring bridging the forearm-aligned cuff into the tilting palm.
const WRIST_JOINT_GEO = new THREE.SphereGeometry(0.255, 14, 10)
const WRIST_CREASE_GEO = new THREE.TorusGeometry(0.248, 0.032, 8, 20).rotateX(Math.PI / 2)
// Universal body/head/sleeve geometries shared by every wizard (built once, never disposed per instance).
const SLEEVE_GEO = lathe([[0.185, 0], [0.175, 0.08], [0.15, 0.44], [0.125, 0.82], [0.115, 1.0]], 14, 18)
const BASE_ROBE_GEO = lathe(
  [[0.9, 0], [0.82, 0.26], [0.63, 0.72], [0.47, 1.15], [0.465, 1.45], [0.47, 1.68], [0.4, 1.93], [0.23, 2.1], [0.14, 2.18]],
  24,
  28,
)
const BELT_R = 0.48
const BELT_GEO = new THREE.CylinderGeometry(BELT_R, BELT_R + 0.012, 0.11, 24)
const BUCKLE_GEO = new RoundedBoxGeometry(0.16, 0.14, 0.05, 2, 0.02)
const HEAD_R = 0.44
const HEAD_GEO = new THREE.SphereGeometry(HEAD_R, 20, 14)
const NECK_GEO = new THREE.CylinderGeometry(0.22, 0.28, 0.36, 14)
const EYE_SPHERE_GEO = new THREE.SphereGeometry(1, 12, 8)
const EYE_HAPPY_GEO = new THREE.TorusGeometry(0.058, 0.018, 6, 14, Math.PI)
const WATER_PEARL_GEO = new THREE.SphereGeometry(0.045, 8, 6)

// ---------- floating elemental charge markers ----------
export type ChargeMarker = {
  group: THREE.Group
  /** Animates the marker's element-specific motion (zero allocations per frame). */
  update(t: number): void
  dispose(): void
}

/** Glowing elemental shape + aura + element-specific animation that floats above the charging hand. */
export function makeChargeMarker(el: Elem): ChargeMarker {
  const g = new THREE.Group()
  const col = new THREE.Color(ELEM_COLOR[el])
  const disp: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(x: T): T => {
    disp.push(x)
    return x
  }
  const mat = track(
    new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.85,
      roughness: 0.28,
      flatShading: el === 'I' || el === 'E' || el === 'L',
    }),
  )
  const brightMat = track(new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color(0xffffff), 0.62) }))

  const core = new THREE.Group()
  g.add(core)
  let anim: (t: number) => void = (t) => {
    core.rotation.y = t * 2.0
  }

  /** Helper: builds a single low-cost Points batch (1 draw call) for sparks, embers, snowflakes, or wisps. */
  const makePoints = (count: number, size: number, color: THREE.ColorRepresentation, map: THREE.Texture, additive = true, opacity = 0.9) => {
    const arr = new Float32Array(count * 3)
    const pGeo = track(new THREE.BufferGeometry())
    const attr = new THREE.BufferAttribute(arr, 3)
    attr.setUsage(THREE.DynamicDrawUsage)
    pGeo.setAttribute('position', attr)
    const pMat = track(
      new THREE.PointsMaterial({
        size,
        map,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    )
    const pts = new THREE.Points(pGeo, pMat)
    g.add(pts)
    return { arr, attr, pMat }
  }

  switch (el) {
    case 'F': {
      // Single seamlessly connected sculpted 3D cartoon flame with rising shader waves + spiraling rising embers.
      const fMat = track(new THREE.MeshBasicMaterial({ vertexColors: true }))
      flameDance(fMat)
      const mesh = new THREE.Mesh(flameGeo(), fMat)
      mesh.scale.setScalar(1.06)
      core.add(mesh)
      const N = 8
      const embers = makePoints(N, 0.085, 0xffd266, GLOW_TEX, true, 0.95)
      anim = (t) => {
        core.rotation.y = t * 0.9
        for (let i = 0; i < N; i++) {
          const p = (t * 0.85 + i / N) % 1
          const ang = i * 2.399 + t * 2.6 + p * 2.2
          const rad = (0.08 + p * 0.13) * (1 - p * 0.35)
          embers.arr[i * 3] = Math.cos(ang) * rad
          embers.arr[i * 3 + 1] = -0.1 + p * 0.46
          embers.arr[i * 3 + 2] = Math.sin(ang) * rad
        }
        embers.attr.needsUpdate = true
      }
      break
    }
    case 'I': {
      // Spinning faceted ice crystal + sinking cold-air frost mist + drifting 6-point snowflakes!
      const shard = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.21, 0)), mat)
      shard.scale.set(0.58, 1.38, 0.58)
      const inner = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.11, 0)), brightMat)
      inner.scale.set(0.6, 1.38, 0.6)
      core.add(shard, inner)
      // 7 crisp drifting snowflakes spiraling gently outward & downward.
      const SN = 7
      const flakes = makePoints(SN, 0.125, 0xe8faff, SNOWFLAKE_TEX, false, 0.92)
      // 4 soft sinking cold-vapor mist puffs (1 draw call via Points).
      const MN = 4
      const mist = makePoints(MN, 0.34, 0xb8eeff, GLOW_TEX, true, 0.32)
      anim = (t) => {
        core.rotation.y = t * 1.6
        core.rotation.z = Math.sin(t * 2.0) * 0.08
        for (let i = 0; i < SN; i++) {
          const p = (t * 0.48 + i / SN) % 1
          const ang = i * 2.399 + t * 0.9
          const rad = 0.14 + Math.sin(p * Math.PI) * 0.15
          flakes.arr[i * 3] = Math.cos(ang) * rad
          flakes.arr[i * 3 + 1] = 0.22 - p * 0.44
          flakes.arr[i * 3 + 2] = Math.sin(ang) * rad
        }
        flakes.attr.needsUpdate = true
        for (let i = 0; i < MN; i++) {
          const p = (t * 0.38 + i / MN) % 1
          const ang = i * 1.57 + t * 0.5
          const rad = 0.07 + p * 0.16
          mist.arr[i * 3] = Math.cos(ang) * rad
          mist.arr[i * 3 + 1] = 0.02 - p * 0.24
          mist.arr[i * 3 + 2] = Math.sin(ang) * rad
        }
        mist.attr.needsUpdate = true
      }
      break
    }
    case 'W': {
      // Smooth glossy water droplet with gentle liquid wobble + falling mini-droplets dripping underneath!
      const waterMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x2b8cff,
          emissive: 0x1e66e8,
          emissiveIntensity: 0.65,
          roughness: 0.12,
          metalness: 0.05,
        }),
      )
      const drop = new THREE.Mesh(
        track(lathe([[0.001, -0.19], [0.135, -0.15], [0.165, -0.05], [0.115, 0.09], [0.038, 0.21], [0.001, 0.26]], 16, 20)),
        waterMat,
      )
      const shine = new THREE.Mesh(track(new THREE.SphereGeometry(0.038, 10, 8)), track(new THREE.MeshBasicMaterial({ color: 0xdff6ff })))
      shine.scale.set(0.55, 1.45, 0.4)
      shine.position.set(-0.075, -0.03, 0.11)
      shine.rotation.z = -0.35
      core.add(drop, shine)

      // 3 small glossy droplets dripping steadily off the bottom of the main drop.
      const dripGeo = track(new THREE.SphereGeometry(0.034, 8, 6))
      const drips = [0, 1, 2].map(() => {
        const d = new THREE.Mesh(dripGeo, waterMat)
        g.add(d)
        return d
      })
      anim = (t) => {
        core.rotation.y = t * 1.2
        // Soft liquid surface-tension wobble.
        const wob = Math.sin(t * 4.4) * 0.065
        core.scale.set(1 - wob * 0.5, 1 + wob, 1 - wob * 0.5)
        for (let i = 0; i < drips.length; i++) {
          const p = (t * 0.95 + i / drips.length) % 1
          const spread = (i - 1) * 0.045
          drips[i].position.set(spread * p, -0.15 - p * p * 0.26, Math.sin(i * 2.1) * 0.035 * p)
          // Elongate vertically as it falls, shrink away cleanly at the end.
          const fade = Math.sin(p * Math.PI)
          drips[i].scale.set(0.75 * fade, (1.1 + p * 0.7) * fade, 0.75 * fade)
        }
      }
      break
    }
    case 'E': {
      // Textured earthy stone block tumbling cleanly with 3 subtle tiny orbiting rock pebbles.
      const stoneTex = earthStoneTex()
      const stoneMat = track(
        new THREE.MeshStandardMaterial({
          map: stoneTex,
          bumpMap: stoneTex,
          bumpScale: 0.035,
          roughness: 0.88,
          emissive: new THREE.Color(0x5a3e1c),
          emissiveIntensity: 0.35,
        }),
      )
      const cube = new THREE.Mesh(track(new RoundedBoxGeometry(0.3, 0.3, 0.3, 2, 0.042)), stoneMat)
      cube.rotation.set(0.52, 0.68, 0.22)
      core.add(cube)
      const pebGeo = track(new THREE.DodecahedronGeometry(0.032, 0))
      const pebMat = track(new THREE.MeshStandardMaterial({ color: 0xb58a4c, roughness: 0.9, flatShading: true }))
      const pebs = [0, 1, 2].map(() => {
        const m = new THREE.Mesh(pebGeo, pebMat)
        g.add(m)
        return m
      })
      anim = (t) => {
        core.rotation.y = t * 1.4
        core.rotation.x = Math.sin(t * 1.1) * 0.22
        for (let i = 0; i < pebs.length; i++) {
          const a = t * 1.5 + (i / pebs.length) * Math.PI * 2
          pebs[i].position.set(Math.cos(a) * 0.24, Math.sin(t * 2.0 + i * 2) * 0.07, Math.sin(a) * 0.24)
          pebs[i].rotation.set(t * 2 + i, t * 1.7, 0)
        }
      }
      break
    }
    case 'L': {
      // Crisp 3D zigzag lightning bolt + occasional tight sparks & surface crackle starting directly on the bolt.
      const shape = new THREE.Shape(
        [
          [0.05, 0.28],
          [-0.14, 0.0],
          [0.01, 0.0],
          [-0.08, -0.28],
          [0.16, 0.04],
          [0.01, 0.04],
          [0.12, 0.28],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
      )
      const bolt = new THREE.Mesh(track(new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }).center()), mat)
      bolt.scale.setScalar(1.05)
      core.add(bolt)

      // Centerline points along the bolt's own geometry so sparks & arcs originate right on the bolt surface.
      const spine: [number, number][] = [
        [0.07, 0.24],
        [-0.01, 0.11],
        [-0.06, 0.01],
        [0.06, 0.02],
        [0.01, -0.1],
        [-0.05, -0.22],
      ]

      // 4 sparse spark slots attached to `core`: only 1-2 active at a time, popping directly off the bolt surface.
      const SN = 4
      const sArr = new Float32Array(SN * 3)
      const sGeo = track(new THREE.BufferGeometry())
      const sAttr = new THREE.BufferAttribute(sArr, 3)
      sAttr.setUsage(THREE.DynamicDrawUsage)
      sGeo.setAttribute('position', sAttr)
      const sMat = track(
        new THREE.PointsMaterial({
          size: 0.078,
          map: SPARKLE_TEX,
          color: 0xfff8b8,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      )
      const sparkPts = new THREE.Points(sGeo, sMat)
      core.add(sparkPts)

      // 1 tight surface-hugging crackle arc jumping directly between two points on the bolt, phasing in and out.
      const arcMat = track(new THREE.LineBasicMaterial({ color: 0xfff8c8, transparent: true, opacity: 0.85 }))
      const aArr = new Float32Array(5 * 3)
      const aGeo = track(new THREE.BufferGeometry())
      const aAttr = new THREE.BufferAttribute(aArr, 3)
      aAttr.setUsage(THREE.DynamicDrawUsage)
      aGeo.setAttribute('position', aAttr)
      const arcLine = new THREE.Line(aGeo, arcMat)
      core.add(arcLine)

      let lastCrack = -1
      anim = (t) => {
        core.rotation.y = t * 1.8
        core.position.x = Math.sin(t * 34) * 0.006
        core.position.z = Math.cos(t * 39) * 0.006
        for (let i = 0; i < SN; i++) {
          const cycle = (t * 0.9 + i * 0.27) % 1
          const seed = Math.floor(t * 0.9 + i * 0.27) * 7 + i * 13
          // Active for only ~32% of each cycle so sparks feel occasional and crisp.
          if (cycle < 0.32) {
            const p = cycle / 0.32
            const pt = spine[seed % spine.length]
            const ang = (seed * 2.399) % (Math.PI * 2)
            // Start literally inside/on the bolt surface and hop only ~0.075 units off it.
            const dist = p * 0.075
            sArr[i * 3] = pt[0] + Math.cos(ang) * dist
            sArr[i * 3 + 1] = pt[1] + Math.sin(ang) * dist * 0.8
            sArr[i * 3 + 2] = (seed % 2 ? 0.035 : -0.035) + Math.sin(ang + 1) * dist * 0.6
          } else {
            // Park inside the opaque bolt center while phased out (hidden cleanly inside the mesh).
            sArr[i * 3] = 0
            sArr[i * 3 + 1] = 0
            sArr[i * 3 + 2] = 0
          }
        }
        sAttr.needsUpdate = true

        // Occasional surface crackle re-seeded every ~160 ms, visible ~55% of steps.
        const step = Math.floor(t * 6.2)
        if (step !== lastCrack) {
          lastCrack = step
          const show = (step * 17 + 3) % 10 < 6
          arcLine.visible = show
          if (show) {
            const i0 = step % (spine.length - 2)
            const i1 = Math.min(spine.length - 1, i0 + 2)
            const p0 = spine[i0]
            const p1 = spine[i1]
            const sideZ = step % 2 ? 0.042 : -0.042
            for (let k = 0; k < 5; k++) {
              const u = k / 4
              const jag = k === 0 || k === 4 ? 0 : Math.sin(step * 11.3 + k * 4.7) * 0.048
              const jagZ = k === 0 || k === 4 ? 0 : Math.cos(step * 9.1 + k * 3.9) * 0.035
              aArr[k * 3] = p0[0] + (p1[0] - p0[0]) * u + jag
              aArr[k * 3 + 1] = p0[1] + (p1[1] - p0[1]) * u
              aArr[k * 3 + 2] = sideZ + jagZ
            }
            aAttr.needsUpdate = true
          }
        }
      }
      break
    }
    case 'A': {
      // Radiant golden-emerald angel halo + twinkling inner star + rising holy sparkles.
      const halo = new THREE.Mesh(track(new THREE.TorusGeometry(0.2, 0.042, 8, 28)), mat)
      halo.rotation.x = Math.PI / 2.7
      const spark = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.08, 0)), brightMat)
      spark.scale.set(0.7, 1.4, 0.7)
      core.add(halo, spark)
      const MN = 6
      const motes = makePoints(MN, 0.11, 0xe8ffd8, SPARKLE_TEX, true, 0.92)
      anim = (t) => {
        core.rotation.y = t * 1.5
        halo.rotation.z = Math.sin(t * 2.2) * 0.14
        spark.rotation.y = -t * 3.2
        const s = 0.92 + Math.sin(t * 4.2) * 0.12
        spark.scale.set(0.7 * s, 1.4 * s, 0.7 * s)
        for (let i = 0; i < MN; i++) {
          const p = (t * 0.55 + i / MN) % 1
          const a = i * 2.399 + t * 0.8
          const r = 0.12 + Math.sin(p * Math.PI) * 0.1
          motes.arr[i * 3] = Math.cos(a) * r
          motes.arr[i * 3 + 1] = -0.14 + p * 0.42
          motes.arr[i * 3 + 2] = Math.sin(a) * r
        }
        motes.attr.needsUpdate = true
      }
      break
    }
    case 'U': {
      // Sleek dark obsidian cursed orb ringed by crisp violet spikes + swirling eerie shadow wisps.
      const darkMat = track(new THREE.MeshStandardMaterial({ color: 0x1c102b, emissive: 0x3c1468, emissiveIntensity: 0.65, roughness: 0.35 }))
      const spikeMat = track(new THREE.MeshBasicMaterial({ color: 0xc278ff }))
      core.add(new THREE.Mesh(track(new THREE.SphereGeometry(0.135, 14, 12)), darkMat))
      const spikeGeo = track(new THREE.ConeGeometry(0.042, 0.2, 6))
      const dirs: [number, number, number][] = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
        [0.7, 0.7, 0],
        [-0.7, 0.7, 0],
        [0.7, -0.7, 0],
        [-0.7, -0.7, 0],
      ]
      for (const d of dirs) {
        const sp = new THREE.Mesh(spikeGeo, spikeMat)
        const v = new THREE.Vector3(d[0], d[1], d[2]).normalize()
        sp.position.copy(v).multiplyScalar(0.165)
        sp.quaternion.setFromUnitVectors(UP, v)
        core.add(sp)
      }
      const WN = 6
      const wisps = makePoints(WN, 0.14, 0x9b4dff, GLOW_TEX, true, 0.72)
      anim = (t) => {
        core.rotation.y = t * 1.4
        core.rotation.x = Math.sin(t * 1.6) * 0.25
        const pulse = 1 + Math.sin(t * 3.8) * 0.055
        core.scale.setScalar(pulse)
        for (let i = 0; i < WN; i++) {
          const a = -t * 1.8 + (i / WN) * Math.PI * 2
          const r = 0.21 + Math.sin(t * 2.4 + i) * 0.05
          wisps.arr[i * 3] = Math.cos(a) * r
          wisps.arr[i * 3 + 1] = Math.sin(a * 1.5 + i) * 0.14
          wisps.arr[i * 3 + 2] = Math.sin(a) * r
        }
        wisps.attr.needsUpdate = true
      }
      break
    }
  }

  const aura = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: GLOW_TEX,
        color: col,
        transparent: true,
        opacity: el === 'I' ? 0.55 : 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  )
  aura.scale.setScalar(0.84)
  g.add(aura)
  return {
    group: g,
    update: (t: number) => {
      anim(t)
      const pulse = 0.8 + Math.sin(t * (el === 'F' ? 6.5 : 4.2)) * 0.09
      aura.scale.setScalar(pulse)
    },
    dispose: () => {
      g.removeFromParent()
      for (const d of disp) d.dispose()
    },
  }
}

// ---------- the wizard model ----------
type Arm = {
  shoulder: THREE.Vector3
  wrist: THREE.Vector3
  fingers: THREE.Vector3
  palm: THREE.Vector3
  sleeve: THREE.Mesh
  forearm: THREE.Mesh
  cuffRoot: THREE.Group // stays aligned with the forearm so the glove entrance always connects naturally to the arm
  wristCrease: THREE.Mesh // leather fold bridging the cuff and tilting palm
  handRoot: THREE.Group
  glove: SculptedGlove
  pose: HandPose
  side: 1 | -1 // +1: wizard's right hand
}

const UP = new THREE.Vector3(0, 1, 0)
const FWD = new THREE.Vector3(0, 0, 1)
const ARM_LEN = 0.98
const SLEEVE_LEN = 0.74
const PALM = 0.22 // stylized cartoon glove scale (world units)

const STILL = new THREE.Matrix4()

export class WizardModel {
  /** Place and turn this. Its front is -z, matching arena3d/view.ts. Arms live in this frame. */
  readonly root = new THREE.Group()
  /** Robe, shadowed head and hat (turned to face -z, bobs gently while idle). */
  readonly body = new THREE.Group()
  readonly head = new THREE.Group()
  readonly eyes = new THREE.Group()
  readonly arms: [Arm, Arm]
  /** Garment materials: white base color (cloth lives in the texture), so status tints multiply cleanly. */
  readonly clothMats: (THREE.MeshStandardMaterial | THREE.MeshToonMaterial)[] = []
  private disposables: { dispose(): void }[] = []
  private phase: number
  private blinkAt = 0
  private tipAmp = 0
  private followers: { o: THREE.Object3D; base: THREE.Vector3; amp: number }[] = []
  private haloRing: THREE.Object3D | null = null
  private charge: { el: Elem; marker: ChargeMarker; hand: 0 | 1 } | null = null
  readonly look: Look

  constructor(look: Look, seed = 1) {
    this.look = look
    this.phase = (seed * 2.399) % (Math.PI * 2)
    this.blinkAt = 1.4 + (seed % 3)
    const r = this.root
    this.body.rotation.y = Math.PI
    r.add(this.body)

    this.buildRobe()
    this.buildHead()
    this.buildHat()

    // Trimmer bell sleeves set outside the torso edge + thin dark inner shadow forearm + seamless SDF cartoon gloves.
    const sleeveMat = this.cloth(cloth(look.main, look.trim, 'plain', 0.17, 2), true)
    const innerArmMat = this.mat({ color: 0x0d0916, emissive: true })
    const gloveMat = this.mat({ color: look.gloveColor })
    const cuffMat = this.mat({ color: look.gloveColor, side: THREE.DoubleSide })
    const gloveTrimMat = this.mat({ color: look.trim })

    const mkArm = (side: 1 | -1): Arm => {
      const shoulder = new THREE.Vector3(side * 0.45, 1.84, -0.02)
      // Tailored shoulder cap blends the top of the sleeve neatly to the robe shoulder.
      const cap = new THREE.Mesh(SHOULDER_CAP_GEO, sleeveMat)
      cap.position.set(side * 0.42, 1.85, -0.02)
      r.add(cap)

      const sleeve = new THREE.Mesh(SLEEVE_GEO, sleeveMat)
      const forearm = new THREE.Mesh(FOREARM_GEO, innerArmMat)
      r.add(sleeve, forearm)

      const cuffRoot = new THREE.Group()
      cuffRoot.scale.setScalar(PALM)
      this.attachGloveCuff(cuffRoot, cuffMat, gloveTrimMat)
      // Smooth wrist ball seals the hinge between the forearm-aligned cuff and the tilting palm.
      cuffRoot.add(new THREE.Mesh(WRIST_JOINT_GEO, gloveMat))
      r.add(cuffRoot)

      const wristCrease = new THREE.Mesh(WRIST_CREASE_GEO, gloveMat)
      wristCrease.scale.setScalar(PALM)
      r.add(wristCrease)

      const handRoot = new THREE.Group()
      handRoot.scale.setScalar(PALM)
      const glove = createSculptedGlove(side, gloveMat)
      handRoot.add(glove.mesh)
      r.add(handRoot)

      return {
        shoulder,
        wrist: new THREE.Vector3(side * 0.72, 1.16, -0.16),
        fingers: new THREE.Vector3(0, -1, 0),
        palm: new THREE.Vector3(-side, 0, 0),
        sleeve,
        forearm,
        cuffRoot,
        wristCrease,
        handRoot,
        glove,
        pose: 'relaxed',
        side,
      }
    }
    this.arms = [mkArm(-1), mkArm(1)]
    for (const p of [this.root, this.body, this.head, ...this.eyes.children]) this.joinStill(p)
    for (const a of this.arms) this.joinStill(a.cuffRoot, true)
    this.update(0, 0)
  }

  // ----- helpers -----
  /** Joins the parts under `parent` that never move on their own, so a wizard is a few draws instead of dozens: plain
   *  colours become one mesh (each part's colour baked into its vertices), and cloth parts that share a material
   *  become one. `double`: closed parts join the two-sided ones too. */
  private joinStill(parent: THREE.Object3D, double = false) {
    const moving = new Set<THREE.Object3D>(this.followers.map((f) => f.o))
    if (this.haloRing) moving.add(this.haloRing)
    for (const a of this.arms) for (const o of [a.sleeve, a.forearm, a.wristCrease]) moving.add(o)
    type Plain = THREE.MeshBasicMaterial & { flatShading?: boolean }
    const sets = new Map<string, { o: THREE.Mesh; mat: Plain }[]>()
    for (const o of parent.children) {
      if (!(o instanceof THREE.Mesh) || o.children.length || moving.has(o) || o instanceof THREE.SkinnedMesh) continue
      const mat = o.material as Plain
      if (mat.transparent || mat.vertexColors) continue
      o.updateMatrix()
      const still = o.matrix.equals(STILL)
      const swaying = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') // its shader bends the part's own coordinates
      if (swaying && !still) continue
      const key = mat.map || swaying ? `m${mat.uuid}` : `c${mat.type} ${double ? THREE.DoubleSide : mat.side} ${!!mat.flatShading}`
      const set = sets.get(key)
      if (set) set.push({ o, mat })
      else sets.set(key, [{ o, mat }])
    }
    for (const [key, set] of sets) {
      if (set.length < 2) continue
      const plain = key[0] === 'c'
      const geos = set.map(({ o, mat }) => {
        const g = new THREE.BufferGeometry()
        const n = o.geometry.attributes.position.count
        for (const k of plain ? ['position', 'normal'] : ['position', 'normal', 'uv']) g.setAttribute(k, o.geometry.attributes[k].clone())
        g.setIndex(o.geometry.index ? [...o.geometry.index.array] : Array.from({ length: n }, (_, i) => i))
        if (plain) {
          const c = new Float32Array(n * 3)
          for (let i = 0; i < n; i++) mat.color.toArray(c, i * 3)
          g.setAttribute('color', new THREE.BufferAttribute(c, 3))
        }
        return g.applyMatrix4(o.matrix)
      })
      const joined = this.geo(mergeGeometries(geos))
      let mat: THREE.Material = set[0].mat
      if (plain) {
        const m = (mat = set[0].mat.clone())
        ;(m as Plain).color.set(0xffffff)
        m.vertexColors = true
        if (double) m.side = THREE.DoubleSide
        this.disposables.push(m)
      }
      for (const { o } of set) parent.remove(o)
      parent.add(new THREE.Mesh(joined, mat))
    }
  }
  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposables.push(g)
    return g
  }
  mat(p: { color?: THREE.ColorRepresentation; map?: THREE.Texture; side?: THREE.Side; emissive?: boolean; flat?: boolean }) {
    let m: THREE.Material
    if (p.emissive) m = new THREE.MeshBasicMaterial({ color: p.color, side: p.side ?? THREE.FrontSide })
    else if (toon)
      m = new THREE.MeshToonMaterial({
        color: p.color ?? 0xffffff,
        map: p.map ?? null,
        gradientMap: TOON_RAMP,
        side: p.side ?? THREE.FrontSide,
      })
    else
      m = new THREE.MeshStandardMaterial({
        color: p.color ?? 0xffffff,
        map: p.map ?? null,
        roughness: 0.84,
        flatShading: !!p.flat,
        side: p.side ?? THREE.FrontSide,
      })
    this.disposables.push(m)
    return m
  }
  cloth(tex: THREE.Texture, double = false, repeat = 1) {
    let map = tex
    if (repeat !== 1) {
      map = tex.clone()
      map.repeat.x = repeat
      this.disposables.push(map)
    }
    const m = this.mat({ map, side: double ? THREE.DoubleSide : THREE.FrontSide }) as THREE.MeshToonMaterial | THREE.MeshStandardMaterial
    this.clothMats.push(m)
    return m
  }
  add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(this.geo(geo), mat)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  private addShared(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }

  /** Attaches the stylized glove cuff cleanly wrapping around the wrist of the SDF-sculpted glove. */
  private attachGloveCuff(handRoot: THREE.Group, gloveMat: THREE.Material, trimMat: THREE.Material) {
    if (this.look.gloveStyle === 'gauntlet') {
      handRoot.add(new THREE.Mesh(CUFF_GAUNTLET_GEO, gloveMat))
      handRoot.add(new THREE.Mesh(CUFF_TRIM_GEO, trimMat))
    } else if (this.look.gloveStyle === 'banded') {
      handRoot.add(new THREE.Mesh(CUFF_BAND_GEO, gloveMat))
      handRoot.add(new THREE.Mesh(CUFF_BAND_RING1, trimMat))
      handRoot.add(new THREE.Mesh(CUFF_BAND_RING2, trimMat))
    } else {
      handRoot.add(new THREE.Mesh(CUFF_BAND_GEO, gloveMat))
      for (let i = 0; i < 3; i++) {
        const w = new THREE.Mesh(CUFF_BAND_RING2, i === 1 ? trimMat : gloveMat)
        w.position.y = -0.14 + i * 0.085
        w.rotation.z = (i % 2 ? 1 : -1) * 0.14
        w.scale.set(1.06, 1.15, 1.06)
        handRoot.add(w)
      }
    }
  }

  // ----- uniform base robe + 7 element-specific garment additions -----
  private buildRobe() {
    const L = this.look
    const b = this.body

    // Uniform base bell-robe silhouette shared by ALL 7 wizards.
    const robeMat = this.cloth(cloth(L.main, L.trim, L.pattern, 0.13, 4), false, 2)
    const baseMesh = this.addShared(b, BASE_ROBE_GEO, robeMat)
    sway(baseMesh.material as THREE.Material, 'hem', 1.12, 0.0, 0.048, this.phase)

    const secMat = this.cloth(cloth(L.second, L.trim, 'plain', 0.18, 3), true, 1)
    const trimMat = this.mat({ color: L.trim })
    const beltMat = this.mat({ color: 0x3b261c })

    this.addShared(b, BELT_GEO, beltMat, 0, 1.15, 0)
    this.addShared(b, BUCKLE_GEO, trimMat, 0, 1.15, BELT_R + 0.012)

    if (L.robe === 'F') {
      const mantle = this.add(b, lathe([[0.58, 1.72], [0.51, 1.88], [0.42, 2.0], [0.26, 2.12]], 14, 24), secMat)
      sway(mantle.material as THREE.Material, 'hem', 2.0, 1.72, 0.018, this.phase + 0.8)
      for (const a of [0, 0.42, -0.42, Math.PI, Math.PI + 0.42, Math.PI - 0.42]) {
        const tip = this.add(b, new THREE.ConeGeometry(0.095, 0.2, 5), trimMat, Math.sin(a) * 0.54, 1.66, Math.cos(a) * 0.54)
        tip.rotation.x = Math.PI
        tip.rotation.y = a
      }
      this.add(b, lathe([[0.27, 2.04], [0.36, 2.2], [0.42, 2.34]], 8, 18, Math.PI - 1.3, 2.6), secMat)
      this.add(b, new THREE.OctahedronGeometry(0.1, 0), this.mat({ color: ELEM_COLOR.F, emissive: true }), 0, 1.88, 0.46)
    } else if (L.robe === 'I') {
      const mantle = this.add(b, lathe([[0.6, 1.72], [0.52, 1.87], [0.42, 1.99], [0.25, 2.12]], 12, 24), secMat)
      sway(mantle.material as THREE.Material, 'hem', 1.98, 1.72, 0.016, this.phase + 1.1)
      this.add(b, lathe([[0.29, 2.02], [0.46, 2.22], [0.58, 2.48]], 10, 18, Math.PI - 1.25, 2.5), this.cloth(cloth(L.second, L.trim, 'plain', 0.28, 2), true))
      const crystalMat = this.mat({ color: 0xc2eeff, flat: true })
      for (const s of [-1, 1]) {
        const c1 = this.add(b, new THREE.OctahedronGeometry(0.14, 0), crystalMat, s * 0.42, 2.08, -0.02)
        c1.scale.set(0.65, 1.4, 0.65)
        c1.rotation.z = s * -0.38
        const c2 = this.add(b, new THREE.OctahedronGeometry(0.095, 0), trimMat, s * 0.5, 1.98, 0.06)
        c2.scale.set(0.6, 1.15, 0.6)
        c2.rotation.z = s * -0.65
      }
    } else if (L.robe === 'W') {
      const cape = this.add(
        b,
        lathe([[1.02, 0.08], [0.84, 0.62], [0.64, 1.22], [0.57, 1.72], [0.47, 1.97], [0.28, 2.12]], 22, 22, Math.PI - 1.5, 3.0),
        this.cloth(cloth(L.second, L.trim, 'W', 0.12, 3), true),
      )
      sway(cape.material as THREE.Material, 'hem', 1.65, 0.08, 0.068, this.phase + 1.6)
      const shawl = this.add(b, new THREE.TorusGeometry(0.35, 0.105, 10, 24), secMat, 0, 2.01, 0.02)
      shawl.rotation.x = Math.PI / 2 + 0.14
      shawl.scale.set(1.18, 1.0, 0.85)
      this.add(b, new THREE.SphereGeometry(0.09, 12, 10), this.mat({ color: 0xbef5ff, emissive: true }), 0, 1.93, 0.43)
    } else if (L.robe === 'E') {
      const tabardMat = this.cloth(cloth(L.second, L.trim, 'E', 0.16, 2), true)
      const tabard = this.add(b, lathe([[0.93, 0.14], [0.81, 0.5], [0.64, 0.88], [0.51, 1.16]], 14, 10, -0.34, 0.68), tabardMat)
      sway(tabard.material as THREE.Material, 'hem', 1.15, 0.14, 0.032, this.phase + 0.4)
      const stoneMat = this.mat({ color: L.second, flat: true })
      for (const s of [-1, 1]) {
        const p1 = this.add(b, new RoundedBoxGeometry(0.25, 0.11, 0.28, 2, 0.035), stoneMat, s * 0.35, 2.07, -0.02)
        p1.rotation.z = s * -0.28
        const p2 = this.add(b, new RoundedBoxGeometry(0.21, 0.09, 0.25, 2, 0.03), trimMat, s * 0.42, 1.99, -0.02)
        p2.rotation.z = s * -0.42
      }
      // Belt pouches tucked snugly at the front-hip so idle hands clear them from both front and side views.
      for (const s of [-1, 1]) {
        const pouch = this.add(b, new RoundedBoxGeometry(0.14, 0.18, 0.11, 2, 0.028), beltMat, s * 0.31, 1.08, 0.37)
        pouch.rotation.y = s * 0.68
      }
    } else if (L.robe === 'L') {
      const capelet = this.add(
        b,
        lathe([[0.76, 1.32], [0.63, 1.6], [0.51, 1.85], [0.42, 1.99], [0.26, 2.12]], 16, 20, Math.PI - 1.5, 3.0),
        secMat,
      )
      sway(capelet.material as THREE.Material, 'hem', 1.95, 1.32, 0.04, this.phase + 2.1)
      for (const s of [-1, 1]) {
        const fin = this.add(b, new THREE.ConeGeometry(0.12, 0.38, 4), trimMat, s * 0.46, 2.08, -0.04)
        fin.rotation.z = s * -0.82
        fin.scale.set(0.6, 1, 1.15)
      }
      const sash = this.add(b, new THREE.TorusGeometry(0.49, 0.045, 6, 28), trimMat, 0, 1.56, 0.01)
      sash.rotation.set(Math.PI / 2, 0.72, 0)
      sash.scale.set(1.02, 1.0, 1.15)
    } else if (L.robe === 'A') {
      const mantle = this.add(b, lathe([[0.56, 1.78], [0.49, 1.92], [0.4, 2.02], [0.25, 2.12]], 12, 26), this.cloth(cloth(L.second, L.trim, 'plain', 0.24, 2), true))
      sway(mantle.material as THREE.Material, 'hem', 2.02, 1.78, 0.015, this.phase + 0.5)
      for (const s of [-1, 1]) {
        const w = this.add(b, new RoundedBoxGeometry(0.25, 0.09, 0.2, 2, 0.035), trimMat, s * 0.41, 2.08, -0.08)
        w.rotation.set(0.18, s * -0.25, s * 0.38)
      }
      const stoleMat = this.cloth(cloth(L.second, L.trim, 'A', 0.18, 1), true)
      sway(stoleMat, 'hem', 1.16, 0.16, 0.036, this.phase + 0.6)
      for (const s of [-1, 1]) {
        this.add(b, lathe([[0.93, 0.16], [0.8, 0.52], [0.63, 0.88], [0.5, 1.18]], 12, 6, s * 0.24 - 0.1, 0.2), stoleMat)
      }
      this.add(b, new THREE.TorusGeometry(0.085, 0.022, 8, 20), trimMat, 0, 1.92, 0.46)
    } else {
      const cape = this.add(
        b,
        lathe([[1.0, 0.12], [0.84, 0.65], [0.64, 1.26], [0.56, 1.72], [0.46, 1.98], [0.27, 2.12]], 20, 18, Math.PI - 1.5, 3.0),
        this.cloth(cloth(L.second, L.trim, 'U', 0.1, 3), true),
      )
      sway(cape.material as THREE.Material, 'hem', 1.65, 0.12, 0.062, this.phase + 2.4)
      this.add(b, lathe([[0.3, 2.0], [0.52, 2.24], [0.64, 2.52]], 10, 14, Math.PI - 1.35, 2.7), this.cloth(cloth(L.second, L.trim, 'plain', 0.25, 2), true))
      for (const s of [-1, 1]) {
        const pt = this.add(b, new THREE.ConeGeometry(0.12, 0.28, 5), secMat, s * 0.48, 1.96, -0.06)
        pt.rotation.x = Math.PI
        pt.rotation.z = s * 0.28
      }
      this.add(b, new THREE.TorusGeometry(0.09, 0.02, 6, 18), this.mat({ color: ELEM_COLOR.U, emissive: true }), 0, 1.88, 0.45)
    }
  }

  // ----- uniform deep-shadow head + glowing eyes (no face, no skin) -----
  private buildHead() {
    const L = this.look
    const h = this.head
    h.position.y = 2.45
    this.body.add(h)
    const R = HEAD_R

    const voidMat = this.mat({ color: 0x0d0916, emissive: true })
    const head = this.addShared(h, HEAD_GEO, voidMat)
    head.scale.set(1, 0.96, 0.97)
    this.addShared(h, NECK_GEO, voidMat, 0, -0.34, 0)

    const onFace = (o: THREE.Object3D, az: number, el: number, out = 1) => {
      const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
      o.position.copy(d).multiplyScalar(R * out)
      o.quaternion.setFromUnitVectors(FWD, d)
      return o
    }

    h.add(this.eyes)
    const glowMat = this.mat({ color: L.eyeColor, emissive: true })
    const coreMat = this.mat({ color: new THREE.Color(L.eyeColor).lerp(new THREE.Color(0xffffff), 0.55), emissive: true })

    for (const s of [-1, 1]) {
      const e = new THREE.Group()
      onFace(e, s * 0.31, -0.02, 0.99)
      this.eyes.add(e)
      const disc = (rx: number, ry: number, m: THREE.Material, z = 0) => {
        const o = this.addShared(e, EYE_SPHERE_GEO, m, 0, 0, z)
        o.scale.set(rx, ry, Math.min(rx, ry) * 0.3)
        return o
      }
      if (L.eyes === 'oval') {
        disc(0.056, 0.088, glowMat)
        disc(0.028, 0.046, coreMat, 0.012)
      } else if (L.eyes === 'keen') {
        const o = disc(0.075, 0.048, glowMat)
        o.rotation.z = s * -0.26
        const c = disc(0.036, 0.022, coreMat, 0.01)
        c.rotation.z = s * -0.26
      } else if (L.eyes === 'round') {
        disc(0.078, 0.078, glowMat)
        disc(0.038, 0.038, coreMat, 0.012)
      } else if (L.eyes === 'happy') {
        const arc = this.addShared(e, EYE_HAPPY_GEO, glowMat)
        arc.position.y = -0.02
      } else {
        disc(0.082, 0.034, glowMat)
        disc(0.044, 0.016, coreMat, 0.008)
      }
    }
  }

  // ----- 7 element-specific hats -----
  private buildHat() {
    const L = this.look
    if (L.hat === 'none') return
    const h = this.head
    const hatTex = cloth(L.main, L.trim, L.pattern === 'plain' ? 'plain' : L.pattern, 0.0, 3)
    const hatMat = this.cloth(hatTex)
    const brimMat = this.cloth(cloth(L.main, L.trim, 'plain', 0, 6), true)
    const trimMat = this.mat({ color: L.trim })
    const brim = (ctrl: [number, number][], seg = 36) => this.add(h, new THREE.LatheGeometry(ctrl.map(([r, y]) => V2(r, y)), seg), brimMat)
    const tube = (pts: [number, number, number][], r0: number, power: number, amp: number, rad = 16) => {
      const m = this.add(h, taperTube(pts, r0, power, 24, rad), hatMat)
      const top = pts[pts.length - 1][1]
      sway(hatMat, 'tip', top * 0.35, top, amp, this.phase)
      this.tipAmp = amp
      return m
    }
    const follow = (o: THREE.Object3D) => this.followers.push({ o, base: o.position.clone(), amp: this.tipAmp })
    const band = (y: number, r0: number, r1: number, hgt: number) =>
      this.add(h, new THREE.CylinderGeometry(r1, r0, hgt, 28, 1, true), this.mat({ color: L.trim, side: THREE.DoubleSide }), 0, y, 0)

    if (L.hat === 'F') {
      brim([[0.38, 0.2], [0.64, 0.19], [0.88, 0.26], [0.9, 0.22], [0.64, 0.15], [0.38, 0.16]])
      const tip: [number, number, number] = [0.38, 1.38, -0.18]
      tube([[0, 0.17, 0], [0, 0.62, -0.02], [0.05, 0.96, -0.09], [0.26, 1.18, -0.16], tip], 0.43, 0.88, 0.06)
      band(0.24, 0.425, 0.405, 0.13)
      this.add(h, new RoundedBoxGeometry(0.16, 0.14, 0.045, 2, 0.02), this.mat({ color: 0xffc14a }), 0, 0.24, 0.43)
      const fTipMat = new THREE.MeshBasicMaterial({ vertexColors: true })
      flameDance(fTipMat)
      this.disposables.push(fTipMat)
      const fTip = new THREE.Mesh(flameGeo(), fTipMat)
      fTip.position.set(tip[0], tip[1] + 0.07, tip[2])
      fTip.scale.setScalar(0.55)
      h.add(fTip)
      follow(fTip)
    } else if (L.hat === 'I') {
      brim([[0.38, 0.2], [0.6, 0.2], [0.76, 0.27], [0.77, 0.24], [0.6, 0.16], [0.38, 0.16]], 8)
      const tip: [number, number, number] = [0.04, 1.72, -0.06]
      tube([[0, 0.17, 0], [0, 0.65, 0], [-0.08, 1.08, 0.02], [0.08, 1.44, -0.02], tip], 0.41, 0.95, 0.055, 8)
      band(0.24, 0.405, 0.375, 0.14)
      const gem = this.add(h, new THREE.OctahedronGeometry(0.12, 0), this.mat({ color: 0xaef2ff, emissive: true }), tip[0], tip[1] + 0.12, tip[2])
      gem.scale.set(0.65, 1.45, 0.65)
      follow(gem)
    } else if (L.hat === 'W') {
      // Wide wavy brim raised slightly so it frames the glowing eyes and never blocks the charging water droplet!
      brim([[0.38, 0.2], [0.68, 0.19], [0.92, 0.11], [0.94, 0.07], [0.68, 0.14], [0.38, 0.15]])
      const end: [number, number, number] = [0.54, 0.72, 0.06]
      tube([[0, 0.17, 0], [0, 0.56, 0], [0.1, 0.87, 0.03], [0.35, 0.92, 0.05], end], 0.44, 0.68, 0.07)
      band(0.23, 0.43, 0.41, 0.11)
      const pearlMat = this.mat({ color: 0xdff8ff, emissive: true })
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        this.addShared(h, WATER_PEARL_GEO, pearlMat, Math.sin(a) * 0.435, 0.23, Math.cos(a) * 0.435)
      }
      follow(this.add(h, new THREE.SphereGeometry(0.075, 10, 8), this.mat({ color: 0x7ce0ff, emissive: true }), end[0], end[1] - 0.05, end[2]))
    } else if (L.hat === 'E') {
      brim([[0.38, 0.19], [0.66, 0.19], [0.88, 0.16], [0.9, 0.11], [0.66, 0.13], [0.38, 0.14]], 10)
      this.add(h, lathe([[0.43, 0.16], [0.4, 0.55], [0.34, 0.88], [0.22, 1.05], [0.001, 1.09]], 12, 8), hatMat)
      sway(hatMat, 'tip', 0.5, 1.08, 0.02, this.phase)
      band(0.25, 0.425, 0.41, 0.16)
      this.add(h, new RoundedBoxGeometry(0.18, 0.16, 0.06, 2, 0.025), trimMat, 0, 0.25, 0.43)
      const sprig = this.add(h, new THREE.ConeGeometry(0.08, 0.26, 5), this.mat({ color: 0x62a84b }), 0.36, 0.42, 0.26)
      sprig.rotation.set(0.2, 0.2, -0.55)
    } else if (L.hat === 'L') {
      brim([[0.38, 0.2], [0.62, 0.21], [0.84, 0.3], [0.86, 0.26], [0.62, 0.16], [0.38, 0.16]], 12)
      const tip: [number, number, number] = [0.24, 1.72, -0.08]
      tube([[0, 0.17, 0], [-0.04, 0.56, 0], [0.24, 0.92, -0.02], [-0.14, 1.32, -0.05], tip], 0.42, 0.92, 0.065, 10)
      band(0.24, 0.415, 0.39, 0.13)
      const spark = this.add(h, new THREE.OctahedronGeometry(0.13, 0), this.mat({ color: ELEM_COLOR.L, emissive: true }), tip[0], tip[1] + 0.1, tip[2])
      spark.scale.set(1.0, 1.35, 0.55)
      follow(spark)
    } else if (L.hat === 'A') {
      brim([[0.38, 0.2], [0.62, 0.21], [0.82, 0.31], [0.84, 0.27], [0.62, 0.17], [0.38, 0.16]])
      tube([[0, 0.17, 0], [0, 0.52, -0.01], [0.02, 0.82, -0.03], [0.05, 1.02, -0.05]], 0.41, 0.92, 0.025)
      band(0.24, 0.41, 0.39, 0.14)
      const halo = this.add(h, new THREE.TorusGeometry(0.42, 0.038, 10, 32), this.mat({ color: 0xffe478, emissive: true }), 0.03, 1.26, -0.04)
      halo.rotation.x = Math.PI / 2 - 0.1
      this.haloRing = halo
    } else {
      const hood = this.cloth(cloth(L.main, L.trim, 'plain', 0, 4), true)
      const open = 1.65
      const shell = this.add(
        h,
        new THREE.SphereGeometry(0.54, 28, 18, Math.PI / 2 + open / 2, Math.PI * 2 - open, 0, Math.PI * 0.72),
        hood,
        0,
        0.04,
        -0.04,
      )
      shell.scale.set(1.02, 1.06, 1.08)
      this.add(h, taperTube([[0, 0.4, -0.28], [0, 0.32, -0.6], [0, 0.02, -0.82]], 0.24, 1.0, 12, 12), hood)
      const rim = this.add(h, new THREE.TorusGeometry(0.48, 0.038, 6, 28, Math.PI * 1.28), trimMat, 0, -0.02, 0.21)
      rim.rotation.set(0, 0, -Math.PI * 0.14)
      rim.scale.z = 0.5
      const hornMat = this.mat({ color: L.trim })
      for (const s of [-1, 1]) {
        this.add(
          h,
          taperTube(
            [
              [s * 0.32, 0.36, 0.05],
              [s * 0.52, 0.56, -0.02],
              [s * 0.44, 0.84, -0.14],
            ],
            0.075,
            0.9,
            10,
            8,
          ),
          hornMat,
        )
      }
    }
  }

  // ----- posing & charge marker -----
  /** Puts the wrist at `wrist` (clamped to arm reach), fingers toward `fingers`, palm facing `palm`. Root frame. */
  setArm(i: 0 | 1, wrist: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3) {
    const a = this.arms[i]
    a.wrist.copy(wrist)
    a.fingers.copy(fingers).normalize()
    a.palm.copy(palm).normalize()
  }

  setPose(i: 0 | 1, pose: HandPose) {
    this.arms[i].pose = pose
  }

  /** Shows or clears a floating elemental charge marker over the chosen hand (default left charging hand = 0). */
  setCharge(el: Elem | null, hand: 0 | 1 = 0) {
    if (this.charge?.el === el && this.charge?.hand === hand) return
    if (this.charge) {
      this.charge.marker.dispose()
      this.charge = null
    }
    if (el) {
      const marker = makeChargeMarker(el)
      this.root.add(marker.group)
      this.charge = { el, marker, hand }
    }
  }

  /** Idle motion, blinking, hat sway, glove skinning and charge marker animation. Call once per frame with seconds. */
  update(t: number, dt: number) {
    TIME.value = t
    const tt = t + this.phase
    this.body.position.y = Math.sin(tt * 2) * 0.018
    this.head.rotation.z = Math.sin(tt * 0.9) * 0.038
    this.head.rotation.x = Math.sin(tt * 0.7) * 0.028

    if (this.look.eyes !== 'happy') {
      if (t > this.blinkAt + 0.12) this.blinkAt = t + 2.4 + ((Math.sin(tt * 12.9898) + 1) * 43758.5453) % 2.6
      this.eyes.scale.y = t > this.blinkAt ? 0.1 : 1
    }

    for (const f of this.followers) {
      f.o.position.copy(f.base)
      f.o.position.x += Math.sin(tt * 1.6) * f.amp
      f.o.position.z += Math.sin(tt * 1.1 + 1.0) * f.amp * 0.55
    }
    if (this.haloRing) {
      this.haloRing.position.y = 1.26 + Math.sin(tt * 2.4) * 0.035
      this.haloRing.rotation.z = Math.sin(tt * 1.3) * 0.06
    }

    for (let idx = 0; idx < 2; idx++) {
      const a = this.arms[idx]
      const toWrist = this.tmpA.copy(a.wrist).sub(a.shoulder)
      const len = Math.min(toWrist.length(), ARM_LEN)
      const dir = toWrist.normalize()
      const wrist = this.tmpB.copy(a.shoulder).addScaledVector(dir, len)
      const cuff = this.tmpC.copy(a.shoulder).addScaledVector(dir, len * SLEEVE_LEN)

      a.sleeve.position.copy(cuff)
      a.sleeve.quaternion.setFromUnitVectors(UP, this.tmpD.copy(dir).negate())
      a.sleeve.scale.set(1, len * SLEEVE_LEN, 1)

      // Thin dark shadow forearm stops cleanly inside the glove cuff (so the glove wraps around the wrist, never vice versa).
      a.forearm.position.copy(a.shoulder)
      a.forearm.quaternion.setFromUnitVectors(UP, dir)
      a.forearm.scale.set(1, Math.max(0.05, len - 0.045), 1)

      // Glove cuff stays coaxially aligned with the forearm (`dir`), so the glove entrance always connects naturally to the arm!
      a.cuffRoot.position.copy(wrist)
      a.cuffRoot.quaternion.setFromUnitVectors(UP, dir)

      // Right-handed hand frame: y along fingers, z out of palm, x = y × z (+x is right thumb, -x is left thumb).
      const y = this.tmpD.copy(a.fingers)
      const z = this.tmpE.copy(a.palm).addScaledVector(y, -a.palm.dot(y)).normalize()
      const x = this.tmpF.crossVectors(y, z)
      this.tmpM.makeBasis(x, y, z)
      a.handRoot.position.copy(wrist)
      a.handRoot.quaternion.setFromRotationMatrix(this.tmpM)

      // Smooth leather wrist crease bisects the forearm axis and hand axis at the bend.
      this.tmpG.copy(dir).add(y).normalize()
      a.wristCrease.position.copy(wrist).addScaledVector(this.tmpG, PALM * 0.04)
      a.wristCrease.quaternion.setFromUnitVectors(UP, this.tmpG)

      a.glove.setPose(a.pose, dt)

      if (this.charge && this.charge.hand === idx) {
        const m = this.charge.marker.group
        m.position
          .copy(wrist)
          .addScaledVector(y, PALM * 0.65)
          .addScaledVector(z, PALM * 2.1)
        m.position.y += Math.sin(tt * 3.2) * 0.035
        m.scale.setScalar(0.86)
        this.charge.marker.update(t)
      }
    }
  }

  private tmpA = new THREE.Vector3()
  private tmpB = new THREE.Vector3()
  private tmpC = new THREE.Vector3()
  private tmpD = new THREE.Vector3()
  private tmpE = new THREE.Vector3()
  private tmpF = new THREE.Vector3()
  private tmpG = new THREE.Vector3()
  private tmpM = new THREE.Matrix4()

  dispose() {
    this.setCharge(null)
    this.root.removeFromParent()
    for (const d of this.disposables) d.dispose()
  }
}
