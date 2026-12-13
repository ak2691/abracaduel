// Arena maps (Dec 12, audited & refined; mock: maps3d.html). Looks only: every map is the same platform in the
// same place, so no map changes gameplay or where anything sits on screen.
//
// References: Wizard101's dueling circles (a round stage, the world around it as a painted backdrop) and
// Hearthstone's boards (a calm middle where the cards play, busy detail only round the edge).
//
// Consistency & fairness:
// - 360-degree symmetrical framing across player and foe sides (battlements, towers, banners, mountains, pines,
//   volcanoes, basalt columns, headstones, iron fence, trees, and aurora surround both sides evenly).
// - Uses the same 4-step toon shading ramp as WizardModel so props and wizards share one storybook look.
// - Procedural textures are cached across map switches, flags wave in the vertex shader (zero CPU work), and
//   temporary merged geometries are disposed immediately.
import * as THREE from 'three'
import type { MapId } from '../protocol'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type { MapId }
export type MapDef = { id: MapId; name: string; mood: string }
export const MAPS: MapDef[] = [
  { id: 'tower', name: 'Skyreach Tower', mood: 'A stone duelling circle on a tower top at dusk, above a sea of clouds.' },
  { id: 'lake', name: 'Frozen Lake', mood: 'Blue-grey ice at night, pines and mountains, a faint aurora.' },
  { id: 'ember', name: 'Ember Ledge', mood: 'A basalt ledge over a far lava river, under ash and smoke.' },
  { id: 'grave', name: 'Moonlit Graveyard', mood: 'Mossy flagstones among headstones, mist and a pale moon.' },
]

/** The duel's middle (between you and the foe) and the platform's size: the same on every map. */
export const CENTER = new THREE.Vector3(-0.9, 0, -1.5)
export const PLATFORM_R = 15

const mkCanvas = (w: number, h: number) => {
  const c = (typeof document === 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas')) as HTMLCanvasElement
  c.width = w
  c.height = h
  return c
}
const rng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}
const col = (h: number) => new THREE.Color(h)
const hex = (c: THREE.Color) => `#${c.getHexString()}`
const shade = (h: number, k: number) => hex(col(h).multiplyScalar(k))

// Shared 4-step toon gradient ramp (matches wizardModel.ts so the arena and wizards share one shading style).
const TOON_RAMP = (() => {
  const d = new Uint8Array([92, 92, 92, 255, 162, 162, 162, 255, 224, 224, 224, 255, 255, 255, 255, 255])
  const t = new THREE.DataTexture(d, 4, 1)
  t.minFilter = THREE.NearestFilter
  t.magFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
})()

// Cached procedural textures (never disposed on map switch, eliminating rebuild hitches).
const texCache = new Map<string, THREE.CanvasTexture>()
const cachedTex = (key: string, make: () => THREE.CanvasTexture) => {
  const hit = texCache.get(key)
  if (hit) return hit
  const t = make()
  t.userData.cached = true
  texCache.set(key, t)
  return t
}

// ---------- sky: one dome, a three-stop gradient, optional stars and symmetric aurora ----------
function sky(top: number, mid: number, hor: number, o: { stars?: number; aurora?: boolean } = {}) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTop: { value: col(top) }, uMid: { value: col(mid) }, uHor: { value: col(hor) }, uStars: { value: o.stars ?? 0 }, uAur: { value: o.aurora ? 1 : 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uTop, uMid, uHor; uniform float uStars, uAur, uTime; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){
        float y = clamp(vD.y, -0.2, 1.0);
        vec3 c = y < 0.18 ? mix(uHor, uMid, smoothstep(-0.05, 0.18, y)) : mix(uMid, uTop, smoothstep(0.18, 0.75, y));
        if (uStars > 0.0) {
          vec3 g = floor(vD * 160.0);
          float s = step(0.996, h(g)) * smoothstep(0.1, 0.5, y);
          c += vec3(0.85, 0.9, 1.0) * s * uStars * (0.6 + 0.4 * sin(uTime * 1.5 + h(g + 1.0) * 40.0));
        }
        if (uAur > 0.0) {
          // Soft curtains high in the sky on BOTH north and south horizons (symmetric for player and foe cameras).
          float a = atan(vD.x, abs(vD.z));
          float band = smoothstep(0.28, 0.42, y) * (1.0 - smoothstep(0.55, 0.8, y));
          float wave = 0.5 + 0.5 * sin(a * 7.0 + sin(a * 3.0 + uTime * 0.15) * 2.0 + uTime * 0.1);
          float side = smoothstep(-1.5, -0.3, a) * (1.0 - smoothstep(0.3, 1.5, a));
          c += mix(vec3(0.15, 0.6, 0.45), vec3(0.35, 0.3, 0.7), vD.y) * band * wave * side * 0.22;
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const m = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 16), mat)
  m.renderOrder = -10
  return { m, u: mat.uniforms }
}

