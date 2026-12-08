// The 3D fight view (plans/3d-arena.md): draws a fight snapshot as wizards on rune circles. Rules and input stay
// in the fight screen; this only reads the snapshot and your ink each animation frame (never on the React tick).
import * as THREE from 'three'
import { COUNTER, ELEMENTS, SIGNATURE } from '../spells'
import { COUNTER_CUTOFF, PARRY_WINDOW_MS, PLASMA, STATIC_CUTOFF, TIDAL_WASH_CUTOFF, type Fid } from '../combat'
import type { Snapshot } from '../battle'
import type { TeamSnapshot } from '../team'
import type { Pt } from '../shapes'

/** Your stroke, as the fight screen's camera loop leaves it: pixel points in the camera frame (W x H). */
export type MyInk = { camPx: number; box: { w: number; h: number; vw: number; vh: number }; pts: Pt[]; W: number; H: number; color: string; power: number; pen: Pt | null; down: boolean; pull: number } // pen: the drawing fingertip whenever it's seen; down: drawing // pull: 0..1 through a Lob's pull back

/** The power this spell needs for its extra effect (0 = none: it always does everything, only scaled). */
export function effectCut(el: string, shape?: string | null): number {
  if (shape === COUNTER) return COUNTER_CUTOFF
  if (el === 'L' || el === 'storm') return STATIC_CUTOFF
  if (el === 'W' && shape === SIGNATURE.W) return TIDAL_WASH_CUTOFF
  if (el === 'plasma') return PLASMA.cutoff
  if (el === 'E' && shape === SIGNATURE.E) return 1 // Earthquake's knockdown
  if (el === 'A' && shape === 'star') return 1 // Heal clears curses only at full power
  return 0
}
const fullEffect = (el: string, shape: string | null | undefined, pw: number) => pw >= effectCut(el, shape) - 1e-6

