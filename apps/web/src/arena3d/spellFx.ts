// Spell visuals for the 3D arena (Dec 11), built in the dev mock (spells3d.html) and used by the game view.
// Every effect is written in one fixed layout (the mock's: you at YOU, the target at TARGET_G). The game
// plays each spell inside a frame (setFrame) that maps that layout onto the real caster and target, and
// particles are mapped the same way, so one effect works in any direction.
// Solid things (rocks, skull, reaper, phoenix, sword, wave) are Blender models (spellModels.ts); light, fire and
// smoke are code.
// Cost: geometries and materials are shared per spell; all particles go through two pooled Points.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { PAINTED, Rig, SOLID, phoenixMat } from './spellModels'
import { mkCanvas } from './threeShared'

// Where effects are added (the current frame), the camera (things that face you) and the frame's mapping.
let layer: THREE.Object3D = new THREE.Group()
let camera: THREE.Camera = new THREE.PerspectiveCamera()
let FRAME: THREE.Matrix4 | null = null
const FRAME3 = new THREE.Matrix3()
const EP = new THREE.Vector3()
const EV = new THREE.Vector3()
let CLOCK = 0 // real time minus the current spell's own clock (particles and rings live in real time)
/** Where your spells start from (your drawing) and land, in the layout. */
export const FROM = new THREE.Vector3(-1.5, 2.6, 5.5)
export const TO = new THREE.Vector3(0.8, 1.8, -11)
export const FLY_MS = 950

/** Call once: shared particles and impact rings go under `root`. */
export function initFx(root: THREE.Object3D, cam: THREE.Camera) {
  layer = root
  camera = cam
  glow.reset()
  dust.reset()
  for (const r of rings) {
    r.t0 = -1e9
    r.m.visible = false
    root.add(r.m)
  }
  root.add(glow.points, dust.points)
}
/** Effects made or updated next go into `group`; `mapped`: map the layout through its transform.
 *  `clock`: real time minus this spell's own time. */
export function setFrame(group: THREE.Object3D, mapped: boolean, clock = 0) {
  layer = group
  CLOCK = clock
  if (mapped) {
    group.updateMatrixWorld()
    FRAME = group.matrixWorld
    FRAME3.setFromMatrix4(FRAME)
  } else FRAME = null
}
/** Per frame, after the spells: particles, rings, shader time. */
export function updateFx(now: number, dt: number) {
  FRAME = null
  CLOCK = 0
  uTime.value = now / 1000
  updateImpacts(now)
  glow.update(now, dt)
  dust.update(now, dt)
}
/** Effect particles (Settings): the share of every effect's particles that are drawn. */
let PSCALE = 1
export function setParticleScale(level: 'low' | 'medium' | 'high') {
  PSCALE = level === 'low' ? 0.35 : level === 'medium' ? 0.65 : 1
}
export type El = 'F' | 'I' | 'W' | 'E' | 'L'
export type Tier = 'light' | 'heavy' | 'signature' | 'combo'
/** Flight trail density: 'clean' (default, crisp for 2v2/3v3), 'full' (dense), or 'off' (no flight particles). */
export type TrailMode = 'clean' | 'full' | 'off'
let trailMode: TrailMode = 'clean'
export const getSpellTrails = () => trailMode
export function setSpellTrails(mode: TrailMode) {
  trailMode = mode
}
/** Rate/size/life multipliers for flight trails so 2v2/3v3 stays readable and 'off' clears flight clutter completely. */
const trailRate = (perSec: number, dt: number) =>
  trailMode === 'off' ? 0 : count(perSec * (trailMode === 'clean' ? 0.34 : 1), dt)
const trailSize = (sz: number) => sz * (trailMode === 'clean' ? 0.72 : 1)
const trailLife = (ms: number) => ms * (trailMode === 'clean' ? 0.64 : 1)
export const EL: Record<El, { name: string; color: number }> = {
  F: { name: 'Fire', color: 0xff6a2a },
  I: { name: 'Ice', color: 0x9fd8ff },
  W: { name: 'Water', color: 0x3d8bff },
  E: { name: 'Earth', color: 0xa8865a },
  L: { name: 'Lightning', color: 0xffd23f },
}
export const ELS = Object.keys(EL) as El[]
export const TIER_SCALE: Record<Tier, number> = { light: 0.8, heavy: 1.3, signature: 1.3, combo: 1.3 }