// ---------- floor textures (painted once and cached, 512 px) ----------
type FloorStyle = { base: number; jitter: number; line: number; kind: 'rings' | 'ice' | 'hex' | 'moss'; accent?: number }
function floorTex(f: FloorStyle, seed: number) {
  return cachedTex(`floor:${f.kind}:${f.base}:${f.accent ?? 0}:${seed}`, () => {
    const S = 512
    const c = mkCanvas(S, S)
    const g = c.getContext('2d')!
    const r = rng(seed)
    g.fillStyle = hex(col(f.base))
    g.fillRect(0, 0, S, S)
    const C = S / 2
    const tone = (k = 1) => shade(f.base, k * (1 - f.jitter / 2 + r() * f.jitter))
    if (f.kind === 'rings' || f.kind === 'moss') {
      const rings = [0, 35, 75, 112, 150, 188, 225, 256]
      for (let i = 1; i < rings.length; i++) {
        const r0 = rings[i - 1]
        const r1 = rings[i]
        const n = i === 1 ? 1 : Math.round((Math.PI * 2 * r1) / 55)
        const off = r() * Math.PI
        for (let j = 0; j < n; j++) {
          const a0 = off + (j / n) * Math.PI * 2
          const a1 = off + ((j + 1) / n) * Math.PI * 2
          g.beginPath()
          g.arc(C, C, r1, a0, a1)
          g.arc(C, C, r0, a1, a0, true)
          g.closePath()
          g.fillStyle = tone()
          g.fill()
          g.strokeStyle = shade(f.base, 0.62)
          g.lineWidth = 2.5
          g.stroke()
        }
      }
      for (let i = 0; i < 160; i++) {
        g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'
        g.beginPath()
        g.arc(r() * S, r() * S, 4 + r() * 20, 0, Math.PI * 2)
        g.fill()
      }
      if (f.kind === 'moss' && f.accent !== undefined) {
        const m = col(f.accent)
        for (let i = 0; i < 300; i++) {
          const a = r() * Math.PI * 2
          const d = 60 + r() * 195
          g.fillStyle = `rgba(${(m.r * 255) | 0},${(m.g * 255) | 0},${(m.b * 255) | 0},${0.12 + r() * 0.2})`
          g.beginPath()
          g.ellipse(C + Math.cos(a) * d, C + Math.sin(a) * d, 2 + r() * 9, 1.5 + r() * 4.5, a, 0, Math.PI * 2)
          g.fill()
        }
      }
    } else if (f.kind === 'hex') {
      const R = 17
      const w = Math.sqrt(3) * R
      for (let y = -1; y * R * 1.5 < S + R; y++)
        for (let x = -1; x * w < S + w; x++) {
          const cx = x * w + (y % 2 ? w / 2 : 0)
          const cy = y * R * 1.5
          g.beginPath()
          for (let k = 0; k < 6; k++) {
            const a = Math.PI / 6 + (k * Math.PI) / 3
            g.lineTo(cx + Math.cos(a) * (R - 1), cy + Math.sin(a) * (R - 1))
          }
          g.closePath()
          g.fillStyle = tone()
          g.fill()
          g.strokeStyle = shade(f.base, 0.55)
          g.lineWidth = 2
          g.stroke()
        }
    } else {
      for (let i = 0; i < 70; i++) {
        g.fillStyle = r() < 0.6 ? 'rgba(220,235,255,0.05)' : 'rgba(10,25,45,0.07)'
        g.beginPath()
        g.ellipse(r() * S, r() * S, 15 + r() * 60, 10 + r() * 35, r() * 3, 0, Math.PI * 2)
        g.fill()
      }
      g.strokeStyle = 'rgba(225,240,255,0.34)'
      g.lineWidth = 1.1
      for (let i = 0; i < 24; i++) {
        let x = r() * S
        let y = r() * S
        let a = r() * Math.PI * 2
        g.beginPath()
        g.moveTo(x, y)
        for (let k = 0; k < 9; k++) {
          a += (r() - 0.5) * 1.2
          x += Math.cos(a) * 15
          y += Math.sin(a) * 15
          g.lineTo(x, y)
        }
        g.stroke()
      }
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  })
}

// ---------- ambient particles: one Points, moved in the shader (no per-frame CPU work) ----------
function motes(o: { n: number; color: number; size: number; fall: number; area: number; height: number; drift: number; glow?: boolean }, seed: number) {
  const r = rng(seed)
  const pos = new Float32Array(o.n * 3)
  const ph = new Float32Array(o.n)
  for (let i = 0; i < o.n; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * o.area
    pos.set([CENTER.x + Math.cos(a) * d, r() * o.height, CENTER.z + Math.sin(a) * d], i * 3)
    ph[i] = r() * 100
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('ph', new THREE.BufferAttribute(ph, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: o.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: { value: 0 }, uC: { value: col(o.color) }, uS: { value: o.size }, uF: { value: o.fall }, uH: { value: o.height }, uD: { value: o.drift } },
    vertexShader: `attribute float ph; uniform float uTime, uS, uF, uH, uD; varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(p.y - uF * uTime + ph, uH);
        p.x += sin(uTime * 0.5 + ph) * uD;
        p.z += cos(uTime * 0.4 + ph * 1.3) * uD;
        vA = smoothstep(0.0, 1.5, p.y) * smoothstep(uH, uH - 2.0, p.y) * (0.6 + 0.4 * sin(uTime * 2.0 + ph * 7.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = min(uS * (300.0 / max(0.5, -mv.z)), 18.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uC; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = vA * smoothstep(1.0, 0.2, d); if (a < 0.01) discard; gl_FragColor = vec4(uC, a * 0.8); }`,
  })
  const p = new THREE.Points(geo, mat)
  p.frustumCulled = false
  return { p, u: mat.uniforms }
}

// ---------- helpers for props ----------
/** Toon material matching WizardModel's 4-step painted shading. */
const toon = (c: number, o: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: TOON_RAMP, ...o })