/** Works on the page and in the render worker (Dec 7: 3D draws in a worker where it can). */
const mkCanvas = (w: number, h: number): HTMLCanvasElement | OffscreenCanvas => {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const ctx2d = (c: HTMLCanvasElement | OffscreenCanvas) => c.getContext('2d') as CanvasRenderingContext2D

/** What to show above an opponent's head, in screen px: the host page draws it as HTML. */
export type HeadState = { x: number; y: number; html: string }

type Arm = { shoulder: THREE.Vector3; arm: THREE.Mesh; hand: THREE.Mesh; target: THREE.Vector3 }
type Wiz = {
  g: THREE.Group
  arms: Arm[]
  fwd: number
  base: number
  mat: THREE.MeshStandardMaterial
  robe: THREE.Color
  fx: { frost: THREE.Mesh; wisps: THREE.Group; bubble: THREE.Mesh }
  rune: THREE.Mesh
  panelAt: THREE.Vector3
  mark: THREE.Group // the charged element's shape, over the signing hand
  markEl: string | null
}
type Panel = { sprite: THREE.Sprite; pts: (Pt | null)[]; color: string; power: number; frac: number; update: () => void }
type Ico = [string, string, number | string]

const UP = new THREE.Vector3(0, 1, 0)
/** The camera overlay's stroke width in frame pixels (SpellPage's trail): the 3D line is the same share of the frame, so a
 *  drawing has the same proportions (gaps between lines) in the arena as on your camera. */
const CAM_LINE = 10
/** Dec 7: your drawing shows at the same size as on your camera box (1:1); an opponent's is that size too, only
 *  a little smaller for being further back. PANEL_SCREEN is the fallback (screen-height share) before the camera runs. */
const PANEL_SCREEN = 0.36
const FOE_SCALE = 0.85
/** Dec 7 (later): your drawing frame shows your camera box's crop and shape, but bigger than the box, so a
 *  normal-sized drawing is easy to follow in the arena: MY_H of the screen height, centred at MY_SCREEN (share of
 *  width, height), over the middle of the arena. The line keeps its share of the frame, so it scales too. */
const MY_SCREEN = { x: 0.45, y: 0.68 }
const MY_H = 0.45
const MY_DIST = 9 // how far in front of the camera it floats
/** Bots draw their shape across 80% of their box; a player's drawing spans about half their camera frame. Bot
 *  drawings are shrunk to that, so theirs and yours look the same size. */
const BOT_SPAN = 0.6
const CHILL = new THREE.Color(0x9fd8ff)
// Shared bolt shapes, and a fixed set of bolt lights: adding or removing a light makes three.js rebuild every lit
// material's shader, which hitched the frame each time a bolt appeared or landed (Dec 7).
const BOLT_GEO = new THREE.SphereGeometry(0.3, 12, 10)
const CORE_GEO = new THREE.SphereGeometry(0.17, 10, 8)
const BOLT_LIGHTS = 4
const WHITE = new THREE.Color(0xffffff)
const BURST_MS = 260 // a landing flash
const RECOIL_MS = 320 // the target's jolt back

/** A soft round glow, shared by every burst. */
const burstTexture = (() => {
  let tex: THREE.Texture | null = null
  return () => {
    if (tex) return tex
    const c = mkCanvas(64, 64)
    const g = ctx2d(c)
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(0.35, 'rgba(255,255,255,.75)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    tex = new THREE.CanvasTexture(c)
    return tex
  }
})()

function runeTexture(color: string) {
  const c = mkCanvas(512, 512)
  const g = ctx2d(c)
  g.translate(256, 256)
  g.strokeStyle = color
  g.shadowColor = color
  g.shadowBlur = 18 // painted once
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

/** A stroke: as thick as on your camera (a bit thinner and dimmer at low power), with a thin dark edge so it reads on
 *  the arena. Plain on purpose: full effect shows only on the bolt. */
function paintTrail(g: CanvasRenderingContext2D, W: number, pts: (Pt | null)[], col: string, pw: number, frac = CAM_LINE / 640, H = W) {
  if (!pts.length) return
  g.lineCap = g.lineJoin = 'round'
  const th = 0.8 + 0.2 * pw
  const path = () => {
    g.beginPath()
    pts.forEach((q, i) => {
      if (!q) return
      if (i && pts[i - 1]) g.lineTo(q.x * W, q.y * H)
      else g.moveTo(q.x * W, q.y * H)
    })
  }
  g.globalAlpha = 0.5 + 0.5 * pw
  path()
  g.strokeStyle = 'rgba(10,5,25,.75)'
  g.lineWidth = W * frac * 1.35 * th
  g.stroke()
  g.strokeStyle = col
  g.globalAlpha = 0.55 + 0.45 * pw
  path()
  g.lineWidth = W * frac * th
  g.stroke()
  g.globalAlpha = 1
}

/** Each element as a shape, so a charge reads without colour: Fire a flame, Ice a crystal, Water a drop, Earth a
 *  block, Lightning a bolt, Angelic a halo, Unholy a spiked ball. C (a combo) shows the mixed elements' shapes. */
function elementShape(el: string, color: string): THREE.Object3D {
  const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, flatShading: true })
  const g = new THREE.Group()
  switch (el) {
    case 'F': {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 7), mat)
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.35, 6), mat)
      b.position.set(0.13, -0.08, 0)
      g.add(a, b)
      break
    }
    case 'I': {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), mat)
      m.scale.set(0.7, 1.4, 0.7)
      g.add(m)
      break
    }
    case 'W': {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat)
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.28, 12), mat)
      tip.position.y = 0.22
      g.add(ball, tip)
      break
    }
    case 'E': {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), mat)
      m.rotation.set(0.5, 0.6, 0)
      g.add(m)
      break
    }
    case 'L': {
      const shape = new THREE.Shape([[0.05, 0.3], [-0.15, 0], [0.02, 0], [-0.08, -0.3], [0.17, 0.05], [0, 0.05], [0.12, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)))
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }), mat)
      m.scale.setScalar(1.3)
      g.add(m)
      break
    }
    case 'A':
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 24), mat))
      break
    case 'U': {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mat))
      for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), mat)
        const v = new THREE.Vector3(d[0], d[1], d[2])
        sp.position.copy(v).multiplyScalar(0.18)
        sp.quaternion.setFromUnitVectors(UP, v)
        g.add(sp)
      }
      break
    }
    default: // C with nothing mixed yet: three small orbs
      for (let i = 0; i < 3; i++) {
        const o = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat)
        o.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.2, Math.sin((i / 3) * Math.PI * 2) * 0.2, 0)
        g.add(o)
      }
  }
  return g
}

function poseArm(a: Arm) {
  const dir = a.target.clone().sub(a.shoulder)
  const len = Math.min(dir.length(), 1.4)
  dir.setLength(len)
  const end = a.shoulder.clone().add(dir)
  a.hand.position.copy(end)
  a.arm.position.copy(a.shoulder).add(end).multiplyScalar(0.5)
  a.arm.scale.set(1, len, 1)
  a.arm.quaternion.setFromUnitVectors(UP, dir.clone().normalize())
}