// ---------- particles: one Points per blend mode, a ring buffer ----------
const N = 2500
class Particles {
  pos = new Float32Array(N * 3)
  vel = new Float32Array(N * 3)
  col = new Float32Array(N * 3)
  size = new Float32Array(N)
  born = new Float32Array(N).fill(-1e9)
  life = new Float32Array(N).fill(1)
  grow = new Float32Array(N)
  grav = new Float32Array(N)
  alpha = new Float32Array(N)
  next = 0
  private dirty = false
  private colorDirty = false
  private posAttr: THREE.BufferAttribute
  private colAttr: THREE.BufferAttribute
  private sizeAttr: THREE.BufferAttribute
  private alphaAttr: THREE.BufferAttribute
  geo = new THREE.BufferGeometry()
  constructor(additive: boolean, opacity = 1) {
    this.posAttr = new THREE.BufferAttribute(this.pos, 3)
    this.colAttr = new THREE.BufferAttribute(this.col, 3)
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1)
    this.alphaAttr = new THREE.BufferAttribute(this.alpha, 1)
    for (const b of [this.posAttr, this.colAttr, this.sizeAttr, this.alphaAttr]) b.setUsage(THREE.DynamicDrawUsage) // rewritten every frame
    this.geo.setAttribute('position', this.posAttr)
    this.geo.setAttribute('color', this.colAttr)
    this.geo.setAttribute('size', this.sizeAttr)
    this.geo.setAttribute('alpha', this.alphaAttr)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
        void main(){ if(alpha<=0.001){ gl_Position=vec4(2.0,2.0,2.0,1.0); gl_PointSize=0.0; return; }
        vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(size*(300.0/max(0.5,-mv.z)),128.0); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=vA*smoothstep(1.0,0.2,d); if(a<0.01) discard; gl_FragColor=vec4(vC,a*${opacity.toFixed(2)}); }`,
    })
    this.points = new THREE.Points(this.geo, mat)
    this.points.frustumCulled = false
    this.points.visible = false
  }
  points: THREE.Points
  reset() {
    this.born.fill(-1e9)
    this.alpha.fill(0)
    this.next = 0
    this.dirty = false
    this.colorDirty = false
    this.alphaAttr.needsUpdate = true
    this.points.visible = false
  }
  emit(p: THREE.Vector3, v: THREE.Vector3, color: THREE.Color, size: number, life: number, now: number, grow = 0, grav = 0) {
    // Effects work in the mock's layout; the current frame maps them onto the real caster and target.
    if (FRAME) {
      p = EP.copy(p).applyMatrix4(FRAME)
      v = EV.copy(v).applyMatrix3(FRAME3)
    }
    if (PSCALE < 1 && Math.random() > PSCALE) return // the Effect particles setting thins every effect evenly
    now += CLOCK
    const i = this.next
    this.next = (this.next + 1) % N
    const i3 = i * 3
    this.pos[i3] = p.x
    this.pos[i3 + 1] = p.y
    this.pos[i3 + 2] = p.z
    this.vel[i3] = v.x
    this.vel[i3 + 1] = v.y
    this.vel[i3 + 2] = v.z
    this.col[i3] = color.r
    this.col[i3 + 1] = color.g
    this.col[i3 + 2] = color.b
    this.size[i] = size
    this.born[i] = now
    this.life[i] = life
    this.grow[i] = grow
    this.grav[i] = grav
    this.dirty = true
    this.colorDirty = true
    this.points.visible = true
  }
  update(now: number, dt: number) {
    if (!this.dirty) return
    let alive = false
    const pos = this.pos
    const vel = this.vel
    const born = this.born
    const life = this.life
    const grow = this.grow
    const grav = this.grav
    const size = this.size
    const alpha = this.alpha
    for (let i = 0; i < N; i++) {
      const k = (now - born[i]) / life[i]
      if (k >= 1 || k < 0) {
        alpha[i] = 0
        continue
      }
      alive = true
      alpha[i] = k < 0.1 ? k * 10 : 1 - (k - 0.1) / 0.9
      const i3 = i * 3
      vel[i3 + 1] -= grav[i] * dt
      pos[i3] += vel[i3] * dt
      pos[i3 + 1] += vel[i3 + 1] * dt
      pos[i3 + 2] += vel[i3 + 2] * dt
      size[i] = Math.max(0, size[i] + grow[i] * dt)
    }
    this.posAttr.needsUpdate = true
    this.sizeAttr.needsUpdate = true
    this.alphaAttr.needsUpdate = true
    if (this.colorDirty) {
      this.colAttr.needsUpdate = true
      this.colorDirty = false
    }
    if (!alive) {
      this.dirty = false
      this.points.visible = false
    }
  }
}
const glow = new Particles(true) // flames, sparks, sparkles
const dust = new Particles(false, 0.6) // dust, mist, droplets, pebbles

// ---------- shared shader bits ----------
const NOISE = `
  float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
  float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ return n3(p)*0.6 + n3(p*2.1)*0.3 + n3(p*4.3)*0.1; }`
export const uTime = { value: 0 }
/** Dev checks: particles alive in each pool. */
export const liveParticles = () => [glow, dust].map((p) => p.alpha.reduce((n, a) => n + (a > 0 ? 1 : 0), 0))

// Fire: a sphere stretched into a tail behind it (-z), its surface licked by moving noise. Additive: a white-
// yellow heart where you look straight in, orange, then red and see-through at the edge.
const FIRE_GEO = new THREE.SphereGeometry(0.42, 24, 18)
// Full effect: the heart burns white-hot and wide; without it, the heart stays a deeper orange-yellow.
const fireMat = (layer: number, full: boolean) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime, uLayer: { value: layer }, uFull: { value: full ? 1 : 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `${NOISE}
      uniform float uTime; uniform float uLayer; varying vec3 vN; varying vec3 vV; varying float vT;
      void main(){
        vec3 p = position;
        float back = clamp(-p.z / 0.42, 0.0, 1.0);
        float n = fbm(p * 3.5 + vec3(0.0, 0.0, uTime * 4.0) + uLayer * 7.0);
        p += normal * (n - 0.45) * (0.18 + back * 0.35);
        p.z -= back * back * (0.55 + n * 0.5);
        p.xy *= 1.0 - back * 0.45;
        vT = back;
        vec4 w = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz);
        gl_Position = projectionMatrix * w;
      }`,
    fragmentShader: `
      uniform float uLayer; uniform float uFull; varying vec3 vN; varying vec3 vV; varying float vT;
      void main(){
        float f = clamp(dot(vN, vV), 0.0, 1.0);
        // Stylized 3-band cel-fire ramp (Wind Waker / League readability: crisp white-yellow head -> orange -> crimson rim).
        float band1 = smoothstep(0.12, 0.24, f);
        float band2 = smoothstep(0.46, 0.62, f);
        vec3 c = mix(vec3(0.82,0.16,0.06), vec3(1.0,0.48,0.1), band1);
        vec3 heart = mix(vec3(1.0,0.68,0.2), vec3(1.0,0.97,0.82), uFull);
        c = mix(c, heart, band2 * (1.0 - vT * mix(0.9,0.35,uFull)) * (1.0 - uLayer));
        c *= mix(0.85, 1.18, uFull);
        float a = smoothstep(0.02, 0.32, f) * (1.0 - vT * 0.55) * (uLayer > 0.5 ? 0.32 : 0.94);
        gl_FragColor = vec4(c * a, a);
      }`,
  })
const FIRE = [false, true].map((full) => [fireMat(0, full), fireMat(1, full)])

// Water: a wobbling orb; deep blue inside, pale at the rim, paler on top, a sharp highlight.
const WATER_GEO = new THREE.SphereGeometry(0.42, 24, 18)
// Full effect: the rim glows pale and bright all round.
const waterMat = (full: boolean) => new THREE.ShaderMaterial({
  uniforms: { uTime, uFull: { value: full ? 1 : 0 } },
  transparent: true,
  vertexShader: `${NOISE}
    uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main(){
      vec3 p = position;
      float n = n3(p * 3.0 + vec3(uTime * 1.8, uTime * 1.3, 0.0));
      p += normal * (n - 0.5) * 0.12;
      p.z *= 1.0 + 0.12 * sin(uTime * 9.0);
      p.xy *= 1.0 - 0.06 * sin(uTime * 9.0);
      vec4 w = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz);
      vW = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * w;
    }`,
  fragmentShader: `
    uniform float uFull; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main(){
      float f = clamp(dot(vN, vV), 0.0, 1.0);
      // Crisp stylized cel-banded water shading with bright Fresnel rim so incoming orbs pop cleanly.
      vec3 deep = vec3(0.05,0.22,0.56), mid = vec3(0.18,0.52,0.96), rim = vec3(0.82,0.95,1.0);
      vec3 c = mix(rim, mix(mid, deep, smoothstep(0.45,0.72,f)), smoothstep(0.14,0.34,f));
      c *= 0.8 + 0.32 * clamp(vW.y, 0.0, 1.0);
      c += vec3(1.0) * smoothstep(0.82, 0.92, clamp(dot(vN, normalize(vec3(0.4,0.6,0.7))), 0.0, 1.0)) * 0.85;
      c += vec3(0.65,0.9,1.0) * pow(1.0 - f, 2.2) * 1.15 * uFull;
      gl_FragColor = vec4(c, mix(0.96, 0.78, f));
    }`,
})
const WATER = [waterMat(false), waterMat(true)]

// Ice: a long six-sided crystal, pointed at the front, with two smaller crystals growing off its back.
function crystal(len: number, back: number, r: number) {
  const v: number[] = []
  const ring = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + 0.3
    return new THREE.Vector3(Math.cos(a) * r * (i % 2 ? 0.85 : 1), Math.sin(a) * r, 0)
  })
  for (let i = 0; i < 6; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % 6]
    v.push(a.x, a.y, a.z, b.x, b.y, b.z, 0, 0, len)
    v.push(b.x, b.y, b.z, a.x, a.y, a.z, 0, 0, -back)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  return g
}
const ICE_GEO = (() => {
  // One long, thin shard, flattened like a blade, so as it spins you see it flash thin, then wide.
  const g = crystal(1.15, 0.55, 0.11)
  g.scale(1, 0.45, 1)
  g.computeVertexNormals()
  return g
})()
// Full effect: clearer ice with bright white edges; without it, cloudier with faint edges.
const ICE_MAT = [
  new THREE.MeshStandardMaterial({ color: 0x9cc8e6, emissive: 0x163a58, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.92, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: 0xc4ecff, emissive: 0x3a86b8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.62, flatShading: true }),
]
const ICE_EDGES = new THREE.EdgesGeometry(ICE_GEO, 20)
const ICE_EDGE_MAT = [new THREE.LineBasicMaterial({ color: 0xcfe6f5, transparent: true, opacity: 0.35 }), new THREE.LineBasicMaterial({ color: 0xffffff })]
const ICE_INNER = new THREE.MeshBasicMaterial({ color: 0xe8f7ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })

// Earth: a lumpy, faceted rock; lighter on top, dark underneath, speckled like grain.
const ROCK_GEO = (() => {
  const g = new THREE.IcosahedronGeometry(0.45, 1)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const hash = (x: number, y: number, z: number) => {
    const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
    return s - Math.floor(s)
  }
  const cols: number[] = []
  const top = new THREE.Color(0xe0b878)
  const mid = new THREE.Color(0xa8824e)
  const low = new THREE.Color(0x5a4226)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // Same bump for the same corner (the geometry repeats corners per face), so the rock stays closed.
    v.multiplyScalar(0.78 + hash(Math.round(v.x * 100), Math.round(v.y * 100), Math.round(v.z * 100)) * 0.38)
    v.y *= 0.85
    p.setXYZ(i, v.x, v.y, v.z)
    const t = Math.min(1, Math.max(0, (v.y / 0.45 + 1) / 2))
    if (t > 0.5) c.copy(mid).lerp(top, (t - 0.5) * 2)
    else c.copy(low).lerp(mid, t * 2)
    c.multiplyScalar(0.85 + hash(i, 1, 2) * 0.3)
    cols.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.computeVertexNormals()
  return g
})()
// Full effect: glowing cracks along the rock's sharp edges.
const ROCK_CRACKS = new THREE.EdgesGeometry(ROCK_GEO, 35)
const ROCK_CRACK_MAT = new THREE.LineBasicMaterial({ color: 0xffd070 })
// Clean tapered translucent mesh wakes attached to projectiles (1 draw call each, zero particle clutter;
// gives clear direction & speed even when flight particle trails are set to 'off').
const WAKE_GEO = new THREE.ConeGeometry(0.32, 1.25, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.78)
const WAKE_MAT: Record<'F' | 'I' | 'W' | 'E', THREE.MeshBasicMaterial> = {
  F: new THREE.MeshBasicMaterial({ color: 0xff7a22, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  I: new THREE.MeshBasicMaterial({ color: 0xb8ecff, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  W: new THREE.MeshBasicMaterial({ color: 0x5ab0ff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  E: new THREE.MeshBasicMaterial({ color: 0xd4a866, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
}
const ROCK_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true, emissive: 0x3b2814, emissiveIntensity: 0.55 })
/** Earth's rock with its cracks lit (shared: don't dispose). The Golem throws the same one. */
export function litRock() {
  const rock = new THREE.Mesh(ROCK_GEO, ROCK_MAT)
  rock.add(new THREE.LineSegments(ROCK_CRACKS, ROCK_CRACK_MAT))
  return rock
}

// Soft glow shell: bright where you look straight through it, fading to nothing at its edges.
// Per element: the sparks' circle radius and how far forward of the spell's centre it sits.
const COVER_FIT: Record<El, [number, number]> = { F: [0.62, 0.2], I: [0.32, 0.95], W: [0.58, 0.18], E: [0.62, 0.2], L: [0.38, 0.05] }

// ---------- spells ----------
const C = (hex: number) => new THREE.Color(hex)
const COL = {
  flame: C(0xff8a2a), flameHot: C(0xffc04a), ember: C(0xffb347), smoke: C(0x4a2a1c),
  frost: C(0xdff3ff), sparkle: C(0xffffff), iceShard: C(0xbfe6fb),
  drop: C(0x6aaaf6), spray: C(0xcfe6ff),
  dust: C(0x7a5c3a), dustLight: C(0xa8865a), pebble: C(0x4a3520),
  bolt: C(0xfff1a0),
  aura: C(0x9a7cff),
  arc: C(0xd8ccff),
}
const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const side = new THREE.Vector3()
const up = new THREE.Vector3()
const rnd = (a: number) => (Math.random() - 0.5) * a
/** How many to emit this frame for a rate per second (fractions carried by chance). */
const count = (perSec: number, dt: number) => {
  const n = perSec * dt
  return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0)
}

/** A single particle in plain world space, for effects kept outside this file (familiarFx.ts). */
export function mote(pool: 'glow' | 'dust', at: THREE.Vector3, v: THREE.Vector3, color: THREE.Color, size: number, life: number, now: number, grow = 0, grav = 0) {
  FRAME = null
  CLOCK = 0
  ;(pool === 'glow' ? glow : dust).emit(at, v, color, size, life, now, grow, grav)
}
export const perFrame = count
export { trailRate }

/** Statuses on a body (Dec 12), in the spells' particle style. `at`: the wizard's feet (world). Each call emits
 *  this frame's share; Static also throws a short spark spray now and then (no flashing). */
export type BodyStatus = 'burn' | 'static' | 'chill' | 'soaked' | 'curse' | 'regen' | 'blessed' | 'grounded'
const SC: Record<string, THREE.Color> = {
  ember: new THREE.Color(0xffa040), flame: new THREE.Color(0xff5a1e), smoke: new THREE.Color(0x3a3036),
  spark: new THREE.Color(0xfff2a0), bolt: new THREE.Color(0xffe14d), frost: new THREE.Color(0xcff0ff), glint: new THREE.Color(0xffffff),
  drop: new THREE.Color(0x4e9cff), curse: new THREE.Color(0x9a4ae0), heal: new THREE.Color(0x7dffa0), bless: new THREE.Color(0xffe27a), dirt: new THREE.Color(0x8a6236),
}
const BP = new THREE.Vector3()
const BP2 = new THREE.Vector3()
const BV = new THREE.Vector3()
export function bodyStatus(kind: BodyStatus, at: THREE.Vector3, now: number, dt: number) {
  FRAME = null // world space, real time
  CLOCK = 0
  const ring = (r: number, y0: number, y1: number) => {
    const a = Math.random() * Math.PI * 2
    const rr = r * (0.75 + Math.random() * 0.35)
    return BP.set(at.x + Math.cos(a) * rr, at.y + y0 + Math.random() * (y1 - y0), at.z + Math.sin(a) * rr)
  }
  switch (kind) {
    case 'burn':
      for (let i = count(44, dt); i--; ) glow.emit(ring(0.62, 0.1, 1.1), BV.set(rnd(0.3), 1.1 + Math.random() * 0.8, rnd(0.3)), Math.random() < 0.5 ? SC.flame : SC.ember, 0.45 + Math.random() * 0.25, 450 + Math.random() * 350, now, -0.35)
      for (let i = count(4, dt); i--; ) dust.emit(ring(0.5, 1.0, 1.6), BV.set(rnd(0.2), 0.7, rnd(0.2)), SC.smoke, 0.35, 1100, now, 0.4)
      break
    case 'static':
      for (let i = count(5, dt); i--; ) glow.emit(ring(0.7, 0.3, 2.3), BV.set(rnd(0.6), rnd(0.6), rnd(0.6)), SC.spark, 0.24, 240, now)
      if (Math.random() < dt * 1.5) {
        BP2.copy(ring(0.7, 0.4, 2.2))
        for (let i = 16; i--; ) glow.emit(BP2, BV.set(rnd(5), rnd(5), rnd(5)), i % 3 ? SC.bolt : SC.glint, 0.32, 160 + Math.random() * 120, now, -0.4)
      }
      break
    case 'chill':
      for (let i = count(12, dt); i--; ) dust.emit(ring(0.85, 0.4, 2.6), BV.set(rnd(0.15), -0.35, rnd(0.15)), SC.frost, 0.26 + Math.random() * 0.14, 1300, now)
      for (let i = count(3, dt); i--; ) glow.emit(ring(0.72, 0.3, 2.2), BV.set(0, 0, 0), SC.glint, 0.26, 500, now, -0.2)
      break
    case 'soaked':
      for (let i = count(10, dt); i--; ) dust.emit(ring(0.7, 0.4, 1.8), BV.set(rnd(0.1), -0.2, rnd(0.1)), SC.drop, 0.24, 700, now, 0, 7)
      break
    case 'curse':
      for (let i = count(9, dt); i--; ) dust.emit(ring(0.7, 0.2, 1.6), BV.set(rnd(0.2), 0.55, rnd(0.2)), SC.curse, 0.55, 1500, now, 0.35)
      break
    case 'regen':
    case 'blessed':
      for (let i = count(10, dt); i--; ) glow.emit(ring(0.75, 0.1, 1.4), BV.set(rnd(0.1), 0.9, rnd(0.1)), kind === 'regen' ? SC.heal : SC.bless, 0.3, 1000, now, -0.1)
      break
    case 'grounded':
      for (let i = count(8, dt); i--; ) dust.emit(ring(1.0, 0.02, 0.15), BV.set(rnd(0.3), 0.3, rnd(0.3)), SC.dirt, 0.3, 600, now, 0, 3)
      break
  }
}

/** Your fingertip while drawing (Dec 12): a few small sparkles in the ink colour falling off the tip. */
const TIP = new THREE.Color()
export function tipSparkle(at: THREE.Vector3, color: string, now: number, dt: number) {
  FRAME = null
  CLOCK = 0
  TIP.set(color)
  for (let i = count(18, dt); i--; ) glow.emit(BP.copy(at), BV.set(rnd(0.5), rnd(0.5) - 0.3, rnd(0.5)), Math.random() < 0.3 ? SC.glint : TIP, 0.12 + Math.random() * 0.08, 260 + Math.random() * 200, now, -0.3)
}

export type Spell = {
  el: El
  scale: number
  full: boolean
  obj: THREE.Group // at the head, +z along the flight
  spin: THREE.Object3D | null
  bolt: { update: (now: number) => void; dispose: () => void } | null
}

export function makeSpell(el: El, scale: number, full: boolean): Spell {
  const obj = new THREE.Group()
  let spin: THREE.Object3D | null = null
  let bolt: Spell['bolt'] = null
  // Fire, Ice, Water and Earth always apply their effect, so they always get their strongest look.
  // Only Lightning's Static can drop off: its aura shows when it will land.
  const fi = 1
  if (el === 'F') {
    obj.add(new THREE.Mesh(FIRE_GEO, FIRE[fi][0]))
    const outer = new THREE.Mesh(FIRE_GEO, FIRE[fi][1])
    outer.scale.setScalar(1.28)
    obj.add(outer, new THREE.Mesh(WAKE_GEO, WAKE_MAT.F))
  }
  if (el === 'I') {
    spin = new THREE.Group()
    spin.add(new THREE.Mesh(ICE_GEO, ICE_MAT[fi]), new THREE.LineSegments(ICE_EDGES, ICE_EDGE_MAT[fi]))
    if (full) {
      const heart = new THREE.Mesh(ICE_GEO, ICE_INNER)
      heart.scale.setScalar(0.55)
      spin.add(heart)
    }
    const wake = new THREE.Mesh(WAKE_GEO, WAKE_MAT.I)
    wake.scale.set(0.55, 0.55, 1.15)
    obj.add(spin, wake)
  }
  if (el === 'W') {
    const wake = new THREE.Mesh(WAKE_GEO, WAKE_MAT.W)
    wake.scale.set(0.95, 0.95, 0.95)
    obj.add(new THREE.Mesh(WATER_GEO, WATER[fi]), wake)
  }
  if (el === 'E') {
    spin = new THREE.Mesh(ROCK_GEO, ROCK_MAT)
    if (full) spin.add(new THREE.LineSegments(ROCK_CRACKS, ROCK_CRACK_MAT))
    const wake = new THREE.Mesh(WAKE_GEO, WAKE_MAT.E)
    wake.scale.set(0.85, 0.85, 0.75)
    obj.add(spin, wake)
  }
  if (el === 'L') bolt = electricCharge(obj)
  if (full) {
    // Primed sparks round the spell's head (Lightning's circle the bolt's head).
    const [r, z] = COVER_FIT[el]
    const cover = coverMesh(r)
    cover.position.z = z * 0.4
    obj.add(cover)
  }
  obj.scale.setScalar(scale)
  layer.add(obj)
  return { el, scale, full, obj, spin, bolt }
}

export function dropSpell(s: Spell) {
  s.obj.removeFromParent()
  s.bolt?.dispose()
}

/** Per frame: the spell's head is at p, flying along dir; wind is extra drift for its trail. */
export function animate(s: Spell, p: THREE.Vector3, dir: THREE.Vector3, wind: THREE.Vector3, now: number, dt: number) {
  const sc = s.scale
  s.obj.position.copy(p)
  s.obj.lookAt(tmp.copy(p).add(dir))
  side.set(0, 1, 0).cross(dir).normalize()
  up.copy(dir).cross(side).normalize()
  const back = (d: number, spread: number) => tmp2.copy(p).addScaledVector(dir, -d * sc).addScaledVector(side, rnd(spread * sc)).addScaledVector(up, rnd(spread * sc))
  const v = (x: number, y: number, z: number) => tmp.set(x, y, z).add(wind)
  switch (s.el) {
    case 'F':
      for (let i = trailRate(120 * sc, dt); i--; ) glow.emit(back(0.35, 0.3), v(rnd(0.4), 0.5 + Math.random() * 0.7, rnd(0.4)), Math.random() < 0.4 ? COL.flameHot : COL.flame, trailSize(0.48 * sc), trailLife(300), now, -1.2)
      for (let i = trailRate(26 * sc, dt); i--; ) glow.emit(back(0.3, 0.5), v(rnd(1.0), 0.7 + Math.random() * 1.0, rnd(1.0)), COL.ember, trailSize(0.09 * sc), trailLife(650), now, 0, -0.5)
      for (let i = trailRate(8 * sc, dt); i--; ) dust.emit(back(1.0, 0.25), v(rnd(0.25), 0.4, rnd(0.25)), COL.smoke, trailSize(0.2 * sc), trailLife(450), now, 0.4)
      break
    case 'I':
      if (s.spin) s.spin.rotation.z = now / 160
      for (let i = trailRate(34 * sc, dt); i--; ) dust.emit(back(0.55, 0.32), v(rnd(0.25), -0.1, rnd(0.25)), COL.frost, trailSize(0.34 * sc), trailLife(550), now, 0.9)
      for (let i = trailRate(36 * sc, dt); i--; ) glow.emit(back(0.3, 0.5), v(rnd(0.35), rnd(0.35), rnd(0.35)), COL.sparkle, trailSize(0.11 * sc), trailLife(450), now, -0.15)
      break
    case 'W':
      for (let i = trailRate(44 * sc, dt); i--; ) dust.emit(back(0.35, 0.42), v(rnd(0.7), 0.3 + Math.random() * 0.5, rnd(0.7)), COL.drop, trailSize(0.13 * sc), trailLife(600), now, 0, 4)
      for (let i = trailRate(32 * sc, dt); i--; ) dust.emit(back(0.45, 0.32), v(rnd(0.25), 0.1, rnd(0.25)), COL.spray, trailSize(0.22 * sc), trailLife(340), now, 0.5)
      break
    case 'E':
      if (s.spin) {
        s.spin.rotation.x += dt * 7
        s.spin.rotation.y += dt * 2
      }
      for (let i = trailRate(36 * sc, dt); i--; ) dust.emit(back(0.45, 0.4), v(rnd(0.35), 0.12, rnd(0.35)), Math.random() < 0.5 ? COL.dust : COL.dustLight, trailSize(0.48 * sc), trailLife(650), now, 0.8)
      for (let i = trailRate(10 * sc, dt); i--; ) dust.emit(back(0.3, 0.45), v(rnd(0.7), 0.35, rnd(0.7)), COL.pebble, trailSize(0.12 * sc), trailLife(620), now, 0, 6)
      break
    case 'L': {
      s.bolt?.update(now)
      // Tighter, less noisy electric spark trail; the crackling strands carry the primary read.
      for (let i = trailRate(55 * sc, dt); i--; ) glow.emit(back(Math.random() * 1.8, 0.22), v(rnd(4), rnd(4), rnd(4)), Math.random() < 0.6 ? COL.sparkle : COL.bolt, trailSize((0.04 + Math.random() * 0.035) * sc), trailLife(110), now)
      break
    }
  }
}

// Impact shockwave rings (pooled) and the target's recoil.
const RING_GEO = new THREE.RingGeometry(0.75, 1, 40)
const rings = Array.from({ length: 6 }, () => {
  const m = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
  m.visible = false
  return { m, t0: -1e9, size: 1 }
})
let ringNext = 0
const RING_COL: Record<El, number> = { F: 0xff8a2a, I: 0xcfeeff, W: 0x7ab8ff, E: 0xc49a62, L: 0xfff1a0 }
function updateImpacts(now: number) {
  for (const r of rings) {
    const k = (now - r.t0) / 300
    r.m.visible = k >= 0 && k < 1
    if (!r.m.visible) continue
    r.m.scale.setScalar(0.3 + r.size * (1 - (1 - k) * (1 - k)))
    r.m.quaternion.copy(camera.quaternion)
    ;(r.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9
  }
}
export function burst(s: Pick<Spell, 'el' | 'scale' | 'full'>, p: THREE.Vector3, now: number) {
  const sc = s.scale
  const r = rings[ringNext++ % rings.length]
  r.t0 = now + CLOCK
  r.size = 1.6 * sc
  r.m.position.copy(p)
  if (FRAME) r.m.position.applyMatrix4(FRAME)
  ;(r.m.material as THREE.MeshBasicMaterial).color.set(RING_COL[s.el])
  const dirv = () => tmp.randomDirection()
  switch (s.el) {
    case 'F':
      for (let i = 0; i < 70; i++) glow.emit(p, dirv().multiplyScalar(3 + Math.random() * 3), Math.random() < 0.5 ? COL.flameHot : COL.flame, 0.7 * sc, 380, now, -1.4)
      for (let i = 0; i < 25; i++) glow.emit(p, dirv().multiplyScalar(3 + Math.random() * 3).setY(2 + Math.random() * 3), COL.ember, 0.1 * sc, 900, now, 0, 5)
      break
    case 'I':
      for (let i = 0; i < 50; i++) glow.emit(p, dirv().multiplyScalar(4 + Math.random() * 4), COL.iceShard, 0.18 * sc, 600, now, 0, 6)
      for (let i = 0; i < 20; i++) dust.emit(p, dirv().multiplyScalar(1.2), COL.frost, 0.6 * sc, 700, now, 1.2)
      break
    case 'W':
      for (let i = 0; i < 90; i++) dust.emit(p, dirv().multiplyScalar(3 + Math.random() * 4).setY(1.5 + Math.random() * 3), COL.drop, 0.16 * sc, 800, now, 0, 9)
      for (let i = 0; i < 20; i++) dust.emit(p, dirv().multiplyScalar(1.5), COL.spray, 0.5 * sc, 450, now, 1.2)
      break
    case 'E':
      for (let i = 0; i < 45; i++) dust.emit(p, dirv().multiplyScalar(2 + Math.random() * 1.5), Math.random() < 0.5 ? COL.dust : COL.dustLight, 0.8 * sc, 900, now, 1.2)
      for (let i = 0; i < 18; i++) dust.emit(p, dirv().multiplyScalar(3 + Math.random() * 2).setY(2 + Math.random() * 3), COL.pebble, 0.16 * sc, 900, now, 0, 9)
      break
    case 'L':
      for (let i = 0; i < 70; i++) glow.emit(p, dirv().multiplyScalar(6 + Math.random() * 7), Math.random() < 0.7 ? COL.sparkle : COL.bolt, 0.06 * sc, 160, now)
            break
  }
}

// A soft round glow (shared).
const GLOW_TEX = (() => {
  const c = mkCanvas()
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.3, 'rgba(255,255,255,.4)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
})()
// ---------- crackling electricity (charge, Thunderbolt) ----------
// Like real VFX lightning: many hair-thin jagged strands, not one ribbon. Each strand re-forms on its own
// short timer, so the whole thing crackles constantly while its overall brightness stays steady (no
// flashing). Fat lines (LineSegments2) so the strands keep a pixel width at any distance.
export const CRACKLE_MATS = [2.4, 1.3].map(
  (w) =>
    new LineMaterial({ linewidth: w, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, worldUnits: false }),
)
const CRACKLE_COL = new THREE.Color()
type Strand = { pts: () => THREE.Vector3[]; every: number; at: number; segs: number[]; cols: number[]; hot: THREE.Color; cool: THREE.Color }
class Crackle {
  mesh: LineSegments2
  strands: Strand[] = []
  bright = 1
  private lastBright = -1
  private posBuf: Float32Array | null = null
  private colBuf: Float32Array | null = null
  constructor(parent: THREE.Object3D, thin = false) {
    this.mesh = new LineSegments2(new LineSegmentsGeometry(), CRACKLE_MATS[thin ? 1 : 0])
    this.mesh.frustumCulled = false
    parent.add(this.mesh)
  }
  /** pts() makes a new jagged polyline each time the strand re-forms. Colour runs hot to cool along it. */
  add(pts: () => THREE.Vector3[], every: number, hot: number, cool: number) {
    this.strands.push({ pts, every: every * (0.7 + Math.random() * 0.6), at: -1e9, segs: [], cols: [], hot: new THREE.Color(hot), cool: new THREE.Color(cool) })
  }
  update(now: number) {
    if (this.bright <= 0.001) {
      this.mesh.visible = false
      this.lastBright = 0
      return
    }
    this.mesh.visible = true
    let changed = false
    for (const s of this.strands) {
      if (now - s.at < s.every) continue
      s.at = now
      changed = true
      const p = s.pts()
      const segs = s.segs
      const cols = s.cols
      segs.length = 0
      cols.length = 0
      const denom = p.length - 1
      for (let i = 0; i < denom; i++) {
        segs.push(p[i].x, p[i].y, p[i].z, p[i + 1].x, p[i + 1].y, p[i + 1].z)
        CRACKLE_COL.copy(s.hot).lerp(s.cool, i / denom)
        cols.push(CRACKLE_COL.r, CRACKLE_COL.g, CRACKLE_COL.b)
        CRACKLE_COL.copy(s.hot).lerp(s.cool, (i + 1) / denom)
        cols.push(CRACKLE_COL.r, CRACKLE_COL.g, CRACKLE_COL.b)
      }
    }
    if (!changed && this.bright === this.lastBright) return
    this.lastBright = this.bright
    let total = 0
    for (const s of this.strands) total += s.segs.length
    if (!total) return
    if (!this.posBuf || this.posBuf.length !== total) {
      this.posBuf = new Float32Array(total)
      this.colBuf = new Float32Array(total)
    }
    const pb = this.posBuf
    const cb = this.colBuf!
    const b = this.bright
    let off = 0
    for (const s of this.strands) {
      const segs = s.segs
      const cols = s.cols
      for (let i = 0; i < segs.length; i++) {
        pb[off] = segs[i]
        cb[off] = cols[i] * b
        off++
      }
    }
    const g = this.mesh.geometry as LineSegmentsGeometry
    g.setPositions(pb)
    g.setColors(cb)
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
  }
}
/** A jagged line from a to b: n steps, each point knocked sideways by up to amp. */
function jagged(a: THREE.Vector3, b: THREE.Vector3, n: number, amp: number) {
  const out: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const p = new THREE.Vector3().lerpVectors(a, b, i / n)
    if (i && i < n) p.add(new THREE.Vector3(rnd(amp * 2), rnd(amp * 2), rnd(amp * 2)))
    out.push(p)
  }
  return out
}
const ORIGIN = new THREE.Vector3()
/** The charge: a crackling starburst at the head and thin strands streaming back from it (local space, -z back). */
function electricCharge(parent: THREE.Object3D) {
  const ck = new Crackle(parent)
  const thin = new Crackle(parent, true)
  for (let i = 0; i < 7; i++) {
    const len = 1.6 + Math.random() * 1.4
    const spread = 0.12 + Math.random() * 0.22
    ck.add(() => {
      // Starts at the head and fans out a little toward its tail.
      const a = Math.random() * Math.PI * 2
      const tail = new THREE.Vector3(Math.cos(a) * spread, Math.sin(a) * spread, -len)
      return jagged(new THREE.Vector3(rnd(0.08), rnd(0.08), -0.05), tail, 12, 0.07)
    }, 70, 0xffffff, 0x8a6a14)
  }
  for (let i = 0; i < 10; i++)
    thin.add(() => {
      // Short arcs bursting out of the head in every direction, mostly sideways.
      const d = new THREE.Vector3(rnd(2), rnd(2), rnd(0.8)).normalize().multiplyScalar(0.25 + Math.random() * 0.5)
      return jagged(ORIGIN, d, 4, 0.06)
    }, 55, 0xfff6c0, 0x8a6a14)
  for (let i = 0; i < 5; i++)
    thin.add(() => {
      // Loose side strands peeling off along the trail.
      const z = -0.4 - Math.random() * 1.8
      const from = new THREE.Vector3(rnd(0.2), rnd(0.2), z)
      return jagged(from, from.clone().add(new THREE.Vector3(rnd(0.7), rnd(0.7), -0.3 - Math.random() * 0.5)), 5, 0.06)
    }, 80, 0xfff1a0, 0x2a1e04)
  const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0xfff1a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  head.scale.setScalar(1.1)
  parent.add(head)
  return {
    update: (now: number) => {
      ck.update(now)
      thin.update(now)
    },
    dispose: () => {
      ck.dispose()
      thin.dispose()
      head.material.dispose()
    },
  }
}


// ---------- signatures ----------
// Each one telegraphs from the caster to the target over SIG_MS, so the target can read it and parry.
export type Sig = { t0: number; update: (now: number, dt: number) => boolean; dispose: () => void; melt?: (left: number, now: number) => void } // melt: Glacier, the share of its ice left (0: it falls apart)
export const SIG_MS = 1400
export const CASTER_G = new THREE.Vector3(-2.2, 0, 6.3)
export const TARGET_G = new THREE.Vector3(0.8, 0, -11)
export const TARGET_HIT = new THREE.Vector3(0.8, 1.8, -11)
const clamp01 = (k: number) => Math.max(0, Math.min(1, k))
const easeOut = (k: number) => 1 - (1 - clamp01(k)) * (1 - clamp01(k))
const fade = (color: number, additive = true) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide })
// Primed (the spell will apply its effect): three bright white sparks circle the spell's head, each with a
// short fading tail. Animated purely in the vertex shader (2 draw calls total, zero per-frame CPU callbacks).
const COVER_SPARK_GEO = (() => {
  const ops = [1, 0.55, 0.35, 0.22, 0.12]
  const n = 3 * ops.length
  const pos = new Float32Array(n * 3)
  const phase = new Float32Array(n)
  const sz = new Float32Array(n)
  const op = new Float32Array(n)
  let k = 0
  for (let i = 0; i < 3; i++)
    for (let t = 0; t < ops.length; t++) {
      phase[k] = (i / 3) * Math.PI * 2 - t * 0.22
      sz[k] = (t ? 0.3 : 0.48) * (1 - t * 0.12)
      op[k] = ops[t]
      k++
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1))
  g.setAttribute('aOp', new THREE.BufferAttribute(op, 1))
  return g
})()
const COVER_SHADE_GEO = (() => {
  const pos = new Float32Array(3 * 3)
  const phase = new Float32Array([0, (Math.PI * 2) / 3, (Math.PI * 4) / 3])
  const sz = new Float32Array([0.75, 0.75, 0.75])
  const op = new Float32Array([0.55, 0.55, 0.55])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1))
  g.setAttribute('aOp', new THREE.BufferAttribute(op, 1))
  return g
})()
const coverMat = (color: number, additive: boolean) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime, uMap: { value: GLOW_TEX }, uCol: { value: new THREE.Color(color) } },
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute float aPhase; attribute float aSize; attribute float aOp; uniform float uTime; varying float vOp;
      void main(){
        vOp = aOp;
        float a = uTime * 5.5 + aPhase;
        vec3 p = vec3(cos(a) * 1.05, sin(a) * 1.05, 0.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float sc = length(vec3(modelMatrix[0].xyz));
        gl_PointSize = min(aSize * sc * (360.0 / max(0.5, -mv.z)), 96.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uCol; varying float vOp;
      void main(){
        vec4 t = texture2D(uMap, gl_PointCoord);
        float a = t.a * vOp;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uCol * t.rgb, a);
      }`,
  })
