// Dev-only mock of the 3D arena (plans/3d-arena.md), 2v2 layout. Your side is the real game: the letter model
// charges, the drawing hand draws, push throws, both hands push to parry, and the fight is the real engine
// (the two-dummy Training fight, team.ts). The opponents are those dummies, so their spells can be parried.
// Your teammate is a scripted demo (the engine has no teammate in this mode); its bolts are only for show.
import * as THREE from 'three'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { classify, loadRecognizer, trueShape, type Hand } from '../recognition'
import { getTracker } from '../trackers'
import { openCamera } from '../camera'
import { loadShapeModel, pathLength, readStroke, type Pt } from '../shapes'
import { BadFrameGuard, LandmarkSmoother } from '../smoothing'
import { directionLetter, passesGate } from '../rules'
import { MAGIC_ON, COUNTER, ELEMENTS, SIGNATURE, chargeInfo, elementOfSign, spellName } from '../spells'
import { ALL_DUMMY_SPELLS, DUMMY_POOL2_KEY, getPushGrowth, getSignDelay, loadDrawHand, loadDummyPool } from '../settings'
import { TeamArena, type TeamSnapshot } from '../team'
import { COUNTER_CUTOFF, PLASMA, QUAKE_CUTOFF, STATIC_CUTOFF, TIDAL_WASH_CUTOFF, type Fid } from '../combat'
import { growth, handOpen, isOpen, isPush, palmSample, splitHands, type PalmSample, type Wrist } from '../handInput'

// ---------- constants (the same values as SpellPage.tsx) ----------
const CHARGE_PROB = 0.75
const TWO_LOST_MS = 3000
const PUSH_WINDOW_MS = 300
const PARRY_SYNC_MS = 100
const PARRY_COOLDOWN_MS = 500
const MIN_STROKE_PALMS = 0.8
const NOISE_STROKE_PALMS = 0.5
const DROPOUT_MS = 150
const REHOLD_MS = 100
const SIDE_ZONE = 1 / 3
const MAJORITY_SWITCH = 0.6
const CUT = 0.7 // the usual effect cutoff (bars in your corner dim below it)
const parryPendingGrowth = () => 1 + (getPushGrowth() - 1) / 2

// ---------- page ----------
document.body.innerHTML = `
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #0b0a14; font-family: system-ui, sans-serif; color: #eee; }
  #scene { display: block; width: 100%; height: 100%; }
  #cam { position: fixed; left: 12px; bottom: 12px; width: 22vw; max-width: 240px; min-width: 120px; aspect-ratio: 4/3;
         border: 2px solid #c9a24b; border-radius: 8px; overflow: hidden; background: #000; }
  #cam video, #cam canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
  #status { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); font-size: 15px; text-align: center; text-shadow: 0 0 4px #000; max-width: 90vw; }
  #note { position: fixed; top: 34px; left: 50%; transform: translateX(-50%); font-size: 20px; font-weight: 700; text-shadow: 0 0 6px #000; }
  .heads { position: fixed; transform: translate(-50%, -100%); display: flex; gap: 3px; pointer-events: none; }
  .ico { min-width: 22px; height: 22px; padding: 0 3px; box-sizing: border-box; border-radius: 5px; display: grid; place-items: center; font-size: 12px; position: relative;
         background: rgba(12,8,28,.8); border: 1.5px solid var(--c); }
  .ico b { position: absolute; right: -3px; bottom: -5px; font-size: 10px; font-weight: 700; color: #fff; text-shadow: 0 0 3px #000; }
  #mine { position: fixed; bottom: 12px; left: calc(12px + clamp(120px, 22vw, 240px) + 10px); font-size: 12px; line-height: 1.4;
          background: rgba(12,8,28,.65); border-radius: 8px; padding: 6px 10px; min-width: 120px; }
  #mine .els { display: grid; grid-template-columns: 14px 60px 30px; gap: 2px 5px; align-items: center; font-size: 11px; margin: 3px 0; }
  #mine .els i { display: block; height: 7px; background: #222; border-radius: 2px; overflow: hidden; }
  #mine .els i u { display: block; height: 100%; }
</style>
<canvas id="scene"></canvas>
<div id="status">Loading the hand tracker…</div>
<div id="note"></div>
<div id="mine"></div>
<div id="cam"><video id="video" autoplay playsinline muted></video><canvas id="ink"></canvas></div>`
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const statusEl = $<HTMLDivElement>('status')
const noteEl = $<HTMLDivElement>('note')
const mineEl = $<HTMLDivElement>('mine')
const video = $<HTMLVideoElement>('video')
const ink = $<HTMLCanvasElement>('ink')

// ---------- scene ----------
const canvas = $<HTMLCanvasElement>('scene')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1530)
scene.fog = new THREE.Fog(0x1a1530, 25, 70)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200)
scene.add(new THREE.HemisphereLight(0x9a8cff, 0x2a1a10, 1.1))
const sun = new THREE.DirectionalLight(0xffe2b0, 1.4)
sun.position.set(5, 10, 4)
scene.add(sun)
{
  const floor = new THREE.Mesh(new THREE.CircleGeometry(22, 48), new THREE.MeshStandardMaterial({ color: 0x3b3350, roughness: 0.9 }))
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  const ring = new THREE.Mesh(new THREE.RingGeometry(21.5, 22, 64), new THREE.MeshBasicMaterial({ color: 0xc9a24b }))
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.01
  scene.add(ring)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 6, 8), new THREE.MeshStandardMaterial({ color: 0x5a5070 }))
    p.position.set(Math.cos(a) * 24, 3, Math.sin(a) * 24)
    scene.add(p)
  }
}