/** n copies of a mesh placed by `at(i, m)` (one draw call). */
function inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, at: (i: number, o: THREE.Object3D) => void) {
  const m = new THREE.InstancedMesh(geo, mat, n)
  const o = new THREE.Object3D()
  for (let i = 0; i < n; i++) {
    o.position.set(0, 0, 0)
    o.rotation.set(0, 0, 0)
    o.scale.set(1, 1, 1)
    at(i, o)
    o.updateMatrix()
    m.setMatrixAt(i, o.matrix)
  }
  return m
}
/** Points around the platform at radius d (from the centre). */
const around = (a: number, d: number, o: THREE.Object3D, y = 0) => o.position.set(CENTER.x + Math.cos(a) * d, y, CENTER.z + Math.sin(a) * d)

/** Merges temporary geometries and disposes the sources so nothing leaks. */
function mergeAndFree(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged
}

/** Vertex-shader wave for banners (zero per-frame CPU buffer updates). */
function waveBanner(mat: THREE.Material, uTime: { value: number }, phase: number) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime
    sh.uniforms.uPhase = { value: phase }
    sh.vertexShader =
      'uniform float uTime, uPhase;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.z += sin(uTime * 2.0 + transformed.y * 1.5 + uPhase) * 0.12 * (transformed.x + 0.65);`,
      )
  }
  mat.customProgramCacheKey = () => 'arena-banner-wave'
}