const COVER_SPARK_MAT = coverMat(0xffffff, true)
const COVER_SHADE_MAT = coverMat(0x140a20, false)
function coverMesh(r: number) {
  const g = new THREE.Group()
  g.renderOrder = 10
  const dir = Math.random() < 0.5 ? 1 : -1
  g.scale.set(dir * r, r, r)
  const shade = new THREE.Points(COVER_SHADE_GEO, COVER_SHADE_MAT)
  shade.frustumCulled = false
  shade.renderOrder = 9
  const sparks = new THREE.Points(COVER_SPARK_GEO, COVER_SPARK_MAT)
  sparks.frustumCulled = false
  sparks.renderOrder = 10
  g.add(shade, sparks)
  return g
}
let sharedMats: Set<THREE.Material> | null = null
const getSharedMats = () =>
  (sharedMats ??= new Set<THREE.Material>([
    ...FIRE.flat(), ...WATER, ...ICE_MAT, ...ICE_EDGE_MAT, ICE_INNER, ROCK_MAT, ROCK_CRACK_MAT,
    ...Object.values(WAKE_MAT), CLOUD_MAT, STEAM_MAT, SHROUD_MAT, BAR_MAT, WAVE_MAT,
    ROOF_EDGE_MAT, COVER_SPARK_MAT, COVER_SHADE_MAT, ...CRACKLE_MATS, LAVA_MAT,
    GLACIER_MAT, GLACIER_EDGE_MAT, PLASMA_MAT, THERMAL_CORE_MAT, THERMAL_FIRE_ARC, THERMAL_ICE_ARC,
    THERMAL_WAKE_F, THERMAL_WAKE_I, TWILIGHT_MAT, LINK_MAT, TAIL_MAT, PHOENIX_MAT,
    ...Object.values(PAINTED),
  ]))
const FACE = new THREE.Matrix4()
/** Turn something's front (+z) toward a spot in the effect's own layout. (lookAt wants real world spots, which are
 *  somewhere else when a foe casts and the whole layout is turned around.) */
function faceTo(o: THREE.Object3D, at: THREE.Vector3) {
  o.quaternion.setFromRotationMatrix(FACE.lookAt(at, o.position, THREE.Object3D.DEFAULT_UP))
}
/** Remove a group and free the materials made just for it (shared geometries & materials stay). */
function freeGroup(g: THREE.Object3D, ownGeos: THREE.BufferGeometry[] = []) {
  g.removeFromParent()
  const shared = getSharedMats()
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined
    if (m && !shared.has(m)) m.dispose()
  })
  ownGeos.forEach((x) => x.dispose())
}

// Meteor: a fiery portal opens high above the middle of the arena, tilted to face the target, and a
// burning rock comes out of it and crashes down on them.
const PORTAL_RING = new THREE.TorusGeometry(1.3, 0.09, 8, 48)
const PORTAL_INNER = new THREE.TorusGeometry(0.95, 0.03, 6, 40)
const PORTAL_DISC = new THREE.CircleGeometry(1.25, 40)
function meteor(t0: number, full: boolean): Sig {
  const mid = new THREE.Vector3().lerpVectors(CASTER_G, TARGET_G, 0.5).setY(7.2)
  const portal = new THREE.Group()
  portal.position.copy(mid)
  faceTo(portal, TARGET_HIT)
  const ring = new THREE.Mesh(PORTAL_RING, fade(0xff7a2a))
  const inner = new THREE.Mesh(PORTAL_INNER, fade(0xffc04a))
  const disc = new THREE.Mesh(PORTAL_DISC, fade(0x2a0804, false))
  ;(disc.material as THREE.MeshBasicMaterial).opacity = 0.85
  portal.add(disc, ring, inner)
  portal.scale.setScalar(0.001)
  layer.add(portal)
  const rock = new THREE.Group()
  const body = new THREE.Mesh(SOLID.meteor, PAINTED.hot)
  const flame = new THREE.Mesh(FIRE_GEO, FIRE[1][1])
  flame.scale.setScalar(1.7)
  rock.add(body, flame)
  if (full) {
    const c = coverMesh(0.75)
    c.position.z = 0.35
    rock.add(c)
  }
  rock.scale.setScalar(1.7)
  rock.visible = false
  layer.add(rock)
  const OPEN = 350
  let landed = false
  const dir = new THREE.Vector3()
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      const close = k > SIG_MS ? 1 - clamp01((k - SIG_MS) / 300) : 1
      portal.scale.setScalar(Math.max(0.001, easeOut(k / OPEN) * close))
      inner.rotation.z = now / 250
      if (k >= OPEN && k < SIG_MS) {
        const f = Math.pow((k - OPEN) / (SIG_MS - OPEN), 1.4)
        rock.visible = true
        rock.position.lerpVectors(mid, TARGET_HIT, f)
        dir.copy(TARGET_HIT).sub(mid).normalize()
        faceTo(rock, TARGET_HIT)
        body.rotation.x += dt * 3
        for (let i = trailRate(140, dt); i--; ) glow.emit(tmp2.copy(rock.position).addScaledVector(dir, -0.6).add(tmp.set(rnd(0.9), rnd(0.9), rnd(0.9))), tmp.set(rnd(0.6), 0.8 + Math.random(), rnd(0.6)), Math.random() < 0.4 ? COL.flameHot : COL.flame, trailSize(0.85), trailLife(360), now, -1.4)
        for (let i = trailRate(24, dt); i--; ) dust.emit(tmp2.copy(rock.position).addScaledVector(dir, -1.4), tmp.set(rnd(0.4), 0.6, rnd(0.4)), COL.smoke, trailSize(0.45), trailLife(650), now, 0.8)
      }
      if (k >= SIG_MS && !landed) {
        landed = true
        rock.visible = false
        burst({ el: 'F', scale: 2.4, full }, TARGET_HIT, now)
        for (let i = 0; i < 30; i++) dust.emit(TARGET_G, tmp.randomDirection().multiplyScalar(2.5).setY(0.8 + Math.random() * 1.5), COL.dust, 0.9, 900, now, 1.4)
      }
      return k < SIG_MS + 300
    },
    dispose() {
      freeGroup(portal)
      freeGroup(rock)
    },
  }
}