// ---------- wizards ----------
type Arm = { shoulder: THREE.Vector3; arm: THREE.Mesh; hand: THREE.Mesh; target: THREE.Vector3 }
type Wiz = {
  g: THREE.Group
  arms: Arm[]
  fwd: number // -1: its front is local -z (seen from behind), +1: local +z (facing us)
  base: number // its resting yaw
  mat: THREE.MeshStandardMaterial
  robe: THREE.Color
  fx: { frost: THREE.Mesh; wisps: THREE.Group; bubble: THREE.Mesh }
  rune: THREE.Mesh
  headEl: HTMLDivElement
  panelAt: THREE.Vector3 // where its drawing shows (and its bolts start)
}
const up = new THREE.Vector3(0, 1, 0)
function makeWizard(robe: number, x: number, z: number, facesUs: boolean, ringColor: string, panelAt: THREE.Vector3): Wiz {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: robe })
  const skin = new THREE.MeshStandardMaterial({ color: 0xe0b896 })
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 12), mat)
  body.position.y = 1.1
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), skin)
  head.position.y = 2.45
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1, 12), mat)
  hat.position.y = 3.1
  g.add(body, head, hat)
  const fwd = facesUs ? 1 : -1
  const arms: Arm[] = [-1, 1].map((side) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1, 8), mat)
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), skin)
    g.add(arm, hand)
    return { shoulder: new THREE.Vector3(side * 0.45, 2.0, 0), arm, hand, target: new THREE.Vector3(side * 0.6, 1.3, 0.3 * -fwd) }
  })
  const frost = new THREE.Mesh(new THREE.ConeGeometry(0.82, 2.5, 12), new THREE.MeshStandardMaterial({ color: 0xcff3ff, transparent: true, opacity: 0.45, roughness: 0.2, emissive: 0x4fb8ff, emissiveIntensity: 0.4 }))
  frost.position.y = 1.25
  frost.visible = false
  const wisps = new THREE.Group()
  wisps.visible = false
  for (let i = 0; i < 4; i++) wisps.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xb04bff })))
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.18, depthWrite: false }))
  bubble.position.y = 1.5
  bubble.visible = false
  g.add(frost, wisps, bubble)
  g.position.set(x, 0, z)
  const base = facesUs ? Math.PI : 0
  g.rotation.y = base
  scene.add(g)
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: runeTexture(ringColor), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  rune.rotation.x = -Math.PI / 2
  rune.position.set(x, 0.03, z)
  scene.add(rune)
  const glow = new THREE.PointLight(ringColor, 3, 5)
  glow.position.set(x, 0.4, z)
  scene.add(glow)
  const headEl = document.createElement('div')
  headEl.className = 'heads'
  document.body.appendChild(headEl)
  return { g, arms, fwd, base, mat, robe: new THREE.Color(robe), fx: { frost, wisps, bubble }, rune, headEl, panelAt }
}
function runeTexture(color: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.translate(256, 256)
  g.strokeStyle = color
  g.shadowColor = color
  g.shadowBlur = 18
  g.lineWidth = 6
  for (const r of [240, 200, 120]) {
    g.beginPath()
    g.arc(0, 0, r, 0, Math.PI * 2)
    g.stroke()
  }
  g.lineWidth = 4
  g.beginPath()
  for (let i = 0; i <= 5; i++) {
    const a = ((i * 4) / 5) * Math.PI - Math.PI / 2
    if (i) g.lineTo(Math.cos(a) * 200, Math.sin(a) * 200)
    else g.moveTo(Math.cos(a) * 200, Math.sin(a) * 200)
  }
  g.stroke()
  g.font = 'bold 26px serif'
  g.fillStyle = color
  g.textAlign = 'center'
  const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ'
  for (let i = 0; i < 16; i++) {
    g.save()
    g.rotate((i / 16) * Math.PI * 2)
    g.fillText(glyphs[i], 0, -212)
    g.restore()
  }
  return new THREE.CanvasTexture(c)
}
function poseArm(a: Arm) {
  const dir = a.target.clone().sub(a.shoulder)
  const len = Math.min(dir.length(), 1.4)
  dir.setLength(len)
  const end = a.shoulder.clone().add(dir)
  a.hand.position.copy(end)
  a.arm.position.copy(a.shoulder).add(end).multiplyScalar(0.5)
  a.arm.scale.set(1, len, 1)
  a.arm.quaternion.setFromUnitVectors(up, dir.clone().normalize())
}
function turnTo(w: Wiz, to: Wiz | null, dt: number) {
  let want = w.base
  if (to) {
    const dx = to.g.position.x - w.g.position.x
    const dz = to.g.position.z - w.g.position.z
    want = w.fwd < 0 ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz)
  }
  let d = want - w.g.rotation.y
  d = Math.atan2(Math.sin(d), Math.cos(d))
  w.g.rotation.y += d * Math.min(1, dt * 8)
}

// Layout (Dec 6 fix): the far players draw on their OUTER side and higher, the near ones low and inward, so the
// four drawing zones keep a clear gap on screen (check with window.zones()).
const me = makeWizard(0x3a5fc9, -2.6, 8, false, '#7fd4ff', new THREE.Vector3(-2.3, 1.45, 4.2)) // out in front of you, toward the left foe
const mate = makeWizard(0x3a9fc9, 3.4, 7.5, false, '#7fffd0', new THREE.Vector3(2.4, 2.3, 6.0))
const oppA = makeWizard(0xa83a3a, -4.6, -11, true, '#ff7f6a', new THREE.Vector3(-4.6, 2.1, -9.6)) // in front of their body
const oppB = makeWizard(0xc9693a, 4.8, -11, true, '#ffb35a', new THREE.Vector3(4.8, 2.1, -9.6))
const WIZ: Record<Fid, Wiz> = { player: me, enemy: oppA, enemy2: oppB }

// ---------- effect cutoffs: when a spell's extra effect triggers ----------
/** The power this spell needs for its extra effect (0 = it has none: it always does everything, only scaled).
 *  From combat.ts: Lightning's static, counterspells, Tidal Wave's wash, Storm's fizzles, Plasma's knockdown, and
 *  Earthquake's knockdown (full Earth power only). */