// ---------- the shared platform ----------
function platform(top: FloorStyle, side: number, rim: number, seed: number, shaftHeight = 3.5) {
  const g = new THREE.Group()
  const floor = new THREE.Mesh(new THREE.CircleGeometry(PLATFORM_R, 64), new THREE.MeshToonMaterial({ map: floorTex(top, seed), gradientMap: TOON_RAMP }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(CENTER.x, 0, CENTER.z)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_R, PLATFORM_R * 0.9, shaftHeight, 48, 1, true), toon(side))
  body.position.set(CENTER.x, -shaftHeight / 2, CENTER.z)
  // Full 360-degree ring of kerb stones round the edge.
  const n = 64
  const kerb = inst(new THREE.BoxGeometry(1.4, 0.35, 0.8), toon(rim), n, (i, o) => {
    const a = (i / n) * Math.PI * 2
    around(a, PLATFORM_R - 0.3, o, 0.12)
    o.rotation.y = -a + Math.PI / 2
  })
  g.add(floor, body, kerb)
  return g
}

export type Arena = { group: THREE.Group; fog: THREE.Fog; background: THREE.Color; hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight; update: (t: number) => void; dispose: () => void }

/** Builds a map. Add `group` to the scene and set scene.fog / scene.background from it. */
export function buildArena(id: MapId): Arena {
  const g = new THREE.Group()
  const uniforms: { value: number }[] = []
  const r = rng(id.length * 977 + 13)
  let fog: THREE.Fog
  let hemi: THREE.HemisphereLight
  let sun: THREE.DirectionalLight
  const addSky = (s: ReturnType<typeof sky>) => {
    g.add(s.m)
    uniforms.push(s.u.uTime)
  }
  const addMotes = (m: ReturnType<typeof motes>) => {
    g.add(m.p)
    uniforms.push(m.u.uTime)
  }
  const extra: ((t: number) => void)[] = []

  if (id === 'tower') {
    // Dusk: violet sky warming to a soft amber horizon, warm grey stone, a sea of clouds below.
    addSky(sky(0x2c2652, 0x5d4a78, 0xb98471, { stars: 0.5 }))
    fog = new THREE.Fog(0x7a5f78, 40, 110)
    hemi = new THREE.HemisphereLight(0xb7a8e0, 0x4a3a40, 1.15)
    sun = new THREE.DirectionalLight(0xffcf9e, 1.35)
    sun.position.set(-8, 9, -12)
    // Deeper tower shaft so in Orbit view it reads as a towering spire rather than a thin floating disc.
    g.add(platform({ base: 0x726a74, jitter: 0.16, line: 0, kind: 'rings' }, 0x5a5262, 0x857b86, 3, 12))

    // Symmetric 360-degree battlements all around the rim (1.4m height sits well below the 5m camera).
    const merlonCount = 20
    g.add(
      inst(new THREE.BoxGeometry(1.6, 1.4, 0.9), toon(0x6c6472), merlonCount, (i, o) => {
        const a = (i / merlonCount) * Math.PI * 2
        around(a, PLATFORM_R - 0.2, o, 0.7)
        o.rotation.y = -a + Math.PI / 2
      }),
    )

    // Distant wizard-tower spires (shaft + pointed conical roof) placed symmetrically on BOTH north & south arcs.
    const spireBody = new THREE.CylinderGeometry(1.4, 2.0, 1, 8).translate(0, 0.5, 0)
    const spireRoof = new THREE.ConeGeometry(2.1, 0.34, 8).translate(0, 1.17, 0)
    const spireGeo = mergeAndFree([spireBody, spireRoof])
    const spireHalf = 7
    const spireSpecs: [number, number, number, number][] = []
    for (let i = 0; i < spireHalf; i++) {
      const off = (i - (spireHalf - 1) / 2) * 0.32 + (r() - 0.5) * 0.08
      const dist = 66 + r() * 16
      const w = 1.0 + r() * 0.7
      const h = 15 + r() * 13
      // Mirror identically on both foe (-PI/2) and player (+PI/2) sides.
      spireSpecs.push([-Math.PI / 2 + off, dist, w, h])
      spireSpecs.push([Math.PI / 2 - off, dist, w, h])
    }
    g.add(
      inst(spireGeo, toon(0x4e4560), spireSpecs.length, (i, o) => {
        const [a, dist, w, h] = spireSpecs[i]
        around(a, dist, o, -13)
        o.scale.set(w, h, w)
      }),
    )

    // Sea of clouds below the tower, centered on CENTER so slow drift never wanders off-axis.
    const cloudTex = cachedTex('soft-puff', () => {
      const c = mkCanvas(64, 64)
      const x = c.getContext('2d')!
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32)
      gr.addColorStop(0, 'rgba(255,255,255,0.9)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = gr
      x.fillRect(0, 0, 64, 64)
      return new THREE.CanvasTexture(c)
    })
    const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex, color: 0xa98aa0, transparent: true, opacity: 0.62, depthWrite: false })
    const clouds = inst(new THREE.PlaneGeometry(1, 1), cloudMat, 36, (_i, o) => {
      const a = r() * Math.PI * 2
      const d = 20 + r() * 60
      o.position.set(Math.cos(a) * d, -6 - r() * 4, Math.sin(a) * d)
      o.rotation.x = -Math.PI / 2
      o.scale.set(16 + r() * 18, 9 + r() * 11, 1)
    })
    clouds.position.set(CENTER.x, 0, CENTER.z)
    g.add(clouds)
    extra.push((t) => (clouds.rotation.y = t * 0.004))

    // Four symmetric banners (two on foe side, two mirrored on player side, well outside both camera lanes).
    const uBannerTime = { value: 0 }
    uniforms.push(uBannerTime)
    const bannerSpots: [number, number, number][] = [
      [-9.5, -12, 0x6a3a8a],
      [8.2, -12, 0x2f5a8a],
      [-9.5, 9, 0x2f5a8a],
      [8.2, 9, 0x6a3a8a],
    ]
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 6, 6)
    const poleMat = toon(0x3e3640)
    g.add(
      inst(poleGeo, poleMat, bannerSpots.length, (i, o) => {
        o.position.set(bannerSpots[i][0], 3, bannerSpots[i][1])
      }),
    )
    const flagGeo = new THREE.PlaneGeometry(1.3, 3.2, 1, 6)
    for (const [bx, bz, c] of bannerSpots) {
      const fMat = toon(c, { side: THREE.DoubleSide })
      waveBanner(fMat, uBannerTime, bx + bz)
      const flag = new THREE.Mesh(flagGeo, fMat)
      flag.position.set(bx + 0.68, 4.2, bz)
      g.add(flag)
    }
    addMotes(motes({ n: 120, color: 0xffd9a8, size: 0.12, fall: -0.25, area: 22, height: 10, drift: 0.6, glow: true }, 5))
  } else if (id === 'lake') {
    // Night on a frozen lake: blue-grey ice, symmetric 360-degree pines, snow-capped mountains, and aurora.
    addSky(sky(0x182a4a, 0x2a4466, 0x4e6a88, { stars: 0.8, aurora: true }))
    fog = new THREE.Fog(0x34506c, 35, 105)
    hemi = new THREE.HemisphereLight(0xa8c4ff, 0x2a3446, 1.2)
    sun = new THREE.DirectionalLight(0xcfe0ff, 1.1)
    sun.position.set(6, 10, -8)
    g.add(platform({ base: 0x5d7489, jitter: 0.08, line: 0, kind: 'ice' }, 0x3e5670, 0xaebccb, 7))
    const lake = new THREE.Mesh(new THREE.CircleGeometry(82, 48), toon(0x2f4560))
    lake.rotation.x = -Math.PI / 2
    lake.position.set(CENTER.x, -0.05, CENTER.z)
    g.add(lake)

    // Pines placed all around 360 degrees (well outside both cameras at r = 30..55), merged into 1 two-tier cone geo (1 draw call).
    const pineGeo = mergeAndFree([
      new THREE.ConeGeometry(1.6, 4, 7).translate(0, 2, 0),
      new THREE.ConeGeometry(1.2, 3, 7).translate(0, 4.4, 0),
    ])
    const pineHalf = 34
    const pines: [number, number, number][] = []
    for (let i = 0; i < pineHalf; i++) {
      const a = -Math.PI + (i / pineHalf) * Math.PI + (r() - 0.5) * 0.06
      const d = 30 + r() * 24
      const s = 0.8 + r() * 0.8
      pines.push([a, d, s])
      pines.push([a + Math.PI, d, s])
    }
    g.add(
      inst(pineGeo, toon(0x2e5052), pines.length, (i, o) => {
        around(pines[i][0], pines[i][1], o, 0)
        o.scale.setScalar(pines[i][2])
      }),
    )

    // Snow drifts symmetrically around the shore.
    const driftHalf = 20
    const drifts: [number, number, number, number, number][] = []
    for (let i = 0; i < driftHalf; i++) {
      const a = -Math.PI + (i / driftHalf) * Math.PI + (r() - 0.5) * 0.1
      const d = 26 + r() * 28
      const sx = 4 + r() * 5
      const sy = 0.85 + r() * 0.55
      const sz = 3 + r() * 3
      drifts.push([a, d, sx, sy, sz])
      drifts.push([a + Math.PI, d, sx, sy, sz])
    }
    g.add(
      inst(new THREE.SphereGeometry(1, 10, 6), toon(0x93a8bc), drifts.length, (i, o) => {
        const [a, d, sx, sy, sz] = drifts[i]
        around(a, d, o, -0.4)
        o.scale.set(sx, sy, sz)
      }),
    )

    // Snow-capped mountains around BOTH north and south horizons (2 instanced draws: rock base + snow peak).
    const mtHalf = 10
    const mts: [number, number, number, number][] = []
    for (let i = 0; i < mtHalf; i++) {
      const off = (i - (mtHalf - 1) / 2) * 0.34
      const d = 75 + r() * 10
      const w = 14 + r() * 12
      const h = 18 + r() * 15
      mts.push([-Math.PI / 2 + off, d, w, h])
      mts.push([Math.PI / 2 - off, d, w, h])
    }
    g.add(
      inst(new THREE.ConeGeometry(1, 1, 6), toon(0x3a5068), mts.length, (i, o) => {
        const [a, d, w, h] = mts[i]
        around(a, d, o, h / 2 - 2)
        o.scale.set(w, h, w)
      }),
    )
    g.add(
      inst(new THREE.ConeGeometry(0.36, 0.36, 6), toon(0x9fb5c8), mts.length, (i, o) => {
        const [a, d, w, h] = mts[i]
        around(a, d, o, h * 0.82 - 1.9)
        o.scale.set(w, h, w)
      }),
    )
    addMotes(motes({ n: 260, color: 0xe6eeff, size: 0.1, fall: 0.6, area: 24, height: 12, drift: 0.5 }, 9))
  } else if (id === 'ember') {
    // Basalt ledge: mid-grey stone, symmetric 360-degree columns & volcanoes, far lava glow below.
    addSky(sky(0x3a2830, 0x5a3634, 0x8a5440, { stars: 0 }))
    fog = new THREE.Fog(0x5a3a36, 32, 100)
    hemi = new THREE.HemisphereLight(0xd0b0a8, 0x7a5040, 1.3)
    sun = new THREE.DirectionalLight(0xffc6a0, 1.2)
    sun.position.set(4, 10, -6)
    g.add(platform({ base: 0x5e5554, jitter: 0.22, line: 0, kind: 'hex' }, 0x433a3a, 0x6a605e, 11, 10))

    // Symmetric 360-degree basalt columns around the rim (heights 1..2.4m sit safely below both 5m cameras).
    const colHalf = 23
    const cols: [number, number][] = []
    for (let i = 0; i < colHalf; i++) {
      const a = -Math.PI + (i / colHalf) * Math.PI + (r() - 0.5) * 0.04
      const h = 0.9 + r() * 1.8
      cols.push([a, h])
      cols.push([a + Math.PI, h])
    }
    g.add(
      inst(new THREE.CylinderGeometry(0.75, 0.8, 1, 6), toon(0x6e625e), cols.length, (i, o) => {
        around(cols[i][0], PLATFORM_R + 0.4, o, 0)
        o.scale.set(1, cols[i][1] + 4, 1)
        o.position.y = o.scale.y / 2 - 4
      }),
    )

    // Far lava river below the cliff edge (softly glowing, out of the play area, slightly visible at cliff edges).
    const lavaMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      fog: false,
      vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vU;
        void main(){
          float w = sin(vU.x * 60.0 + uTime * 0.4) * 0.5 + sin(vU.x * 23.0 - uTime * 0.3 + vU.y * 9.0) * 0.5;
          vec3 c = mix(vec3(0.42, 0.12, 0.05), vec3(0.75, 0.32, 0.08), smoothstep(-0.2, 0.9, w));
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    uniforms.push(lavaMat.uniforms.uTime)
    const lava = new THREE.Mesh(new THREE.RingGeometry(24, 54, 64, 1), lavaMat)
    lava.rotation.x = -Math.PI / 2
    lava.position.set(CENTER.x, -11, CENTER.z)
    g.add(lava)

    // Symmetric volcanoes (truncated craters) on BOTH north and south horizons.
    const volHalf = 8
    const vols: [number, number, number, number][] = []
    for (let i = 0; i < volHalf; i++) {
      const off = (i - (volHalf - 1) / 2) * 0.38
      const d = 70 + r() * 12
      const w = 16 + r() * 10
      const h = 22 + r() * 18
      vols.push([-Math.PI / 2 + off, d, w, h])
      vols.push([Math.PI / 2 - off, d, w, h])
    }
    g.add(
      inst(new THREE.CylinderGeometry(0.18, 1, 1, 7), toon(0x553c38), vols.length, (i, o) => {
        const [a, d, w, h] = vols[i]
        around(a, d, o, h / 2 - 12)
        o.scale.set(w, h, w)
      }),
    )
    g.add(
      inst(new THREE.DodecahedronGeometry(1, 0), toon(0x5a4642), 32, (i, o) => {
        const a = (i / 32) * Math.PI * 2 + (r() - 0.5) * 0.12
        around(a, 22 + r() * 18, o, -6 - r() * 6)
        o.scale.set(3 + r() * 4, 4 + r() * 8, 3 + r() * 4)
      }),
    )
    addMotes(motes({ n: 200, color: 0xb0a6a2, size: 0.1, fall: 0.35, area: 24, height: 12, drift: 0.8 }, 13))
    addMotes(motes({ n: 50, color: 0xffa060, size: 0.09, fall: -0.6, area: 26, height: 12, drift: 0.9, glow: true }, 17))
  } else {
    // Moonlit graveyard: mossy flagstones, symmetric 360-degree headstones, iron fence, bare trees, and mist.
    addSky(sky(0x111a2c, 0x26364a, 0x45586a, { stars: 0.6 }))
    fog = new THREE.Fog(0x3a4a58, 30, 95)
    hemi = new THREE.HemisphereLight(0xb4c8e0, 0x2c3a30, 1.2)
    sun = new THREE.DirectionalLight(0xd6e2ff, 1.15)
    sun.position.set(-6, 12, -10)
    g.add(platform({ base: 0x646a64, jitter: 0.16, line: 0, kind: 'moss', accent: 0x5f7a4e }, 0x4a504a, 0x7a807a, 19))

    // Pale moon placed high to the upper-left so it never sits behind the top-right perf HUD or the foe's drawing.
    const moonTex = cachedTex('pale-moon', () => {
      const c = mkCanvas(128, 128)
      const x = c.getContext('2d')!
      const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64)
      gr.addColorStop(0, 'rgba(235,240,230,1)')
      gr.addColorStop(0.36, 'rgba(225,232,225,1)')
      gr.addColorStop(0.42, 'rgba(180,200,215,0.25)')
      gr.addColorStop(1, 'rgba(180,200,215,0)')
      x.fillStyle = gr
      x.fillRect(0, 0, 128, 128)
      return new THREE.CanvasTexture(c)
    })
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false }))
    moon.position.set(-18, 32, -72)
    moon.scale.setScalar(15)
    g.add(moon)

    // Headstones symmetrically around all 360 degrees outside the platform.
    const stoneHalf = 30
    const stones: [number, number, number, number, number, number][] = []
    for (let i = 0; i < stoneHalf; i++) {
      const a = -Math.PI + (i / stoneHalf) * Math.PI + (r() - 0.5) * 0.08
      const d = PLATFORM_R + 2.5 + r() * 13
      const rx = (r() - 0.5) * 0.22
      const ry = (r() - 0.5) * 0.5
      const rz = (r() - 0.5) * 0.18
      const sc = 0.8 + r() * 0.55
      stones.push([a, d, rx, ry, rz, sc])
      stones.push([a + Math.PI, d, rx, ry, rz, sc])
    }
    g.add(
      inst(new THREE.BoxGeometry(1, 1.6, 0.3), toon(0x6e746e), stones.length, (i, o) => {
        const [a, d, rx, ry, rz, sc] = stones[i]
        around(a, d, o, 0.7)
        o.rotation.set(rx, -a + Math.PI / 2 + ry, rz)
        o.scale.setScalar(sc)
      }),
    )

    // Full 360-degree wrought-iron fence ring (sits at r = 33, well behind both cameras).
    const barCount = 160
    g.add(
      inst(new THREE.BoxGeometry(0.08, 2.2, 0.08), toon(0x2e3236), barCount, (i, o) => {
        around((i / barCount) * Math.PI * 2, PLATFORM_R + 18, o, 1.1)
      }),
    )

    // Symmetric bare trees around all 360 degrees (merged into 1 draw call; temporary geometries properly freed).
    const treeAngles = [-2.4, -1.7, -1.0, -0.4, 0.3, 0.9, 1.7, 2.4, 2.9, -3.0]
    const barkMat = toon(0x3a3430)
    const trunkBase = new THREE.CylinderGeometry(0.25, 0.5, 6, 6)
    const branchBase = new THREE.CylinderGeometry(0.06, 0.16, 2.6, 5)
    const parts: THREE.BufferGeometry[] = []
    for (const a of treeAngles) {
      const t = new THREE.Group()
      const trunk = new THREE.Mesh(trunkBase, barkMat)
      trunk.position.y = 3
      t.add(trunk)
      for (let k = 0; k < 4; k++) {
        const b = new THREE.Mesh(branchBase, barkMat)
        b.position.set(0, 4 + k * 0.6, 0)
        b.rotation.set(0, (k * Math.PI) / 2 + r(), 0.7 + r() * 0.4)
        b.translateY(1.2)
        t.add(b)
      }
      around(a, PLATFORM_R + 10 + r() * 5, t)
      t.updateMatrixWorld(true)
      t.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) parts.push(m.geometry.clone().applyMatrix4(m.matrixWorld))
      })
    }
    trunkBase.dispose()
    branchBase.dispose()
    g.add(new THREE.Mesh(mergeAndFree(parts), barkMat))

    // Low mist banks centered on CENTER so gentle sway never drifts off-axis.
    const mistTex = cachedTex('soft-puff', () => {
      const c = mkCanvas(64, 64)
      const x = c.getContext('2d')!
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32)
      gr.addColorStop(0, 'rgba(255,255,255,0.9)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = gr
      x.fillRect(0, 0, 64, 64)
      return new THREE.CanvasTexture(c)
    })
    const mist = inst(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: mistTex, color: 0x8ea2b0, transparent: true, opacity: 0.3, depthWrite: false }), 28, (_i, o) => {
      const a = r() * Math.PI * 2
      const d = PLATFORM_R + 3 + r() * 16
      o.position.set(Math.cos(a) * d, 0.4 + r() * 0.5, Math.sin(a) * d)
      o.rotation.x = -Math.PI / 2
      o.scale.set(11 + r() * 9, 7 + r() * 5, 1)
    })
    mist.position.set(CENTER.x, 0, CENTER.z)
    g.add(mist)
    extra.push((t) => (mist.rotation.y = Math.sin(t * 0.05) * 0.05))
    addMotes(motes({ n: 70, color: 0xd8f08a, size: 0.09, fall: 0.05, area: 26, height: 5, drift: 1.2, glow: true }, 23))
  }
  g.add(hemi, sun)
  return {
    group: g,
    fog,
    background: fog.color.clone(),
    hemi,
    sun,
    update(t) {
      for (const u of uniforms) u.value = t
      for (const f of extra) f(t)
    },
    dispose() {
      const disposedGeos = new Set<THREE.BufferGeometry>()
      const disposedMats = new Set<THREE.Material>()
      g.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.geometry && !disposedGeos.has(m.geometry)) {
          disposedGeos.add(m.geometry)
          m.geometry.dispose()
        }
        const mats = (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) as THREE.Material[]
        for (const mt of mats) {
          if (disposedMats.has(mt)) continue
          disposedMats.add(mt)
          const map = (mt as THREE.MeshBasicMaterial).map
          if (map && !map.userData.cached) map.dispose()
          mt.dispose()
        }
      })
      g.removeFromParent()
    },
  }
}
