// The 3D fight view (plans/3d-arena.md): draws a fight snapshot as wizards on rune circles. Rules and input stay
// in the fight screen; this only reads the snapshot and your ink each animation frame (never on the React tick).
import * as THREE from 'three'
import { mkCanvas } from './threeShared'
import { burstTexture, ctx2d, paintTrail, runeTexture } from './inkPanels'
import { MAGIC_ON, COUNTER, ELEMENTS, SIGNATURE, chargeInfo } from '../spells'
import { COUNTER_CUTOFF, PARRY_WINDOW_MS, PLASMA, QUAKE_CUTOFF, STATIC_CUTOFF, TIDAL_WASH_CUTOFF, type Fid } from '../combat'
import type { Snapshot } from '../battle'
import { makeBot, type BotModel, type ModelId } from './botModels'
import type { TeamSnapshot } from '../team'
import type { Pt } from '../shapes'
import { AEGIS_HP, DOOM_MS, lobDmg, type Bolt } from '../combat'
import { ARRIVE, COMBOS, CRACKLE_MATS, EL, SIG_OF, TARGET_G, TIER_SCALE, YOU, burst as fxBurst, doom, dropSpell, initFx, makeAegis, makeSpell, animate, setFrame, setSpellTrails, updateFx, type El, type Sig, type Spell } from './spellFx'
import { getParticleSetting, getTrailSetting } from '../settings'
import { WizardModel, type Look } from './wizardModel'
import { MAPS, buildArena, type Arena, type MapId } from './arenaMaps'
import { otherLooks, loadMyLook } from './wizardLooks'
import { makeAirWall, makeKi, type AirWall, type Ki } from './forces'
import { PackView, familiarMini, warmPack } from './familiars'
import { FamiliarBolt, GemBolt, type BoltFx } from './familiarFx'
import { MarkFx, warmMarks } from './familiarMarks'
import { needFamiliars } from './familiarKit'
import { ENCH, isEnchanterCharge, isFamiliar } from '../classes'
import { bodyStatus, setParticleScale, tipSparkle } from './spellFx'
import { EnchanterStatus, enchanterSig } from './enchanterFx'
import { modelsReady, whenModels } from './spellModels'

/** Your stroke, as the fight screen's camera loop leaves it: pixel points in the camera frame (W x H). */
export type MyInk = { camPx: number; box: { w: number; h: number; vw: number; vh: number }; pts: Pt[]; W: number; H: number; color: string; power: number; pen: Pt | null; down: boolean; pull: number } // pen: the drawing fingertip whenever it's seen; down: drawing // pull: 0..1 through a Lob's pull back

/** The power this spell needs for its extra effect (0 = none: it always does everything, only scaled). */
export function effectCut(el: string, shape?: string | null): number {
  if (shape === COUNTER) return COUNTER_CUTOFF
  if (el === 'L' || el === 'storm') return STATIC_CUTOFF
  if (MAGIC_ON && el === 'W' && shape === SIGNATURE.W) return TIDAL_WASH_CUTOFF
  if (el === 'plasma') return PLASMA.cutoff
  if (el === 'E' && shape === SIGNATURE.E) return QUAKE_CUTOFF // Earthquake's knockdown
  if (el === 'A' && shape === 'star') return 1 // Heal clears curses only at full power
  return 0
}
const fullEffect = (el: string, shape: string | null | undefined, pw: number) => pw >= effectCut(el, shape) - 1e-6

/** What to show above an opponent's head, in screen px: the host page draws it as HTML. */
export type HeadState = { x: number; y: number; html: string }

/** Status looks on a body (Dec 8), all built once and toggled: cheap basic materials, no lights. */
type Fx = {
  bubble: THREE.Mesh // Aegis (gold) or Twilight's guard (lilac)
  stars: THREE.Group // staggered, locked, fizzled (yellow) or silenced (red): circling the head
  starMat: THREE.MeshBasicMaterial
  cloud: THREE.Group // Storm raining on them
  cloudMat: THREE.MeshBasicMaterial
  mist: THREE.Mesh // Steam's fog (white) or Shroud (grey)
  ground: THREE.Mesh // grounded: a brown ring pinning the feet
  rise: THREE.Mesh // regen or blessed: a green ring rising up the body
}

type Arm = { target: THREE.Vector3 } // where the wrist goes, in the wizard's own frame (front is -z)
type Wiz = {
  g: THREE.Group
  arms: Arm[]
  model: WizardModel
  fwd: number
  base: number
  drawing: boolean // the drawing hand is tracing (points)
  thrust: number // 0..1 both hands pushing out (throw or parry)
  fx: Fx
  rune: THREE.Mesh
  panelAt: THREE.Vector3
  mark: THREE.Group // the charged element's shape, over the signing hand
  markEl: string | null
  aegis: ReturnType<typeof makeAegis> | null
  ench?: EnchanterStatus // Dec 15: Enchanter curses and buffs on them
  aegisWas: number
  ki: Ki // a super's energy, while it's held (forces.ts)
  air: AirWall // a parry's wall of air
  pulled: number // 0..1, eased: how far into the hold stance
  out: number // 0..1, eased: knocked out, lying on its back
  bot: BotModel | null // a tower bot's own look (botModels.ts)
}
/** A spell drawn with the full effects (spellFx): an element charge flying in world space, or a scripted effect
 *  (signature, combo, Angelic/Unholy) played in a frame that maps its layout onto the caster and target. */
type Live = {
  b: Bolt
  charge: Spell | null
  sig: Sig | null
  kind: string
  frame: THREE.Group
  arrive: number
  landed: boolean
  ring: THREE.Mesh | null
  ice?: boolean // its layout ends on a Glacier's ice
}
const SIG_FN: Record<string, (t0: number, full: boolean) => Sig> = Object.fromEntries(COMBOS.map(([id, , f]) => [id, f]))
/** Combo charge -> its effect; Angelic and Unholy shapes -> theirs. Anything else keeps the plain ball. */
const COMBO_FX: Record<string, string> = { storm: 'storm', magma: 'magma', glacier: 'glacier', plasma: 'plasma', sunfire: 'sunfire', grave: 'grave', steam: 'steam', twilight: 'twilight', thermal: 'thermal' }
const SHAPE_FX: Record<string, string> = { star: 'heal', hourglass: 'regen', scythe: 'doom', veil: 'shroud', blade: 'execute', pierced_diamond: 'execute' }
const ON_SELF = new Set(['heal', 'regen', 'shroud'])
const ZERO = new THREE.Vector3()
type Panel = { sprite: THREE.Sprite; pts: (Pt | null)[]; src: (Pt | null)[] | null; srcLen: number; color: string; power: number; frac: number; update: () => void; dispose: () => void }

const UP = new THREE.Vector3(0, 1, 0)
/** The camera overlay's stroke width in frame pixels (SpellPage's trail): the 3D line is the same share of the frame, so a
 *  drawing has the same proportions (gaps between lines) in the arena as on your camera. */
const CAM_LINE = 10
/** Dec 7: your drawing shows at the same size as on your camera box (1:1); an opponent's is that size too, only
 *  a little smaller for being further back. PANEL_SCREEN is the fallback (screen-height share) before the camera runs. */
const PANEL_SCREEN = 0.36
const FOE_SCALE = 0.85
/** Dec 12: foe drawings must be readable on a phone, where the camera box is tiny, so they also have a smallest size.
 *  Wide screens: at least FOE_MIN_PX (or FOE_MIN_H of a short screen). Upright phones: FOE_TALL_W of the width. Every
 *  size holds it over the foe's head, in the empty sky: clear of its robe and of your own drawing. Side by side foes
 *  never overlap. */
const FOE_MIN_PX = 190
const FOE_MIN_H = 0.45
const FOE_TALL_W = 0.62
const FOE_HEAD = 3.7
/** Online 2v2: your teammate stands level with you on the right, its drawing over its head, clear of both foes' and
 *  of your camera box. Upright screens see less to the sides, so it stands ahead, in the gap between the foes. Its drawing is smaller than a
 *  foe's: the foes' are the ones you must read. */