// Tidal Wave: a compact curling wave that rolls along the ground from the caster to the target.
// The breaker is a Blender model with two shapes, rearing up and crashing over; it throws its lip forward as it lands.
// Stylized-water shading: deep blue at the foot to pale at the crest, streaks running up the hollow front, foam on the
// lip and churned foam at its foot.
const WAVE_MAT = new THREE.ShaderMaterial({
  uniforms: { uTime, uCurl: { value: 0 } },
  vertexColors: true,
  side: THREE.DoubleSide,
  vertexShader: `${NOISE}
    attribute vec3 aCrash;
    uniform float uTime; uniform float uCurl; varying vec2 vP; varying float vY; varying float vShade; varying vec3 vN; varying vec3 vV;
    void main(){
      vP = vec2(uv.x, 1.0 - uv.y);               // across, and along the profile: back foot 0, lip 0.5, front foot 1
      vec3 p = position + aCrash * uCurl;
      vY = p.y; vShade = color.r;
      float n = n3(vec3(p.x * 1.8, p.y * 2.2 - uTime * 2.4, uTime * 0.6));
      p += normal * (n - 0.5) * 0.12 * smoothstep(0.1, 1.2, p.y);
      vec4 w = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz);
      gl_Position = projectionMatrix * w;
    }`,
  fragmentShader: `${NOISE}
    uniform float uTime; varying vec2 vP; varying float vY; varying float vShade; varying vec3 vN; varying vec3 vV;
    void main(){
      vec3 deep = vec3(0.03, 0.15, 0.4), mid = vec3(0.08, 0.4, 0.84), light = vec3(0.5, 0.85, 1.0);
      float front = smoothstep(0.5, 0.56, vP.y);
      vec3 col = mix(deep, mid, smoothstep(0.0, 0.9, vY));
      col = mix(col, light, smoothstep(0.8, 1.6, vY) * 0.75);
      // Long streaks drawn up the hollow front and over the back, thin like ink lines.
      float flow = mix(vP.y * 5.0 + uTime * 1.4, vP.y * 5.0 - uTime * 1.8, front);
      float bend = fbm(vec3(vP.x * 5.0, flow * 0.5, 2.0)) * 1.2;
      float line = abs(fract(vP.x * 13.0 + bend) - 0.5);
      col = mix(col, vec3(0.78, 0.94, 1.0), mix(0.35, 1.0, front) * smoothstep(0.1, 0.03, line) * smoothstep(0.35, 0.65, n3(vec3(vP.x * 13.0, flow * 1.3, 5.0))) * 0.65);
      float edge = (fbm(vec3(vP.x * 18.0, vP.y * 12.0 - uTime * 1.2, 3.0)) - 0.5) * 0.22;
      float lip = 1.0 - smoothstep(0.045, 0.075, abs(vP.y - 0.5) + edge * 0.5);
      // Foam torn off the lip runs down the back in broken lace, thinning as it goes.
      float back = (1.0 - front) * smoothstep(0.15, 0.5, vP.y);
      float lace = fbm(vec3(vP.x * 11.0, vP.y * 6.0 + uTime * 0.9, 7.0));
      float foam = max(lip, smoothstep(0.0, 0.07, lace - 0.72 + back * 0.36));
      float foot = 1.0 - smoothstep(0.1, 0.24, vY + edge);                      // churn where it meets the ground
      vec3 N = gl_FrontFacing ? vN : -vN;
      col *= 0.7 + 0.45 * max(dot(N, normalize(vec3(0.3, 0.8, 0.5))), 0.0);
      col += pow(1.0 - abs(dot(N, vV)), 2.5) * 0.3 * light;
      col *= mix(0.45, 1.0, vShade);
      col = mix(col, vec3(0.95, 0.98, 1.0) * mix(0.7, 1.0, vShade), clamp(foam + foot * 0.85, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
})
function tidalWave(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const wave = new THREE.Mesh(SOLID.wave, WAVE_MAT)
  // One material for every wave: each sets its own curl as it's drawn.
  let curl = 0
  wave.onBeforeRender = () => {
    WAVE_MAT.uniforms.uCurl.value = curl
    WAVE_MAT.uniformsNeedUpdate = true
  }
  g.add(wave)
  if (full) {
    const c = coverMesh(1.3)
    c.position.set(0, 1.2, 0.4)
    g.add(c)
  }
  const from = new THREE.Vector3().lerpVectors(CASTER_G, TARGET_G, 0.08)
  const to = new THREE.Vector3().lerpVectors(CASTER_G, TARGET_G, 0.97)
  g.position.copy(from)
  faceTo(g, to)
  layer.add(g)
  const side = new THREE.Vector3()
  const fwd = new THREE.Vector3()
  let hit = false
  return {
    t0,
    update(now, dt) {
      const k = (now - t0) / SIG_MS
      g.position.lerpVectors(from, to, clamp01(k))
      const grow = easeOut(k * 4)
      const sink = k > 1 ? 1 - clamp01((k - 1) * 4) : 1
      const over = clamp01((k - 0.72) / 0.3)
      curl = over * over * (3 - 2 * over) + (Math.sin(now / 260) * 0.08 + 0.08) * (1 - over)
      g.scale.set(1, Math.max(0.01, grow * sink), 1)
      side.set(1, 0, 0).applyQuaternion(g.quaternion)
      fwd.set(0, 0, 1).applyQuaternion(g.quaternion)
      if (k < 1) {
        const crestY = (x: number) => 1.55 * (0.3 + 0.7 * (1 - Math.pow(Math.abs(x) / 1.6, 3)))
        // Spray torn off the crest, drips falling from the curled lip, mist churning at its foot.
        for (let i = count(140, dt); i--; ) {
          const x = rnd(3)
          dust.emit(tmp2.copy(g.position).addScaledVector(side, x).addScaledVector(fwd, 0.25).setY(crestY(x)), tmp.set(rnd(0.8), 0.8 + Math.random(), rnd(0.8)).addScaledVector(fwd, 1.5), Math.random() < 0.5 ? COL.spray : COL.sparkle, 0.24, 450, now, 0.6, 4)
        }
        for (let i = count(50, dt); i--; ) {
          const x = rnd(2.4)
          dust.emit(tmp2.copy(g.position).addScaledVector(side, x).addScaledVector(fwd, 0.7).setY(crestY(x) * 0.75), tmp.set(0, -0.5, 0).addScaledVector(fwd, 2), COL.drop, 0.14, 500, now, 0, 9)
        }
        for (let i = count(60, dt); i--; )
          dust.emit(tmp2.copy(g.position).addScaledVector(side, rnd(3.2)).addScaledVector(fwd, -0.4 + Math.random() * 0.6).setY(0.1), tmp.set(rnd(0.6), 0.3, rnd(0.6)), COL.spray, 0.55, 600, now, 1.0)
      }
      if (k >= 1 && !hit) {
        hit = true
        burst({ el: 'W', scale: 2.6, full }, TARGET_HIT, now)
      }
      return k < 1.3
    },
    dispose() {
      freeGroup(g)
    },
  }
}

// Earthquake: rock blocks punch up out of the ground one after another along a path to the target,
// then burst up around them.
const GONE = new THREE.Matrix4().makeScale(0, 0, 0)
function earthquake(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  layer.add(g)
  // Three Blender-made slabs, each drawn once for all its copies.
  type B = { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; at: number; up: number; out: boolean; mesh: THREE.InstancedMesh; i: number }
  const N = 16
  const RING = 7
  const slabs = [SOLID.slab0, SOLID.slab1, SOLID.slab2].map((geo) => {
    const m = new THREE.InstancedMesh(geo, PAINTED.rock, Math.ceil((N + RING) / 3))
    m.frustumCulled = false
    for (let i = 0; i < m.count; i++) m.setMatrixAt(i, GONE)
    g.add(m)
    return m
  })
  const blocks: B[] = []
  const m4 = new THREE.Matrix4()
  const at3 = new THREE.Vector3()
  const block = (p: THREE.Vector3, r: THREE.Euler, s: THREE.Vector3, at: number, up: number) => {
    const i = blocks.length
    blocks.push({ p, q: new THREE.Quaternion().setFromEuler(r), s, at, up, out: false, mesh: slabs[i % 3], i: Math.floor(i / 3) })
  }
  const along = new THREE.Vector3().subVectors(TARGET_G, CASTER_G)
  const side = new THREE.Vector3(-along.z, 0, along.x).normalize()
  const start = 0.1
  for (let i = 0; i < N; i++) {
    const f = start + (i / (N - 1)) * (0.94 - start)
    const s = 0.85 + Math.random() * 0.5
    block(
      new THREE.Vector3().copy(CASTER_G).addScaledVector(along, f).addScaledVector(side, rnd(0.6)),
      new THREE.Euler(rnd(0.5), Math.random() * Math.PI * 2, rnd(0.5)),
      new THREE.Vector3(s, s * (0.9 + Math.random() * 0.6), s),
      (i / (N - 1)) * SIG_MS,
      0.15 + Math.random() * 0.25,
    )
  }
  // The finale: a ring of bigger blocks around the target.
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2
    block(
      new THREE.Vector3(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4).add(TARGET_G),
      new THREE.Euler(Math.sin(a) * 0.35, Math.random() * Math.PI * 2, -Math.cos(a) * 0.35, 'XZY'),
      new THREE.Vector3(1.2, 1.7 + Math.random() * 0.6, 1.2),
      SIG_MS,
      0.5,
    )
  }
  const cover = full ? coverMesh(0.7) : null
  if (cover) g.add(cover)
  let hit = false
  return {
    t0,
    update(now) {
      const k = now - t0
      for (const b of blocks) {
        const t = k - b.at
        if (t < 0) continue
        if (!b.out) {
          b.out = true
          for (let i = 0; i < 8; i++) dust.emit(b.p, tmp.set(rnd(2), 0.8 + Math.random(), rnd(2)), Math.random() < 0.5 ? COL.dust : COL.dustLight, 0.7, 700, now, 1.2)
        }
        // Punches up past its mark, settles, then sinks back.
        const h = b.s.y
        const rise = easeOut(t / 110) + 0.14 * Math.sin(clamp01((t - 70) / 160) * Math.PI)
        const sink = clamp01((t - 700) / 400)
        at3.copy(b.p).setY(-h * 1.1 + (h * 0.6 + b.up) * rise - (h + b.up) * sink)
        b.mesh.setMatrixAt(b.i, m4.compose(at3, b.q, b.s))
      }
      for (const m of slabs) m.instanceMatrix.needsUpdate = true
      if (cover) {
        // The cover rides the leading edge of the quake, facing the target.
        const f = clamp01(k / SIG_MS)
        cover.visible = k < SIG_MS
        cover.position.copy(CASTER_G).addScaledVector(along, start + f * (0.94 - start)).setY(0.7)
        faceTo(cover, TARGET_HIT)
      }
      if (k >= SIG_MS && !hit) {
        hit = true
        burst({ el: 'E', scale: 2.4, full }, TARGET_HIT, now)
      }
      return k < SIG_MS + 1200
    },
    dispose() {
      for (const m of slabs) m.dispose()
      freeGroup(g)
    },
  }
}

// Frozen Prison: a square ice roof appears over the target as soon as it's cast (the warning), a frost
// circle slides along the ground to them, then straight rectangular bars grow up from the ground and
// lock into the roof. It holds, then shatters.
const CAGE_HALF = 1.25
const PRISON_RING = new THREE.RingGeometry(CAGE_HALF * Math.SQRT2, (CAGE_HALF + 0.16) * Math.SQRT2, 4, 1, Math.PI / 4) // a square
const PRISON_RUNE = new THREE.RingGeometry(0.75, 0.82, 4, 1, 0) // a turned square, like a rune
const CAGE_H = 3.9
const BAR_GEO = (() => {
  const g = new THREE.BoxGeometry(0.2, 1, 0.2)
  g.translate(0, 0.5, 0) // grows up from the ground
  return g
})()
const ROOF_GEO = new THREE.BoxGeometry(CAGE_HALF * 2 + 0.4, 0.24, CAGE_HALF * 2 + 0.4)
const ROOF_EDGES = new THREE.EdgesGeometry(ROOF_GEO)
const ROOF_EDGE_MAT = new THREE.LineBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.9 })
const BAR_MAT = new THREE.MeshStandardMaterial({ color: 0xbfe6fb, emissive: 0x2d6f9e, roughness: 0.1, transparent: true, opacity: 0.85, flatShading: true })
const PRISON_FILL = new THREE.PlaneGeometry(CAGE_HALF * 2, CAGE_HALF * 2)
function frozenPrison(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const ring = new THREE.Mesh(PRISON_RING, fade(0x9fd8ff))
  const rune = new THREE.Mesh(PRISON_RUNE, fade(0xe8f7ff))
  for (const m of [ring, rune]) m.rotation.x = -Math.PI / 2
  g.add(ring, rune)
  if (full) {
    const fill = new THREE.Mesh(PRISON_FILL, fade(0xe8f0ff))
    ;(fill.material as THREE.MeshBasicMaterial).opacity = 0.3
    fill.rotation.x = -Math.PI / 2
    g.add(fill)
  }
  g.position.copy(CASTER_G).setY(0.04)
  layer.add(g)
  const TRAVEL = 1000
  // Bars around a square: the 4 corners and 2 between each pair.
  const cage = new THREE.Group()
  cage.position.copy(TARGET_G)
  layer.add(cage)
  const bars: THREE.Mesh[] = []
  for (let side = 0; side < 4; side++)
    for (let j = 0; j < 3; j++) {
      const f = -1 + (j / 3) * 2
      const [x, z] = [[f, -1], [1, f], [-f, 1], [-1, -f]][side]
      const b = new THREE.Mesh(BAR_GEO, BAR_MAT)
      b.position.set(x * CAGE_HALF, 0, z * CAGE_HALF)
      b.scale.y = 0.001
      b.visible = false
      cage.add(b)
      bars.push(b)
    }
  const roof = new THREE.Group()
  roof.add(new THREE.Mesh(ROOF_GEO, BAR_MAT), new THREE.LineSegments(ROOF_EDGES, ROOF_EDGE_MAT))
  roof.position.y = CAGE_H + 0.12
  roof.scale.setScalar(0.001)
  cage.add(roof)
  let hit = false
  let shattered = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      g.position.lerpVectors(CASTER_G, TARGET_G, easeOut(k / TRAVEL)).setY(0.04)
      rune.rotation.z = now / 400
      // The roof is there from the start, riding along over the square on the ground.
      if (!shattered) {
        roof.scale.setScalar(Math.max(0.001, easeOut(k / 250)))
        roof.position.set(g.position.x - TARGET_G.x, CAGE_H + 0.12 + (k < TRAVEL ? Math.sin(now / 250) * 0.06 : 0), g.position.z - TARGET_G.z)
        for (let i = count(25, dt); i--; ) dust.emit(tmp2.copy(g.position).add(tmp.set(rnd(2.6), CAGE_H, rnd(2.6))), tmp.set(0, -0.6, 0), COL.frost, 0.35, 700, now, 0.5)
      }
      if (k < TRAVEL) for (let i = count(40, dt); i--; ) dust.emit(tmp2.copy(g.position).add(tmp.set(rnd(2.5), 0.1, rnd(2.5))), tmp.set(0, 0.4, 0), COL.frost, 0.5, 600, now, 0.8)
      bars.forEach((b, i) => {
        const t = k - TRAVEL - (i % 3) * 25
        if (t < 0 || shattered) return
        b.visible = true
        b.scale.y = Math.max(0.001, CAGE_H * easeOut(t / 300))
      })
      if (k >= SIG_MS && !hit) {
        hit = true
        burst({ el: 'I', scale: 2.2, full }, TARGET_HIT, now)
      }
      if (k >= SIG_MS + 1200 && !shattered) {
        shattered = true
        g.visible = false
        cage.visible = false
        for (let i = 0; i < 30; i++) glow.emit(tmp2.copy(TARGET_G).setY(CAGE_H), tmp.randomDirection().multiplyScalar(3 + Math.random() * 3), COL.iceShard, 0.22, 700, now, 0, 8)
        for (const b of bars) {
          tmp2.copy(b.position).add(TARGET_G).setY(1.8)
          for (let i = 0; i < 8; i++) glow.emit(tmp2, tmp.randomDirection().multiplyScalar(3 + Math.random() * 3), COL.iceShard, 0.2, 700, now, 0, 8)
        }
      }
      return k < SIG_MS + 1300
    },
    dispose() {
      freeGroup(g)
      cage.removeFromParent()
    },
  }
}

// ---------- clouds (Thunderbolt, Storm, Steam, Shroud) ----------
// A lumpy puff: an icosahedron pushed in and out by a little noise, so clouds aren't smooth balls.
const PUFF_GEO2 = (() => {
  const g = new THREE.IcosahedronGeometry(0.75, 2)
  const p = g.getAttribute('position')
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    v.multiplyScalar(1 + 0.12 * Math.sin(v.x * 6 + v.y * 4) * Math.cos(v.z * 5 + v.x * 3) + 0.06 * Math.sin(v.y * 13 + v.z * 11))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
})()
const CLOUD_MAT = new THREE.MeshStandardMaterial({ color: 0x3a3b4e, emissive: 0x101022, roughness: 1 }) // storm grey, even in full light
const STEAM_MAT = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, emissive: 0x9a9ea8, roughness: 1, transparent: true, opacity: 0.93 })
const SHROUD_MAT = new THREE.MeshStandardMaterial({ color: 0x3a1f5c, emissive: 0x1c0b34, roughness: 1, transparent: true, opacity: 0.94 })
const PUFFS: [number, number, number, number][] = [[0, 0, 0, 1.2], [1.0, 0.1, 0.2, 0.95], [-1.0, 0.05, -0.1, 1], [0.4, 0.45, -0.3, 0.9], [-0.5, 0.4, 0.3, 0.85], [1.7, -0.1, -0.2, 0.7], [-1.7, -0.05, 0.1, 0.75], [0.2, -0.2, 0.6, 0.8]]
/** Single merged cloud geometry for static clouds (Thunderbolt, Storm): 1 draw call per cloud instead of 8. */
const CLOUD_GEO = (() => {
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  const parts = PUFFS.map(([x, y, z, sc], i) => {
    const g = PUFF_GEO2.clone()
    m.compose(p.set(x, y, z), q.setFromEuler(e.set(i * 1.7, i * 2.3, 0)), s.setScalar(sc))
    g.applyMatrix4(m)
    return g
  })
  const merged = mergeGeometries(parts, false)
  parts.forEach((g) => g.dispose())
  return merged
})()
const AURA_BALL = new THREE.SphereGeometry(1, 14, 10)
function makeStaticCloud(mat: THREE.Material, size = 1) {
  const g = new THREE.Group()
  const body = new THREE.Mesh(CLOUD_GEO, mat)
  body.scale.setScalar(size)
  g.add(body)
  return g
}
function makeCloud(mat: THREE.Material, size = 1) {
  const g = new THREE.Group()
  const puffs: THREE.Mesh[] = []
  for (const [x, y, z, s] of PUFFS) {
    const p = new THREE.Mesh(PUFF_GEO2, mat)
    p.position.set(x * size, y * size, z * size)
    p.scale.setScalar(s * size)
    p.rotation.set(Math.random() * 6, Math.random() * 6, 0)
    g.add(p)
    puffs.push(p)
  }
  return { g, puffs }
}
/** A cloud goes poof: it's gone at once and a burst of its own puffs rolls outward. */
function poof(at: THREE.Vector3, color: THREE.Color, now: number, w = 2.6, n = 46) {
  for (let i = 0; i < n; i++) dust.emit(tmp2.copy(at).add(tmp.set(rnd(w), rnd(0.9), rnd(w * 0.5))), tmp.randomDirection().multiplyScalar(1.2 + Math.random() * 1.6), color, 0.7 + Math.random() * 0.5, 450 + Math.random() * 250, now, 1.8)
}
const C2 = {
  cloud: C(0x8a8ca4), steam: C(0xf4f6fa), shroud: C(0x4a2a72), shroudDark: C(0x1e0c34), rain: C(0x9ab4d8),
  lava: C(0xff6a1a), lavaHot: C(0xffc24a), ash: C(0x2e2420), gold: C(0xffd774), sunWhite: C(0xfff6d8),
  plasma: C(0xff4ad8), plasmaHot: C(0xffc8f4), violet: C(0x9a6aff), dusk: C(0x2a0f3a), leaf: C(0x9cf08a), heal: C(0xfff1b0),
}

// A cloud flies over and strikes the moment it gets there. `power` > 1 is Storm's heavier version.
function cloudStrike(t0: number, from: THREE.Vector3, to: THREE.Vector3, arrive: number, full: boolean, power = 1, onStrike?: (now: number) => void): Sig {
  const cloud = makeStaticCloud(CLOUD_MAT, power > 1 ? 0.85 : 1)
  const glowIn = new THREE.Mesh(AURA_BALL, fade(power > 1 ? 0x8aa0ff : 0xbfb4ff))
  glowIn.scale.set(2.2, 0.9, 1.2)
  glowIn.position.y = -0.35
  cloud.add(glowIn)
  if (full) {
    const c = coverMesh(1.2)
    c.position.z = 0.9
    cloud.add(c)
  }
  const under = new Crackle(cloud, true)
  for (let i = 0; i < 5 + power * 2; i++)
    under.add(() => {
      const a = new THREE.Vector3(rnd(3), -0.6, rnd(1.4))
      return jagged(a, a.clone().add(new THREE.Vector3(rnd(1), -0.3 - Math.random() * 0.5, rnd(0.6))), 4, 0.08)
    }, 70, 0xffffff, 0x6a5010)
  cloud.position.copy(from)
  const yaw = Math.atan2(to.x - from.x, to.z - from.z)
  layer.add(cloud)
  const strikeG = new THREE.Group()
  layer.add(strikeG)
  let strike: Crackle | null = null
  let flare: Crackle | null = null
  let gone = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      if (!gone) {
        cloud.position.lerpVectors(from, to, easeOut(k / arrive))
        cloud.rotation.set(0, yaw, Math.sin(now / 500) * 0.03)
        under.update(now)
        ;(glowIn.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.4 * clamp01(k / arrive)
        // Storm brings rain with it.
        if (power > 1) for (let i = count(70, dt); i--; ) dust.emit(tmp2.copy(cloud.position).add(tmp.set(rnd(3), -0.7, rnd(1.4))), tmp.set(0, -9, 0), C2.rain, 0.07, 450, now)
      }
      if (k >= arrive && !strike) {
        strike = new Crackle(strikeG)
        flare = new Crackle(strikeG, true)
        const top = cloud.position.clone().setY(cloud.position.y - 0.6)
        for (let i = 0; i < 3 + power; i++) strike.add(() => jagged(top.clone().add(new THREE.Vector3(rnd(0.5), 0, rnd(0.5))), TARGET_HIT.clone().add(new THREE.Vector3(rnd(0.2), rnd(0.2), rnd(0.2))), 14, 0.22), 60, 0xffffff, power > 1 ? 0x8aa8ff : 0xffd84a)
        for (let i = 0; i < 12; i++)
          flare.add(() => jagged(TARGET_HIT, TARGET_HIT.clone().add(new THREE.Vector3(rnd(2), rnd(2), rnd(2)).normalize().multiplyScalar(0.5 + Math.random() * 0.9)), 5, 0.1), 55, 0xffffff, 0x6a5010)
        burst({ el: 'L', scale: 2.4, full }, TARGET_HIT, now)
        onStrike?.(now)
      }
      if (strike && flare) {
        const o = 1 - clamp01((k - arrive - 250) / 300)
        strike.bright = flare.bright = o
        strike.update(now)
        flare.update(now)
        strikeG.visible = o > 0
        for (let i = count(160 * o, dt); i--; ) glow.emit(tmp2.copy(TARGET_HIT).add(tmp.set(rnd(0.6), rnd(1.6), rnd(0.6))), tmp.set(rnd(6), rnd(6), rnd(6)), COL.sparkle, 0.06, 140, now)
      }
      // Its job done, it poofs away (no shrinking).
      if (k >= arrive + 450 && !gone) {
        gone = true
        cloud.visible = false
        poof(cloud.position, C2.cloud, now)
      }
      return k < arrive + 1000
    },
    dispose() {
      under.dispose()
      strike?.dispose()
      flare?.dispose()
      strikeG.removeFromParent()
      freeGroup(cloud)
    },
  }
}
// Thunderbolt: one cloud flies over from the caster and strikes the moment it gets over their head.
function thunderbolt(t0: number, full: boolean): Sig {
  // It stops a little in front of them, not right overhead, so the target sees the strike coming.
  const toward = new THREE.Vector3().subVectors(CASTER_G, TARGET_G).setY(0).normalize()
  return cloudStrike(t0, new THREE.Vector3(CASTER_G.x, 6, CASTER_G.z), TARGET_G.clone().addScaledVector(toward, 4.2).setY(6), SIG_MS, full)
}

// ---------- combos ----------
export type Combo = 'thermal' | 'storm' | 'magma' | 'glacier' | 'plasma' | 'sunfire' | 'grave' | 'steam' | 'twilight' | 'heal' | 'regen' | 'aegis' | 'doom' | 'execute' | 'shroud'
export const YOU = new THREE.Vector3(-2.6, 0, 8) // your wizard, for spells on yourself
const glowSprite = (color: number, size: number, additive = true, y = 0) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }))
  s.scale.setScalar(size)
  s.position.y = y
  return s
}
/** A projectile combo: flies FROM to the target over `ms`, `look` moves it each frame, `hit` when it lands. */
function flyer(t0: number, obj: THREE.Object3D, ms: number, look: (k: number, now: number, dt: number, dir: THREE.Vector3) => void, hit: (now: number) => void, after = 400): Sig {
  layer.add(obj)
  const dir = new THREE.Vector3().subVectors(TO, FROM).normalize()
  let done = false
  return {
    t0,
    update(now, dt) {
      const k = (now - t0) / ms
      if (k < 1) {
        obj.position.lerpVectors(FROM, TO, k)
        faceTo(obj, tmp.copy(obj.position).add(dir))
        look(k, now, dt, dir)
      } else if (!done) {
        done = true
        obj.visible = false
        hit(now)
      }
      return now - t0 < ms + after
    },
    dispose() {
      freeGroup(obj)
    },
  }
}

// Storm (Water + Lightning), as the game plays it: one strike when it lands (25), then 5 static pulses
// (0.35 s on, 0.6 s off). Throwing during a pulse fizzles and zaps you, so the pulses must read clearly:
// the three clouds sit in front of them, and each pulse fades in a burst of arcs down onto them, then out.
// About one pulse a second with soft edges: a rhythm, not a strobe.
function storm(t0: number, full: boolean): Sig {
  const toward = new THREE.Vector3().subVectors(CASTER_G, TARGET_G).setY(0).normalize()
  const side = new THREE.Vector3(-toward.z, 0, toward.x)
  const ARRIVE = SIG_MS
  const PULSE_ON = 350
  const PULSE_EVERY = 950
  const PULSES = 5
  const END = ARRIVE + 400 + PULSES * PULSE_EVERY
  const clouds = [-1.9, 0, 1.9].map((x, i) => {
    const g = makeStaticCloud(CLOUD_MAT, 0.65)
    const glowIn = new THREE.Mesh(AURA_BALL, fade(0x5a6abf))
    glowIn.scale.set(1.6, 0.6, 0.9)
    glowIn.position.y = -0.3
    g.add(glowIn)
    if (full && i === 1) {
      const c = coverMesh(1.1)
      c.position.z = 0.9
      g.add(c)
    }
    const from = CASTER_G.clone().addScaledVector(side, x).setY(5.4 + i * 0.25)
    const to = TARGET_G.clone().addScaledVector(toward, 4.5).addScaledVector(side, x).setY(6.5 + i * 0.25)
    g.position.copy(from)
    g.rotation.y = Math.atan2(-toward.x, -toward.z)
    layer.add(g)
    return { g, glowIn, from, to, lag: i * 120 }
  })
  const fx = new THREE.Group()
  layer.add(fx)
  const strike = new Crackle(fx)
  // Each cloud's bolt is a bundle of strands, like Thunderbolt's, so it reads as thick and dense.
  for (const c of clouds)
    for (let j = 0; j < 4; j++) strike.add(() => jagged(c.g.position.clone().add(new THREE.Vector3(rnd(0.5), -0.5, rnd(0.5))), TARGET_HIT.clone().add(new THREE.Vector3(rnd(0.2), rnd(0.2), rnd(0.2))), 14, 0.22), 60, 0xffffff, 0x8aa8ff)
  const pulse = new Crackle(fx, true)
  for (let j = 0; j < 12; j++)
    pulse.add(() => jagged(TARGET_HIT.clone().add(new THREE.Vector3(rnd(0.4), 1.2, rnd(0.4))), TARGET_G.clone().add(new THREE.Vector3(rnd(2.4), 0.05, rnd(2.4))), 6, 0.14), 55, 0xffffff, 0x6a8aff)
  strike.bright = pulse.bright = 0
  let struck = false
  let gone = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      if (!gone)
        for (const c of clouds) {
          c.g.position.lerpVectors(c.from, c.to, easeOut((k - c.lag) / (ARRIVE - c.lag)))
          ;(c.glowIn.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.15 * clamp01(k / ARRIVE)
          for (let i = count(50, dt); i--; ) dust.emit(tmp2.copy(c.g.position).add(tmp.set(rnd(2.4), -0.6, rnd(1.2))), tmp.set(0, -9, 0), C2.rain, 0.07, 450, now)
        }
      if (k >= ARRIVE && !struck) {
        struck = true
        burst({ el: 'L', scale: 2.4, full }, TARGET_HIT, now)
      }
      // The landing strike, then the pulses.
      strike.bright = k >= ARRIVE ? 1 - clamp01((k - ARRIVE - 200) / 250) : 0
      const pk = k - ARRIVE - 400
      let on = 0
      if (pk >= 0 && pk < PULSES * PULSE_EVERY) {
        const t = pk % PULSE_EVERY
        on = Math.min(clamp01(t / 60), 1 - clamp01((t - PULSE_ON) / 80))
      }
      pulse.bright = on
      for (const c of clouds) if (on > 0) (c.glowIn.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.25 * on
      strike.update(now)
      pulse.update(now)
      if (on > 0.5) for (let i = count(120, dt); i--; ) glow.emit(tmp2.copy(TARGET_HIT).add(tmp.set(rnd(0.8), rnd(1.6), rnd(0.8))), tmp.set(rnd(5), rnd(5), rnd(5)), COL.sparkle, 0.05, 120, now)
      if (k >= END && !gone) {
        gone = true
        for (const c of clouds) {
          c.g.visible = false
          poof(c.g.position, C2.cloud, now, 2.2, 30)
        }
      }
      return k < END + 300
    },
    dispose() {
      strike.dispose()
      pulse.dispose()
      fx.removeFromParent()
      clouds.forEach((c) => freeGroup(c.g))
    },
  }
}

// Lava: dark cooling crust over molten cracks that slowly flow. Used for Magma's glob, vent and pool.
const LAVA_MAT = new THREE.ShaderMaterial({
  uniforms: { uTime, uCool: { value: 0 } },
  vertexShader: `${NOISE}
    uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main(){
      vP = position;
      vec3 p = position + normal * (fbm(position * 2.5 + uTime * 0.8) - 0.5) * 0.25;
      vec4 w = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz);
      gl_Position = projectionMatrix * w;
    }`,
  fragmentShader: `${NOISE}
    uniform float uTime; uniform float uCool; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main(){
      float n = fbm(vP * 3.2 + vec3(0.0, -uTime * 0.5, uTime * 0.2));
      float crust = smoothstep(0.46 - uCool * 0.2, 0.56 - uCool * 0.2, n);
      float vein = 1.0 - smoothstep(0.0, 0.05, abs(n - 0.5 + uCool * 0.2));
      vec3 molten = mix(vec3(1.0, 0.32, 0.05), vec3(1.0, 0.85, 0.35), smoothstep(0.2, 0.42, 1.0 - n));
      vec3 rock = vec3(0.13, 0.07, 0.05) * (0.6 + 0.8 * n3(vP * 14.0));
      vec3 col = mix(molten, rock, crust) + vein * vec3(1.0, 0.55, 0.15) * 0.9;
      col += pow(1.0 - abs(dot(vN, vV)), 2.5) * vec3(0.9, 0.25, 0.05) * 0.6;
      gl_FragColor = vec4(col, 1.0);
    }`,
})
const LAVA_GEO = new THREE.IcosahedronGeometry(0.55, 2)
const VENT_GEO = (() => {
  const g = new THREE.CircleGeometry(1.1, 40)
  g.rotateX(-Math.PI / 2)
  return g
})()
// Magma (Fire + Earth): a small volcano (a Blender model) heaves up out of the ground in front of the caster, and a
// molten glob is lobbed high like a mortar shell onto the target, splashing into a cooling pool.
function magma(t0: number, full: boolean): Sig {
  const ventAt = new THREE.Vector3().lerpVectors(CASTER_G, TARGET_G, 0.1).setY(0.02)
  const vent = new THREE.Group()
  vent.position.copy(ventAt)
  const cone = new THREE.Mesh(SOLID.volcano, PAINTED.hot)
  cone.rotation.y = 0.6
  const fire = glowSprite(0xff6a1a, 2.6, true, 1.1)
  vent.add(cone, fire)
  layer.add(vent)
  const glob = new THREE.Group()
  glob.add(new THREE.Mesh(LAVA_GEO, LAVA_MAT), glowSprite(0xff7a2a, 2.6))
  if (full) {
    const c = coverMesh(0.7)
    c.position.z = 0.25
    glob.add(c)
  }
  glob.visible = false
  layer.add(glob)
  const splash = new THREE.Mesh(VENT_GEO, LAVA_MAT)
  splash.position.copy(TARGET_G).setY(0.03)
  splash.visible = false
  layer.add(splash)
  const OPEN = 350
  const LAUNCH = 750
  const LAND = 1900
  const from = ventAt.clone().setY(1.15)
  const p = new THREE.Vector3()
  const prev = new THREE.Vector3()
  let landed = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      // It shoulders up out of the ground, swells as the pressure builds, kicks down as it fires, then sinks away.
      const up = easeOut(k / OPEN)
      const swell = k < LAUNCH ? clamp01((k - OPEN) / (LAUNCH - OPEN)) : 0
      const kick = k >= LAUNCH ? Math.exp(-(k - LAUNCH) / 110) : 0
      const gone = clamp01((k - LAND) / 700)
      const shake = k < LAUNCH ? 0.03 * (0.4 + swell) : 0.05 * kick
      cone.scale.set(1 + swell * 0.06 + kick * 0.14, (1 + swell * 0.1 - kick * 0.22) * 1.1, 1 + swell * 0.06 + kick * 0.14)
      cone.position.set(Math.sin(now / 17) * shake, -1.15 * (1 - up) - 1.2 * gone * gone, Math.cos(now / 13) * shake)
      fire.material.opacity = (0.35 + 0.35 * swell + 0.3 * kick) * up * (1 - gone)
      if (k > 100 && k < LAND) {
        for (let i = count(k < LAUNCH ? 90 : 40, dt); i--; ) glow.emit(tmp2.copy(ventAt).add(tmp.set(rnd(0.5), 1.0, rnd(0.5))), tmp.set(rnd(1), 1.5 + Math.random() * 3, rnd(1)), Math.random() < 0.4 ? C2.lavaHot : C2.lava, 0.35, 500, now, -0.5, 4)
        for (let i = count(25, dt); i--; ) dust.emit(tmp2.copy(ventAt).add(tmp.set(rnd(0.6), 1.1, rnd(0.6))), tmp.set(rnd(0.5), 1.2 + Math.random(), rnd(0.5)), C2.ash, 0.9, 1100, now, 1.4)
      }
      if (k >= LAUNCH && k - dt * 1000 < LAUNCH) {
        // The eruption: a spray of molten bits flung up and falling back.
        for (let i = 0; i < 40; i++) glow.emit(from, tmp.set(rnd(4), 5 + Math.random() * 5, rnd(4)), Math.random() < 0.5 ? C2.lavaHot : C2.lava, 0.25, 900, now, 0, 12)
      }
      if (k >= LAUNCH && k < LAND) {
        // A high mortar arc.
        const f = (k - LAUNCH) / (LAND - LAUNCH)
        prev.copy(glob.position)
        p.lerpVectors(from, TARGET_HIT, f)
        p.y += 6 * f * (1 - f)
        glob.visible = true
        glob.position.copy(p)
        faceTo(glob, tmp.copy(p).add(p).sub(prev))
        glob.children[0].rotation.x += dt * 3
        for (let i = count(120, dt); i--; ) glow.emit(tmp2.copy(p).add(tmp.set(rnd(0.6), rnd(0.6), rnd(0.6))), tmp.set(rnd(0.5), 0.3, rnd(0.5)), Math.random() < 0.4 ? C2.lavaHot : C2.lava, 0.5, 300, now, -1)
        for (let i = count(30, dt); i--; ) dust.emit(p, tmp.set(rnd(0.4), 0.4, rnd(0.4)), C2.ash, 0.7, 900, now, 1.3)
        for (let i = count(14, dt); i--; ) glow.emit(p, tmp.set(rnd(1), 0, rnd(1)), C2.lava, 0.12, 700, now, 0, 9)
      }
      if (k >= LAND && !landed) {
        landed = true
        glob.visible = false
        splash.visible = true
        burst({ el: 'F', scale: 2.4, full }, TARGET_HIT, now)
        for (let i = 0; i < 50; i++) glow.emit(TARGET_HIT, tmp.set(rnd(6), 3 + Math.random() * 4, rnd(6)), Math.random() < 0.5 ? C2.lavaHot : C2.lava, 0.22, 800, now, 0, 12)
        for (let i = 0; i < 25; i++) dust.emit(TARGET_G, tmp.randomDirection().multiplyScalar(2).setY(1 + Math.random()), C2.ash, 1, 1000, now, 1.4)
      }
      if (landed) {
        // The splash pool cools and sinks into the ground.
        const c = clamp01((k - LAND) / 900)
        splash.scale.setScalar(0.6 + 0.6 * easeOut((k - LAND) / 200))
        splash.position.y = 0.03 - c * 0.2
      }
      return k < LAND + 900
    },
    dispose() {
      freeGroup(vent)
      freeGroup(glob)
      splash.removeFromParent()
    },
  }
}

// Glacier ice: deep blue inside, pale at the edges, snow on the faces that look up, thin white cracks.
const GLACIER_MAT = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: { uTime },
  vertexShader: `varying vec3 vW; varying vec3 vL;
    void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `${NOISE}
    varying vec3 vW; varying vec3 vL;
    void main(){
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
      vec3 v = normalize(cameraPosition - vW);
      float f = abs(dot(n, v));
      vec3 col = mix(vec3(0.75, 0.92, 1.0), vec3(0.12, 0.38, 0.7), pow(f, 0.8));
      col *= 0.75 + 0.4 * max(dot(n, normalize(vec3(0.4, 0.9, 0.3))), 0.0);
      float k = fbm(vL * 2.2);
      col += (1.0 - smoothstep(0.0, 0.025, abs(k - 0.5))) * 0.55;          // cracks
      col = mix(col, vec3(0.95, 0.98, 1.0), smoothstep(0.55, 0.8, n.y + (n3(vL * 6.0) - 0.5) * 0.3)); // snow
      gl_FragColor = vec4(col, 0.94);
    }`,
})
const GLACIER_GEO = (() => {
  // A small mountain of ice: a big peak and smaller ones leaning out round it, merged into one mesh.
  const parts: [number, number, number, number, number, number][] = [
    [0, 0, 3.4, 1.0, 0, 0], [0.9, 0.2, 2.3, 0.7, 0.35, 0.3], [-0.95, 0.1, 2.5, 0.75, -0.3, -0.2], [0.4, -0.7, 1.9, 0.6, 0.2, -0.4],
    [-0.5, 0.75, 2.0, 0.6, -0.25, 0.4], [1.5, -0.3, 1.3, 0.5, 0.5, -0.2], [-1.55, -0.35, 1.4, 0.5, -0.5, -0.1], [0.1, 0.9, 1.5, 0.55, 0.1, 0.5],
  ]
  const pos: number[] = []
  for (const [x, z, h, r, lx, lz] of parts) {
    const g = crystal(h, 0.2, r)
    g.rotateX(-Math.PI / 2)
    g.rotateZ(-lx * 0.6)
    g.rotateX(lz * 0.6)
    g.translate(x, 0, z)
    pos.push(...(g.getAttribute('position').array as Float32Array))
    g.dispose()
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
})()
const GLACIER_EDGES = new THREE.EdgesGeometry(GLACIER_GEO, 25)
const GLACIER_EDGE_MAT = new THREE.LineBasicMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.45 })
// Advancing Glacier (Ice + Earth): a mountain of ice heaves up out of the ground and grinds slowly forward,
// throwing up snow and leaving frost behind, then crushes in on the target.
function glacier(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  g.add(new THREE.Mesh(GLACIER_GEO, GLACIER_MAT), new THREE.LineSegments(GLACIER_EDGES, GLACIER_EDGE_MAT))
  if (full) {
    const c = coverMesh(1.5)
    c.position.set(0, 1.2, 1.3)
    g.add(c)
  }
  const from = new THREE.Vector3().lerpVectors(CASTER_G, TARGET_G, 0.12)
  const to = new THREE.Vector3().lerpVectors(CASTER_G, TARGET_G, 0.93)
  g.position.copy(from)
  const fwd = new THREE.Vector3().subVectors(to, from).normalize()
  layer.add(g)
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x)
  const MOVE = 2600
  let hit = false
  let left = 1 // its ice, and how big it's drawn (eases down to it)
  let size = 1
  return {
    t0,
    /** It was hit: snow and shards where the ice went. At 0 it falls apart. */
    melt(l, now) {
      if (l >= left) return
      const n = l > 0 ? 24 : 60
      for (let i = 0; i < n; i++) dust.emit(tmp2.copy(g.position).add(tmp.set(rnd(2), Math.random() * 3 * size, rnd(2))), tmp.set(rnd(1.5), 2 + Math.random() * 2, rnd(1.5)), COL.frost, 1.1, 900, now, 1.2)
      for (let i = 0; i < n; i++) glow.emit(tmp2.copy(g.position).add(tmp.set(rnd(2), Math.random() * 3 * size, rnd(2))), tmp.randomDirection().multiplyScalar(2 + Math.random() * 3), COL.iceShard, 0.22, 700, now, 0, 9)
      left = l
    },
    update(now, dt) {
      const k = now - t0
      size += (0.45 + 0.55 * left - size) * Math.min(1, dt * 6)
      g.scale.set(size, Math.max(0.01, easeOut(k / 350) * size), size)
      if (k < MOVE) {
        // Slow and heavy: it grinds forward with a slight rock.
        g.position.lerpVectors(from, to, Math.pow(k / MOVE, 1.15))
        g.rotation.set(0, Math.atan2(fwd.x, fwd.z), Math.sin(now / 180) * 0.015)
        for (let i = count(70, dt); i--; ) dust.emit(tmp2.copy(g.position).addScaledVector(fwd, 1.5).addScaledVector(side, rnd(3)).setY(0.2), tmp.set(rnd(1.5), 1 + Math.random() * 1.5, rnd(1.5)).addScaledVector(fwd, 1.5), COL.frost, 0.5, 700, now, 1, 2)
        for (let i = count(20, dt); i--; ) dust.emit(tmp2.copy(g.position).addScaledVector(fwd, -1.2).addScaledVector(side, rnd(2.6)).setY(0.05), tmp.set(0, 0.05, 0), COL.frost, 0.9, 1400, now, 0.4)
        for (let i = count(8, dt); i--; ) glow.emit(tmp2.copy(g.position).addScaledVector(fwd, 1.2).addScaledVector(side, rnd(2.4)).setY(0.6 + Math.random() * 1.5), tmp.set(rnd(2), 1 + Math.random() * 2, rnd(2)).addScaledVector(fwd, 2), COL.iceShard, 0.16, 700, now, 0, 9)
      }
      if (k >= MOVE && !hit) {
        hit = true
        g.visible = false
        burst({ el: 'I', scale: 2.8, full }, TARGET_HIT, now)
        for (let i = 0; i < 60; i++) glow.emit(tmp2.copy(g.position).add(tmp.set(rnd(2.4), Math.random() * 3, rnd(2.4))), tmp.randomDirection().multiplyScalar(3 + Math.random() * 3), COL.iceShard, 0.25, 800, now, 0, 9)
        for (let i = 0; i < 30; i++) dust.emit(g.position, tmp.randomDirection().multiplyScalar(2.5).setY(1 + Math.random()), COL.frost, 1.1, 900, now, 1.2)
      }
      return k < MOVE + 700
    },
    dispose() {
      freeGroup(g)
    },
  }
}