export class Arena3D {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200)
  private wiz: Partial<Record<Fid, Wiz>> = {}
  private panels: Partial<Record<Fid, Panel>> = {}
  private bolts = new Map<number, THREE.Mesh>()
  /** Above-head icons per opponent (null: hidden); the host turns these into HTML. */
  heads: Partial<Record<Fid, HeadState | null>> = {}
  /** Dev: stand-ins for the camera box when there's no camera (see zones3d). */
  devCamPx = 0
  devBox: MyInk['box'] | undefined = undefined
  private lastT = 0
  private w = 1
  private h = 1
  private tmpA = new THREE.Vector3()
  private tmpB = new THREE.Vector3()
  private tmpHead = new THREE.Vector3()
  /** Pooled landing flashes (Dec 7: burst + recoil). */
  private bursts: { sp: THREE.Sprite; at: number; size: number }[] = []
  private landSeen = new Set<number>()
  private boltLights: THREE.PointLight[] = []
  private inkSrc: Pt[] | null = null
  private inkLen = 0
  private hitAt: Partial<Record<Fid, number>> = {}
  private blockAt: Partial<Record<Fid, number>> = {}
  private rings = new Map<number, THREE.Mesh>()
  /** Where your fingertip is on your drawing: a ring while the pen is up, a filled dot in the charge colour while drawing. */
  private pointer = (() => {
    const c = mkCanvas(64, 64)
    const g = ctx2d(c)
    const tex = new THREE.CanvasTexture(c)
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }))
    sp.renderOrder = 12
    sp.scale.setScalar(0.42)
    sp.visible = false
    let key = ''
    sp.userData.paint = (down: boolean, color: string) => {
      const k = `${down}${color}`
      if (k === key) return
      key = k
      g.clearRect(0, 0, 64, 64)
      g.lineWidth = 7
      g.strokeStyle = 'rgba(10,5,25,.8)'
      g.beginPath()
      g.arc(32, 32, 22, 0, Math.PI * 2)
      g.stroke()
      g.lineWidth = 4
      g.strokeStyle = down ? color : '#ffffff'
      g.stroke()
      if (down) {
        g.fillStyle = color
        g.beginPath()
        g.arc(32, 32, 12, 0, Math.PI * 2)
        g.fill()
      }
      tex.needsUpdate = true
    }
    return sp
  })()
  private camRight = new THREE.Vector3()
  private camUp = new THREE.Vector3()
  private seenBolts = new Set<number>()
  private parriedSeen = new Set<number>()
  private throwAt: Partial<Record<Fid, number>> = {}
  private parryAt: Partial<Record<Fid, number>> = {}
  private wasStaggered: Partial<Record<Fid, boolean>> = {}
  private ringGeo = new THREE.RingGeometry(0.95, 1, 48)
  /** Parry timer aid: a ring closes on you as a parryable spell flies at you, white inside the parry window. */
  parryCue = false

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, team: boolean, dpr: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(dpr, 1.5))
    const s = this.scene
    s.background = new THREE.Color(0x1a1530)
    s.fog = new THREE.Fog(0x1a1530, 25, 70)
    s.add(new THREE.HemisphereLight(0x9a8cff, 0x2a1a10, 1.1))
    const sun = new THREE.DirectionalLight(0xffe2b0, 1.4)
    sun.position.set(5, 10, 4)
    s.add(sun)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(22, 48), new THREE.MeshStandardMaterial({ color: 0x3b3350, roughness: 0.9 }))
    floor.rotation.x = -Math.PI / 2
    s.add(floor)
    const ring = new THREE.Mesh(new THREE.RingGeometry(21.5, 22, 64), new THREE.MeshBasicMaterial({ color: 0xc9a24b }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.01
    s.add(ring)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 6, 8), new THREE.MeshStandardMaterial({ color: 0x5a5070 }))
      p.position.set(Math.cos(a) * 24, 3, Math.sin(a) * 24)
      s.add(p)
    }
    // Your wizard: in front, your drawing well out ahead of you. Foes face you, drawing in front of their bodies.
    this.wiz.player = this.makeWizard(0x3a5fc9, -2.6, 8, false, '#7fd4ff', new THREE.Vector3(-2.3, 1.45, 4.2))
    this.panels.player = this.makePanel(this.wiz.player.panelAt, 2.8, 4 / 3) // placed and sized every frame
    this.scene.add(this.pointer)
    const foes: [Fid, number, number, string][] = team
      ? [['enemy', 0xa83a3a, -4.6, '#ff7f6a'], ['enemy2', 0xc9693a, 4.8, '#ffb35a']]
      : [['enemy', 0xa83a3a, 0.8, '#ff7f6a']]
    for (const [id, robe, x, ringCol] of foes) {
      this.wiz[id] = this.makeWizard(robe, x, -11, true, ringCol, new THREE.Vector3(x, 2.4, -9.2))
      this.panels[id] = this.makePanel(this.wiz[id]!.panelAt, 1)
    }
  }

  private makeWizard(robe: number, x: number, z: number, facesUs: boolean, ringColor: string, panelAt: THREE.Vector3): Wiz {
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
    g.rotation.order = 'YXZ' // the recoil tilt stays in the wizard's own frame
    g.rotation.y = base
    this.scene.add(g)
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: runeTexture(ringColor), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    rune.rotation.x = -Math.PI / 2
    rune.position.set(x, 0.03, z)
    this.scene.add(rune)
    const glow = new THREE.PointLight(ringColor, 3, 5)
    glow.position.set(x, 0.4, z)
    this.scene.add(glow)
    const mark = new THREE.Group()
    g.add(mark)
    return { g, arms, fwd, base, mat, robe: new THREE.Color(robe), fx: { frost, wisps, bubble }, rune, panelAt, mark, markEl: null }
  }

  private makePanel(at: THREE.Vector3, size: number, aspect = 1): Panel {
    const S = 512 // sharp at the size your drawing shows
    const SH = Math.round(S / aspect)
    const c = mkCanvas(S, SH)
    const ctx = ctx2d(c)
    const tex = new THREE.CanvasTexture(c)
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }))
    sprite.renderOrder = 10 // a drawing is never hidden behind its caster
    sprite.position.copy(at)
    sprite.scale.set(size, size / aspect, 1)
    this.scene.add(sprite)
    let key = ''
    const p: Panel = { sprite, pts: [], color: '#fff', power: 1, frac: CAM_LINE / 640, update: () => {} }
    p.update = () => { // repainted only when the drawing changes
      const last = p.pts[p.pts.length - 1]
      const k = `${p.pts.length}|${last ? last.x.toFixed(3) + last.y.toFixed(3) : ''}|${p.color}|${p.power.toFixed(2)}|${p.frac.toFixed(4)}`
      if (k === key) return
      key = k
      ctx.clearRect(0, 0, S, SH)
      paintTrail(ctx, S, p.pts, p.color, p.power, p.frac, SH)
      tex.needsUpdate = true
    }
    return p
  }

  private turnTo(w: Wiz, to: Wiz | null | undefined, dt: number) {
    let want = w.base
    if (to) {
      const dx = to.g.position.x - w.g.position.x
      const dz = to.g.position.z - w.g.position.z
      want = w.fwd < 0 ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz)
    }
    const d = Math.atan2(Math.sin(want - w.g.rotation.y), Math.cos(want - w.g.rotation.y))
    w.g.rotation.y += d * Math.min(1, dt * 8)
  }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return
    this.w = w
    this.h = h
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.fov = w < h ? 80 : 55 // portrait phones: see the whole duel
    this.camera.updateProjectionMatrix()
  }

  /** One frame. `aim`: the foe your readied spell would go to (only you see it lit). */
  frame(snap: Snapshot, ink: MyInk | null, aim: Fid | null, now: number) {
    const dt = Math.min(0.05, (now - (this.lastT || now)) / 1000)
    this.lastT = now
    const t = now / 1000
    const cam = this.camera
    cam.position.set(-0.8, 5.0, 14)
    cam.lookAt(0.2, 2.6, -6)
    const on = snap.running && !snap.over
    const powerOf = (id: Fid, el: string) => (snap.power[id]?.[el] ?? 100) / 100

    // You: the drawing hand follows your pen (small and low, pointing at the drawing).
    const me = this.wiz.player!
    const [myL, myR] = me.arms
    const rd = on ? snap.ready.player : null
    if (ink?.pen && ink.W) {
      const px = 1 - ink.pen.x / ink.W
      const py = ink.pen.y / ink.H
      myR.target.set(0.55 + (px - 0.5) * 0.6, 1.8 + (0.5 - py) * 0.6, -1.0)
    } else myR.target.set(0.6, 1.3 + Math.sin(t * 2) * 0.05, -0.2)
    myL.target.set(-0.7, rd ? 2.4 : 1.3 + Math.sin(t * 2) * 0.05, rd ? -0.8 : -0.2)
    const target = rd && aim ? this.wiz[aim] : null
    this.turnTo(me, target, dt)
    for (const w of Object.values(this.wiz)) w!.rune.scale.setScalar(1)
    if (target) target.rune.scale.setScalar(1.25 + Math.sin(t * 12) * 0.08)
    const mp = this.panels.player!
    if (ink && ink.W) {
      // Re-mapped only when the camera loop hands over new points (it runs at camera rate, not screen rate).
      if (ink.pts !== this.inkSrc || ink.pts.length !== this.inkLen) {
        this.inkSrc = ink.pts
        this.inkLen = ink.pts.length
        mp.pts = ink.pts.map((p) => this.inBox(ink, p))
      }
      mp.color = ink.color
      mp.power = ink.power
      mp.frac = CAM_LINE / ink.box.vw
    } else mp.pts = []
    // The pointer: the fingertip placed on your drawing the same way as the stroke points.
    const pt = this.pointer
    pt.visible = on && !!ink?.pen && !!ink.W
    if (pt.visible && ink?.pen) {
      const { x, y } = this.inBox(ink, ink.pen)
      const sw = mp.sprite.scale.x
      const sh = mp.sprite.scale.y
      this.camRight.set(1, 0, 0).applyQuaternion(cam.quaternion)
      this.camUp.set(0, 1, 0).applyQuaternion(cam.quaternion)
      pt.position.copy(mp.sprite.position).addScaledVector(this.camRight, (x - 0.5) * sw).addScaledVector(this.camUp, (0.5 - y) * sh)
      pt.scale.setScalar(sw * mp.frac * 4) // a little wider than the line
      ;(pt.userData.paint as (d: boolean, c: string) => void)(ink.down, ink.color)
    }

    // Foes.
    const casts = (snap as TeamSnapshot).casts
    for (const id of ['enemy', 'enemy2'] as Fid[]) {
      const w = this.wiz[id]
      const pan = this.panels[id]
      if (!w || !pan) continue
      const raw = casts ? casts[id] : id === 'enemy' ? snap.enemyCast : null
      const c = on && !(snap.shroud[id] > 0) ? raw : null
      const [L, R] = w.arms
      const bot = c?.view?.fit === 'contain'
      pan.frac = this.panels.player!.frac // same line width as yours (it follows your camera's resolution)
      pan.pts = c ? (bot ? c.points.map((p) => ({ x: 0.5 + (p.x - 0.5) * BOT_SPAN, y: 0.5 + (p.y - 0.5) * BOT_SPAN })) : c.points) : []
      if (c) {
        pan.color = c.color
        pan.power = powerOf(id, c.el)
        const p = c.points[c.points.length - 1]
        if (p && c.phase === 'draw') R.target.set(-(p.x - 0.5) * 2.2, 2.2 + (0.5 - p.y) * 2.2, 1.2)
        else R.target.set(0.5, c.phase === 'ready' ? 2.6 : 1.6, 1)
      } else R.target.set(0.6, 1.3 + Math.sin(t * 1.7) * 0.06, 0.3)
      L.target.set(-0.6, 1.3 + Math.sin(t * 1.9 + 1) * 0.06, 0.3)
      const to = snap.aim[id] ?? 'player'
      this.turnTo(w, c && c.phase === 'ready' ? this.wiz[to] : null, dt)
    }
    this.motions(snap, ink, now)
    for (const w of Object.values(this.wiz)) w!.arms.forEach(poseArm)
    // Sized by distance so each shows at PANEL_SCREEN of the screen height.
    const tanHalf = Math.tan(((cam.fov / 2) * Math.PI) / 180)
    // Dev: window.__camPx stands in for the camera box size, to measure layouts without a camera.
    const camPx = ink?.camPx || this.devCamPx || 0
    const cam1 = camPx ? camPx / this.h : PANEL_SCREEN // your camera box's drawing size
    // Yours: pinned at MY_SCREEN, MY_H tall, your camera box's shape (dev: window.__box stands in without a camera).
    const box = ink?.box ?? this.devBox ?? { w: 280, h: 210, vw: 0, vh: 0 }
    mp.sprite.position.set(MY_SCREEN.x * 2 - 1, 1 - MY_SCREEN.y * 2, 0.5).unproject(cam).sub(cam.position).setLength(MY_DIST).add(cam.position)
    me.panelAt.copy(mp.sprite.position) // your bolts start from your drawing
    const perPx = (2 * MY_DIST * tanHalf) / this.h
    const myH = MY_H * this.h
    mp.sprite.scale.set(myH * (box.w / box.h) * perPx, myH * perPx, 1)
    mp.update()
    for (const [id, p] of Object.entries(this.panels)) {
      if (id === 'player') continue
      const d = p!.sprite.position.distanceTo(cam.position)
      p!.sprite.scale.setScalar(cam1 * FOE_SCALE * 2 * d * tanHalf)
      p!.update()
    }
    for (const w of Object.values(this.wiz)) w!.rune.rotation.z += dt * 0.15

    this.updateBolts(on ? snap.bolts : [], now, snap)
    this.updateBursts()
    this.updateRings(on && this.parryCue ? snap.bolts : [], now)
    this.updateBodies(snap, on, t)
    this.renderer.render(this.scene, cam)
  }

  private updateBolts(bolts: Snapshot['bolts'], now: number, snap: Snapshot) {
    const live = new Set<number>()
    for (const b of bolts) {
      const k = (now - b.t) / b.fly
      // Landing: a burst where it hits; the target jolts back unless a shield took it (then the bubble flashes).
      const prev = this.bolts.get(b.id)
      if (prev && !this.landSeen.has(b.id) && (b.parried || k >= 1)) {
        this.landSeen.add(b.id)
        const pw = b.power ?? 1
        if (b.parried) this.burst(prev.position, '#ffffff', 1.2)
        else if (b.by !== b.to) {
          const blocked = snap.guard[b.to] > 0 || snap.shield[b.to] > 0
          this.burst(prev.position, b.color, (1.6 + 1.6 * pw) * (fullEffect(b.el, b.shape, pw) ? 1.25 : 1), fullEffect(b.el, b.shape, pw))
          if (blocked) this.blockAt[b.to] = performance.now()
          else this.hitAt[b.to] = performance.now()
        }
      }
      if (k < 0 || k >= 1 || b.parried || b.kind === 'fizzle') continue
      const from = this.wiz[b.by]
      const to = this.wiz[b.to]
      if (!from || !to) continue
      live.add(b.id)
      let m = this.bolts.get(b.id)
      if (!m) {
        const pw = b.power ?? 1
        const core = fullEffect(b.el, b.shape, pw)
        const c = new THREE.Color(b.color)
        // Full effect: a white-hot centre in a bright halo. Otherwise a flat, dim ball. Size and light follow power.
        m = new THREE.Mesh(BOLT_GEO, new THREE.MeshBasicMaterial({ color: core ? c : c.clone().multiplyScalar(0.6), transparent: true, opacity: core ? 0.55 : 0.85 }))
        m.scale.setScalar(0.45 + 0.85 * pw)
        m.userData.light = { color: new THREE.Color(b.color), i: (core ? 5 : 2) * pw, d: 3 + 4 * pw }
        if (core) m.add(new THREE.Mesh(CORE_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff })))
        this.scene.add(m)
        this.bolts.set(b.id, m)
      }
      this.tmpA.copy(from.panelAt)
      this.tmpB.copy(to.g.position).setY(b.by === b.to ? 2.5 : 1.8)
      m.position.lerpVectors(this.tmpA, this.tmpB, k)
      m.position.y += Math.sin(k * Math.PI) * 1.2
    }
    for (const [id, m] of this.bolts) {
      if (live.has(id)) continue
      this.scene.remove(m)
      m.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose())
      this.bolts.delete(id)
    }
    if (!this.boltLights.length) {
      for (let i = 0; i < BOLT_LIGHTS; i++) {
        const l = new THREE.PointLight(0xffffff, 0, 1)
        this.scene.add(l)
        this.boltLights.push(l)
      }
    }
    let li = 0
    for (const m of this.bolts.values()) {
      const l = this.boltLights[li++]
      if (!l) break
      const d = m.userData.light as { color: THREE.Color; i: number; d: number }
      l.color.copy(d.color)
      l.intensity = d.i
      l.distance = d.d
      l.position.copy(m.position)
    }
    for (; li < BOLT_LIGHTS; li++) this.boltLights[li].intensity = 0
  }

  private burst(at: THREE.Vector3, color: string, size: number, core = false) {
    let b = this.bursts.find((x) => !x.sp.visible)
    if (!b) {
      if (this.bursts.length >= 12) b = this.bursts.reduce((a, x) => (x.at < a.at ? x : a))
      else {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: burstTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
        sp.renderOrder = 11
        this.scene.add(sp)
        b = { sp, at: 0, size: 1 }
        this.bursts.push(b)
      }
    }
    b.sp.position.copy(at)
    ;(b.sp.material as THREE.SpriteMaterial).color.set(color).lerp(WHITE, core ? 0.65 : 0)
    b.at = performance.now()
    b.size = size
    b.sp.visible = true
  }

  private updateBursts() {
    const t = performance.now()
    for (const b of this.bursts) {
      if (!b.sp.visible) continue
      const k = (t - b.at) / BURST_MS
      if (k >= 1) {
        b.sp.visible = false
        continue
      }
      b.sp.scale.setScalar(b.size * (0.35 + 0.65 * Math.sqrt(k)))
      ;(b.sp.material as THREE.SpriteMaterial).opacity = 1 - k * k
    }
  }

  /** Hand motions on top of the idle and drawing poses: the signing hand pushes forward on a throw, both hands
   *  thrust out on a parry (landed or missed), and both draw back to the chest during a Lob's pull back.
   *  Also the charged element's shape, floating over the signing hand. */
  private motions(snap: Snapshot, ink: MyInk | null, now: number) {
    const on = snap.running && !snap.over
    for (const b of on ? snap.bolts : []) {
      if (!this.seenBolts.has(b.id)) {
        this.seenBolts.add(b.id)
        if (b.kind !== 'fizzle' && now - b.t < 300) this.throwAt[b.by] = b.t
      }
      if (b.parried && !this.parriedSeen.has(b.id)) {
        this.parriedSeen.add(b.id)
        this.parryAt[b.to] = now
      }
    }
    const casts = (snap as TeamSnapshot).casts
    const ease = (ms: number, at?: number) => (at === undefined ? 0 : Math.max(0, 1 - (now - at) / ms))
    for (const [id, w] of Object.entries(this.wiz) as [Fid, Wiz][]) {
      const stag = on && snap.staggered[id] > 0
      if (stag && !this.wasStaggered[id]) this.parryAt[id] = now // a missed parry still shows the motion
      this.wasStaggered[id] = stag
      const [L, R] = w.arms
      const f = w.fwd // local z of "forward"
      const cast = !on || id === 'player' ? null : casts ? casts[id] : id === 'enemy' ? snap.enemyCast : null
      const pull = id === 'player' ? (on ? ink?.pull ?? 0 : 0) : cast?.phase === 'ready' ? cast.pull ?? 0 : 0
      if (pull > 0) {
        const k = 0.4 + 0.6 * pull
        L.target.set(-0.35, 1.9, -f * 0.5 * k)
        R.target.set(0.35, 1.9, -f * 0.5 * k)
      }
      const th = ease(260, this.throwAt[id])
      if (th > 0) L.target.lerp(this.tmpA.set(-0.25, 2.1, f * 1.4), Math.sin(th * Math.PI))
      const pa = ease(380, this.parryAt[id])
      if (pa > 0) {
        const k = Math.sin(pa * Math.PI)
        L.target.lerp(this.tmpA.set(-0.35, 2.2, f * 1.4), k)
        R.target.lerp(this.tmpA.set(0.35, 2.2, f * 1.4), k)
      }
      const shroud = id !== 'player' && snap.shroud[id] > 0
      const ch = on && !shroud ? (snap.ready[id]?.el ?? snap.charge[id]) : null
      const key = ch === 'C' ? `C${snap.mix[id]?.join('') ?? ''}` : ch
      if (key !== w.markEl) {
        w.markEl = key
        w.mark.children.slice().forEach((c) => w.mark.remove(c))
        if (ch === 'C' && snap.mix[id]?.length) {
          snap.mix[id].forEach((el, i, all) => {
            const m = elementShape(el, ELEMENTS[el]?.color ?? '#ffffff')
            m.scale.setScalar(0.7)
            m.position.x = (i - (all.length - 1) / 2) * 0.32
            w.mark.add(m)
          })
        } else if (ch) w.mark.add(elementShape(ch, ELEMENTS[ch]?.color ?? '#ffffff'))
      }
      w.mark.visible = !!ch
      if (ch) {
        w.mark.position.copy(L.target).add(this.tmpB.set(0, 0.45, 0))
        w.mark.rotation.y = now / 600
      }
    }
  }

  /** A camera-frame point (pixels) -> your drawing frame (0..1), mirrored and cropped exactly as your camera box shows it. */
  private inBox(ink: MyInk, p: Pt): Pt {
    const { vw, vh } = ink.box
    return { x: (ink.W - p.x - (ink.W - vw) / 2) / vw, y: (p.y - (ink.H - vh) / 2) / vh }
  }

  private updateRings(bolts: Snapshot['bolts'], now: number) {
    const me = this.wiz.player!
    const live = new Set<number>()
    for (const b of bolts) {
      if (b.from === 'player' || b.to !== 'player' || !b.parryable || b.parried || b.landed) continue
      const k = (now - b.t) / b.fly
      if (k < 0 || k >= 1) continue
      live.add(b.id)
      let r = this.rings.get(b.id)
      if (!r) {
        r = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: b.color, transparent: true, depthTest: false, side: THREE.DoubleSide }))
        r.renderOrder = 11
        this.scene.add(r)
        this.rings.set(b.id, r)
      }
      const open = now - b.t >= b.fly - (b.parryMs ?? PARRY_WINDOW_MS)
      const mat = r.material as THREE.MeshBasicMaterial
      mat.color.set(open ? '#ffffff' : b.color)
      mat.opacity = open ? 1 : 0.75
      r.position.copy(me.g.position).setY(1.7)
      r.quaternion.copy(this.camera.quaternion) // faces the camera
      r.scale.setScalar(1.6 * (2.4 - 1.4 * k) * (open ? 1.06 : 1))
    }
    for (const [id, r] of this.rings) {
      if (live.has(id)) continue
      this.scene.remove(r)
      ;(r.material as THREE.Material).dispose()
      this.rings.delete(id)
    }
  }

  private iconsOf(v: Snapshot, id: Fid): Ico[] {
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

  private updateBodies(snap: Snapshot, on: boolean, t: number) {
    const v = this.tmpHead
    for (const [id, w] of Object.entries(this.wiz) as [Fid, Wiz][]) {
      const chill = on && snap.chill[id] > 0
      w.fx.frost.visible = chill
      w.fx.wisps.visible = on && (snap.exposed[id] > 0 || snap.doom[id] > 0 || snap.noHeal[id] > 0)
      w.fx.wisps.children.forEach((b, i) => {
        const a = t * 2.5 + (i * Math.PI) / 2
        b.position.set(Math.cos(a) * 0.7, 2.6 + Math.sin(t * 3 + i) * 0.2, Math.sin(a) * 0.7)
      })
      w.fx.bubble.visible = on && (snap.guard[id] > 0 || snap.shield[id] > 0)
      const now = performance.now()
      const bl = this.blockAt[id] === undefined ? 0 : Math.max(0, 1 - (now - this.blockAt[id]!) / BURST_MS)
      ;(w.fx.bubble.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.5 * bl
      w.fx.bubble.scale.setScalar(1 + 0.08 * bl)
      const hit = this.hitAt[id] === undefined ? 0 : Math.max(0, 1 - (now - this.hitAt[id]!) / RECOIL_MS)
      w.g.rotation.x = -w.fwd * 0.28 * (hit > 0.8 ? (1 - hit) / 0.2 : hit / 0.8) // snap back fast, ease forward
      w.mat.color.copy(w.robe).lerp(CHILL, chill ? 0.5 : 0)
      if (hit > 0) w.mat.emissive.setScalar(0.6 * hit * hit)
      else w.mat.emissive.setScalar(0)
      if (id === 'player') continue // your own effects show in your corner
      v.set(0, 3.75, 0)
      w.g.localToWorld(v)
      v.project(this.camera)
      const html = on ? this.iconsOf(snap, id).map(([i, c, n]) => `<div class="a3d-ico" style="--c:${c}">${i}<b>${n}</b></div>`).join('') : ''
      // Whole px, so the host only updates the page when something visibly changed.
      this.heads[id] = { x: Math.round((v.x * 0.5 + 0.5) * this.w), y: Math.round((-v.y * 0.5 + 0.5) * this.h), html }
    }
  }

  /** Dev: draw calls in the last frame. */
  drawCalls() {
    return this.renderer.info.render.calls
  }

  /** Dev: each drawing area's screen rectangle (px), to check they don't overlap. */
  zones() {
    const out: Record<string, number[]> = {}
    for (const [id, p] of Object.entries(this.panels)) {
      const c = p!.sprite.position
      const hw = p!.sprite.scale.x / 2
      const hh = p!.sprite.scale.y / 2
      this.camRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion)
      this.camUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion)
      const a = c.clone().addScaledVector(this.camRight, -hw).addScaledVector(this.camUp, hh).project(this.camera)
      const b = c.clone().addScaledVector(this.camRight, hw).addScaledVector(this.camUp, -hh).project(this.camera)
      out[id] = [a.x, -a.y, b.x, -b.y].map((v, i) => Math.round((v * 0.5 + 0.5) * (i % 2 ? this.h : this.w)))
    }
    return out
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      const mat = m.material as THREE.Material | undefined
      if (mat && 'map' in mat) (mat as THREE.MeshBasicMaterial).map?.dispose()
      mat?.dispose?.()
    })
    this.renderer.dispose()
  }
}