function effectCut(el: string, shape?: string | null): number {
  if (shape === COUNTER) return COUNTER_CUTOFF
  if (el === 'L' || el === 'storm') return STATIC_CUTOFF
  if (MAGIC_ON && el === 'W' && shape === SIGNATURE.W) return TIDAL_WASH_CUTOFF
  if (el === 'plasma') return PLASMA.cutoff
  if (el === 'E' && shape === SIGNATURE.E) return QUAKE_CUTOFF // Earthquake's knockdown
  if (el === 'A' && shape === 'star') return 1 // Heal clears curses only at full power
  return 0
}
/** The white-hot core: the spell will do everything it can (its cutoff met, or it has none). */
const fullEffect = (el: string, shape: string | null | undefined, pw: number) => pw >= effectCut(el, shape) - 1e-6

// ---------- drawing panels: frameless glowing trails ----------
type Panel = { sprite: THREE.Sprite; pts: (Pt | null)[]; color: string; power: number; update: () => void }
const SHOW_ZONES = location.search.includes('zones') // ?zones: outline each drawing area (layout checks)
function makePanel(at: THREE.Vector3, size: number): Panel {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }))
  sprite.renderOrder = 10 // drawn over bodies and hands: a drawing is never hidden behind its caster
  sprite.position.copy(at)
  sprite.scale.set(size, size, 1)
  scene.add(sprite)
  let key = ''
  const p: Panel = { sprite, pts: [], color: '#fff', power: 1, update: () => {} }
  p.update = () => { // repainted only when the drawing changes: nothing animates
    const last = p.pts[p.pts.length - 1]
    const k = `${p.pts.length}|${last ? last.x.toFixed(3) + last.y.toFixed(3) : ''}|${p.color}|${p.power.toFixed(2)}`
    if (k === key) return
    key = k
    ctx.clearRect(0, 0, S, S)
    if (SHOW_ZONES) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)'
      ctx.lineWidth = 3
      ctx.strokeRect(2, 2, S - 4, S - 4)
    }
    paintTrail(ctx, S, p.pts, p.color, p.power)
    tex.needsUpdate = true
  }
  return p
}
/** A stroke: its colour, thicker and brighter with power. Plain on purpose (Dec 6): whether the spell does its
 *  full effect shows only on the thrown spell (the white-hot core), so drawings stay cheap and calm. */
function paintTrail(g: CanvasRenderingContext2D, W: number, pts: (Pt | null)[], col: string, pw: number) {
  if (!pts.length) return
  g.lineCap = g.lineJoin = 'round'
  const th = 0.35 + 0.65 * pw
  const path = () => {
    g.beginPath()
    pts.forEach((q, i) => {
      if (!q) return
      if (i && pts[i - 1]) g.lineTo(q.x * W, q.y * W)
      else g.moveTo(q.x * W, q.y * W)
    })
  }
  g.globalAlpha = 0.5 + 0.5 * pw
  path()
  g.strokeStyle = 'rgba(10,5,25,.75)'
  g.lineWidth = W * 0.07 * th
  g.stroke()
  g.strokeStyle = col
  g.globalAlpha = 0.55 + 0.45 * pw
  path()
  g.lineWidth = W * 0.045 * th
  g.stroke()
  g.globalAlpha = 1
}
const myPanel = makePanel(me.panelAt, 2.8) // the camera frame shown at twice the old size (no fitting)
const matePanel = makePanel(mate.panelAt, 1.7)
const foePanels: Record<Fid, Panel> = { enemy: makePanel(oppA.panelAt, 3.6), enemy2: makePanel(oppB.panelAt, 3.6) }

// ---------- the fight (real engine) ----------
const arena = new TeamArena()
const pool1 = loadDummyPool()
const pool2 = loadDummyPool(DUMMY_POOL2_KEY)
arena.pools = { enemy: pool1.length ? pool1 : ALL_DUMMY_SPELLS, enemy2: pool2.length ? pool2 : ALL_DUMMY_SPELLS }
arena.setAttacking(true)
let snap: TeamSnapshot = arena.update(performance.now())
const powerOf = (id: Fid, el: string) => (snap.power[id]?.[el] ?? 100) / 100

// ---------- bolts (from the engine) ----------
type BoltMesh = { m: THREE.Mesh }
const boltMeshes = new Map<number, BoltMesh>()
/** Size and light follow power. Full effect: a white-hot centre in a bright halo. Otherwise a flat, dim ball. */
function boltMesh(color: string, pw: number, core: boolean): BoltMesh {
  const c = new THREE.Color(color)
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshBasicMaterial({ color: core ? c : c.clone().multiplyScalar(0.6), transparent: true, opacity: core ? 0.55 : 0.85 }))
  m.scale.setScalar(0.45 + 0.85 * pw)
  m.add(new THREE.PointLight(color, (core ? 5 : 2) * pw, 3 + 4 * pw))
  if (core) m.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })))
  scene.add(m)
  return { m }
}
const tmpA = new THREE.Vector3()
const tmpB = new THREE.Vector3()
function updateBolts(now: number) {
  const live = new Set<number>()
  for (const b of snap.bolts) {
    const k = (now - b.t) / b.fly
    if (k < 0 || k >= 1 || b.parried || b.kind === 'fizzle') continue
    const from = WIZ[b.by]
    const to = WIZ[b.to]
    if (!from || !to) continue
    live.add(b.id)
    let bm = boltMeshes.get(b.id)
    if (!bm) {
      bm = boltMesh(b.color, b.power ?? 1, fullEffect(b.el, b.shape, b.power ?? 1))
      boltMeshes.set(b.id, bm)
    }
    tmpA.copy(from.panelAt)
    if (b.by === b.to) tmpB.copy(to.g.position).setY(2.5) // a spell on yourself: rises over you
    else tmpB.copy(to.g.position).setY(1.8)
    bm.m.position.lerpVectors(tmpA, tmpB, k)
    bm.m.position.y += Math.sin(k * Math.PI) * 1.2
  }
  for (const [id, bm] of boltMeshes) {
    if (live.has(id)) continue
    scene.remove(bm.m)
    boltMeshes.delete(id)
  }
}