// Plasma: a big rippling ball of magenta energy, a white-hot middle, thin tendrils crackling round it.
const PLASMA_GEO = new THREE.SphereGeometry(0.85, 24, 18)
const PLASMA_MAT = new THREE.ShaderMaterial({
  uniforms: { uTime },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `${NOISE}
    uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){
      vP = position;
      vec3 p = position + normal * (fbm(position * 3.0 + uTime * 2.0) - 0.5) * 0.18;
      vec4 w = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz);
      gl_Position = projectionMatrix * w;
    }`,
  fragmentShader: `${NOISE}
    uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){
      float f = abs(dot(vN, vV));
      float s = fbm(vP * 2.6 + vec3(uTime * 1.5, -uTime, uTime * 0.7));
      float swirl = 1.0 - smoothstep(0.0, 0.08, abs(s - 0.5));
      vec3 col = mix(vec3(0.55, 0.05, 0.6), vec3(1.0, 0.3, 0.85), smoothstep(0.1, 0.7, f));
      col = mix(col, vec3(1.0, 0.92, 1.0), smoothstep(0.75, 1.0, f));
      col += swirl * vec3(1.0, 0.6, 1.0) * 0.6;
      float a = 0.35 + 0.65 * f;
      gl_FragColor = vec4(col * a, a);
    }`,
})
function plasma(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  g.add(new THREE.Mesh(PLASMA_GEO, PLASMA_MAT), glowSprite(0xff4ad8, 3.4))
  const ck = new Crackle(g, true)
  for (let i = 0; i < 9; i++)
    ck.add(() => {
      // Arcs skating over the surface and leaping off it.
      const a = new THREE.Vector3().randomDirection()
      const b = a.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.9)).normalize()
      const pts: THREE.Vector3[] = []
      for (let j = 0; j <= 6; j++) pts.push(new THREE.Vector3().lerpVectors(a, b, j / 6).normalize().multiplyScalar(0.92 + Math.sin((j / 6) * Math.PI) * (0.25 + Math.random() * 0.25)).add(new THREE.Vector3(rnd(0.08), rnd(0.08), rnd(0.08))))
      return pts
    }, 60, 0xffe0fa, 0xc02aff)
  if (full) {
    const c = coverMesh(1.0)
    c.position.z = 0.3
    g.add(c)
  }
  const back = new THREE.Vector3()
  return flyer(t0, g, 1250, (_k, now, dt, dir) => {
    ck.update(now)
    g.children[0].rotation.y += dt * 2
    back.copy(g.position).addScaledVector(dir, -0.8)
    for (let i = trailRate(130, dt); i--; ) glow.emit(tmp2.copy(back).add(tmp.set(rnd(1.0), rnd(1.0), rnd(1.0))), tmp.set(rnd(0.9), rnd(0.9), rnd(0.9)), Math.random() < 0.4 ? C2.plasmaHot : C2.plasma, trailSize(0.28), trailLife(320), now, -0.6)
  }, (now) => {
    ck.dispose()
    burst({ el: 'L', scale: 2.6, full }, TARGET_HIT, now)
    for (let i = 0; i < 70; i++) glow.emit(TARGET_HIT, tmp.randomDirection().multiplyScalar(3 + Math.random() * 4), Math.random() < 0.5 ? C2.plasmaHot : C2.plasma, 0.3, 500, now, -0.5)
  })
}

