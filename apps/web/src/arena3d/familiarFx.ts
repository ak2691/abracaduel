// What a familiar's attacks look like in flight and on landing, and the motes around each one.
// Wolf: a ghost of its jaws. Dragon: a fireball on a stream of its breath. Golem: the stone it was holding.
// Fairy: a spiral of dust. Raven: a spray of quills, or (its strike) the bird itself trailing shadow.
import * as THREE from 'three'
import type { FamiliarId, FamiliarView } from '../classes'
import { PIECE } from './familiarKit'
import { animate, burst, dropSpell, litRock, makeSpell, mote, perFrame, setFrame, trailRate, type Spell } from './spellFx'

const C = (h: number) => new THREE.Color(h)
const ICE = C(0x9fdcff)
const WHITE = C(0xffffff)
const FLAME = C(0xff6a1e)
const EMBER = C(0xffc04a)
const SMOKE = C(0x3a3036)
const AMBER = C(0xffb545)
const DIRT = C(0x8a7a62)
const PINK = C(0xff7ac8)
const MINT = C(0xbfffe6)
const VIOLET = C(0x8a5cff)
const SHADE = C(0x1a1230)
const MAIN: Record<FamiliarId, THREE.Color> = { wolf: ICE, dragon: FLAME, golem: AMBER, fairy: PINK, raven: VIOLET }