// ---------- teammate: scripted demo (bolts for show only) ----------
const SHAPES: Record<string, Pt[]> = {
  circle: Array.from({ length: 40 }, (_, i) => ({ x: 0.5 + 0.3 * Math.cos((i / 39) * Math.PI * 2), y: 0.5 + 0.3 * Math.sin((i / 39) * Math.PI * 2) })),
  triangle: line([[0.5, 0.2], [0.8, 0.78], [0.2, 0.78], [0.5, 0.2]], 12),
  zigzag: line([[0.2, 0.3], [0.4, 0.7], [0.6, 0.3], [0.8, 0.7]], 10),
}
function line(p: number[][], n: number): Pt[] {
  return p.flatMap((q, i) => (i ? Array.from({ length: n }, (_, k) => ({ x: p[i - 1][0] + ((q[0] - p[i - 1][0]) * k) / (n - 1), y: p[i - 1][1] + ((q[1] - p[i - 1][1]) * k) / (n - 1) })) : []))
}
const EL_KEYS = Object.keys(ELEMENTS)
const mateDemo = { phase: 'idle' as 'idle' | 'draw' | 'aim', t: -1.2, shape: SHAPES.circle, el: 'F', tg: oppA, power: Object.fromEntries(EL_KEYS.map((k) => [k, 100])) as Record<string, number>, last: '' }
const demoBolts: { m: BoltMesh; from: THREE.Vector3; to: THREE.Vector3; t: number }[] = []
function stepMate(dt: number, t: number) {
  const [L, R] = mate.arms
  const s = mateDemo
  s.t += dt
  for (const k of EL_KEYS) s.power[k] = Math.min(100, s.power[k] + dt * 3)
  if (s.phase === 'idle' && s.t > 3) {
    const keys = Object.keys(SHAPES)
    s.el = s.last && Math.random() < 0.45 ? s.last : EL_KEYS[Math.floor(Math.random() * EL_KEYS.length)]
    s.last = s.el
    s.shape = SHAPES[keys[Math.floor(Math.random() * keys.length)]]
    s.phase = 'draw'
    s.t = 0
    matePanel.color = ELEMENTS[s.el].color
    matePanel.power = s.power[s.el] / 100
  }
  if (s.phase === 'draw') {
    const n = Math.min(s.shape.length, Math.floor((s.t / 1.4) * s.shape.length))
    matePanel.pts = s.shape.slice(0, n)
    const p = s.shape[Math.max(0, n - 1)]
    R.target.set((p.x - 0.5) * 2.2, 2.2 + (0.5 - p.y) * 2.2, -1.2)
    if (n >= s.shape.length) {
      s.phase = 'aim'
      s.t = 0
      s.tg = Math.random() < 0.5 ? oppA : oppB
    }
  } else if (s.phase === 'aim') {
    R.target.set(0.5, 2.6, -1)
    if (s.t > 1.1) {
      const pw = s.power[s.el] / 100
      s.power[s.el] = Math.max(25, s.power[s.el] - 30)
      demoBolts.push({ m: boltMesh(ELEMENTS[s.el].color, pw, fullEffect(s.el, null, pw)), from: mate.panelAt.clone(), to: s.tg.g.position.clone().setY(1.8), t: 0 })
      s.phase = 'idle'
      s.t = 0
      matePanel.pts = []
      }
  } else R.target.set(0.6, 1.3 + Math.sin(t * 1.7) * 0.06, -0.3)
  L.target.set(-0.6, 1.3 + Math.sin(t * 1.9 + 1) * 0.06, -0.3)
  turnTo(mate, s.phase === 'aim' ? s.tg : null, dt)
  mate.arms.forEach(poseArm)
  for (let i = demoBolts.length - 1; i >= 0; i--) {
    const b = demoBolts[i]
    b.t += dt / 0.7
    b.m.m.position.lerpVectors(b.from, b.to, Math.min(1, b.t))
    b.m.m.position.y += Math.sin(Math.min(1, b.t) * Math.PI) * 1.2
    if (b.t >= 1) {
      scene.remove(b.m.m)
      demoBolts.splice(i, 1)
    }
  }
}