// Thermal Shock (Fire + Ice, reworked): a high-contrast swirling Fire-vs-Ice core split by a bright superheated
// white-hot fracture seam, wrapped by two interlocking orbiting crescents (molten flame arc + faceted ice blade)
// so both vibrant orange and electric glacial cyan read unmistakably from every angle.
const THERMAL_CORE_GEO = new THREE.SphereGeometry(0.62, 28, 20)
const THERMAL_CORE_MAT = new THREE.ShaderMaterial({
  uniforms: { uTime },
  vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main(){
      vP = normalize(position);
      vec4 w = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vV = normalize(-w.xyz);
      gl_Position = projectionMatrix * w;
    }`,
  fragmentShader: `${NOISE}
    uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main(){
      // Helical swirl splitting molten fire (+s) and glacial ice (-s) with a bright white-hot steam fracture between.
      float angle = atan(vP.y, vP.x) + vP.z * 2.2 - uTime * 2.4;
      float n = fbm(vP * 3.5 + vec3(uTime * 1.4, -uTime * 1.1, 0.0)) - 0.5;
      float s = sin(angle) + n * 0.65;
      float f = clamp(dot(vN, vV), 0.0, 1.0);
      // Bold cel-banded fire vs ice palettes.
      vec3 fire = mix(vec3(1.0, 0.28, 0.05), vec3(1.0, 0.86, 0.28), smoothstep(0.15, 0.72, f));
      vec3 ice  = mix(vec3(0.08, 0.55, 0.98), vec3(0.76, 0.96, 1.0), smoothstep(0.1, 0.65, 1.0 - f * 0.7));
      vec3 col = mix(ice, fire, smoothstep(-0.1, 0.1, s));
      // Bright superheated fracture seam right where fire and ice collide.
      float seam = 1.0 - smoothstep(0.0, 0.14, abs(s));
      col = mix(col, vec3(1.0, 0.98, 0.95), seam * 0.92);
      // Crisp rim boost for incoming readability.
      col += mix(vec3(0.45, 0.9, 1.0), vec3(1.0, 0.65, 0.2), step(0.0, s)) * pow(1.0 - f, 2.2) * 0.7;
      gl_FragColor = vec4(col, 1.0);
    }`,
})
const THERMAL_ARC_GEO = new THREE.TorusGeometry(0.95, 0.11, 7, 22, Math.PI * 1.15)
const THERMAL_FIRE_ARC = new THREE.MeshBasicMaterial({ color: 0xff6e1a })
const THERMAL_ICE_ARC = new THREE.MeshStandardMaterial({ color: 0x62dfff, emissive: 0x2698e8, emissiveIntensity: 0.9, roughness: 0.15, flatShading: true })
const THERMAL_ICE_EDGES = new THREE.EdgesGeometry(THERMAL_ARC_GEO, 20)
const THERMAL_WAKE_F = new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
const THERMAL_WAKE_I = new THREE.MeshBasicMaterial({ color: 0x4ad8ff, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })

function thermal(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const core = new THREE.Mesh(THERMAL_CORE_GEO, THERMAL_CORE_MAT)
  const rings = new THREE.Group()
  const fireArc = new THREE.Mesh(THERMAL_ARC_GEO, THERMAL_FIRE_ARC)
  fireArc.rotation.set(0.45, 0, 0)
  const iceArc = new THREE.Group()
  iceArc.add(new THREE.Mesh(THERMAL_ARC_GEO, THERMAL_ICE_ARC), new THREE.LineSegments(THERMAL_ICE_EDGES, ICE_EDGE_MAT[1]))
  iceArc.rotation.set(-0.45, 0, Math.PI)
  rings.add(fireArc, iceArc)
  // Twin clean tapered wakes (fire & ice) so Thermal Shock reads boldly even when particle trails are Off.
  const wf = new THREE.Mesh(WAKE_GEO, THERMAL_WAKE_F)
  wf.position.x = -0.22
  wf.scale.set(0.75, 0.75, 1.35)
  const wi = new THREE.Mesh(WAKE_GEO, THERMAL_WAKE_I)
  wi.position.x = 0.22
  wi.scale.set(0.75, 0.75, 1.35)
  g.add(core, rings, wf, wi, glowSprite(0xff7a24, 1.35), glowSprite(0x4ad8ff, 1.35))
  if (full) {
    const c = coverMesh(1.05)
    c.position.z = 0.35
    g.add(c)
  }
  const back = new THREE.Vector3()
  const sideV = new THREE.Vector3()
  return flyer(t0, g, 1150, (_k, now, dt, dir) => {
    core.rotation.z += dt * 3.8
    rings.rotation.z -= dt * 5.2
    rings.rotation.y = Math.sin(now / 260) * 0.35
    back.copy(g.position).addScaledVector(dir, -0.55)
    sideV.set(0, 1, 0).cross(dir).normalize().applyAxisAngle(dir, rings.rotation.z)
    for (let i = trailRate(75, dt); i--; ) glow.emit(tmp2.copy(back).addScaledVector(sideV, -0.55 + rnd(0.25)), tmp.set(rnd(0.5), 0.5 + Math.random() * 0.5, rnd(0.5)), Math.random() < 0.45 ? COL.flameHot : COL.flame, trailSize(0.36), trailLife(280), now, -1)
    for (let i = trailRate(50, dt); i--; ) glow.emit(tmp2.copy(back).addScaledVector(sideV, 0.55 + rnd(0.25)), tmp.set(rnd(0.3), -0.1, rnd(0.3)), COL.iceShard, trailSize(0.34), trailLife(420), now, 0.5)
  }, (now) => {
    burst({ el: 'F', scale: 1.9, full }, TARGET_HIT, now)
    burst({ el: 'I', scale: 1.9, full }, TARGET_HIT, now)
  })
}

// Twilight (Angelic + Unholy): a disc of light and dark, yin and yang, turning on its upright axis as it flies.
const TWILIGHT_GEO = new THREE.CircleGeometry(0.8, 36)
const TWILIGHT_MAT = new THREE.ShaderMaterial({
  uniforms: { uTime },
  transparent: true,
  side: THREE.DoubleSide,
  vertexShader: `varying vec2 vP; void main(){ vP = position.xy / 0.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `${NOISE}
    uniform float uTime; varying vec2 vP;
    void main(){
      vec2 p = vP;
      float r = length(p);
      bool dark = p.x > 0.0;
      if (length(p - vec2(0.0, 0.5)) < 0.5) dark = true;
      if (length(p + vec2(0.0, 0.5)) < 0.5) dark = false;
      if (length(p - vec2(0.0, 0.5)) < 0.14) dark = false;
      if (length(p + vec2(0.0, 0.5)) < 0.14) dark = true;
      float sh = fbm(vec3(p * 4.0, uTime * 0.8));
      vec3 light = vec3(1.0, 0.93, 0.74) * (0.85 + 0.3 * sh);
      vec3 night = vec3(0.22, 0.07, 0.42) * (0.7 + 0.6 * sh) + vec3(0.6, 0.5, 1.0) * step(0.985, n3(vec3(p * 40.0, 1.0)));
      vec3 col = dark ? night : light;
      float rim = smoothstep(0.86, 0.98, r);
      col = mix(col, vec3(0.75, 0.6, 1.0), rim);
      gl_FragColor = vec4(col, 1.0 - smoothstep(0.98, 1.0, r));
    }`,
})
function twilight(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const disc = new THREE.Mesh(TWILIGHT_GEO, TWILIGHT_MAT)
  g.add(disc, glowSprite(0x9a6aff, 2.6))
  if (full) {
    const c = coverMesh(0.85)
    c.position.z = 0.1
    g.add(c)
  }
  return flyer(t0, g, 1150, (_k, now, dt) => {
    disc.rotation.y = now / 160
    for (let i = trailRate(65, dt); i--; ) glow.emit(tmp2.copy(g.position).add(tmp.set(rnd(1.1), rnd(1.1), rnd(1.1))), tmp.set(rnd(0.5), rnd(0.5), rnd(0.5)), Math.random() < 0.5 ? C2.heal : C2.violet, trailSize(0.13), trailLife(450), now)
    for (let i = trailRate(18, dt); i--; ) dust.emit(tmp2.copy(g.position).add(tmp.set(rnd(0.7), rnd(0.7), rnd(0.7))), tmp.set(0, 0.2, 0), C2.dusk, trailSize(0.42), trailLife(500), now, 0.8)
  }, (now) => {
    for (let i = 0; i < 60; i++) glow.emit(TARGET_HIT, tmp.randomDirection().multiplyScalar(2 + Math.random() * 3), i % 2 ? C2.heal : C2.violet, 0.22, 600, now)
    for (let i = 0; i < 20; i++) dust.emit(TARGET_HIT, tmp.randomDirection().multiplyScalar(1.5), C2.dusk, 0.8, 700, now, 1.4)
  })
}

// Chains: oval links round a circle, merged into 1 draw call per ring (cached by radius; saves 150 draw calls on Gravestone).
const LINK_GEO = new THREE.TorusGeometry(0.1, 0.028, 6, 12)
const LINK_MAT = new THREE.MeshStandardMaterial({ color: 0x2a2433, emissive: 0x3a1260, metalness: 0.8, roughness: 0.35 })
const chainGeoCache = new Map<number, THREE.BufferGeometry>()
function chainRing(r: number) {
  let geo = chainGeoCache.get(r)
  if (!geo) {
    const n = Math.round((Math.PI * 2 * r) / 0.17)
    const parts: THREE.BufferGeometry[] = []
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const s = new THREE.Vector3(1.5, 1, 1)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      q.setFromEuler(e.set(0, -(a + Math.PI / 2), 0))
      if (i % 2) q.multiply(qx)
      m.compose(p.set(Math.cos(a) * r, 0, Math.sin(a) * r), q, s)
      const g = LINK_GEO.clone()
      g.applyMatrix4(m)
      parts.push(g)
    }
    geo = mergeGeometries(parts, false)
    parts.forEach((g) => g.dispose())
    chainGeoCache.set(r, geo)
  }
  return new THREE.Mesh(geo, LINK_MAT)
}
// Gravestone: a headstone with a glowing carved cross, bound in chains, trailing dark smoke. On the
// target, chains wrap round them and pull tight (no healing).
function gravestone(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const stone = new THREE.Group()
  stone.add(new THREE.Mesh(SOLID.gravestone, PAINTED.stone))
  for (const [y, tilt] of [[0.15, 0.35], [0.25, -0.35]]) {
    const ch = chainRing(0.6)
    ch.scale.set(1, 1, 0.45)
    ch.position.y = y
    ch.rotation.z = tilt
    stone.add(ch)
  }
  stone.add(glowSprite(0x7a3aff, 2.2))
  stone.scale.setScalar(1.15)
  g.add(stone)
  if (full) {
    const c = coverMesh(0.85)
    c.position.z = 0.35
    g.add(c)
  }
  const bind = new THREE.Group()
  bind.position.copy(TARGET_G)
  bind.visible = false
  layer.add(bind)
  const rings = [0.7, 1.5, 2.3].map((y) => {
    const r = chainRing(1)
    r.position.y = y
    r.rotation.z = rnd(0.3)
    bind.add(r)
    return r
  })
  let at = 0
  const fly = flyer(t0, g, 1150, (_k, now, dt) => {
    stone.rotation.z = Math.sin(now / 200) * 0.25
    stone.rotation.y = now / 300
    for (let i = trailRate(55, dt); i--; ) dust.emit(tmp2.copy(g.position).add(tmp.set(rnd(0.7), rnd(0.7), rnd(0.7))), tmp.set(rnd(0.25), 0.3, rnd(0.25)), Math.random() < 0.5 ? C2.dusk : C2.shroudDark, trailSize(0.52), trailLife(600), now, 1.0)
    for (let i = trailRate(14, dt); i--; ) glow.emit(tmp2.copy(g.position).add(tmp.set(rnd(0.9), rnd(0.9), rnd(0.9))), tmp.set(0, 0.3, 0), C2.violet, trailSize(0.1), trailLife(450), now)
  }, (now) => {
    at = now
    bind.visible = true
    burst({ el: 'E', scale: 1.8, full }, TARGET_HIT, now)
    for (let i = 0; i < 30; i++) dust.emit(TARGET_HIT, tmp.randomDirection().multiplyScalar(2), C2.dusk, 0.9, 800, now, 1.3)
  }, 1700)
  return {
    t0,
    update(now, dt) {
      const alive = fly.update(now, dt)
      if (at) {
        const t = now - at
        // The chains snap in from wide and pull tight, then turn slowly, then go.
        rings.forEach((r, i) => {
          r.scale.setScalar(0.75 + 1.2 * (1 - easeOut((t - i * 70) / 260)))
          r.rotation.y = (i % 2 ? 1 : -1) * now / 900
        })
        if (t > 1400 && bind.visible) {
          bind.visible = false
          for (let i = 0; i < 40; i++) dust.emit(tmp2.copy(TARGET_G).add(tmp.set(rnd(1.6), 0.5 + Math.random() * 2, rnd(1.6))), tmp.set(rnd(1), 0.8, rnd(1)), C2.dusk, 0.6, 600, now, 1)
        }
      }
      return alive
    },
    dispose() {
      fly.dispose()
      freeGroup(bind)
    },
  }
}