const ALLY_WIDE = { x: 4.8, z: 8 } // Dec 15: level with you, mirroring the foes (they stand at -4.6 and 4.8)
const ALLY_TALL = ALLY_WIDE
const ALLY_MIRROR = { me: -4.6 }
const ALLY_SCALE = 0.72
const ALLY_PIN = { x: 0.8, y: 0.34 } // upright phones: where your teammate's drawing is pinned (share of the screen)
/** A red rounded frame, for the pinned teammate drawing while a spell flies at them. */
function redFrame() {
  const S = 128
  const c = (typeof document === 'undefined' ? new OffscreenCanvas(S, S) : document.createElement('canvas')) as HTMLCanvasElement
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.lineWidth = 7
  g.strokeStyle = '#ff4040'
  g.beginPath()
  g.roundRect(4, 4, S - 8, S - 8, 18)
  g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
/** Everyone but you, in the order they're posed. */
const OTHERS: Fid[] = ['ally', 'enemy', 'enemy2']
const isFoe = (id: Fid) => id.startsWith('enemy')
/** Dec 7 (later): your drawing frame shows your camera box's crop and shape, but bigger than the box, so a
 *  normal-sized drawing is easy to follow in the arena: MY_H of the screen height, centred at MY_SCREEN (share of
 *  width, height), over the middle of the arena. The line keeps its share of the frame, so it scales too. */
const MY_SCREEN = { x: 0.45, y: 0.6 } // raised Dec 12, once foes' drawings moved above their heads
const MY_H = 0.45
const MY_DIST = 9 // how far in front of the camera it floats
/** Upright screens zoom the arena out (a wider view), so your drawing shrinks and rises with it: centred here, and
 *  never wider than this share of the screen. */
const MY_SCREEN_TALL = { x: 0.5, y: 0.585 }
const MY_MAX_W = 0.94
const WIDE_FOV = 55
const TALL_FOV = 68 // Dec 16: was 80 (close and wide: your wizard filled the screen, the foes were tiny)
/** Bots draw their shape across 80% of their box; a player's drawing spans about half their camera frame. Bot
 *  drawings are shrunk to that, so theirs and yours look the same size. */
const BOT_SPAN = 0.6
const CHILL = new THREE.Color(0x9fd8ff)
const SOAK = new THREE.Color(0x1d4fa0)
// Shared shapes for the status looks (every wizard reuses them).
const STAR_GEO = new THREE.OctahedronGeometry(0.11)
const PUFF_GEO = new THREE.SphereGeometry(0.32, 10, 8)
const BUBBLE_GEO = new THREE.SphereGeometry(1.7, 16, 12)
const MIST_GEO = new THREE.SphereGeometry(1.45, 14, 10)
const GROUND_GEO = new THREE.RingGeometry(0.85, 1.15, 28)
const RISE_GEO = new THREE.TorusGeometry(0.85, 0.03, 6, 28)
const RUNE_GEO = new THREE.PlaneGeometry(3.4, 3.4)
const PARRY_RING_GEO = new THREE.RingGeometry(0.95, 1, 36)
// Shared bolt shapes, and a fixed set of bolt lights: adding or removing a light makes three.js rebuild every lit
// material's shader, which hitched the frame each time a bolt appeared or landed (Dec 7).
const BOLT_GEO = new THREE.SphereGeometry(0.3, 12, 10)
const CORE_GEO = new THREE.SphereGeometry(0.17, 10, 8)
const REFLECT_GEO = new THREE.TorusGeometry(0.42, 0.045, 6, 28)
const BOLT_LIGHTS = 4
const WHITE = new THREE.Color(0xffffff)
const BURST_MS = 260 // a landing flash
const RECOIL_MS = 320 // the target's jolt back

// Cached geometries & materials for floating charge element shapes (zero allocations/leaks on charge switches).
const EL_GEOS = {
  F1: new THREE.ConeGeometry(0.2, 0.55, 7),
  F2: new THREE.ConeGeometry(0.11, 0.35, 6),
  I: new THREE.OctahedronGeometry(0.26),
  W1: new THREE.SphereGeometry(0.2, 12, 10),
  W2: new THREE.ConeGeometry(0.17, 0.28, 12),
  E: new THREE.BoxGeometry(0.34, 0.34, 0.34),
  L: new THREE.ExtrudeGeometry(
    new THREE.Shape([[0.05, 0.3], [-0.15, 0], [0.02, 0], [-0.08, -0.3], [0.17, 0.05], [0, 0.05], [0.12, 0.3]].map(([x, y]) => new THREE.Vector2(x, y))),
    { depth: 0.08, bevelEnabled: false },
  ),
  A: new THREE.TorusGeometry(0.22, 0.05, 8, 20),
  U1: new THREE.SphereGeometry(0.14, 10, 8),
  U2: new THREE.ConeGeometry(0.06, 0.18, 6),
  C: new THREE.SphereGeometry(0.08, 8, 6),
}
const elMatCache = new Map<string, THREE.MeshStandardMaterial>()
const elMat = (color: string) => {
  let m = elMatCache.get(color)
  if (!m) elMatCache.set(color, (m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, flatShading: true })))
  return m
}
const U_DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const

/** Each element as a shape, so a charge reads without colour: Fire a flame, Ice a crystal, Water a drop, Earth a
 *  block, Lightning a bolt, Angelic a halo, Unholy a spiked ball. C (a combo) shows the mixed elements' shapes. */
function elementShape(el: string, color: string): THREE.Object3D {
  const mat = elMat(color)
  const g = new THREE.Group()
  if (isFamiliar(el)) {
    const m = familiarMini(el)
    if (m) {
      m.scale.setScalar(0.42)
      m.position.y = el === 'fairy' || el === 'raven' ? -0.65 : -0.35
      g.add(m)
    }
    return g
  }
  switch (el) {
    case 'F': {
      const a = new THREE.Mesh(EL_GEOS.F1, mat)
      const b = new THREE.Mesh(EL_GEOS.F2, mat)
      b.position.set(0.13, -0.08, 0)
      g.add(a, b)
      break
    }
    case 'I': {
      const m = new THREE.Mesh(EL_GEOS.I, mat)
      m.scale.set(0.7, 1.4, 0.7)
      g.add(m)
      break
    }
    case 'W': {
      const ball = new THREE.Mesh(EL_GEOS.W1, mat)
      const tip = new THREE.Mesh(EL_GEOS.W2, mat)
      tip.position.y = 0.22
      g.add(ball, tip)
      break
    }
    case 'E': {
      const m = new THREE.Mesh(EL_GEOS.E, mat)
      m.rotation.set(0.5, 0.6, 0)
      g.add(m)
      break
    }
    case 'L': {
      const m = new THREE.Mesh(EL_GEOS.L, mat)
      m.scale.setScalar(1.3)
      g.add(m)
      break
    }
    case 'A':
      g.add(new THREE.Mesh(EL_GEOS.A, mat))
      break
    case 'U': {
      g.add(new THREE.Mesh(EL_GEOS.U1, mat))
      const v = new THREE.Vector3()
      for (const d of U_DIRS) {
        const sp = new THREE.Mesh(EL_GEOS.U2, mat)
        v.set(d[0], d[1], d[2])
        sp.position.copy(v).multiplyScalar(0.18)
        sp.quaternion.setFromUnitVectors(UP, v)
        g.add(sp)
      }
      break
    }
    default: // C with nothing mixed yet: three small orbs
      for (let i = 0; i < 3; i++) {
        const o = new THREE.Mesh(EL_GEOS.C, mat)
        o.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.2, Math.sin((i / 3) * Math.PI * 2) * 0.2, 0)
        g.add(o)
      }
  }
  return g
}