// ---------- your input: the real two-hand pipeline (a trimmed copy of SpellPage's camera loop) ----------
type Zone = 'left' | 'right'
const input = {
  stroke: [] as Pt[], // pen points, video pixels
  shown: [] as Pt[], // the last finished stroke, kept on screen while the spell is ready
  zone: 'left' as Zone,
  parryAt: -1e9,
  pen: null as Pt | null,
  penDown: false,
  W: 640,
  H: 480,
  sign: null as NormalizedLandmark[] | null,
  draw: null as NormalizedLandmark[] | null,
}
let noteUntil = 0
function flash(text: string, color = '#fff') {
  noteEl.textContent = text
  noteEl.style.color = color
  noteUntil = performance.now() + 1400
}
async function startInput() {
  try {
    const [rec, tracker, shapeModel] = await Promise.all([loadRecognizer(), getTracker(2), loadShapeModel()])
    const cam = await openCamera()
    video.srcObject = cam.stream
    await video.play()
  const drawHand: Hand = loadDrawHand()
    const signHand: Hand = drawHand === 'right' ? 'left' : 'right'
    statusEl.textContent = 'Sign an element, draw with your other hand, open the signing hand to finish, push to throw. Both hands push to parry.'
    const smoother = new LandmarkSmoother()
    const drawSmoother = new LandmarkSmoother()
    const drawGuard = new BadFrameGuard()
    const roles: { sign: Wrist; draw: Wrist } = { sign: null, draw: null }
    let last: { lm: NormalizedLandmark[]; t: number } | null = null
    let drawLast: { lm: NormalizedLandmark[]; t: number } | null = null
    let holdLetter: string | null = null
    let holdSince = 0
    let sentSign: { el: string; t: number } | null = null
    let release: { el: string; since: number | null; thrown: number } | null = null
    let penFlipSince: number | null = null
    let openHoldSince: number | null = null
    let penUpOpen = false
    let palmSum = 0
    let lastPointT = 0
    let sizes: PalmSample[] = []
    let sizesOpen = false
    let lastCharge: string | null = null
    let pSign: PalmSample[] = []
    let pDraw: PalmSample[] = []
    let signPushAt = -1e9
    let drawPushAt = -1e9
    let lastVideoTime = -1

    const finishStroke = () => {
      const pts = input.stroke
      const palm = palmSum / Math.max(pts.length, 1)
      input.stroke = []
      palmSum = 0
      if (pts.length < 4) return arena.cleared()
      const palms = pathLength(pts) / palm
      if ((pts.length < 8 && palms < MIN_STROKE_PALMS) || palms < NOISE_STROKE_PALMS) return arena.cleared()
      if (palms < MIN_STROKE_PALMS) {
        arena.drew(null)
        return flash('Too short: fizzled', '#ff8a8a')
      }
      const el = snap.charge.player
      const { shape } = readStroke(shapeModel, pts, el)
      arena.drew(shape)
      input.shown = pts
      if (!shape) flash('Not a spell shape: fizzled', '#ff8a8a')
    }
    const dropDot = () => {
      if (!input.stroke.length) return
      input.stroke = []
      palmSum = 0
      arena.cleared()
    }

    const loop = async () => {
      video.requestVideoFrameCallback(loop)
      if (video.currentTime === lastVideoTime) return
      lastVideoTime = video.currentTime
      const now = performance.now()
      const all = await tracker.detectAll(video, now)
      perf.track(performance.now() - now)
      const split = splitHands(all.image, all.handed, signHand, roles)
      const found = split.sign
      const drawFound = split.draw
      if (found) roles.sign = { x: found[0].x, y: found[0].y }
      if (drawFound) roles.draw = { x: drawFound[0].x, y: drawFound[0].y }
      let dLm: NormalizedLandmark[] | null = null
      const drawOk = !!drawFound && drawGuard.ok(drawFound, now)
      if (drawFound) {
        dLm = drawSmoother.smooth(drawFound, now)
        drawLast = { lm: dLm, t: now }
      } else if (drawLast && now - drawLast.t < DROPOUT_MS) dLm = drawLast.lm
      else {
        drawLast = null
        drawSmoother.reset()
      }
      let lm: NormalizedLandmark[] | null = null
      if (found) {
        lm = smoother.smooth(found, now)
        last = { lm, t: now }
      } else if (last && now - last.t < DROPOUT_MS) lm = last.lm
      else {
        last = null
        smoother.reset()
      }
      const W = (input.W = video.videoWidth)
      const H = (input.H = video.videoHeight)
      input.sign = lm
      input.draw = dLm
      const shapeLm = lm && trueShape(lm, W, H)
      const letterLm = found ? trueShape(found, W, H) : shapeLm
      const view = snap
      const myCharge = view.charge.player
      const myReady = view.ready.player
      if (myCharge !== lastCharge) {
        lastCharge = myCharge
        sizes = []
      }
      const committed = input.stroke.length > 1 && pathLength(input.stroke) / (palmSum / input.stroke.length || 1) >= NOISE_STROKE_PALMS
      const silenced = view.silenced.player > 0
      const pred = letterLm ? classify(rec, letterLm, signHand) : null
      // Pen: holding an element letter while charged = down, open signing hand = up.
      {
        const can = !!myCharge && !myReady && !silenced
        const holdingType = pred !== null && pred.confidence >= CHARGE_PROB && !!ELEMENTS[pred.letter]
        const signOpen = !!shapeLm && isOpen(shapeLm, false)
        const want = can && (input.penDown ? !signOpen : holdingType && !signOpen)
        if (!can) {
          input.penDown = false
          penFlipSince = null
        } else if (!lm || want === input.penDown) penFlipSince = null
        else if ((penFlipSince ??= now) && now - penFlipSince >= getSignDelay()) {
          input.penDown = want
          penFlipSince = null
        }
      }
      const pointing = !silenced && input.penDown
      input.pen = dLm ? { x: dLm[8].x * W, y: dLm[8].y * H } : null
      // Charging: hold an element letter; an open hand held drops the charge.
      if (lm && pred) {
        const openHand = !committed && !!shapeLm && isOpen(shapeLm, false)
        if (!openHand) penUpOpen = false
        if (openHand && myCharge && !myReady && !penUpOpen && !silenced) {
          openHoldSince ??= now
          if (now - openHoldSince >= getSignDelay()) {
            dropDot()
            arena.uncharge()
            holdLetter = null
            openHoldSince = null
          }
        } else openHoldSince = null
        if (!committed && !silenced && !myReady && !((view.locked?.player ?? 0) > 0)) {
          let letter = pred.confidence >= CHARGE_PROB ? directionLetter(pred.letter, letterLm) : ''
          if (letter && !passesGate(letter, letterLm)) letter = ''
          if (letter && letterLm && isOpen(letterLm, false)) letter = ''
          let el = elementOfSign(letter)
          if (el && !ELEMENTS[el]) el = null // combos aren't in this mock
          if (release) {
            if (el === release.el) release.since = null
            else if ((release.since ??= now) && now - release.since >= getSignDelay()) release = null
            if (release && el === release.el && now - release.thrown >= REHOLD_MS) release = null
            if (release && el === release.el) el = null
          }
          if (el !== holdLetter) {
            holdLetter = el
            holdSince = now
          } else if (el && el !== myCharge && now - holdSince >= getSignDelay() && (sentSign?.el !== el || now - sentSign.t > 300)) {
            dropDot()
            arena.sign(el)
            sentSign = { el, t: now }
          }
        }
      }
      // Drawing.
      if (dLm && input.pen && pointing && drawOk && now - input.parryAt >= PARRY_COOLDOWN_MS && !((view.staggered?.player ?? 0) > 0)) {
        if (!input.stroke.length) input.shown = []
        release = null
        input.stroke.push(input.pen)
        arena.stroke()
        palmSum += Math.hypot((dLm[0].x - dLm[9].x) * W, (dLm[0].y - dLm[9].y) * H)
        lastPointT = now
      }
      if (input.stroke.length && !myCharge) {
        input.stroke = []
        palmSum = 0
        arena.cleared()
      } else if (input.stroke.length && (!pointing || now - lastPointT > TWO_LOST_MS)) {
        finishStroke()
        penUpOpen = committed
        sizes = []
      }
      // Push samples (signing hand).
      if (lm && found) {
        const open = handOpen(lm, W, H)
        if (open !== sizesOpen) sizes = []
        sizesOpen = open
        sizes.push(palmSample(lm, W, H, now))
        while (sizes.length && now - sizes[0].t > PUSH_WINDOW_MS) sizes.shift()
      } else sizes = []
      // Parry: both hands push together.
      let parried = false
      {
        const pushed = (buf: PalmSample[], h: NormalizedLandmark[] | null) => {
          if (!h) return false
          buf.push(palmSample(h, W, H, now))
          while (buf.length && now - buf[0].t > PUSH_WINDOW_MS) buf.shift()
          return isPush(buf)
        }
        if (pushed(pSign, found && lm)) {
          if (now - signPushAt > PUSH_WINDOW_MS) signPushAt = now
        } else if (!found) pSign = []
        if (pushed(pDraw, drawOk ? dLm : null)) {
          if (now - drawPushAt > PUSH_WINDOW_MS) drawPushAt = now
        } else if (!drawFound) pDraw = []
        if (now - signPushAt <= PARRY_SYNC_MS && growth(pDraw, 's') >= parryPendingGrowth()) parried = true
        if (Math.abs(signPushAt - drawPushAt) <= PARRY_SYNC_MS && now - Math.max(signPushAt, drawPushAt) < PUSH_WINDOW_MS) {
          parried = true
          if (!((view.staggered?.player ?? 0) > 0)) {
            if (input.stroke.length) {
              input.stroke = []
              palmSum = 0
              arena.cleared()
            }
            if (now - input.parryAt > PARRY_COOLDOWN_MS) {
              input.parryAt = now
              arena.parry()
            }
          }
        }
      }
      // Aim: the side of the frame your signing hand is on (the third on its own side aims that way).
      const leftShare = (h: NormalizedLandmark[]) => {
        const edge = signHand === 'left' ? SIDE_ZONE : 1 - SIDE_ZONE
        return h.filter((p) => 1 - p.x < edge).length / h.length
      }
      if (lm && (myReady || myCharge)) {
        const ls = leftShare(lm)
        if (input.zone === 'left' && 1 - ls >= MAJORITY_SWITCH) input.zone = 'right'
        else if (input.zone === 'right' && ls >= MAJORITY_SWITCH) input.zone = 'left'
      }
      // Push to throw.
      if (!parried && myReady && sizes.length > 1 && !committed && isPush(sizes)) {
        dropDot()
        input.zone = lm ? (leftShare(lm) >= 0.5 ? 'left' : 'right') : input.zone
        arena.aim(myReady.el === 'A' ? null : input.zone === 'left' ? 'enemy' : 'enemy2')
        arena.push(0)
        if (myCharge) release = { el: myCharge, since: null, thrown: now }
        holdLetter = null
        sizes = []
        input.shown = []
      }
    }
    video.requestVideoFrameCallback(loop)
  } catch (e) {
    statusEl.textContent = `Camera or hand tracker unavailable: ${e instanceof Error ? e.message : String(e)}`
  }
}
void startInput()