// Steam (Fire + Water): a thick white cloud drifts over and settles on the target, churning round them
// while it lasts, then poofs away.
function steam(t0: number, full: boolean): Sig {
  const mat = STEAM_MAT.clone()
  const { g, puffs } = makeCloud(mat, 0.8)
  if (full) {
    const c = coverMesh(1.1)
    c.position.z = 0.9
    g.add(c)
  }
  layer.add(g)
  const from = FROM.clone()
  const land = TARGET_G.clone().setY(1.7)
  const FLY = 1100
  const HOLD = 2800
  const phase = puffs.map(() => Math.random() * 6)
  const home = puffs.map((p) => p.position.clone())
  // Where each puff settles: a ring round them, open toward the front (where their drawing floats and
  // where they look), low enough to leave their face and the view ahead clear.
  const toward = new THREE.Vector3().subVectors(CASTER_G, TARGET_G).setY(0).normalize()
  const face = Math.atan2(toward.x, toward.z)
  const ring = puffs.map((_, i) => {
    const a = face + Math.PI + (i / (puffs.length - 1) - 0.5) * (Math.PI * 1.35)
    return new THREE.Vector3(Math.sin(a) * 1.35, 0.5 + (i % 3) * 0.55, Math.cos(a) * 1.35)
  })
  const start = puffs.map(() => new THREE.Vector3())
  let gone = false
  let settled = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      if (gone) return k < FLY + HOLD + 600
      if (k < FLY) {
        const f = k / FLY
        g.position.lerpVectors(from, land, f)
        g.position.y += 1.8 * f * (1 - f)
        faceTo(g, tmp.set(land.x, g.position.y, land.z))
        for (let i = count(40, dt); i--; ) dust.emit(tmp2.copy(g.position).add(tmp.set(rnd(2), rnd(0.8), rnd(1))), tmp.set(rnd(0.3), 0.4, rnd(0.3)), C2.steam, 0.6, 600, now, 1.2)
      } else {
        // Settled on them: it opens into a loose, see-through ring round them.
        if (!settled) {
          settled = true
          puffs.forEach((p, i) => start[i].copy(p.position).applyQuaternion(g.quaternion))
          g.rotation.set(0, 0, 0)
        }
        g.position.copy(TARGET_G)
        const f = easeOut((k - FLY) / 450)
        mat.opacity = 0.93 - 0.38 * f
        puffs.forEach((p, i) => {
          tmp.copy(start[i]).setY(start[i].y + 1.7)
          home[i].lerpVectors(tmp, ring[i], f)
          p.scale.setScalar(PUFFS[i][3] * 0.8 * (1 - 0.1 * f))
        })
        for (let i = count(30, dt); i--; ) dust.emit(tmp2.copy(TARGET_G).add(tmp.set(rnd(3), 2.5 + Math.random(), rnd(3))), tmp.set(rnd(0.2), 0.5 + Math.random() * 0.4, rnd(0.2)), C2.steam, 0.5, 900, now, 1.5)
      }
      puffs.forEach((p, i) => p.position.copy(home[i]).add(tmp.set(Math.sin(now / 400 + phase[i]) * 0.12, Math.cos(now / 350 + phase[i]) * 0.1, 0)))
      if (k >= FLY + HOLD) {
        gone = true
        g.visible = false
        poof(TARGET_G.clone().setY(1.2), C2.steam, now, 3.4, 60)
      }
      return true
    },
    dispose() {
      freeGroup(g)
    },
  }
}

// Sunfire (Fire + Angelic): a phoenix bursts up out of the ground beside the caster, climbs high, and spits
// a blazing little sun down onto the target.
// The phoenix (references: FFXVI's Phoenix, Fawkes, Anivia's Phoenixmancer): a slender body and neck, a
// small head with a beak and a swept crest, a wingspan far wider than its body with the wing breaking into
// long flame feathers at the tips, and long tail plumes streaming far behind as ribbons of fire.
// The bird is a rigged Blender model: its wingbeat and its spit are animations made there. The streaming tail ribbons,
// the embers and the sun are code, since they follow where it has been.
const PHOENIX_MAT = phoenixMat(uTime, NOISE)
const TAIL_MAT = new THREE.ShaderMaterial({
  uniforms: { uTime },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aK; attribute float aS; varying float vK; varying float vS;
    void main(){ vK = aK; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `${NOISE}
    uniform float uTime; varying float vK; varying float vS;
    void main(){
      float n = fbm(vec3(vK * 6.0 - uTime * 3.0, vS * 3.0, uTime));
      vec3 col = mix(vec3(1.0, 0.85, 0.45), vec3(1.0, 0.35, 0.06), smoothstep(0.0, 0.5, vK));
      col = mix(col, vec3(0.7, 0.08, 0.04), smoothstep(0.6, 1.0, vK));
      float edge = 1.0 - smoothstep(0.5, 1.0, abs(vS * 2.0 - 1.0) + n * 0.3);
      float a = (1.0 - vK) * edge * (0.6 + 0.4 * n);
      gl_FragColor = vec4(col * a, a);
    }`,
})
/** A ribbon of fire that streams behind a moving point (world space), ring-buffered (zero per-frame allocations). */
class Ribbon {
  mesh: THREE.Mesh
  private xs: Float32Array
  private ys: Float32Array
  private zs: Float32Array
  private head = 0
  private len = 0
  n: number
  width: number
  sway: number
  phase: number
  constructor(n = 26, width = 0.35, sway = 0, phase = 0) {
    this.n = n
    this.width = width
    this.sway = sway
    this.phase = phase
    this.xs = new Float32Array(n)
    this.ys = new Float32Array(n)
    this.zs = new Float32Array(n)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 2 * 3), 3))
    g.setAttribute('aK', new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => Math.floor(i / 2) / (n - 1)), 1))
    g.setAttribute('aS', new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => i % 2), 1))
    const idx: number[] = []
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, TAIL_MAT)
    this.mesh.frustumCulled = false
    layer.add(this.mesh)
  }
  update(head: THREE.Vector3, side: THREE.Vector3, now: number) {
    this.head = (this.head - 1 + this.n) % this.n
    this.xs[this.head] = head.x
    this.ys[this.head] = head.y
    this.zs[this.head] = head.z
    if (this.len < this.n) this.len++
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const n1 = this.n - 1
    for (let i = 0; i < this.n; i++) {
      const idx = (this.head + (i < this.len ? i : this.len - 1)) % this.n
      const px = this.xs[idx]
      const py = this.ys[idx]
      const pz = this.zs[idx]
      const k = i / n1
      const w = this.width * (0.4 + k) // the plume widens toward its end
      const off = Math.sin(now / 200 - k * 5 + this.phase) * this.sway * k
      const l = off - w
      const r = off + w
      const yOff = k * 0.2
      pos.setXYZ(i * 2, px + side.x * l, py + side.y * l + yOff, pz + side.z * l)
      pos.setXYZ(i * 2 + 1, px + side.x * r, py + side.y * r + yOff, pz + side.z * r)
    }
    pos.needsUpdate = true
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
  }
}
function makePhoenix() {
  const rig = new Rig('phoenix', PHOENIX_MAT)
  const bird = rig.root
  bird.add(glowSprite(0xff6a1a, 1.5))
  // Ribbons of fire off the ends of its tail.
  const tails = [new Ribbon(30, 0.12, 0.5, 0), new Ribbon(24, 0.1, 0.7, 1.5), new Ribbon(24, 0.1, 0.7, 3)]
  const tailAt = new THREE.Vector3()
  const side = new THREE.Vector3()
  let beat = 0
  return {
    bird,
    /** `beatMs`: one wingbeat. `spit`: seconds into the spit (it strikes at 0.77). */
    update(now: number, dt: number, beatMs: number, spit: number) {
      beat = (beat + (dt * 1000) / beatMs) % 1
      rig.pose({ flap: beat * 0.8, spit })
      rig.boneAt('tail3', tailAt)
      side.set(1, 1, 0).normalize().transformDirection(bird.matrix) // ribbons slanted, never edge-on
      tails.forEach((r, i) => r.update(tmp2.copy(tailAt).addScaledVector(side, (i - 1) * 0.35), side, now))
    },
    /** Just ahead of its beak. */
    mouth(out: THREE.Vector3) {
      return rig.boneAt('jaw', out).addScaledVector(tmp.set(0, 0, 1).transformDirection(bird.matrix), 1.15).setY(out.y - 0.15)
    },
    dispose() {
      tails.forEach((r) => r.dispose())
      rig.dispose()
      freeGroup(bird)
    },
  }
}
const RAY_TEX = (() => {
  const c = mkCanvas()
  c.width = c.height = 128
  const x = c.getContext('2d')!
  x.translate(64, 64)
  for (let i = 0; i < 18; i++) {
    x.rotate((Math.PI * 2) / 18)
    const gr = x.createLinearGradient(0, 0, 0, 62)
    gr.addColorStop(0, 'rgba(255,255,230,.9)')
    gr.addColorStop(1, 'rgba(255,200,80,0)')
    x.fillStyle = gr
    x.beginPath()
    x.moveTo(-4, 0)
    x.lineTo(0, i % 2 ? 62 : 44)
    x.lineTo(4, 0)
    x.fill()
  }
  return new THREE.CanvasTexture(c)
})()
// Sunfire (Fire + Angelic): a phoenix bursts up out of the ground beside the caster, climbs, and spits a
// blazing little sun down at the target, then flies off upward and bursts into embers.
function sunfire(t0: number, full: boolean): Sig {
  const ph = makePhoenix()
  const bird = ph.bird
  bird.scale.setScalar(0.001)
  layer.add(bird)
  const sun = new THREE.Group()
  const core = new THREE.Mesh(FIRE_GEO, FIRE[1][0])
  const shell = new THREE.Mesh(FIRE_GEO, FIRE[1][1])
  shell.scale.setScalar(1.5)
  const rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: RAY_TEX, color: 0xffe9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  rays.scale.setScalar(3.2)
  sun.add(core, shell, rays, glowSprite(0xffd774, 3.4))
  if (full) {
    const c = coverMesh(0.7)
    c.position.z = 0.3
    sun.add(c)
  }
  sun.visible = false
  layer.add(sun)
  const ground = new THREE.Vector3().lerpVectors(CASTER_G, TARGET_G, 0.08).add(new THREE.Vector3(1.6, 0, 0))
  const perch = new THREE.Vector3().lerpVectors(CASTER_G, TARGET_G, 0.45).setY(5.6)
  const RISE = 950
  const SPIT = 1450
  const LAND = 2050
  const p = new THREE.Vector3()
  const look = new THREE.Vector3()
  const mouth = new THREE.Vector3()
  let landed = false
  let left = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      if (k < 400) for (let i = count(200, dt); i--; ) glow.emit(tmp2.copy(ground).add(tmp.set(rnd(1.6), 0.1, rnd(1.6))), tmp.set(rnd(1), 3 + Math.random() * 3, rnd(1)), Math.random() < 0.4 ? COL.flameHot : COL.flame, 0.6, 450, now, -1)
      if (!left) {
        bird.scale.setScalar(Math.max(0.001, easeOut(k / 250)) * 1.3)
        if (k < RISE) {
          // Climbs in a curve, nose up, then levels off facing the target.
          const f = easeOut(k / RISE)
          p.lerpVectors(ground, perch, f)
          p.y = ground.y + (perch.y - ground.y) * Math.sin((f * Math.PI) / 2)
          bird.position.copy(p)
          faceTo(bird, look.copy(perch).lerp(TARGET_HIT, f).setY(perch.y + 6 * (1 - f)))
        } else if (k < LAND) {
          // Hovering: it rears back as it spits.
          bird.position.copy(perch).add(tmp.set(0, Math.sin(now / 160) * 0.15, 0))
          faceTo(bird, look.copy(TARGET_HIT).setY(TARGET_HIT.y + 3))
        } else {
          // Flies off up and away.
          bird.position.y += dt * 6
          bird.position.addScaledVector(tmp.subVectors(TARGET_G, CASTER_G).setY(0).normalize(), dt * 4)
        }
        bird.updateMatrix()
        ph.update(now, dt, k < RISE || k > LAND ? 430 : 760, (k - SPIT + 767) / 1000)
        for (let i = count(60, dt); i--; ) glow.emit(bird.position, tmp.set(rnd(2), -1 - Math.random(), rnd(2)), COL.ember, 0.1, 900, now, 0, 3)
      }
      // The sun gathers at its beak, then is spat down at the target.
      if (k < SPIT) ph.mouth(mouth)
      if (k >= RISE - 200 && k < SPIT) {
        sun.visible = true
        sun.position.copy(mouth)
        sun.scale.setScalar(Math.max(0.01, easeOut((k - RISE + 200) / 600)) * 0.42)
      }
      if (k >= SPIT && k < LAND) {
        const f = Math.pow((k - SPIT) / (LAND - SPIT), 1.3)
        sun.scale.setScalar(0.42 + 0.58 * clamp01(f * 3))
        sun.position.lerpVectors(mouth, TARGET_HIT, f)
        faceTo(sun, TARGET_HIT)
        for (let i = count(140, dt); i--; ) glow.emit(tmp2.copy(sun.position).add(tmp.set(rnd(0.8), rnd(0.8), rnd(0.8))), tmp.set(rnd(0.5), 0.6, rnd(0.5)), Math.random() < 0.5 ? C2.sunWhite : C2.gold, 0.5, 350, now, -1)
      }
      if (sun.visible) rays.material.rotation = now / 900
      if (k >= LAND && !landed) {
        landed = true
        sun.visible = false
        burst({ el: 'F', scale: 2.6, full }, TARGET_HIT, now)
        for (let i = 0; i < 60; i++) glow.emit(TARGET_HIT, tmp.randomDirection().multiplyScalar(3 + Math.random() * 4), Math.random() < 0.5 ? C2.sunWhite : C2.gold, 0.25, 700, now)
      }
      if (k >= LAND + 600 && !left) {
        left = true
        bird.visible = false
        for (let i = 0; i < 80; i++) glow.emit(tmp2.copy(bird.position).add(tmp.set(rnd(2.4), rnd(0.8), rnd(1))), tmp.randomDirection().multiplyScalar(1.5 + Math.random() * 2), Math.random() < 0.5 ? COL.flameHot : COL.ember, 0.25, 800, now, 0, 2)
        ph.dispose()
      }
      return k < LAND + 1200
    },
    dispose() {
      if (!left) ph.dispose()
      freeGroup(sun)
    },
  }
}
// Heal (Angelic): soft gold light rises round them, a ring on the ground and motes drifting up.
const HEAL_RING = (() => {
  const g = new THREE.RingGeometry(0.9, 1.15, 48)
  g.rotateX(-Math.PI / 2)
  return g
})()
function selfGlow(t0: number, at: THREE.Vector3, color: number, motes: THREE.Color, ms: number, pulses: number): Sig {
  const g = new THREE.Group()
  g.position.copy(at)
  const ring = new THREE.Mesh(HEAL_RING, fade(color))
  g.add(ring)
  const halo = glowSprite(color, 3)
  halo.position.y = 1.6
  g.add(halo)
  layer.add(g)
  const every = ms / pulses
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      const pk = (k % every) / every
      // Each pulse: the ring swells from the feet up to the head and fades.
      ring.position.y = 0.05 + pk * 3
      ring.scale.setScalar(1.2 - pk * 0.5)
      ;(ring.material as THREE.MeshBasicMaterial).opacity = (1 - pk) * 0.8 * (k < ms ? 1 : 0)
      ;(halo.material as THREE.SpriteMaterial).opacity = 0.5 * (1 - clamp01((k - ms + 300) / 300))
      if (k < ms)
        for (let i = count(70, dt); i--; ) {
          const a = Math.random() * Math.PI * 2
          const r = 0.6 + Math.random() * 0.7
          glow.emit(tmp2.copy(at).add(tmp.set(Math.cos(a) * r, Math.random() * 2.8, Math.sin(a) * r)), tmp.set(-Math.sin(a) * 0.4, 0.8 + Math.random() * 0.6, Math.cos(a) * 0.4), motes, 0.12, 900, now)
        }
      return k < ms + 400
    },
    dispose() {
      freeGroup(g)
    },
  }
}
const heal = (t0: number) => selfGlow(t0, YOU, 0xffe9a0, C2.heal, 1600, 2)
const regen = (t0: number) => selfGlow(t0, YOU, 0xa8f0a0, C2.leaf, 3000, 5)