export class Arena3D {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200)
  private wiz: Partial<Record<Fid, Wiz>> = {}
  private wizList: [Fid, Wiz][] = []
  private packs: Partial<Record<Fid, PackView>> = {}
  private ids: Fid[] = []
  private marks = new MarkFx(this.scene, { feet: (f) => this.wiz[f]?.g.position, drawing: (f) => this.wiz[f]?.panelAt, pack: (f) => this.packs[f] })
  private panels: Partial<Record<Fid, Panel>> = {}
  private panelList: [Fid, Panel][] = []
  private bolts = new Map<number, THREE.Mesh>()
  private famBolts = new Map<number, { fx: BoltFx; from: THREE.Vector3; landed: boolean }>() // familiars' attacks
  private fxRoot = new THREE.Group()
  private spells = new Map<number, Live>()
  private spellSeen = new Set<number>()
  private boltLive = new Set<number>()
  private spellPresent = new Set<number>()
  private ringLive = new Set<number>()
  /** Effects playing on someone right now ("storm:enemy"): their simple status look stays hidden meanwhile. */
  private fxOn = new Set<string>()
  private snapNow: { snap: Snapshot | null; now: number } = { snap: null, now: 0 }
  /** Above-head icons per opponent (null: hidden); the host turns these into HTML. */
  heads: Partial<Record<Fid, HeadState | null>> = {}
  /** Incremented only when a head position or text actually changes, so hosts skip idle DOM/worker work. */
  headsVersion = 0
  /** Dev: stand-ins for the camera box when there's no camera (see zones3d). */
  devCamPx = 0
  devLook: { eye: [number, number, number]; at: [number, number, number] } | null = null // view3d.html: look from here instead
  devBox: MyInk['box'] | undefined = undefined
  private lastT = 0
  private w = 1
  private h = 1
  private tanHalf = Math.tan(((WIDE_FOV / 2) * Math.PI) / 180)
  private foeGap = Infinity
  // Dec 15: a red ring at your teammate's feet while a foe's spell is flying at them (and a red frame on their pinned
  // drawing on upright phones, where they stand off screen).
  private threatFrame = new THREE.Sprite(new THREE.SpriteMaterial({ map: redFrame(), transparent: true, depthTest: false, depthWrite: false }))
  private threat = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.45, 48), new THREE.MeshBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }))
  private tmpA = new THREE.Vector3()
  private tmpB = new THREE.Vector3()
  private tmpHead = new THREE.Vector3()
  private tmpTint = new THREE.Color()
  private tmpFeet = new THREE.Vector3()
  private tmpF = new THREE.Vector3()
  private tmpP = new THREE.Vector3()
  private tmpM = new THREE.Matrix4()
  /** Pooled landing flashes (Dec 7: burst + recoil). */
  private bursts: { sp: THREE.Sprite; at: number; size: number }[] = []
  private landSeen = new Set<number>()
  private boltLights: THREE.PointLight[] = []
  private inkSrc: Pt[] | null = null
  private inkLen = 0
  private hitAt: Partial<Record<Fid, number>> = {}
  private blockAt: Partial<Record<Fid, number>> = {}
  private rings = new Map<number, THREE.Mesh>()
  private pointerTex: THREE.Texture | null = null
  /** Where your fingertip is on your drawing (Dec 12): a soft glowing wand-tip light instead of a flat ring. White
   *  and faint while the pen is up; in the charge colour, brighter, with a white core and a few sparkles while drawing. */
  private pointer = (() => {
    const c = mkCanvas(64, 64)
    const g = ctx2d(c)
    const tex = new THREE.CanvasTexture(c)
    this.pointerTex = tex
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }))
    sp.renderOrder = 12
    sp.scale.setScalar(0.42)
    sp.visible = false
    let key = ''
    sp.userData.paint = (down: boolean, color: string) => {
      const k = `${down}${color}`
      if (k === key) return
      key = k
      g.clearRect(0, 0, 64, 64)
      const halo = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      const col = down ? color : '#ffffff'
      halo.addColorStop(0, col)
      halo.addColorStop(0.35, col + (down ? 'aa' : '55'))
      halo.addColorStop(1, col + '00')
      g.fillStyle = halo
      g.fillRect(0, 0, 64, 64)
      g.fillStyle = down ? '#ffffff' : 'rgba(255,255,255,.7)'
      g.beginPath()
      g.arc(32, 32, down ? 6 : 4, 0, Math.PI * 2)
      g.fill()
      tex.needsUpdate = true
    }
    return sp
  })()
  private camRight = new THREE.Vector3()
  private camUp = new THREE.Vector3()
  private seenBolts = new Set<number>()
  private parriedSeen = new Set<number>()
  private throwAt: Partial<Record<Fid, number>> = {}
  private arcThrow: Partial<Record<Fid, boolean>> = {}
  private parryAt: Partial<Record<Fid, number>> = {}
  private parryHit: Partial<Record<Fid, boolean>> = {}
  private kiFull: Partial<Record<Fid, boolean>> = {}
  private wasStaggered: Partial<Record<Fid, boolean>> = {}
  /** Parry timer aid: a ring closes on you as a parryable spell flies at you, white inside the parry window. */
  parryCue = false
  /** Training's counter hint per dummy ("Counter with Fire"), shown under its feet (its drawing is over its head). */
  hints: Partial<Record<Fid, { text: string; color: string }>> = {}

  private arena: Arena
  private mobile = false
  /** Fight options: wizard looks per fighter (else yours from this device, foes a school preset) and the map
   *  (else a random one). */
  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, team: boolean, dpr: number, opts: { looks?: Partial<Record<Fid, Look>>; map?: MapId; bot?: ModelId; ally?: boolean; mobile?: boolean } = {}) {
    this.mobile = !!opts.mobile
    // Asks for the dedicated GPU on two-GPU machines, for this page only (Dec 8). Browsers may ignore it.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.mobile, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(dpr, this.mobile ? 1 : 1.5))
    const s = this.scene
    // Static duel camera (Dec 12): set once here so we don't recompute lookAt/basis vectors every frame.
    this.camera.position.set(-0.8, 4.6, 15.6)
    this.camera.lookAt(0.2, 1.7, -6)
    this.camera.updateMatrixWorld()
    this.camRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion)
    this.camUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion)
    // The map (looks only: every map has the same platform and places).
    this.arena = buildArena(opts.map ?? MAPS[Math.floor(Math.random() * MAPS.length)].id)
    s.add(this.arena.group)
    s.fog = this.arena.fog
    s.background = this.arena.background
    // Your wizard: in front, your drawing well out ahead of you. Foes face you, drawing in front of their bodies.
    const mine = opts.looks?.player ?? loadMyLook()
    // Dec 15: with a teammate, your side mirrors the foes' (you under the left foe, your teammate under the right).
    const meX = opts.ally ? ALLY_MIRROR.me : -2.6
    this.wiz.player = this.makeWizard(mine, meX, 8, false, '#7fd4ff', new THREE.Vector3(meX + 0.3, 1.45, 4.2))
    // Your bolts start from one place in the arena, beside your wizard: the drawing's centre on a wide screen.
    const wide = Math.tan(((WIDE_FOV / 2) * Math.PI) / 180)
    this.wiz.player.panelAt
      .set((MY_SCREEN.x * 2 - 1) * wide * (16 / 9), (1 - MY_SCREEN.y * 2) * wide, -1)
      .setLength(MY_DIST)
      .applyQuaternion(this.camera.quaternion)
      .add(this.camera.position)
    this.panels.player = this.makePanel(this.wiz.player.panelAt, 2.8, 4 / 3, this.mobile ? 256 : 512) // placed and sized every frame
    this.scene.add(this.pointer)
    const foes: [Fid, number, number, string][] = team
      ? [['enemy', 0, -4.6, '#ff7f6a'], ['enemy2', 1, 4.8, '#ffb35a']]
      : [['enemy', 0, 0.8, '#ff7f6a']]
    const looks = otherLooks([mine, ...Object.values(opts.looks ?? {}).filter((l) => !!l)], 3)
    if (opts.ally) {
      const { x, z } = ALLY_WIDE // resize() moves it on upright screens
      this.wiz.ally = this.makeWizard(opts.looks?.ally ?? looks[2], x, z, false, '#7fd4ff', new THREE.Vector3(x, 2.4, z - 1.8))
      this.panels.ally = this.makePanel(this.wiz.ally.panelAt, 1, 1, 320)
    }
    for (const [id, n, x, ringCol] of foes) {
      this.wiz[id] = this.makeWizard(opts.looks?.[id] ?? looks[n], x, -11, true, ringCol, new THREE.Vector3(x, 2.4, -9.2), opts.bot === 'dummy' && n === 1 ? 'dummy2' : n === 0 ? opts.bot : undefined)
      this.panels[id] = this.makePanel(this.wiz[id]!.panelAt, 1, 1, 384)
    }
    this.wizList = Object.entries(this.wiz) as [Fid, Wiz][]
    this.ids = this.wizList.map(([id]) => id)
    for (const [id, w] of this.wizList) this.packs[id] = new PackView(this.scene, w.g.position, isFoe(id), runeTexture())
    this.panelList = Object.entries(this.panels) as [Fid, Panel][]
    // Pre-create fixed bolt lights BEFORE prewarm() so lit shaders compile once with the final light count.
    // On mobile, skip dynamic point lights so fragment shaders don't evaluate 4-8 extra lights per pixel.
    if (!this.mobile) {
      for (let i = 0; i < BOLT_LIGHTS; i++) {
        const l = new THREE.PointLight(0xffffff, 0, 1)
        s.add(l)
        this.boltLights.push(l)
      }
    }
    s.add(this.fxRoot)
    initFx(this.fxRoot, this.camera)
    // Normally the spell models are in long before a fight opens; if not, warm up as soon as they are.
    if (modelsReady()) this.prewarm()
    else void whenModels.then(() => this.disposed || this.prewarm())
  }
  private disposed = false
  private boltDt = 0
  private famAsked = false // a Summoner is here: its models are on the way
  private warmFamDispose: (() => void) | null = null
  private breathWas: Partial<Record<Fid, number>> = {} // each Dragon's breath last frame (a blast empties it)

  /** Builds every effect once and compiles its shaders, so the first cast of each doesn't stall a frame. */
  private prewarm() {
    const g = new THREE.Group()
    this.fxRoot.add(g)
    setFrame(g, false)
    const made: Sig[] = []
    const charges: Spell[] = []
    for (const f of [...Object.values(SIG_FN), ...Object.values(SIG_OF)]) made.push(f(0, true))
    for (const el of Object.keys(EL) as El[]) charges.push(makeSpell(el, 1, true))
    for (const [el, sh] of [
      ['blight', 'line'],
      ['blight', 'star'],
      ['ward', 'aegis'],
      ['fury', 'flame'],
      ['fury', 'bomb_pop'],
      ['veil', 'veil'],
    ] as const) {
      const s = enchanterSig(el, sh, true, '#ffffff')
      if (s) made.push(s.sig)
    }
    const aegis = makeAegis()
    g.add(aegis.shell)
    this.renderer.compile(this.scene, this.camera)
    aegis.dispose()
    for (const m of made) m.dispose()
    for (const c of charges) dropSpell(c)
    g.removeFromParent()
  }

  /** Draws one of each familiar once, so the first call doesn't stall a frame. */
  private prewarmFamiliars() {
    const g = warmPack(runeTexture())
    const marks = warmMarks()
    g.add(marks)
    this.scene.add(g)
    this.renderer.render(this.scene, this.camera) // never seen: the next frame is drawn over it
    g.removeFromParent()
    this.warmFamDispose = () => {
      ;(g.userData.dispose as (() => void) | undefined)?.()
      marks.traverse((o) => {
        const m = (o as THREE.Mesh).material
        if (Array.isArray(m)) m.forEach((x) => x.dispose())
        else m?.dispose()
      })
    }
  }

  private makeWizard(look: Look, x: number, z: number, facesUs: boolean, ringColor: string, panelAt: THREE.Vector3, botId?: ModelId): Wiz {
    const g = new THREE.Group()
    const bot = botId ? makeBot(botId) : null
    const model = bot?.model ?? new WizardModel(look, Math.round(x * 10 + z))
    model.root.position.y = bot?.lift ?? 0
    g.add(model.root)
    const fwd = -1 // the model's front is its local -z; the group turns it toward whoever it faces
    const arms: Arm[] = [-1, 1].map((side) => ({ target: new THREE.Vector3(side * 0.7, 1.2, -0.2) }))
    const basic = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 })
    const bubble = new THREE.Mesh(BUBBLE_GEO, basic(0xffe28a, 0.18))
    bubble.position.y = 1.5
    const group = (n: number, make: (i: number) => THREE.Object3D) => {
      const gr = new THREE.Group()
      for (let i = 0; i < n; i++) gr.add(make(i))
      return gr
    }
    const starMat = basic(0xffe14d)
    const stars = group(3, () => new THREE.Mesh(STAR_GEO, starMat))
    const cloudMat = basic(0x4a4e66, 0.92)
    const cloud = group(4, (i) => {
      const m = new THREE.Mesh(PUFF_GEO, cloudMat)
      m.position.set((i - 1.5) * 0.32, 4.15 + (i % 2) * 0.12, 0)
      return m
    })
    const mist = new THREE.Mesh(MIST_GEO, basic(0xffffff, 0.22))
    mist.position.y = 1.4
    const ground = new THREE.Mesh(GROUND_GEO, basic(0x8a5a2b, 0.8))
    ground.rotation.x = -Math.PI / 2
    ground.position.y = 0.06
    const rise = new THREE.Mesh(RISE_GEO, basic(0x6be38a, 0.9))
    rise.rotation.x = Math.PI / 2
    for (const o of [bubble, stars, cloud, mist, ground, rise]) o.visible = false
    g.add(bubble, stars, cloud, mist, ground, rise)
    g.position.set(x, 0, z)
    const base = facesUs ? Math.PI : 0
    g.rotation.order = 'YXZ' // the recoil tilt stays in the wizard's own frame
    g.rotation.y = base
    this.scene.add(g)
    const rune = new THREE.Mesh(RUNE_GEO, new THREE.MeshBasicMaterial({ map: runeTexture(), color: ringColor, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    rune.rotation.x = -Math.PI / 2
    rune.position.set(x, 0.03, z)
    this.scene.add(rune)
    if (!this.mobile) {
      const glow = new THREE.PointLight(ringColor, 3, 5)
      glow.position.set(0, 0.4, 0.4)
      rune.add(glow) // the circle lies flat, so its z is up
    }
    const mark = new THREE.Group()
    g.add(mark)
    const ki = makeKi(this.scene, burstTexture())
    const air = makeAirWall(g)
    return { g, arms, model, fwd, base, drawing: false, thrust: 0, fx: { bubble, stars, starMat, cloud, cloudMat, mist, ground, rise }, rune, panelAt, mark, markEl: null, aegis: null, aegisWas: 0, ki, air, pulled: 0, out: 0, bot }
  }

  private makePanel(at: THREE.Vector3, size: number, aspect = 1, S = 512): Panel {
    const SH = Math.round(S / aspect)
    const c = mkCanvas(S, SH)
    const ctx = ctx2d(c)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace // without it every line came out pale
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false })
    const sprite = new THREE.Sprite(mat)
    sprite.renderOrder = 10 // a drawing is never hidden behind its caster
    sprite.position.copy(at)
    sprite.scale.set(size, size / aspect, 1)
    this.scene.add(sprite)
    let key = ''
    const p: Panel = {
      sprite,
      pts: [],
      src: null,
      srcLen: 0,
      color: '#fff',
      power: 1,
      frac: CAM_LINE / 640,
      update: () => {
        // repainted only when the drawing changes
        const last = p.pts[p.pts.length - 1]
        const k = `${p.pts.length}|${last ? last.x.toFixed(3) + last.y.toFixed(3) : ''}|${p.color}|${p.power.toFixed(2)}|${p.frac.toFixed(4)}`
        if (k === key) return
        key = k
        ctx.clearRect(0, 0, S, SH)
        paintTrail(ctx, S, p.pts, p.color, p.power, p.frac, SH)
        tex.needsUpdate = true
      },
      dispose: () => {
        sprite.removeFromParent()
        tex.dispose()
        mat.dispose()
      },
    }
    return p
  }

  /** Turns a wizard toward `to` (null: its resting direction). At rest a foe already faces you, and in a 1v1 you
   *  already face your foe, so readying a spell never swings anyone round. In 2v2 your turn shows your target. */
  private turnTo(w: Wiz, to: Wiz | null | undefined, dt: number) {
    if (w.out) to = null
    else if (!to) to = w === this.wiz.ally ? null : w === this.wiz.player ? (this.wiz.enemy2 ? null : this.wiz.enemy) : this.wiz.player
    let want = w.base
    if (to && to !== w) {
      const dx = to.g.position.x - w.g.position.x
      const dz = to.g.position.z - w.g.position.z
      want = Math.atan2(-dx, -dz)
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
    this.camera.fov = w < h ? TALL_FOV : WIDE_FOV // portrait phones: see the whole duel
    // Dec 16: upright phones keep the desktop's angle: you a little left of centre, the foes centred, so your spells
    // cross the arena on the same slant (fully centring you made it feel like another game).
    if (w < h) {
      const mx = this.wiz.player?.g.position.x ?? -2.6
      this.camera.position.set(mx + 1.5, 6.2, 18.6)
      this.camera.lookAt(mx + 2.6, 0.3, -6)
    } else if (this.wiz.ally) {
      // 2v2: a little further back and centred on both teams, so your teammate is in view as the far foe is.
      this.camera.position.set(0.1, 5.4, 18.8)
      this.camera.lookAt(0.1, 1.7, -6)
    } else {
      this.camera.position.set(-0.8, 4.6, 15.6)
      this.camera.lookAt(0.2, 1.7, -6)
    }
    this.camera.updateMatrixWorld()
    this.camera.updateProjectionMatrix()
    this.tanHalf = Math.tan(((this.camera.fov / 2) * Math.PI) / 180)
    this.foeGap = this.wiz.enemy && this.wiz.enemy2 ? Math.abs(this.screenX(this.wiz.enemy2) - this.screenX(this.wiz.enemy)) : Infinity
    for (const m of CRACKLE_MATS) m.resolution.set(w, h)
    const ally = this.wiz.ally
    if (ally) {
      const { x, z } = w < h ? ALLY_TALL : ALLY_WIDE
      ally.g.position.set(x, 0, z)
      ally.rune.position.set(x, 0.03, z)
      ally.panelAt.set(x, 2.4, z - 1.8)
    }
    const spot = w < h ? MY_SCREEN_TALL : MY_SCREEN
    this.panels.player!.sprite.position.set(spot.x * 2 - 1, 1 - spot.y * 2, 0.5).unproject(this.camera).sub(this.camera.position).setLength(MY_DIST).add(this.camera.position)
  }

  /** Your teammate's ring turns red while any foe's spell is in the air at them. Steady on purpose: no size,
   *  brightness or flash tied to the flight, so it never tells you when it lands (you read that from the bolt,
   *  as you do for your own parries). */
  private poseThreat(snap: Snapshot, on: boolean, now: number) {
    const ally = this.wiz.ally
    const m = this.threat
    const coming = !!ally && on && snap.bolts.some((b) => b.to === 'ally' && isFoe(b.by) && now < b.t + b.fly)
    m.visible = coming
    this.threatFrame.visible = coming && this.w < this.h
    if (!coming) return
    if (!m.parent) {
      m.rotation.x = -Math.PI / 2
      this.scene.add(m)
    }
    const p = ally.g.position
    m.position.set(p.x, 0.05, p.z)
  }

  /** One frame. `aim`: who your readied spell would go to, a foe or your teammate (only you see it lit). */
  frame(snap: Snapshot, ink: MyInk | null, aim: Fid | null, now: number) {
    setSpellTrails(getTrailSetting())
    setParticleScale(getParticleSetting())
    const dt = Math.min(0.05, (now - (this.lastT || now)) / 1000)
    this.lastT = now
    const t = now / 1000
    this.arena.update(t)
    const cam = this.camera
    const on = snap.running && !snap.over
    const powerOf = (id: Fid, el: string) => (snap.power[id]?.[el] ?? 100) / 100

    // You: the drawing hand follows your pen (small and low, pointing at the drawing).
    const me = this.wiz.player!
    const [myL, myR] = me.arms
    const rd = on ? snap.ready.player : null
    if (ink?.pen && ink.W) {
      const px = 1 - ink.pen.x / ink.W
      const py = ink.pen.y / ink.H
      myR.target.set(0.5 + (px - 0.5) * 0.5, 1.66 + (0.5 - py) * 0.4, -0.8)
    } else myR.target.set(0.7, 1.2 + Math.sin(t * 2) * 0.03, -0.2)
    me.drawing = !!(ink?.pen && ink.down)
    const charged = on && !!(snap.ready.player || snap.charge.player)
    myL.target.set(-0.56, charged ? 1.66 + Math.sin(t * 1.8) * 0.02 : 1.2 + Math.sin(t * 2) * 0.03, charged ? -0.78 : -0.2)
    const target = rd && aim ? this.wiz[aim] : null
    this.turnTo(me, target, dt)
    for (let i = 0; i < this.wizList.length; i++) this.wizList[i][1].rune.scale.setScalar(1)
    if (target) target.rune.scale.setScalar(1.25 + Math.sin(t * 12) * 0.08)
    const mp = this.panels.player!
    if (ink && ink.W) {
      // Incrementally map only newly appended points when drawing extends the same stroke array.
      if (ink.pts === this.inkSrc) {
        if (ink.pts.length > this.inkLen) {
          for (let i = this.inkLen; i < ink.pts.length; i++) mp.pts.push(this.inBox(ink, ink.pts[i]))
          this.inkLen = ink.pts.length
        } else if (ink.pts.length < this.inkLen) {
          mp.pts = ink.pts.map((p) => this.inBox(ink, p))
          this.inkLen = ink.pts.length
        }
      } else {
        this.inkSrc = ink.pts
        this.inkLen = ink.pts.length
        mp.pts = ink.pts.map((p) => this.inBox(ink, p))
      }
      mp.color = ink.color
      mp.power = ink.power
      mp.frac = CAM_LINE / ink.box.vw
    } else if (mp.pts.length) {
      this.inkSrc = null
      this.inkLen = 0
      mp.pts = []
    }
    // The pointer: the fingertip placed on your drawing the same way as the stroke points.
    const pt = this.pointer
    pt.visible = on && !!ink?.pen && !!ink.W
    if (pt.visible && ink?.pen) {
      const { x, y } = this.inBox(ink, ink.pen)
      const sw = mp.sprite.scale.x
      const sh = mp.sprite.scale.y
      pt.position.copy(mp.sprite.position).addScaledVector(this.camRight, (x - 0.5) * sw).addScaledVector(this.camUp, (0.5 - y) * sh)
      pt.scale.setScalar(sw * mp.frac * 4) // a little wider than the line
      ;(pt.userData.paint as (d: boolean, c: string) => void)(ink.down, /^#[0-9a-f]{6}$/i.test(ink.color) ? ink.color : '#ffffff')
      pt.scale.multiplyScalar(ink.down ? 1.6 + 0.08 * Math.sin(now / 90) : 1.2)
      if (ink.down) tipSparkle(pt.position, ink.color, now, dt)
    }

    // Everyone else: the foes facing you, a teammate facing them.
    const casts = (snap as TeamSnapshot).casts
    for (const id of OTHERS) {
      const w = this.wiz[id]
      const pan = this.panels[id]
      if (!w || !pan) continue
      const raw = casts ? casts[id] : id === 'enemy' ? snap.enemyCast : null
      const foe = isFoe(id)
      const c = on && !(foe && snap.shroud[id] > 0) ? raw : null
      const [L, R] = w.arms
      const bot = c?.view?.fit === 'contain'
      pan.frac = mp.frac // same line width as yours (it follows your camera's resolution)
      if (c) {
        if (c.points !== pan.src || c.points.length !== pan.srcLen) {
          pan.src = c.points
          pan.srcLen = c.points.length
          pan.pts = bot ? c.points.map((p) => ({ x: 0.5 + (p.x - 0.5) * BOT_SPAN, y: 0.5 + (p.y - 0.5) * BOT_SPAN })) : c.points
        }
        pan.color = c.color
        pan.power = powerOf(id, c.el)
        const p = c.points[c.points.length - 1]
        // Their drawing hand traces their drawing (shown to you unmirrored: their right is your left).
        if (p && c.phase === 'draw') R.target.set((foe ? -1 : 1) * (p.x - 0.5) * 0.9 + (foe ? 0 : 0.3), 1.7 + (0.5 - p.y) * 0.7, -0.8)
        else R.target.set(0.6, c.phase === 'ready' ? 1.6 : 1.2, -0.5)
        w.drawing = !!p && c.phase === 'draw'
      } else {
        if (pan.pts.length) {
          pan.src = null
          pan.srcLen = 0
          pan.pts = []
        }
        R.target.set(0.7, 1.2 + Math.sin(t * 1.7) * 0.03, -0.2)
        w.drawing = false
      }
      L.target.set(-0.6, c ? 1.66 : 1.2 + Math.sin(t * 1.9 + 1) * 0.03, c ? -0.78 : -0.2)
      const to = snap.aim[id] ?? (foe ? 'player' : null)
      this.turnTo(w, to && c?.phase === 'ready' ? this.wiz[to] : null, dt)
    }
    this.motions(snap, ink, now, dt)
    for (let i = 0; i < this.wizList.length; i++) this.poseModel(this.wizList[i][1], t, dt)
    // Sized by distance so each shows at PANEL_SCREEN of the screen height.
    const tanHalf = this.tanHalf
    // Dev: window.__camPx stands in for the camera box size, to measure layouts without a camera.
    const camPx = ink?.camPx || this.devCamPx || 0
    const cam1 = camPx ? camPx / this.h : PANEL_SCREEN // your camera box's drawing size
    // Yours: pinned at MY_SCREEN, MY_H tall, your camera box's shape (dev: window.__box stands in without a camera).
    const box = ink?.box ?? this.devBox ?? { w: 280, h: 210, vw: 0, vh: 0 }
    const tall = this.w < this.h
    const perPx = (2 * MY_DIST * tanHalf) / this.h
    const myH = Math.min(MY_H * this.h, (MY_MAX_W * this.w * box.h) / box.w)
    mp.sprite.scale.set(myH * (box.w / box.h) * perPx, myH * perPx, 1)
    mp.update()
    const gap = this.foeGap
    const foePx = tall
      ? Math.min(FOE_TALL_W * this.w, 0.3 * this.h, gap)
      : Math.min(Math.max(cam1 * FOE_SCALE * this.h, Math.min(FOE_MIN_PX, FOE_MIN_H * this.h)), gap)
    for (let i = 0; i < this.panelList.length; i++) {
      const [id, p] = this.panelList[i]
      if (id === 'player') continue
      const w = this.wiz[id]!
      if (id === 'ally' && tall) {
        // Dec 15: upright phones pin your teammate's drawing to the right edge, so it's always in view.
        const px = Math.min(0.34 * this.w, 0.2 * this.h)
        p.sprite.position.set(ALLY_PIN.x * 2 - 1, 1 - ALLY_PIN.y * 2, 0.5).unproject(cam).sub(cam.position).setLength(MY_DIST).add(cam.position)
        p.sprite.scale.setScalar(px * perPx)
        p.update()
        if (!this.threatFrame.parent) {
          this.threatFrame.renderOrder = 9
          this.scene.add(this.threatFrame)
        }
        this.threatFrame.position.copy(p.sprite.position)
        this.threatFrame.scale.setScalar(px * perPx * 1.08)
        continue
      }
      const at = w.panelAt
      const d = at.distanceTo(cam.position)
      const size = ((foePx * (id === 'ally' ? ALLY_SCALE : 1)) / this.h) * 2 * d * tanHalf
      p.sprite.position.copy(at)
      // Dec 16: upright phones hold it a little lower (it sat high in the sky, crowding the HP bars and tutorial card).
      p.sprite.position.y = (w.bot ? Math.max(3.3, w.bot.top) : FOE_HEAD) + (size * BOT_SPAN) / 2 - (tall ? size * 0.11 : 0) // clear of a tall hat
      p.sprite.scale.setScalar(size)
      p.update()
    }
    for (let i = 0; i < this.wizList.length; i++) this.wizList[i][1].rune.rotation.z += dt * 0.15
    this.poseThreat(snap, on, now)

    this.snapNow.snap = snap
    this.snapNow.now = now
    this.updateSpells(on ? snap.bolts : [], now, dt, snap)
    this.boltDt = dt
    this.updateBolts(on ? snap.bolts : [], now, snap)
    for (const [id] of this.wizList) this.breathWas[id] = snap.familiars?.[id]?.find?.((f) => f.id === 'dragon')?.breath || this.breathWas[id]
    this.updateBursts()
    this.updateRings(on && this.parryCue ? snap.bolts : [], now)
    this.updateBodies(snap, on, t, now, dt)
    this.marks.update(snap, on, this.ids, now, dt)
    updateFx(now, dt)
    if (this.devLook) {
      const c = new THREE.PerspectiveCamera(35, this.w / this.h, 0.1, 200)
      c.position.fromArray(this.devLook.eye)
      c.lookAt(...this.devLook.at)
      this.renderer.render(this.scene, c)
      return
    }
    this.renderer.render(this.scene, cam)
  }

  private spotOf = (id: string) => this.wiz[id as Fid]?.g.position
  /** Where a spell ends, on the ground: its target, or the ice of a Glacier in its way. */
  private endOf(b: Bolt, out: THREE.Vector3) {
    out.copy(this.wiz[b.to]!.g.position)
    const from = this.wiz[b.by]
    return b.iceAt && from ? out.lerp(from.g.position, 1 - b.iceAt) : out
  }

  private updateBolts(bolts: Snapshot['bolts'], now: number, snap: Snapshot) {
    const live = this.boltLive
    live.clear()
    for (const b of bolts) {
      if (this.spellSeen.has(b.id)) continue // drawn by updateSpells
      if (isFamiliar(b.el) || b.shape === 'gem') {
        this.updateFamiliarBolt(b, now, snap)
        continue
      }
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
          if (b.iceAt) continue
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
        m.scale.setScalar((0.45 + 0.85 * pw) * lobDmg(b.lobK))
        m.userData.light = { color: new THREE.Color(b.color), i: (core ? 5 : 2) * pw, d: 3 + 4 * pw }
        if (core) m.add(new THREE.Mesh(CORE_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff })))
        // Sent back by a parry: a bright white ring around it, so a reflection never reads as a fresh throw.
        if (b.reflected) {
          const ring = new THREE.Mesh(REFLECT_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }))
          m.userData.reflect = ring
          m.add(ring)
        }
        this.scene.add(m)
        this.bolts.set(b.id, m)
      }
      this.tmpA.copy(from.panelAt)
      this.endOf(b, this.tmpB).setY(b.by === b.to ? 2.5 : 1.8)
      m.position.lerpVectors(this.tmpA, this.tmpB, k)
      m.position.y += Math.sin(k * Math.PI) * 1.2
      const ring = m.userData.reflect as THREE.Mesh | undefined
      if (ring) {
        ring.quaternion.copy(this.camera.quaternion) // faces you
        ring.scale.setScalar(1 + 0.15 * Math.sin(now / 60))
      }
    }
    for (const [id, m] of this.bolts) {
      if (live.has(id)) continue
      this.scene.remove(m)
      m.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose())
      this.bolts.delete(id)
    }
    for (const [id, f] of this.famBolts) {
      if (live.has(id)) continue
      f.fx.dispose()
      this.famBolts.delete(id)
    }
    let li = 0
    for (const { fx } of this.famBolts.values()) {
      const l = this.boltLights[li]
      if (!l || !fx.light.i || !fx.obj.visible) continue
      li++
      l.color.copy(fx.light.color)
      l.intensity = fx.light.i
      l.distance = fx.light.d
      l.position.copy(fx.obj.position)
    }
    for (const m of this.bolts.values()) {
      const l = this.boltLights[li++]
      if (!l) break
      const d = m.userData.light as { color: THREE.Color; i: number; d: number }
      l.color.copy(d.color)
      l.intensity = d.i
      l.distance = d.d
      l.position.copy(m.position)
    }
    for (; li < this.boltLights.length; li++) this.boltLights[li].intensity = 0
  }

  /** A Summoner's attack. A familiar's: it moves, its own effect flies, and that effect lands. */
  private updateFamiliarBolt(b: Bolt, now: number, snap: Snapshot) {
    const from = this.wiz[b.by]
    const to = this.wiz[b.to]
    if (!from || !to || b.by === b.to) return // a call: its circle and body show it (PackView)
    const at = this.endOf(b, this.tmpB).setY(1.8)
    const ms = now - b.t
    let f = this.famBolts.get(b.id)
    if (!f) {
      if (ms < 0 || ms >= b.fly || this.landSeen.has(b.id)) return
      const swoop = b.el === 'raven' && b.name === 'Swoop'
      const pack = b.reflected ? undefined : this.packs[b.by] // sent back by a parry: no familiar's doing
      pack?.attack(b.el, at, b.t, swoop ? b.fly : 0)
      const breath = b.el === 'dragon' ? (this.breathWas[b.by] ?? 1) : 1
      const gemAt = b.shape === 'gem' ? pack?.throwGem(now, b.t + b.fly, new THREE.Vector3()) : null
      const fx = isFamiliar(b.el) ? new FamiliarBolt(b.el, b.power ?? 1, breath, swoop) : new GemBolt(gemAt && gemAt.x < from.g.position.x ? -1 : 1)
      if (b.reflected) {
        const ring = new THREE.Mesh(REFLECT_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }))
        ring.scale.setScalar(1.6)
        fx.obj.add(ring)
      }
      this.scene.add(fx.obj)
      f = { fx, from: gemAt ?? pack?.from(b.el, at, new THREE.Vector3()) ?? from.panelAt.clone(), landed: false }
      this.famBolts.set(b.id, f)
    }
    if (!f.landed && (b.parried || ms >= b.fly)) {
      f.landed = true
      this.landSeen.add(b.id)
      f.fx.obj.position.copy(b.parried ? f.fx.obj.position : at)
      if (b.parried) this.burst(f.fx.obj.position, '#ffffff', 1.2)
      else if (b.kind !== 'missed') {
        f.fx.land(now)
        if (b.iceAt) return
        if (snap.guard[b.to] > 0 || snap.shield[b.to] > 0) this.blockAt[b.to] = performance.now()
        else if (b.el !== 'fairy') this.hitAt[b.to] = performance.now()
      }
    }
    if (f.landed || b.kind === 'fizzle') return
    this.boltLive.add(b.id)
    f.fx.update(f.from, at, ms, b.fly, now, this.boltDt)
  }

  /** A Glacier's ice, as attacks wear it down. */
  private melt(s: Live, now: number) {
    const b = s.b
    setFrame(s.frame, true, now - ((now - b.t) * s.arrive) / b.fly)
    s.sig!.melt!(b.broken ? 0 : b.hp! / b.hpMax!, ((now - b.t) * s.arrive) / b.fly)
  }

  /** Which full effect a bolt gets (null: the plain ball). */
  private startSpell(b: Bolt, snap: Snapshot): Live | null {
    const pw = b.power ?? 1
    const full = fullEffect(b.el, b.shape, pw)
    const el = b.el as El
    if (isEnchanterCharge(b.el) && (b.el !== 'verdict' || b.shape === 'line')) {
      // Dec 15: the Enchanter's own effects (enchanterFx.ts). Verdict's rune is Execute's sword, below.
      if (!this.wiz[b.by] || !this.wiz[b.to] || b.by === b.to) return null
      if (!(b.shape === 'line' || b.shape === 'bomb_pop' || b.el === 'blight' || b.el === 'ward' || b.el === 'fury' || b.el === 'veil')) return null
      const frame = this.frameFor(b.by, b.to, snap)
      setFrame(frame, true) // before the effect is made: it adds itself to the current frame
      const e = enchanterSig(b.el, b.shape, full, b.color)
      if (!e) return null
      return { b, charge: null, sig: e.sig, kind: 'ench', frame, arrive: e.arrive, landed: false, ring: null }
    }
    const kind = b.el in EL ? (b.shape === SIGNATURE[b.el] ? b.el : 'charge') : (COMBO_FX[b.el] ?? SHAPE_FX[b.shape] ?? null)
    if (!kind || !this.wiz[b.by] || !this.wiz[b.to]) return null
    if (kind === 'charge') {
      if (b.by === b.to) return null
      setFrame(this.fxRoot, false)
      const charge = makeSpell(el, TIER_SCALE[b.tier === 'light' ? 'light' : 'heavy'] * (0.75 + 0.25 * pw) * lobDmg(b.lobK), full)
      return { b, charge, sig: null, kind, frame: this.fxRoot, arrive: 0, landed: false, ring: this.reflectRing(b) }
    }
    const frame = this.frameFor(ON_SELF.has(kind) ? b.to : b.by, ON_SELF.has(kind) || b.by === b.to ? null : b.to, snap)
    if (b.iceAt) this.aimAtIce(frame, b)
    setFrame(frame, true)
    let sig: Sig
    if (kind === 'doom') {
      // The reaper swings if Doom runs out on them; it comes apart if they cast in time (Doom cleared early).
      const to = b.to
      const landAt = b.t + b.fly
      let seen = false
      let left = DOOM_MS
      let fate: 'wait' | 'swing' | 'cast' = 'wait'
      sig = doom(0, full, () => {
        if (fate !== 'wait') return fate
        const d = this.snapNow.snap?.doom[to] ?? 0
        if (d > 0) {
          seen = true
          left = d
          return 'wait'
        }
        if (this.snapNow.now < landAt + 200) return 'wait'
        fate = seen && left < 150 ? 'swing' : 'cast'
        return fate
      })
    } else sig = (SIG_FN[kind] ?? SIG_OF[el])(0, full)
    return { b, charge: null, sig, kind, frame, arrive: ARRIVE[kind] ?? 0, landed: false, ring: null, ice: !!b.iceAt }
  }

  /** A group mapping the effects' layout (caster at YOU, target at TARGET_G) onto `at` facing `toward`. */
  private frameFor(at: Fid, toward: Fid | null, snap: Snapshot): THREE.Group {
    const A = this.wiz[at]!.g.position
    const aimed = snap.aim[at]
    const other = toward ?? (isFoe(at) ? 'player' : aimed && isFoe(aimed) ? aimed : 'enemy')
    const B = (this.wiz[other] ?? this.wiz.enemy!).g.position
    const mdx = TARGET_G.x - YOU.x
    const mdz = TARGET_G.z - YOU.z
    const dx = B.x - A.x
    const dz = B.z - A.z
    const sc = Math.hypot(dx, dz) / Math.hypot(mdx, mdz)
    const g = new THREE.Group()
    g.matrixAutoUpdate = false
    g.matrix
      .makeTranslation(A.x, 0, A.z)
      .multiply(this.tmpM.makeRotationY(Math.atan2(dx, dz) - Math.atan2(mdx, mdz)))
      .multiply(this.tmpM.makeScale(sc, 1, sc))
      .multiply(this.tmpM.makeTranslation(-YOU.x, 0, -YOU.z))
    this.fxRoot.add(g)
    return g
  }

  /** Moves a spell's layout so it hits the ice in its way, and squeezes it to fit the shorter way there. */
  private aimAtIce(frame: THREE.Group, b: Bolt) {
    const end = this.endOf(b, this.tmpB)
    const k = Math.max(0.6, b.iceAt!)
    const to = this.wiz[b.to]!.g.position
    frame.matrix.premultiply(this.tmpM.makeTranslation(-to.x, 0, -to.z)).premultiply(this.tmpM.makeScale(k, 1, k)).premultiply(this.tmpM.makeTranslation(end.x, 0, end.z))
  }

  private reflectRing(b: Bolt) {
    if (!b.reflected) return null
    const ring = new THREE.Mesh(REFLECT_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }))
    ring.scale.setScalar(2)
    this.scene.add(ring)
    return ring
  }

  private endSpell(id: number, s: Live) {
    if (s.charge) dropSpell(s.charge)
    s.sig?.dispose()
    if (s.frame !== this.fxRoot) s.frame.removeFromParent()
    if (s.ring) {
      s.ring.removeFromParent()
      ;(s.ring.material as THREE.Material).dispose()
    }
    this.spells.delete(id)
  }

  /** Full-effect spells: start new ones, fly charges, play scripted effects on a clock stretched to the bolt's
   *  real flight time (they land exactly when the hit does), then let them finish. */
  private updateSpells(bolts: Snapshot['bolts'], now: number, dt: number, snap: Snapshot) {
    const present = this.spellPresent
    present.clear()
    for (const b of bolts) {
      present.add(b.id)
      if (this.spellSeen.has(b.id)) {
        const s = this.spells.get(b.id)
        if (s) s.b = b
        if (s?.ice && !b.iceAt && !s.landed) {
          // The ice is gone before it got there: it flies on to its target.
          s.ice = false
          const full = this.frameFor(b.by, b.to, snap)
          s.frame.matrix.copy(full.matrix)
          full.removeFromParent()
        }
        if (s?.sig?.melt && b.hpMax) this.melt(s, now)
        continue
      }
      if (b.kind === 'fizzle' || b.parried || now - b.t >= b.fly || now < b.t) continue
      const s = this.startSpell(b, snap)
      if (!s) continue
      this.spellSeen.add(b.id)
      this.spells.set(b.id, s)
    }
    if (this.spellSeen.size > 400) for (const id of this.spellSeen) if (!present.has(id) && !this.spells.has(id)) this.spellSeen.delete(id)
    this.fxOn.clear()
    for (const [id, s] of this.spells) {
      const b = s.b
      const from = this.wiz[b.by]
      const to = this.wiz[b.to]
      const k = (now - b.t) / b.fly
      // Sent back by a parry, or gone before landing (the fight ended): a white flash where it was, then gone.
      if (b.broken) {
        this.endSpell(id, s)
        continue
      }
      if (!s.landed && (b.parried || !present.has(id) || !from || !to)) {
        if (b.parried && to) this.burst(s.charge ? s.charge.obj.position : this.tmpA.copy(to.g.position).setY(2.2), '#ffffff', 1.2)
        this.endSpell(id, s)
        continue
      }
      if (!s.landed && k >= 1) {
        s.landed = true
        if (b.by !== b.to && to && !b.iceAt) {
          if (snap.guard[b.to] > 0 || snap.shield[b.to] > 0) this.blockAt[b.to] = performance.now()
          else this.hitAt[b.to] = performance.now()
        }
        // A super lands heavier: a second soft flash in its colour, sized by the hold.
        if (b.lobK && to && b.by !== b.to) this.burst(this.endOf(b, this.tmpA).setY(1.8), b.color, 1.8 + 1.4 * b.lobK)
        if (s.charge) {
          setFrame(this.fxRoot, false)
          fxBurst(s.charge, s.charge.obj.position, now)
          this.endSpell(id, s)
          continue
        }
      }
      if (s.charge) {
        // Straight from their drawing to the target; only Earth (a thrown boulder) arcs.
        const at = (kk: number, out: THREE.Vector3) => {
          out.lerpVectors(from!.panelAt, this.endOf(b, this.tmpB).setY(1.8), kk)
          if (b.el === 'E') out.y += Math.sin(kk * Math.PI) * 0.9
          return out
        }
        const p = at(k, this.tmpA)
        const dir = at(Math.min(1, k + 0.01), this.tmpHead).sub(p).normalize()
        setFrame(this.fxRoot, false)
        animate(s.charge, p, dir, ZERO, now, dt)
        if (s.ring) {
          s.ring.position.copy(p)
          s.ring.quaternion.copy(this.camera.quaternion)
        }
        continue
      }
      // A scripted effect on its own clock: stretched over the flight, real time after it lands.
      const fly = b.fly
      const local = s.arrive && now - b.t < fly ? ((now - b.t) * s.arrive) / fly : s.arrive + (now - b.t - fly)
      setFrame(s.frame, true, now - local)
      if (!s.sig!.update(local, dt)) {
        this.endSpell(id, s)
        continue
      }
      this.fxOn.add(`${s.kind}:${b.to}`)
    }
  }

  /** Drives the wizard model's arms and hands from the wrist targets: the charging hand opens palm-up when
   *  charged, the drawing hand points while it traces, both open flat when pushing (throw or parry). */
  private poseModel(w: Wiz, t: number, dt: number) {
    const m = w.model
    for (const i of [0, 1] as const) {
      const s = i ? 1 : -1
      const target = w.arms[i].target
      if (w.thrust > 0.25) {
        m.setArm(i, target, this.tmpF.set(s * 0.05, 1, -0.14), this.tmpP.set(0, 0, -1))
        m.setPose(i, 'open')
      } else if (i === 0 && w.mark.visible) {
        m.setArm(i, target, this.tmpF.set(-0.14, 0.24, -0.95), this.tmpP.set(0.06, 0.94, -0.24))
        m.setPose(i, 'open')
      } else if (i === 1 && w.drawing) {
        m.setArm(i, target, this.tmpF.set(-0.08, 0.78, -0.62), this.tmpP.set(-0.28, 0.56, -0.78))
        m.setPose(i, 'point')
      } else {
        m.setArm(i, target, this.tmpF.set(s * 0.16, -1, -0.18), this.tmpP.set(-s, 0.12, -0.14))
        m.setPose(i, 'relaxed')
      }
    }
    if (w.bot) w.bot.update(t, dt)
    else m.update(t, dt)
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
  private motions(snap: Snapshot, ink: MyInk | null, now: number, dt: number) {
    const on = snap.running && !snap.over
    for (const b of on ? snap.bolts : []) {
      if (!this.seenBolts.has(b.id)) {
        this.seenBolts.add(b.id)
        if (b.kind !== 'fizzle' && now - b.t < 300) {
          this.throwAt[b.by] = b.t
          this.arcThrow[b.by] = !!b.arc
        }
      }
      if (b.parried && !this.parriedSeen.has(b.id)) {
        this.parriedSeen.add(b.id)
        this.parryAt[b.to] = now
        this.parryHit[b.to] = true
      }
    }
    const casts = (snap as TeamSnapshot).casts
    const ease = (ms: number, at?: number) => (at === undefined ? 0 : Math.max(0, 1 - (now - at) / ms))
    for (let wi = 0; wi < this.wizList.length; wi++) {
      const [id, w] = this.wizList[wi]
      const stag = on && snap.staggered[id] > 0
      if (stag && !this.wasStaggered[id]) {
        this.parryAt[id] = now // a missed parry still shows the motion, and a wall that tears apart
        this.parryHit[id] = false
      }
      this.wasStaggered[id] = stag
      const [L, R] = w.arms
      const f = w.fwd // local z of "forward"
      const cast = !on || id === 'player' ? null : casts ? casts[id] : id === 'enemy' ? snap.enemyCast : null
      const shroud = isFoe(id) && snap.shroud[id] > 0
      const pull = id === 'player' ? (on ? ink?.pull ?? 0 : 0) : cast?.phase === 'ready' && !shroud ? cast.pull ?? 0 : 0
      // Holding a super: both hands cup the gathering energy. You hold it at your hip, where you can see it from
      // behind; a foe holds it in front of its chest, facing you.
      const mine = !isFoe(id) // your teammate too: you see its back
      w.pulled += ((pull > 0 ? 1 : 0) - w.pulled) * Math.min(1, dt * 9)
      if (w.pulled < 0.01) w.pulled = 0
      const orb = mine ? this.tmpB.set(1.0, 1.42, 0.05) : this.tmpB.set(0, 1.5, f * 1.15)
      const lift = w.bot?.lift ?? 0
      if (w.pulled) {
        const gap = 0.2 + 0.22 * pull
        L.target.lerp(mine ? this.tmpA.set(0.62, 1.42 + gap, -0.42) : this.tmpA.set(-gap - 0.08, 1.5, f * 0.95), w.pulled)
        R.target.lerp(mine ? this.tmpA.set(1.0, 1.42 - gap, 0.1) : this.tmpA.set(gap + 0.08, 1.5, f * 0.95), w.pulled)
      }
      w.model.root.rotation.y = mine ? -0.45 * w.pulled : 0
      const orbAt = w.g.localToWorld(this.tmpHead.copy(orb).setY(orb.y + lift))
      const readyEl = snap.ready[id]?.el ?? cast?.el
      w.ki.update(pull, readyEl ? chargeInfo(readyEl).color : '#ffffff', w.g.position, orbAt, w.bot?.top ?? 3.6, this.camera, now / 1000, dt)
      // The hold is full: one soft burst from the orb, once.
      if (pull >= 1 && !this.kiFull[id]) this.burst(orbAt, readyEl ? chargeInfo(readyEl).color : '#ffffff', 5, true)
      this.kiFull[id] = pull >= 1
      w.air.update(this.parryAt[id], !!this.parryHit[id], now)
      const th = ease(260, this.throwAt[id])
      if (th > 0) {
        const k = Math.sin(th * Math.PI)
        if (this.arcThrow[id]) {
          L.target.lerp(this.tmpA.set(-0.42, 2.55, f * 0.45), k)
          R.target.lerp(this.tmpA.set(0.42, 2.55, f * 0.45), k)
        } else {
          L.target.lerp(this.tmpA.set(-0.4, 1.7, f * 1.0), k)
        }
      }
      const pa = ease(this.parryHit[id] ? 560 : 400, this.parryAt[id])
      w.thrust = Math.max(th > 0 ? Math.sin(th * Math.PI) : 0, pa > 0 ? Math.sin(pa * Math.PI) : 0)
      if (pa > 0) {
        const k = Math.sin(pa * Math.PI)
        L.target.lerp(this.tmpA.set(-0.48, 1.68, f * 1.0), k)
        R.target.lerp(this.tmpA.set(0.48, 1.68, f * 1.0), k)
      }
      const ch = on && !shroud ? (snap.ready[id]?.el ?? snap.charge[id]) : null
      const key = ch === 'C' ? `C${snap.mix[id]?.join('') ?? ''}` : ch
      if (key !== w.markEl) {
        w.markEl = key
        for (const c of w.mark.children.slice()) {
          c.traverse((o) => {
            const sk = o as THREE.SkinnedMesh
            if (sk.isSkinnedMesh) sk.skeleton?.dispose()
            const m = (o as THREE.Mesh).material
            if (Array.isArray(m)) m.forEach((x) => x.dispose())
            else m?.dispose()
          })
          w.mark.remove(c)
        }
        if (ch === 'C' && snap.mix[id]?.length) {
          snap.mix[id].forEach((el, i, all) => {
            const m = elementShape(el, ELEMENTS[el]?.color ?? '#ffffff')
            m.scale.setScalar(0.7)
            m.position.x = (i - (all.length - 1) / 2) * 0.32
            w.mark.add(m)
          })
        } else if (ch) w.mark.add(elementShape(ch, chargeInfo(ch)?.color ?? '#ffffff'))
      }
      w.mark.visible = !!ch
      if (ch) {
        w.mark.position.copy(L.target).add(this.tmpB.set(0, 0.45, 0))
        if (w.bot) w.mark.position.multiply(w.model.root.scale).y += w.bot.lift // over its hand, whatever its build
        if (pull > 0) w.mark.visible = false // the orb has it now
        w.mark.rotation.y = now / 600
      }
    }
  }

  /** A camera-frame point (pixels) -> your drawing frame (0..1), mirrored and cropped exactly as your camera box shows it. */
  /** Where a wizard stands across the screen, in pixels. */
  private screenX(w: Wiz): number {
    return ((this.tmpB.copy(w.g.position).setY(2).project(this.camera).x + 1) / 2) * this.w
  }

  private inBox(ink: MyInk, p: Pt): Pt {
    const { vw, vh } = ink.box
    return { x: (ink.W - p.x - (ink.W - vw) / 2) / vw, y: (p.y - (ink.H - vh) / 2) / vh }
  }

  private updateRings(bolts: Snapshot['bolts'], now: number) {
    const me = this.wiz.player!
    const live = this.ringLive
    live.clear()
    for (const b of bolts) {
      if (b.from === 'player' || b.to !== 'player' || !b.parryable || b.parried || b.landed) continue
      const k = (now - b.t) / b.fly
      if (k < 0 || k >= 1) continue
      live.add(b.id)
      let r = this.rings.get(b.id)
      if (!r) {
        r = new THREE.Mesh(PARRY_RING_GEO, new THREE.MeshBasicMaterial({ color: b.color, transparent: true, depthTest: false, side: THREE.DoubleSide }))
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

  private updateBodies(snap: Snapshot, on: boolean, t: number, now: number, dt: number) {
    const v = this.tmpHead
    for (let wi = 0; wi < this.wizList.length; wi++) {
      const [id, w] = this.wizList[wi]
      const chill = on && snap.chill[id] > 0
      if (!this.famAsked && snap.summoner) {
        this.famAsked = true
        void needFamiliars().then(() => this.disposed || this.prewarmFamiliars())
      }
      const isSum = snap.fighters.find((f) => f.id === id)?.cls === 'summoner'
      this.packs[id]?.update(on ? snap.familiars?.[id] ?? [] : [], now, this.w < this.h, on && (snap.intercept?.[id] ?? 0) > 0, this.spotOf, on && isSum)
      // Body statuses as particles (Dec 12), from the feet.
      const feet = this.tmpFeet.copy(w.g.position)
      if (on) {
        if (chill) bodyStatus('chill', feet, now, dt)
        if (snap.burning[id]) bodyStatus('burn', feet, now, dt)
        if (snap.static[id]) bodyStatus('static', feet, now, dt)
        if (snap.soaked[id] > 0) bodyStatus('soaked', feet, now, dt)
        const hx = snap.hex?.[id]
        if ((snap.doom[id] > 0 && !hx?.doom) || snap.noHeal[id] > 0) bodyStatus('curse', feet, now, dt)
        if (hx && !w.ench) {
          w.ench = new EnchanterStatus()
          this.fxRoot.add(w.ench.g)
        }
        w.ench?.update(hx, snap.exposed[id] ?? 0, feet, this.camera, ENCH.DOOM_MS, now, dt)
        if (snap.regen[id]) bodyStatus('regen', feet, now, dt)
        if (snap.blessed[id] > 0) bodyStatus('blessed', feet, now, dt)
        if (snap.grounded[id] > 0) bodyStatus('grounded', feet, now, dt)
      } else w.ench?.update(undefined, 0, feet, this.camera, ENCH.DOOM_MS, now, dt)
      const fx = w.fx
      const aegis = on && (snap.shield[id] > 0 || (snap.aegisMs[id] ?? 0) > 0)
      // Aegis: a thin shell, gold while it stores damage, white honeycomb once full, rippling where it's struck.
      if (aegis && !w.aegis) {
        w.aegis = makeAegis()
        w.g.add(w.aegis.shell)
      }
      if (w.aegis) {
        w.aegis.shell.visible = aegis
        const st = snap.aegisStored[id] ?? 0
        w.aegis.set(Math.min(1, st / AEGIS_HP), st >= AEGIS_HP - 0.01)
        if (aegis && st > w.aegisWas) w.aegis.hit(this.tmpA.set((Math.random() - 0.5) * 0.6, 0.15, w.fwd), t * 1000)
        w.aegisWas = aegis ? st : 0
      }
      fx.bubble.visible = !aegis && on && snap.guard[id] > 0
      if (fx.bubble.visible) {
        const bl = this.blockAt[id] === undefined ? 0 : Math.max(0, 1 - (now - this.blockAt[id]!) / BURST_MS)
        const bm = fx.bubble.material as THREE.MeshBasicMaterial
        bm.color.setHex(0xc8a2ff)
        bm.opacity = 0.14 + 0.5 * bl
        fx.bubble.scale.setScalar(1 + 0.08 * bl)
      }
      const silenced = on && snap.silenced[id] > 0
      fx.stars.visible = silenced || (on && (snap.staggered[id] > 0 || snap.locked[id] > 0 || snap.fizzled[id] > 0))
      if (fx.stars.visible) {
        fx.starMat.color.setHex(silenced ? 0xff6b6b : 0xffe14d)
        const sy = w.bot ? w.bot.top : 3.75
        for (let i = 0; i < fx.stars.children.length; i++) {
          const st = fx.stars.children[i]
          const a = t * 3 + (i * Math.PI * 2) / 3
          st.position.set(Math.cos(a) * 0.5, sy, Math.sin(a) * 0.5)
          st.rotation.y = t * 4
        }
      }
      fx.cloud.visible = on && !!snap.storm[id] && !this.fxOn.has(`storm:${id}`)
      if (fx.cloud.visible) fx.cloud.rotation.y = Math.sin(t * 0.7) * 0.3
      const fog = on && snap.fog[id] > 0
      const shrouded = on && snap.shroud[id] > 0
      fx.mist.visible = (fog && !this.fxOn.has(`steam:${id}`)) || (shrouded && !this.fxOn.has(`shroud:${id}`))
      if (fx.mist.visible) {
        const mm = fx.mist.material as THREE.MeshBasicMaterial
        mm.color.setHex(fog ? 0xffffff : 0x6a6a80)
        mm.opacity = (fog ? 0.2 : 0.35) + 0.05 * Math.sin(t * 2)
        fx.mist.scale.setScalar(1 + 0.04 * Math.sin(t * 1.7))
      }
      fx.ground.visible = on && snap.grounded[id] > 0
      fx.rise.visible = on && (!!snap.regen[id] || snap.blessed[id] > 0)
      if (fx.rise.visible) {
        const k = (t * 0.6) % 1
        fx.rise.position.y = 0.2 + k * 2.6
        fx.rise.scale.setScalar(1 - k * 0.45)
        ;(fx.rise.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k)
      }
      const hit = this.hitAt[id] === undefined ? 0 : Math.min(1, Math.max(0, 1 - (now - this.hitAt[id]!) / RECOIL_MS)) // capped: on a slow frame the hit can be newer than `now`
      // Knocked out: it falls on its back and its circle goes dark.
      const ko = snap.hp[id] <= 0
      w.out = ko ? Math.min(1, w.out + dt * 1.8) : 0
      const fall = w.out * w.out
      w.g.position.y = 0.45 * fall
      // Dimmed, not hidden: hiding its light would make three.js rebuild every lit shader (a hitch mid-fight).
      ;(w.rune.material as THREE.MeshBasicMaterial).opacity = 1 - w.out
      const glow = w.rune.children[0] as THREE.PointLight | undefined
      if (glow) glow.intensity = 3 * (1 - w.out)
      if (ko) w.mark.visible = false
      w.g.rotation.x = -w.fwd * 1.5 * fall - w.fwd * 0.28 * (hit > 0.8 ? (1 - hit) / 0.2 : hit / 0.8) // snap back fast, ease forward
      // Robe tint: chill pales it icy, Soaked darkens it wet-blue.
      const tint = this.tmpTint.set(0xffffff).lerp(CHILL, chill ? 0.5 : 0).lerp(SOAK, on && snap.soaked[id] > 0 ? 0.45 : 0)
      for (const m of w.model.clothMats) {
        m.color.copy(tint)
        m.emissive.setScalar(hit > 0 ? 0.6 * hit * hit : 0)
      }
      if (!isFoe(id)) continue // yours show on your wizard and in your HUD: no icons over your own head
      v.set(0, -0.4, 0) // the drawing is over the head, so the hint goes under the feet
      w.g.localToWorld(v)
      v.project(this.camera)
      // Foes' icons are in their frames top-right (HUD A, Dec 12), so none overhead.
      const hint = on ? this.hints[id] : undefined
      const html = hint ? `<div class="a3d-hint" style="color:${hint.color}">${hint.text}</div>` : ''
      const hx = Math.round((v.x * 0.5 + 0.5) * this.w)
      const hy = Math.round((-v.y * 0.5 + 0.5) * this.h) + 26
      const prev = this.heads[id]
      if (!prev) {
        this.heads[id] = { x: hx, y: hy, html }
        this.headsVersion++
      } else if (prev.x !== hx || prev.y !== hy || prev.html !== html) {
        prev.x = hx
        prev.y = hy
        prev.html = html
        this.headsVersion++
      }
    }
  }

  /** Dev: draw calls in the last frame. */
  drawCalls() {
    return this.renderer.info.render.calls
  }

  /** Dev: each drawing area's screen rectangle (px), to check they don't overlap. */
  zones() {
    const out: Record<string, number[]> = {}
    for (const [id, p] of this.panelList) {
      const c = p.sprite.position
      const hw = p.sprite.scale.x / 2
      const hh = p.sprite.scale.y / 2
      const a = c.clone().addScaledVector(this.camRight, -hw).addScaledVector(this.camUp, hh).project(this.camera)
      const b = c.clone().addScaledVector(this.camRight, hw).addScaledVector(this.camUp, -hh).project(this.camera)
      out[id] = [a.x, -a.y, b.x, -b.y].map((v, i) => Math.round((v * 0.5 + 0.5) * (i % 2 ? this.h : this.w)))
    }
    return out
  }

  dispose() {
    this.disposed = true
    // End active spells cleanly and detach shared spellFx singletons without disposing them.
    for (const [id, s] of [...this.spells]) this.endSpell(id, s)
    this.fxRoot.removeFromParent()
    for (const m of this.bolts.values()) {
      m.removeFromParent()
      m.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose())
    }
    this.bolts.clear()
    for (const r of this.rings.values()) {
      r.removeFromParent()
      ;(r.material as THREE.Material).dispose()
    }
    this.rings.clear()
    for (const b of this.bursts) {
      b.sp.removeFromParent()
      ;(b.sp.material as THREE.Material).dispose()
    }
    this.bursts.length = 0
    for (const f of this.famBolts.values()) f.fx.dispose()
    this.famBolts.clear()
    for (const p of Object.values(this.packs)) p?.dispose()
    this.marks.dispose()
    for (const [, p] of this.panelList) p.dispose()
    this.pointer.removeFromParent()
    ;(this.pointer.material as THREE.Material).dispose()
    this.pointerTex?.dispose()
    this.threat.removeFromParent()
    this.threat.geometry.dispose()
    ;(this.threat.material as THREE.Material).dispose()
    this.threatFrame.removeFromParent()
    const tfMat = this.threatFrame.material as THREE.SpriteMaterial
    tfMat.map?.dispose()
    tfMat.dispose()
    this.warmFamDispose?.()
    this.warmFamDispose = null
    for (const [, w] of this.wizList) {
      if (w.bot) w.bot.dispose()
      else w.model.dispose()
      w.ki.dispose()
      w.air.dispose()
      w.aegis?.dispose()
      w.ench?.dispose()
      ;(w.rune.material as THREE.Material).dispose()
      w.rune.removeFromParent()
      ;(w.fx.bubble.material as THREE.Material).dispose()
      w.fx.starMat.dispose()
      w.fx.cloudMat.dispose()
      ;(w.fx.mist.material as THREE.Material).dispose()
      ;(w.fx.ground.material as THREE.Material).dispose()
      ;(w.fx.rise.material as THREE.Material).dispose()
      w.g.removeFromParent()
    }
    this.arena.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss() // every fight makes a new view; browsers drop old contexts past about 16, maybe the hand tracker's
  }
}