// ---------- webcam overlay: your hands, the pen and your ink ----------
const inkCtx = ink.getContext('2d')!
const inkTrail = document.createElement('canvas')
let inkKey = ''
function drawInk(now: number) {
  const { W, H } = input
  if (ink.width !== W || ink.height !== H) {
    ink.width = W
    ink.height = H
  }
  inkCtx.clearRect(0, 0, W, H)
  const charge = snap.charge.player
  const col = charge ? chargeInfo(charge).color : '#ffffff'
  const pw = charge ? powerOf('player', charge) : 1
  const pts = input.stroke.length ? input.stroke : input.shown
  const k = `${pts.length}|${W}|${col}|${pw.toFixed(2)}`
  if (k !== inkKey) { // the glowing trail is cached; only the hands and pen are drawn every frame
    inkKey = k
    inkTrail.width = W
    inkTrail.height = H
    if (pts.length) paintTrailPx(inkTrail.getContext('2d')!, pts, col, pw, W)
  }
  inkCtx.drawImage(inkTrail, 0, 0)
  for (const [h, c] of [[input.sign, col], [input.draw, 'rgba(255,255,255,.6)']] as const) {
    if (!h) continue
    inkCtx.fillStyle = c
    for (const p of h) inkCtx.fillRect(p.x * W - 2, p.y * H - 2, 4, 4)
  }
  if (input.pen) {
    inkCtx.beginPath()
    inkCtx.arc(input.pen.x, input.pen.y, W * 0.012, 0, Math.PI * 2)
    inkCtx.lineWidth = 3
    inkCtx.strokeStyle = inkCtx.fillStyle = col
    if (input.penDown) inkCtx.fill()
    else inkCtx.stroke()
  }
  if (now - input.parryAt < 300) {
    inkCtx.strokeStyle = '#fff'
    inkCtx.lineWidth = 6
    for (const h of [input.sign, input.draw]) {
      if (!h) continue
      inkCtx.beginPath()
      inkCtx.arc(h[9].x * W, h[9].y * H, W * 0.08, 0, Math.PI * 2)
      inkCtx.stroke()
    }
  }
}
function paintTrailPx(g: CanvasRenderingContext2D, pts: Pt[], col: string, pw: number, W: number) {
  const s = W / 256
  g.save()
  g.scale(s, s)
  paintTrail(g, 256, pts.map((p) => ({ x: p.x / W, y: p.y / W })), col, pw)
  g.restore()
}
/** Video pixels -> the 3D panel's 0..1 square, mirrored as you see yourself. A fixed scale (the whole camera
 *  frame spans the panel): drawing bigger shows bigger. */