// Aegis: a thin shell of light round them, mostly clear so it never hides your drawing. Its look tells
// you its state: gold and brighter as it stores damage, white with a honeycomb when full, cracking red
// once it's past full, then it shatters when it breaks.
const AEGIS_GEO = new THREE.SphereGeometry(1, 28, 20)
function aegisMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime, uFill: { value: 0 }, uFull: { value: 0 }, uCrack: { value: 0 }, uHit: { value: new THREE.Vector3(0, 0, -1) }, uHitT: { value: -10 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vP = normalize(position); vec4 w = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz); gl_Position = projectionMatrix * w; }`,
    fragmentShader: `${NOISE}
      uniform float uTime; uniform float uFill; uniform float uFull; uniform float uCrack; uniform vec3 uHit; uniform float uHitT;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        float rim = pow(1.0 - abs(dot(vN, vV)), 3.0);
        vec2 uv = vec2(atan(vP.z, vP.x) * 3.0, vP.y * 5.0);
        vec2 h = abs(fract(uv * vec2(1.0, 0.577) + vec2(0.5 * floor(uv.y * 0.577), 0.0)) - 0.5);
        float hex = 1.0 - smoothstep(0.0, 0.06, min(abs(h.x - 0.5), abs(h.y - 0.5)));
        vec3 gold = vec3(1.0, 0.78, 0.3), white = vec3(1.0, 0.97, 0.88), red = vec3(1.0, 0.3, 0.2);
        vec3 col = mix(gold, white, uFull);
        float a = rim * (0.35 + 0.65 * uFill) + hex * uFull * (0.12 + 0.05 * sin(uTime * 3.0));
        float c = 1.0 - smoothstep(0.0, 0.03, abs(fbm(vP * 4.0) - 0.5));
        col = mix(col, red, uCrack * 0.6);
        a += c * uCrack * 0.4;
        float d = acos(clamp(dot(vP, uHit), -1.0, 1.0));
        float t = uTime - uHitT;
        a += exp(-pow((d - t * 3.5) * 6.0, 2.0)) * max(0.0, 1.0 - t * 2.0) * 0.8;
        gl_FragColor = vec4(col * a, a);
      }`,
  })
}
/** Aegis in the game: a shell on a fighter, driven by their Aegis status (fill 0..1, full, hit ripples). */
export function makeAegis() {
  const mat = aegisMat()
  const shell = new THREE.Mesh(AEGIS_GEO, mat)
  shell.scale.set(1.15, 1.85, 1.15)
  shell.position.y = 1.75
  const u = mat.uniforms
  return {
    shell,
    set(fill: number, full: boolean) {
      u.uFill.value = fill
      u.uFull.value = full ? 1 : 0
    },
    /** A ripple where a spell struck it (`dir`: from the shell's centre toward the hit, in its own space). */
    hit(dir: THREE.Vector3, now: number) {
      u.uHit.value.copy(dir).normalize()
      u.uHitT.value = now / 1000
    },
    dispose() {
      shell.removeFromParent()
      mat.dispose()
    },
  }
}
function aegis(t0: number): Sig {
  const mat = aegisMat()
  const shell = new THREE.Mesh(AEGIS_GEO, mat)
  shell.position.copy(YOU).setY(1.75)
  shell.scale.set(1.15, 1.85, 1.15)
  layer.add(shell)
  const hits = [700, 1200, 1700, 2200, 3000, 3600]
  let next = 0
  const u = mat.uniforms
  const toward = new THREE.Vector3().subVectors(TARGET_HIT, shell.position).normalize()
  let broke = false
  return {
    t0,
    update(now) {
      const k = now - t0
      if (!broke) shell.scale.set(1.15, 1.85, 1.15).multiplyScalar(Math.max(0.01, easeOut(k / 300)))
      if (next < hits.length && k >= hits[next]) {
        const i = next++
        u.uHit.value.copy(toward).add(tmp.set(rnd(0.6), rnd(0.6), rnd(0.6))).normalize()
        u.uHitT.value = now / 1000
        const at = tmp2.copy(shell.position).add(tmp.copy(u.uHit.value).multiply(shell.scale))
        for (let j = 0; j < 16; j++) glow.emit(at, tmp.randomDirection().multiplyScalar(2), C2.gold, 0.12, 300, now)
        u.uFill.value = Math.min(1, (i + 1) / 4)
        if (i === 3) u.uFull.value = 1
        if (i === 4) u.uCrack.value = 1
        if (i === 5) {
          broke = true
          shell.visible = false
          for (let j = 0; j < 90; j++) glow.emit(tmp2.copy(shell.position).add(tmp.randomDirection().multiply(shell.scale)), tmp.randomDirection().multiplyScalar(2 + Math.random() * 2), j % 3 ? C2.gold : C2.sunWhite, 0.16, 600, now, 0, 6)
        }
      }
      return k < 4200
    },
    dispose() {
      shell.removeFromParent()
      mat.dispose()
    },
  }
}

function makeSkull() {
  const g = new THREE.Group()
  // The lower jaw hangs from its hinge under the ears.
  const jaw = new THREE.Mesh(SOLID.jaw, PAINTED.bone)
  jaw.position.set(0, -0.12, -0.05)
  g.add(new THREE.Mesh(SOLID.skull, PAINTED.bone), jaw)
  // A small cold light deep in each socket.
  const eyes = [-0.15, 0.15].map((x) => {
    const e = glowSprite(0xc070ff, 0.2)
    e.position.set(x, -0.01, 0.25)
    g.add(e)
    return e
  })
  return { g, jaw, eyes }
}
const DOOM_MS = 2500 // as combat.ts
let doomSwing = false
// Doom (Unholy): the skull flies at them like a projectile. When it lands it hangs over them and the reaper
// rises behind them, its scythe slowly lifting for DOOM_MS (2.5 s): that's the timer. Cast a spell in time
// and it comes apart; if not, it swings. The mock plays one, then the other.
/** Doom. `fate` (the game): whether they cast in time; without it (the mock) it alternates, decided at the end. */
export type DoomFate = () => 'wait' | 'swing' | 'cast'
export function doom(t0: number, full: boolean, fate?: DoomFate): Sig {
  const swing = (doomSwing = !doomSwing)
  let endAt = 0
  const sk = makeSkull()
  const skull = sk.g
  const eyes = sk.eyes
  if (full) {
    const c = coverMesh(0.6)
    c.position.z = 0.4
    skull.add(c)
  }
  skull.scale.setScalar(1.3)
  layer.add(skull)
  // The reaper: behind them (as you look at them), a little to one side so they don't hide it.
  // A rigged Blender model, faceless under the hood. Both hands are solved onto the scythe, so they never slip off it.
  const body = new Rig('reaper', PAINTED.cloth)
  const reaper = new THREE.Group()
  reaper.add(body.root)
  const behind = new THREE.Vector3().subVectors(TARGET_G, CASTER_G).setY(0).normalize()
  reaper.position.copy(TARGET_G).addScaledVector(behind, 1.4).add(new THREE.Vector3(-behind.z, 0, behind.x).multiplyScalar(1.1))
  reaper.scale.setScalar(1.25)
  faceTo(reaper, tmp.set(TARGET_G.x, 0, TARGET_G.z))
  reaper.position.y = -5
  layer.add(reaper)
  const FLY = 1000
  const LAND = FLY
  const READY = LAND + DOOM_MS
  const above = TARGET_G.clone().setY(4.4)
  let landed = false
  let ended = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      for (const e of eyes) e.material.opacity = 0.6 + 0.25 * Math.sin(now / 330)
      sk.jaw.rotation.x = 0.18 + Math.sin(now / 420) * 0.06 // hangs open, slowly working
      if (k < FLY) {
        // In flight: straight at them, ghost fire streaming behind.
        const f = k / FLY
        skull.position.lerpVectors(FROM, TARGET_HIT, f)
        faceTo(skull, TARGET_HIT)
        for (let i = trailRate(100, dt); i--; ) glow.emit(tmp2.copy(skull.position).add(tmp.set(rnd(0.55), rnd(0.55), rnd(0.55))), tmp.set(rnd(0.35), 0.55, rnd(0.35)), C2.violet, trailSize(0.32), trailLife(400), now, -0.6)
        for (let i = trailRate(26, dt); i--; ) dust.emit(skull.position, tmp.set(rnd(0.25), 0.25, rnd(0.25)), C2.shroudDark, trailSize(0.52), trailLife(520), now, 0.9)
      } else if (!ended) {
        if (!landed) {
          landed = true
          skull.children.forEach((c) => c.renderOrder === 10 && (c.visible = false))
          for (let i = 0; i < 40; i++) glow.emit(TARGET_HIT, tmp.randomDirection().multiplyScalar(2.5), C2.violet, 0.2, 500, now)
        }
        // Landed: it rises to hang over them, watching you.
        skull.position.lerpVectors(TARGET_HIT, above, easeOut((k - LAND) / 300)).y += Math.sin(now / 300) * 0.1
        skull.lookAt(camera.position)
        for (let i = count(50, dt); i--; ) glow.emit(tmp2.copy(skull.position).add(tmp.set(rnd(0.7), -0.3, rnd(0.7))), tmp.set(rnd(0.3), 1 + Math.random(), rnd(0.3)), C2.violet, 0.3, 500, now, -0.6)
        // The reaper rises behind them; its scythe lifts slowly for the whole 2.5 s, the clock you read.
        reaper.position.y = -5 + 5 * easeOut((k - LAND) / 500) + Math.sin(now / 400) * 0.08
        if (!endAt) body.pose({ lift: clamp01((k - LAND) / DOOM_MS) * 2.5 })
        for (let i = count(40, dt); i--; ) dust.emit(tmp2.copy(reaper.position).add(tmp.set(rnd(1.6), 0, rnd(1.6))).setY(0.2), tmp.set(rnd(0.3), 0.4, rnd(0.3)), C2.shroudDark, 0.8, 900, now, 1.2)
      }
      const decided = !landed ? 'wait' : fate ? fate() : k > READY ? (swing ? 'swing' : 'cast') : 'wait'
      if (decided !== 'wait' && !ended) {
        if (!endAt) endAt = k
        if (decided === 'swing') {
          // Too late: the scythe sweeps down through them.
          // It cuts through them about 200 ms in, follows through, then it's gone.
          const f = clamp01((k - endAt) / 480)
          body.pose({ swing: f * 0.5 })
          if (f >= 1) {
            ended = true
            reaper.visible = false
            skull.visible = false
            for (let i = 0; i < 60; i++) glow.emit(tmp2.copy(TARGET_HIT).add(tmp.set(rnd(2), rnd(2), rnd(0.4))), tmp.set(rnd(3), rnd(3), rnd(3)), C2.violet, 0.2, 500, now)
            tmp2.copy(reaper.position).setY(2)
            for (let i = 0; i < 40; i++) dust.emit(tmp2, tmp.randomDirection().multiplyScalar(1.5), C2.shroudDark, 1, 700, now, 1.4)
          }
        } else {
          // They cast in time: a flash at their hands, and the reaper and skull come apart into smoke.
          ended = true
          reaper.visible = false
          skull.visible = false
          for (let i = 0; i < 30; i++) glow.emit(tmp2.copy(TARGET_G).setY(2), tmp.randomDirection().multiplyScalar(2.5), COL.sparkle, 0.15, 400, now)
          for (let i = 0; i < 70; i++) dust.emit(tmp2.copy(reaper.position).add(tmp.set(rnd(1.2), 0.5 + Math.random() * 3.2, rnd(1.2))), tmp.set(rnd(1), 0.8 + Math.random(), rnd(1)), C2.shroudDark, 0.9, 900, now, 1.4)
        }
      }
      return endAt ? k < endAt + 900 : k < READY + 4000 // (a safety cap if the game never decides)
    },
    dispose() {
      freeGroup(skull)
      body.dispose()
      freeGroup(reaper)
    },
  }
}

// Execute (redesigned): a spectral greatsword forms point-down high over them, a red-violet mark
// spins on the ground under them while it hangs, then it drops straight through them into the ground.
const SIGIL_TEX = (() => {
  const c = mkCanvas()
  c.width = c.height = 128
  const x = c.getContext('2d')!
  x.strokeStyle = 'rgba(255,120,200,1)'
  x.lineWidth = 4
  x.beginPath()
  x.arc(64, 64, 58, 0, Math.PI * 2)
  x.stroke()
  x.lineWidth = 2
  x.beginPath()
  x.arc(64, 64, 46, 0, Math.PI * 2)
  x.stroke()
  x.lineWidth = 5
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    x.beginPath()
    x.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44)
    x.lineTo(64 - Math.cos(a) * 44, 64 - Math.sin(a) * 44)
    x.stroke()
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    x.fillStyle = 'rgba(255,140,210,1)'
    x.fillRect(64 + Math.cos(a) * 52 - 2, 64 + Math.sin(a) * 52 - 2, 4, 4)
  }
  return new THREE.CanvasTexture(c)
})()
const SIGIL_GEO = (() => {
  const g = new THREE.PlaneGeometry(3, 3)
  g.rotateX(-Math.PI / 2)
  return g
})()
function execute(t0: number, full: boolean): Sig {
  // A spectral greatsword forms high in front of them (between you and them), point aimed at them, so the
  // target sees it hanging there the whole time. A mark spins under them. Then it thrusts down into them:
  // that moment is the landing, the one to parry.
  const sword = new THREE.Group()
  const ghost = fade(0xb05aff)
  const blade = new THREE.Group()
  blade.add(new THREE.Mesh(SOLID.greatsword, PAINTED.steel))
  const o = new THREE.Mesh(SOLID.greatsword, ghost)
  o.scale.set(1.2, 1.02, 2.2) // a thin shell: wider and thicker, not longer
  blade.add(o, glowSprite(0xb05aff, 1.6, true, -1.6))
  // The sword's point is local -y; turn it so the point is +z (the way lookAt aims).
  blade.rotation.x = -Math.PI / 2
  blade.position.z = -0.9
  sword.add(blade)
  if (full) {
    const c = coverMesh(0.6)
    c.position.z = 2.9
    sword.add(c)
  }
  const toward = new THREE.Vector3().subVectors(CASTER_G, TARGET_G).setY(0).normalize()
  const hang = TARGET_G.clone().addScaledVector(toward, 5.5).setY(5.8)
  sword.position.copy(hang)
  faceTo(sword, TARGET_HIT)
  sword.scale.setScalar(0.001)
  layer.add(sword)
  const sigil = new THREE.Mesh(SIGIL_GEO, new THREE.MeshBasicMaterial({ map: SIGIL_TEX, color: 0xff6ac0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  sigil.position.copy(TARGET_G).setY(0.04)
  layer.add(sigil)
  const FORM = 500
  const DROP = 1450
  const HIT = 1650
  const dir = new THREE.Vector3().subVectors(TARGET_HIT, hang).normalize()
  const stop = TARGET_HIT.clone().addScaledVector(dir, -2.9) // the hilt's spot when the point is in them
  let hit = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      const sm = sigil.material as THREE.MeshBasicMaterial
      sm.opacity = Math.min(easeOut(k / 300), 1 - clamp01((k - HIT - 300) / 400))
      sigil.rotation.y = now / 700
      sigil.scale.setScalar(0.6 + 0.4 * easeOut(k / 300))
      sword.scale.setScalar(Math.max(0.001, easeOut(k / FORM)))
      if (k < FORM) for (let i = count(120, dt); i--; ) glow.emit(tmp2.copy(hang).add(tmp.randomDirection().multiplyScalar(2.2)), tmp.set(0, 0, 0), C2.violet, 0.12, 300, now)
      if (k < DROP) {
        // It hangs, quivering a little, the glow building; it draws back just before it goes.
        const back = clamp01((k - DROP + 250) / 250)
        sword.position.copy(hang).addScaledVector(dir, -0.6 * back).add(tmp.set(0, Math.sin(now / 250) * 0.06, 0))
        ;(ghost as THREE.MeshBasicMaterial).opacity = 0.25 + 0.4 * clamp01((k - FORM) / (DROP - FORM))
      } else if (k < HIT) {
        const f = Math.pow((k - DROP) / (HIT - DROP), 2)
        sword.position.lerpVectors(hang, stop, f)
        for (let i = count(200, dt); i--; ) glow.emit(tmp2.copy(sword.position).addScaledVector(dir, Math.random() * 3), tmp.copy(dir).multiplyScalar(-3), C2.violet, 0.2, 200, now)
      }
      if (k >= HIT && !hit) {
        hit = true
        sword.position.copy(stop)
        burst({ el: 'E', scale: 2.4, full }, TARGET_HIT, now)
        tmp2.copy(TARGET_G).setY(0.2)
        for (let i = 0; i < 60; i++) glow.emit(tmp2, tmp.set(rnd(1), 0, rnd(1)).normalize().multiplyScalar(5 + Math.random() * 3).setY(0.5), C2.violet, 0.2, 500, now)
      }
      // A moment run through them, then it dissolves into violet sparks.
      if (k >= HIT + 500 && sword.visible) {
        sword.visible = false
        for (let i = 0; i < 80; i++) glow.emit(tmp2.copy(sword.position).addScaledVector(dir, Math.random() * 3.6), tmp.set(rnd(0.6), 1 + Math.random() * 2, rnd(0.6)), C2.violet, 0.14, 700, now)
      }
      return k < HIT + 1000
    },
    dispose() {
      freeGroup(sword)
      freeGroup(sigil)
    },
  }
}

// Shroud: a dark violet cloud rolls in and wraps them completely, churning, then poofs away.
function shroud(t0: number): Sig {
  const g = new THREE.Group()
  g.position.copy(YOU)
  const puffs: { m: THREE.Mesh; a: number; y: number; r: number; s: number }[] = []
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(PUFF_GEO2, SHROUD_MAT)
    const p = { m, a: (i / 14) * Math.PI * 2 * 2.3, y: 0.4 + (i / 13) * 3.1, r: 0.75 + Math.random() * 0.25, s: 0.8 + Math.random() * 0.35 }
    m.scale.setScalar(p.s)
    m.rotation.set(Math.random() * 6, Math.random() * 6, 0)
    g.add(m)
    puffs.push(p)
  }
  layer.add(g)
  const HOLD = 3200
  let gone = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      if (gone) return k < HOLD + 600
      // Rolls in from wide, then keeps turning round them.
      const inK = easeOut(k / 500)
      for (const p of puffs) {
        const a = p.a + now / 1400
        const r = p.r + (1 - inK) * 2.5
        p.m.position.set(Math.cos(a) * r, p.y + Math.sin(now / 500 + p.a) * 0.1, Math.sin(a) * r)
      }
      for (let i = count(40, dt); i--; ) dust.emit(tmp2.copy(YOU).add(tmp.set(rnd(2.4), Math.random() * 3.6, rnd(2.4))), tmp.set(rnd(0.4), 0.3, rnd(0.4)), Math.random() < 0.5 ? C2.shroud : C2.shroudDark, 0.8, 900, now, 1)
      if (k >= HOLD) {
        gone = true
        g.visible = false
        poof(tmp2.copy(YOU).setY(1.8), C2.shroud, now, 2.6, 70)
      }
      return true
    },
    dispose() {
      freeGroup(g)
    },
  }
}

export const COMBOS: [Combo, string, (t0: number, full: boolean) => Sig][] = [
  ['storm', 'Storm', storm], ['magma', 'Magma', magma], ['glacier', 'Advancing Glacier', glacier], ['plasma', 'Plasma', plasma],
  ['sunfire', 'Sunfire', sunfire], ['grave', 'Gravestone', gravestone], ['steam', 'Steam', steam], ['twilight', 'Twilight', twilight], ['thermal', 'Thermal Shock', thermal],
  ['heal', 'Heal', heal], ['regen', 'Regen', regen], ['aegis', 'Aegis', aegis], ['doom', 'Doom', doom], ['execute', 'Execute', execute], ['shroud', 'Shroud', shroud],
]
export const SIG_OF: Record<El, (t0: number, full: boolean) => Sig> = { F: meteor, W: tidalWave, E: earthquake, I: frozenPrison, L: thunderbolt }

/** When each effect lands on its own clock (the game stretches or squeezes the flight to match the real bolt). */
export const ARRIVE: Record<string, number> = {
  F: SIG_MS, W: SIG_MS, E: SIG_MS, I: SIG_MS, L: SIG_MS,
  storm: SIG_MS, magma: 1900, glacier: 2600, plasma: 1250, sunfire: 2050, grave: 1150, steam: 1100, twilight: 1150, thermal: 1150,
  heal: 0, regen: 0, aegis: 0, doom: 1000, execute: 1650, shroud: 0,
}


/** Dec 15: what the Enchanter's effects (enchanterFx.ts) draw with: the same particles, layer and helpers. */
export const kit = {
  glow: (p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, size: number, life: number, now: number, grow = 0, grav = 0) => glow.emit(p, v, c, size, life, now, grow, grav),
  dust: (p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, size: number, life: number, now: number, grow = 0, grav = 0) => dust.emit(p, v, c, size, life, now, grow, grav),
  layer: () => layer,
  camera: () => camera,
  fade,
  faceTo,
  freeGroup,
  trailRate,
  trailSize,
  trailLife,
  count,
  rnd,
  coverMesh,
  noise: NOISE,
  uTime,
  glowSprite,
}