const P = new THREE.Vector3() // scratch: a particle's place
const M = new THREE.Vector3() // scratch: its movement
const DIR = new THREE.Vector3()
const SIDE = new THREE.Vector3()
const STILL = new THREE.Vector3()
// Shared bolt materials (never dispose per-bolt).
const WOLF_BONE_MAT = new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
const WOLF_HALO_MAT = new THREE.MeshBasicMaterial({ color: 0x4fb4ff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
const RAVEN_QUILL_MAT = new THREE.MeshBasicMaterial({ color: 0x9a78ff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide })
const r = (s: number) => (Math.random() - 0.5) * 2 * s
/** One particle near `at`. */
const puff = (pool: 'glow' | 'dust', at: THREE.Vector3, spread: number, move: THREE.Vector3, color: THREE.Color, size: number, life: number, now: number, grow = 0, grav = 0) =>
  mote(pool, P.set(at.x + r(spread), at.y + r(spread), at.z + r(spread)), move, color, size, life, now, grow, grav)

/** Rising out of its circle, or going back into it. */
export function summonMotes(id: FamiliarId, at: THREE.Vector3, now: number, dt: number) {
  for (let i = perFrame(45, dt); i--; ) {
    const a = Math.random() * Math.PI * 2
    mote('glow', P.set(at.x + Math.cos(a) * 0.85, 0.05, at.z + Math.sin(a) * 0.85), M.set(-Math.cos(a) * 0.4, 1.6 + Math.random() * 1.6, -Math.sin(a) * 0.4), Math.random() < 0.3 ? WHITE : MAIN[id], 0.22, 700, now, -0.15)
  }
}

/** The little that always drifts off each one (kept low: up to four are out at once). `ahead`: which way z its front is. */
export const AMBIENT: Record<FamiliarId, (at: THREE.Vector3, size: number, ahead: number, f: FamiliarView, now: number, dt: number) => void> = {
  wolf(at, s, ahead, f, now, dt) {
    for (let i = perFrame(4 + 9 * f.step, dt); i--; ) mote('glow', P.set(at.x + r(0.2), at.y + (0.8 + Math.random() * 0.3) * s, at.z - ahead * (r(0.5) + 0.2) * s), M.set(r(0.15), 0.5, -ahead * 0.3), ICE, 0.2, 800, now, -0.15)
  },
  dragon(at, s, ahead, f, now, dt) {
    if (f.breath < 0.35) return
    const jaws = DIR.set(at.x, at.y + 1.45 * s, at.z + ahead * 0.95 * s)
    for (let i = perFrame(34 * f.breath ** 2, dt); i--; ) puff('glow', jaws, 0.08, M.set(r(0.3), 0.7 + Math.random() * 0.6, ahead * 0.3), Math.random() < 0.5 ? EMBER : FLAME, 0.16, 500, now, -0.1)
    for (let i = perFrame(5 * f.breath, dt); i--; ) puff('dust', jaws, 0.04, M.set(r(0.15), 0.7, r(0.15)), SMOKE, 0.2, 900, now, 0.4)
  },
  golem(at, s, ahead, f, now, dt) {
    if (f.stone) for (let i = perFrame(7, dt); i--; ) mote('dust', P.set(at.x + r(0.3), at.y + 0.75 * s, at.z + ahead * 1.05 * s), M.set(r(0.1), -0.3, r(0.1)), DIRT, 0.1, 600, now, 0, 4)
  },
  fairy(at, s, ahead, _f, now, dt) {
    for (let i = perFrame(11, dt); i--; ) mote('glow', P.set(at.x + r(0.7) * s, at.y + (1.3 + Math.random() * 0.9) * s, at.z - ahead * 0.15), M.set(r(0.1), -0.35, r(0.1)), [PINK, MINT, EMBER][(Math.random() * 3) | 0], 0.13, 1100, now)
  },
  raven(at, s, ahead, _f, now, dt) {
    for (let i = perFrame(7, dt); i--; ) mote('dust', P.set(at.x + r(0.9) * s, at.y + 1.5 * s, at.z - ahead * 0.3), M.set(r(0.1), -0.3, -ahead * 0.5), Math.random() < 0.5 ? VIOLET : SHADE, 0.2, 800, now, 0.2)
  },
}

const PEARL = C(0xdfe8f6)
const STEEL = C(0x9fb2cc)
/** The gem that floats where a Summoner has no familiar, and that a Rally throws (shared: never disposed). */
export const GEM_GEO = new THREE.OctahedronGeometry(0.28, 0).scale(0.85, 1.4, 0.85)
export const GEM_MAT = new THREE.MeshStandardMaterial({ color: 0xe8edf5, emissive: 0x9aa6b8, emissiveIntensity: 0.45, flatShading: true, roughness: 0.3 })

/** How long after the attack starts its bolt appears: the leap, the throw and the breath come first. */
const RELEASE: Record<FamiliarId, number> = { wolf: 200, dragon: 170, golem: 190, fairy: 170, raven: 130 }

/** An attack of the Summoner's on its way. `obj` is at its head. */
export interface BoltFx {
  obj: THREE.Group
  light: { color: THREE.Color; i: number; d: number }
  /** from/to: the whole path. ms: since it was thrown. */
  update(from: THREE.Vector3, to: THREE.Vector3, ms: number, fly: number, now: number, dt: number): void
  /** It landed. */
  land(now: number): void
  dispose(): void
}

/** One familiar's attack. */
export class FamiliarBolt implements BoltFx {
  obj = new THREE.Group()
  light: { color: THREE.Color; i: number; d: number }
  private id: FamiliarId
  private swoop: boolean
  private big: number
  private parts: THREE.Object3D[] = []
  private fire: Spell | null = null
  private was: THREE.Vector3 | null = null

  /** strength (0..1): the Dragon's breath when it let go. */
  constructor(id: FamiliarId, power: number, strength: number, swoop: boolean) {
    this.id = id
    this.swoop = swoop
    this.big = id === 'dragon' ? (0.8 + 1.1 * strength) * (0.7 + 0.3 * power) : 0.75 + 0.35 * power
    this.light = { color: MAIN[id], i: id === 'dragon' ? 5 : id === 'golem' ? 0 : 2, d: id === 'dragon' ? 7 : 4 }
    const add = (o: THREE.Object3D) => {
      this.parts.push(o)
      this.obj.add(o)
    }
    if (id === 'wolf') {
      for (const flip of [1, -1]) {
        const jaw = new THREE.Group()
        for (const [mat, k] of [[WOLF_BONE_MAT, 1], [WOLF_HALO_MAT, 1.13]] as const) {
          const m = new THREE.Mesh(PIECE.fangs, mat)
          m.scale.setScalar(k)
          m.position.set(0, 0.3, 0.3)
          jaw.add(m)
        }
        const s = 1.15 * this.big
        jaw.scale.set(s, s * flip, s)
        add(jaw)
      }
    } else if (id === 'golem') {
      const rock = litRock()
      rock.scale.setScalar(1.1 * this.big)
      add(rock)
    } else if (id === 'raven' && !swoop) {
      for (let i = 0; i < 3; i++) {
        const q = new THREE.Mesh(PIECE.quill, RAVEN_QUILL_MAT)
        q.scale.x = 0.6
        add(q)
      }
    }
  }

  /** from/to: the whole path. ms: since it was thrown. */
  update(from: THREE.Vector3, to: THREE.Vector3, ms: number, fly: number, now: number, dt: number) {
    const id = this.id
    const wait = this.swoop ? 0 : Math.min(RELEASE[id], fly * 0.4)
    const k = Math.max(0, (ms - wait) / (fly - wait))
    const p = this.obj.position.lerpVectors(from, to, k)
    p.y += Math.sin(k * Math.PI) * (id === 'golem' ? 1.5 : id === 'fairy' ? 0.5 : 0.15)
    const out = (this.obj.visible = ms >= wait)
    const dir = DIR.copy(p).sub(this.was ?? from)
    if (dir.lengthSq() < 1e-6) dir.copy(to).sub(from)
    dir.normalize()
    this.was = (this.was ?? new THREE.Vector3()).copy(p)
    this.obj.lookAt(P.copy(p).add(dir))
    const t = now / 1000

    if (id === 'dragon' && ms > 120 && ms < 620) {
      // Its breath, for as long as it holds its jaws open: a stream that widens as it goes.
      const speed = Math.max(6, (from.distanceTo(to) / (fly - wait)) * 1000)
      SIDE.copy(to).sub(from).normalize()
      for (let i = trailRate(120, dt); i--; ) {
        const s = speed * (0.35 + Math.random() * 0.4)
        puff('glow', from, 0.08, M.set(SIDE.x * s + r(1.1), SIDE.y * s + r(0.9), SIDE.z * s + r(0.6)), Math.random() < 0.45 ? EMBER : FLAME, 0.38, 420, now, 1.6)
      }
    }
    if (!out) return
    switch (id) {
      case 'wolf': {
        // Opens wide on the way and shuts as it arrives.
        const gape = k < 0.82 ? 0.25 + 0.5 * Math.min(1, k * 3) : 0.75 * (1 - ((k - 0.82) / 0.18) ** 2) - 0.05
        this.parts[0].rotation.x = -gape
        this.parts[1].rotation.x = gape
        this.obj.scale.setScalar(Math.min(1, 0.4 + k * 3))
        for (let i = trailRate(110, dt); i--; ) puff('glow', SIDE.copy(p).addScaledVector(dir, -0.2 - Math.random() * 0.5), 0.35, M.set(dir.x * 2 + r(0.3), 0.3, dir.z * 2 + r(0.3)), Math.random() < 0.25 ? WHITE : ICE, 0.55 * this.big, 420, now, -0.6)
        break
      }
      case 'dragon':
        if (!this.fire) {
          setFrame(this.obj.parent!, false)
          this.fire = makeSpell('F', this.big * 1.15, true)
        }
        this.fire.obj.scale.setScalar(this.big * 1.15 * Math.min(1, 0.3 + k * 2.2)) // swells out of its jaws
        animate(this.fire, p, dir, STILL, now, dt)
        break
      case 'golem':
        this.parts[0].rotation.set(t * 9, t * 3, 0)
        for (let i = trailRate(26, dt); i--; ) puff('dust', p, 0.3, M.set(r(0.4), 0.2, r(0.4)), DIRT, 0.48, 650, now, 0.7)
        for (let i = trailRate(12, dt); i--; ) puff('glow', p, 0.3, M.set(r(0.5), 0.4, r(0.5)), AMBER, 0.16, 500, now)
        break
      case 'fairy': {
        // Two strands wound round each other.
        const w = 0.45 * Math.sin(Math.PI * Math.min(1, k * 1.1 + 0.08))
        SIDE.set(0, 1, 0).cross(dir).normalize()
        for (let s = 0; s < 2; s++)
          for (let i = trailRate(130, dt); i--; ) {
            const a = k * 22 + s * Math.PI + r(0.25)
            P.copy(p).addScaledVector(SIDE, Math.cos(a) * w)
            P.y += Math.sin(a) * w
            mote('glow', P, M.set(r(0.15), -0.25, r(0.15)), s ? MINT : Math.random() < 0.3 ? EMBER : PINK, 0.5 + Math.random() * 0.3, 700, now, -0.25)
          }
        break
      }
      case 'raven':
        if (this.swoop) {
          for (let i = trailRate(240, dt); i--; ) puff(i % 2 ? 'dust' : 'glow', p, 0.4, M.set(r(0.3), r(0.3), r(0.3)), i % 2 ? SHADE : VIOLET, 0.9, 500, now, -0.7)
          break
        }
        this.parts.forEach((q, i) => {
          const a = t * 7 + (i * Math.PI * 2) / 3
          const w = 0.28 * (1 - k * 0.8)
          q.position.set(Math.cos(a) * w, Math.sin(a) * w, -i * 0.22)
          q.rotation.z = t * 16 + i
        })
        for (let i = trailRate(42, dt); i--; ) puff('glow', p, 0.2, M.set(r(0.2), r(0.2), r(0.2)), VIOLET, 0.44, 420, now, -0.5)
    }
  }

  /** It landed. */
  land(now: number) {
    const p = this.obj.position
    const spray = (pool: 'glow' | 'dust', n: number, color: THREE.Color, speed: number, size: number, life: number, grow = 0, grav = 0) => {
      for (let i = n; i--; ) mote(pool, p, M.randomDirection().multiplyScalar(speed * (0.4 + Math.random() * 0.6)), color, size, life, now, grow, grav)
    }
    switch (this.id) {
      case 'wolf':
        // A row of streaks up and down where the jaws met.
        for (let i = -3; i <= 3; i++) for (let s = 8; s--; ) mote('glow', P.set(p.x + i * 0.16, p.y + r(0.05), p.z), M.set(r(0.4), (s % 2 ? 1 : -1) * (2 + s * 0.7), r(0.4)), s < 3 ? WHITE : ICE, 0.5, 260 + s * 15, now, -0.5)
        spray('glow', 60, ICE, 4, 0.55, 420, -0.5)
        break
      case 'dragon':
        setFrame(this.obj.parent!, false)
        burst({ el: 'F', scale: this.big * 1.6, full: true }, p, now)
        spray('dust', 14, SMOKE, 1.6, 0.6, 1100, 1.2)
        break
      case 'golem':
        setFrame(this.obj.parent!, false)
        burst({ el: 'E', scale: this.big * 1.3, full: true }, p, now)
        spray('glow', 34, AMBER, 4.5, 0.4, 600, 0, 4)
        break
      case 'fairy':
        spray('glow', 70, PINK, 1.9, 0.6, 950, -0.1, -0.3)
        spray('glow', 40, MINT, 2.4, 0.45, 1000, -0.1, -0.3)
        break
      case 'raven':
        if (!this.swoop) {
          spray('glow', 40, VIOLET, 3, 0.5, 380, -0.3)
          break
        }
        // Two crossed slashes and a burst of shadow.
        for (const d of [1, -1])
          for (let i = 34; i--; ) {
            const k = i / 33 - 0.5
            mote('glow', P.set(p.x + k * 1.9, p.y + k * d * 1.5, p.z), M.set(k * 3, k * d * 2.4, 0), Math.abs(k) < 0.3 ? WHITE : VIOLET, 0.9 * (1 - Math.abs(k)), 380, now, -1)
          }
        spray('dust', 40, SHADE, 2.8, 0.8, 650, 0.6)
    }
  }
  dispose() {
    this.obj.removeFromParent()
    if (this.fire) dropSpell(this.fire)
  }
}

/** A Rally's gem: it tips its point at the target, pulls back a touch, then darts in spinning and shatters. */
export class GemBolt implements BoltFx {
  obj = new THREE.Group()
  light = { color: PEARL, i: 1.5, d: 3.5 }
  private gem = new THREE.Mesh(GEM_GEO, GEM_MAT)
  private side: number
  /** side: -1 or 1, which way its path bows, so two gems close in from both sides. */
  constructor(side: number) {
    this.side = side
    this.gem.rotation.x = Math.PI / 2 // its long point leads
    this.obj.add(this.gem)
  }
  update(from: THREE.Vector3, to: THREE.Vector3, ms: number, fly: number, now: number, dt: number) {
    const k = Math.max(0, Math.min(1, ms / fly))
    const back = k < 0.22 ? Math.sin((k / 0.22) * Math.PI) * 0.04 : 0
    const go = k < 0.22 ? 0 : ((k - 0.22) / 0.78) ** 1.5
    DIR.copy(to).sub(from).normalize()
    SIDE.set(-DIR.z, 0, DIR.x)
    const p = this.obj.position.lerpVectors(from, to, go - back)
    const bow = Math.sin(go * Math.PI) * 0.9 * this.side
    p.addScaledVector(SIDE, bow)
    p.y += Math.sin(go * Math.PI) * 0.35
    this.obj.lookAt(P.copy(to).addScaledVector(SIDE, bow * 0.6))
    this.gem.rotation.y = k * k * 22
    this.gem.scale.setScalar(1 + 0.25 * Math.min(1, go * 3))
    if (go > 0) for (let i = trailRate(95, dt); i--; ) puff('glow', p, 0.1, M.set(r(0.25), r(0.25), r(0.25)), Math.random() < 0.4 ? WHITE : STEEL, 0.36, 360, now, -0.5)
  }
  land(now: number) {
    const p = this.obj.position
    for (let i = 26; i--; ) mote('glow', p, M.randomDirection().multiplyScalar(2 + Math.random() * 3.5), i % 3 ? PEARL : WHITE, 0.24, 520, now, 0, 7)
    for (let i = 10; i--; ) mote('glow', p, M.randomDirection().multiplyScalar(0.8), STEEL, 0.8, 260, now, -1)
  }
  dispose() {
    this.obj.removeFromParent()
  }
}