function toPanel(pts: Pt[]): Pt[] {
  const { W, H } = input
  const m = Math.max(W, H)
  return pts.map((p) => ({ x: 0.5 + (W / 2 - p.x) / m, y: 0.5 + (p.y - H / 2) / m }))
}

// ---------- statuses and HUD ----------
type Ico = [string, string, number | string]
function iconsOf(id: Fid): Ico[] {
  const v = snap
  const out: Ico[] = []
  const s = (ms: number) => Math.ceil(ms / 1000)
  if (v.chill[id] > 0) out.push(['❄', '#8fd8ff', `${v.chill[id]}%`])
  if (v.burning[id]) out.push(['🔥', '#ff6a3d', ''])
  if (v.silenced[id] > 0) out.push(['🔇', '#ff6b6b', s(v.silenced[id])])
  if (v.staggered[id] > 0) out.push(['💫', '#ff6b6b', s(v.staggered[id])])
  if (v.exposed[id] > 0) out.push(['☠', '#a05cd6', s(v.exposed[id])])
  if (v.soaked[id] > 0) out.push(['💧', '#3d8bff', s(v.soaked[id])])
  if (v.grounded[id] > 0) out.push(['⛰', '#b58a4c', s(v.grounded[id])])
  if (v.doom[id] > 0) out.push(['⌛', '#a05cd6', s(v.doom[id])])
  if (v.shroud[id] > 0) out.push(['🌫', '#9a9ab0', s(v.shroud[id])])
  if (v.guard[id] > 0 || v.shield[id] > 0) out.push(['⛨', '#ffe28a', v.guard[id] > 0 ? s(v.guard[id]) : ''])
  if (v.static[id]) out.push(['⚡', '#ffe14d', ''])
  return out
}
function updateBodies(t: number) {
  const v = new THREE.Vector3()
  for (const [id, w] of [['player', me], ['enemy', oppA], ['enemy2', oppB], ['mate', mate]] as const) {
    const has = id !== 'mate'
    const chill = has && snap.chill[id] > 0
    w.fx.frost.visible = chill
    w.fx.wisps.visible = has && (snap.exposed[id] > 0 || snap.doom[id] > 0 || snap.noHeal[id] > 0)
    w.fx.wisps.children.forEach((b, i) => {
      const a = t * 2.5 + (i * Math.PI) / 2
      b.position.set(Math.cos(a) * 0.7, 2.6 + Math.sin(t * 3 + i) * 0.2, Math.sin(a) * 0.7)
    })
    w.fx.bubble.visible = has && (snap.guard[id] > 0 || snap.shield[id] > 0)
    w.mat.color.copy(w.robe).lerp(new THREE.Color(0x9fd8ff), chill ? 0.5 : 0)
    v.set(0, 3.75, 0)
    w.g.localToWorld(v)
    v.project(camera)
    w.headEl.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`
    w.headEl.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`
    w.headEl.style.display = id === 'player' || !has ? 'none' : 'flex'
    if (has && id !== 'player') w.headEl.innerHTML = iconsOf(id).map(([i, c, n]) => `<div class="ico" style="--c:${c}">${i}<b>${n}</b></div>`).join('')
  }
}
function updateMine() {
  const v = snap
  const ch = v.charge.player
  const rd = v.ready.player
  const keys = [...EL_KEYS, 'P']
  const bars = keys
    .map((k) => {
      const p = Math.round(powerOf('player', k) * 100)
      const col = k === 'P' ? '#ffffff' : ELEMENTS[k].color
      return `<span style="color:${col}">${k}</span><i><u style="width:${p}%;background:${col};opacity:${p >= CUT * 100 ? 1 : 0.45}"></u></i><span>${p}%</span>`
    })
    .join('')
  const state = rd
    ? `<b style="color:${chargeInfo(rd.el).color}">${spellName(rd.el, rd.shape)}</b> ready: aim, push`
    : ch
      ? `Charged: <b style="color:${chargeInfo(ch).color}">${chargeInfo(ch).name}</b>`
      : '<span style="opacity:.6">Sign an element</span>'
  const mine = iconsOf('player').map(([i, , n]) => `${i} ${n}`).join('  ')
  mineEl.innerHTML = `<div>${state}</div><div class="els">${bars}</div><div>Dealt ${Math.round(v.dealt.player)}${mine ? `  ${mine}` : ''}</div>`
}
const seenNotes = new Set<number>()
function updateNotes(now: number) {
  for (const n of snap.notes) {
    if (seenNotes.has(n.id)) continue
    seenNotes.add(n.id)
    if (n.side === 'player') flash(`${n.name}${n.detail ? `: ${n.detail}` : ''}`, n.ok ? n.color : '#ff8a8a')
  }
  if (now > noteUntil) noteEl.textContent = ''
}

// ---------- camera framing ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  const a = innerWidth / innerHeight
  camera.aspect = a
  camera.fov = a < 1 ? 80 : 55 // portrait phones: see the whole duel
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()
/** Screen rectangles of the four drawing zones (to check they never overlap). */
function zones() {
  const rect = (p: Panel) => {
    const s = p.sprite.scale.x / 2
    const c = p.sprite.position
    const pts = [[-s, -s], [s, s]].map(([dx, dy]) => new THREE.Vector3(c.x + dx, c.y + dy, c.z).project(camera))
    return { x0: (pts[0].x * 0.5 + 0.5) * innerWidth, x1: (pts[1].x * 0.5 + 0.5) * innerWidth, y0: (-pts[1].y * 0.5 + 0.5) * innerHeight, y1: (-pts[0].y * 0.5 + 0.5) * innerHeight }
  }
  const r = { me: rect(myPanel), mate: rect(matePanel), oppA: rect(foePanels.enemy), oppB: rect(foePanels.enemy2) }
  const names = Object.keys(r) as (keyof typeof r)[]
  const overlaps: string[] = []
  for (let i = 0; i < names.length; i++)
    for (let j = i + 1; j < names.length; j++) {
      const a = r[names[i]]
      const b = r[names[j]]
      if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) overlaps.push(`${names[i]}/${names[j]}`)
    }
  return { rects: r, overlaps }
}
;(window as unknown as { zones: typeof zones }).zones = zones

// ---------- perf readout (?perf): for the phone check in plans/3d-arena.md ----------
const perf = (() => {
  const on = new URLSearchParams(location.search).has('perf')
  const win = { frame: [] as number[], work: [] as number[], track: [] as number[] }
  const push = (a: number[], v: number) => { a.push(v); if (a.length > 120) a.shift() }
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
  const p95 = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] : 0)
  const el = document.createElement('pre')
  el.style.cssText = 'position:fixed;top:4px;right:4px;margin:0;padding:6px 8px;background:#000a;color:#fff;font:12px monospace;z-index:99;pointer-events:none'
  if (on) document.body.appendChild(el)
  let shown = 0
  let tracks = 0
  let trackFrom = performance.now()
  return {
    track(ms: number) { if (on) { push(win.track, ms); tracks++ } },
    frame(gap: number, work: number, now: number) {
      if (!on) return
      push(win.frame, gap)
      push(win.work, work)
      if (now - shown < 500) return
      const tps = (tracks * 1000) / (now - trackFrom)
      tracks = 0
      trackFrom = shown = now
      el.textContent = [
        `fps ${(1000 / avg(win.frame)).toFixed(0)}  worst gap ${p95(win.frame).toFixed(0)}ms`,
        `3d   ${avg(win.work).toFixed(1)}ms  p95 ${p95(win.work).toFixed(1)}ms`,
        `hand ${avg(win.track).toFixed(1)}ms  p95 ${p95(win.track).toFixed(1)}ms  ${tps.toFixed(0)}/s`,
        `${innerWidth}x${innerHeight} dpr ${devicePixelRatio}`,
      ].join('\n')
    },
  }
})()

// ---------- loop ----------
let lastT = performance.now()
function frame(now: number) {
  const gap = now - lastT
  const dt = Math.min(0.05, gap / 1000)
  lastT = now
  const workFrom = performance.now()
  const t = now / 1000
  snap = arena.update(now)
  camera.position.set(-0.8, 5.0, 14)
  camera.lookAt(0.2, 2.6, -6)

  // You: the drawing hand follows your pen; you turn toward your aim while a spell is ready.
  const [myL, myR] = me.arms
  const rd = snap.ready.player
  if (input.pen && input.W) {
    // The hand moves with your pen, but small and low, so it points at the drawing instead of covering it.
    const p = { x: 1 - input.pen.x / input.W, y: input.pen.y / input.H }
    myR.target.set(0.55 + (p.x - 0.5) * 0.6, 1.8 + (0.5 - p.y) * 0.6, -1.0)
  } else myR.target.set(0.6, 1.3 + Math.sin(t * 2) * 0.05, -0.2)
  myL.target.set(-0.7, rd ? 2.4 : 1.3 + Math.sin(t * 2) * 0.05, rd ? -0.8 : -0.2) // the signing hand raised while a spell is ready
  me.arms.forEach(poseArm)
  const myTarget = rd && rd.el !== 'A' ? (input.zone === 'left' ? oppA : oppB) : null
  turnTo(me, myTarget, dt)
  for (const w of [oppA, oppB, me, mate]) w.rune.scale.setScalar(1)
  if (myTarget) myTarget.rune.scale.setScalar(1.25 + Math.sin(t * 12) * 0.08) // only you see your target lit
  const charge = snap.charge.player
  myPanel.pts = toPanel(input.stroke.length ? input.stroke : input.shown)
  myPanel.color = charge ? chargeInfo(charge).color : rd ? chargeInfo(rd.el).color : '#fff'
  myPanel.power = charge ? powerOf('player', charge) : rd ? powerOf('player', rd.el) : 1

  // Opponents: the engine's dummies.
  for (const id of ['enemy', 'enemy2'] as const) {
    const w = WIZ[id]
    const c = snap.casts[id]
    const pan = foePanels[id]
    const [L, R] = w.arms
    pan.pts = c ? c.points : []
    if (c) {
      pan.color = c.color
      pan.power = powerOf(id, c.el)
      const p = c.points[c.points.length - 1]
      if (p && c.phase === 'draw') R.target.set(-(p.x - 0.5) * 2.2, 2.2 + (0.5 - p.y) * 2.2, 1.2)
      else R.target.set(0.5, c.phase === 'ready' ? 2.6 : 1.6, 1)
    } else R.target.set(0.6, 1.3 + Math.sin(t * 1.7) * 0.06, 0.3)
    L.target.set(-0.6, 1.3 + Math.sin(t * 1.9 + 1) * 0.06, 0.3)
    const aim = snap.aim[id]
    turnTo(w, c && c.phase === 'ready' && aim ? WIZ[aim] ?? null : null, dt)
    w.arms.forEach(poseArm)
  }
  for (const p of [myPanel, matePanel, foePanels.enemy, foePanels.enemy2]) p.update()
  stepMate(dt, t)
  for (const w of [me, mate, oppA, oppB]) w.rune.rotation.z += dt * 0.15
  updateBolts(now)
  updateBodies(t)
  updateMine()
  updateNotes(now)
  drawInk(now)
  renderer.render(scene, camera)
  perf.frame(gap, performance.now() - workFrom, now)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
