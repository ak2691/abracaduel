// What the Summoner's side effects look like: the Golem's stone breaking, Fairy dust clinging and going off, the
// Raven's drain and its cut cast, and the Wand's two spells with what they do for the familiars.
// The fight reports each moment once as a Mark (combat.ts). Shapes and materials here are shared: never dispose them.
import * as THREE from 'three'
import { DUST_MAX, PECK_TICKS } from '../classes'
import type { Snapshot } from '../battle'
import type { Fid, Mark } from '../combat'
import { PIECE } from './familiarKit'
import type { BoltFx } from './familiarFx'
import type { PackView } from './familiars'
import { burst, litRock, mote, perFrame, setFrame, trailRate } from './spellFx'

const C = (h: number) => new THREE.Color(h)
const WHITE = C(0xffffff)
const TEAL = C(0x5ff0d4)
const HEAL = C(0x8dffb0)
const PINK = C(0xff7ac8)
const MINT = C(0xbfffe6)
const VIOLET = C(0x8a5cff)
const SHADE = C(0x1a1230)
const AMBER = C(0xffb545)
const DIRT = C(0x8a7a62)
const DUSTS = [PINK, MINT, C(0xffc04a)]

/** The Wand's shape: a faceted four-pointed star, flat side to z. */
export const WAND_GEO = (() => {
  const ring = Array.from({ length: 8 }, (_, i) => {
    const r = i % 2 ? 0.15 : 0.5
    return [Math.sin((i * Math.PI) / 4) * r, Math.cos((i * Math.PI) / 4) * r, 0]
  })
  const at: number[] = []
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 8]
    at.push(0, 0, 0.14, ...b, ...a, 0, 0, -0.14, ...a, ...b)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.computeVertexNormals()
  return g
})()
const STAR_MAT = new THREE.MeshStandardMaterial({ color: 0x7fe0cf, emissive: 0x1fae86, emissiveIntensity: 0.6, flatShading: true, roughness: 0.5 })
const light = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
const HALO_MAT = light(0x3fd8a8, 0.28)
/** Same, but keeps its colour on a bright background. */
const tint = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })
const HOOP_MAT = tint(0x58e0b8, 0.6)
const FLASH_MAT = tint(0x7dffd8, 0.8)
const HEAL_MAT = tint(0x6dff9a, 0.7)
const PINK_MAT = tint(0xff7ac8, 0.75)
const SLASH_MAT = light(0xc9b0ff, 0.95)
const GOLD = C(0xffd166)
const GUARD_MAT = tint(0xffd166, 0.85)
const PETAL_MAT = new THREE.MeshBasicMaterial({ color: 0xffa8dc })
/** A thin blade of light, 1 long each way. */
const SLASH_GEO = new THREE.OctahedronGeometry(1).scale(1, 0.07, 0.02)
const HOOP_GEO = new THREE.TorusGeometry(0.62, 0.025, 6, 32)
const TAIL_GEO = new THREE.ConeGeometry(0.2, 1.3, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.7)
const ORB_GEO = new THREE.IcosahedronGeometry(0.14, 1)
const ORB_MATS = [0xff9ad8, 0xc8ffe9, 0xffd98a].map((color) => new THREE.MeshBasicMaterial({ color }))
const QUILL_MAT = new THREE.MeshBasicMaterial({ color: 0x9a78ff, side: THREE.DoubleSide })
const SHARD_GEO = new THREE.TetrahedronGeometry(0.2).scale(1, 1.5, 0.35)
const SHARD_MAT = new THREE.MeshStandardMaterial({ color: 0xa98cff, emissive: 0x7a4dff, emissiveIntensity: 0.9, flatShading: true })

/** One of each, so they're ready on the graphics card before a fight needs them. */
export function warmMarks() {
  const g = new THREE.Group()
  g.add(
    new THREE.Mesh(WAND_GEO, STAR_MAT), new THREE.Mesh(TAIL_GEO, HALO_MAT), new THREE.Mesh(HOOP_GEO, HOOP_MAT), new THREE.Mesh(HOOP_GEO, GUARD_MAT), new THREE.Mesh(ORB_GEO, ORB_MATS[0]),
    new THREE.Mesh(PIECE.quill, QUILL_MAT), new THREE.Mesh(SHARD_GEO, SHARD_MAT),
    new THREE.Mesh(SLASH_GEO, SLASH_MAT), new THREE.Mesh(WAND_GEO, PETAL_MAT), // (the other glows share one program)
  )
  return g
}

const P = new THREE.Vector3() // scratch: a particle's place
const M = new THREE.Vector3() // scratch: its movement
const T = new THREE.Vector3() // scratch: extra vector (avoids per-particle clone)
const r = (s: number) => (Math.random() - 0.5) * 2 * s
const ease = (k: number) => k * k * (3 - 2 * k)
const spray = (pool: 'glow' | 'dust', at: THREE.Vector3, n: number, color: THREE.Color, speed: number, size: number, life: number, now: number, grow = 0, grav = 0) => {
  for (let i = n; i--; ) mote(pool, at, M.randomDirection().multiplyScalar(speed * (0.4 + Math.random() * 0.6)), color, size, life, now, grow, grav)
}

/** The Wand's bolts. Light: one spinning star. Heavy: a big one inside two turning hoops, with small stars around it. */
export class WandBolt implements BoltFx {
  obj = new THREE.Group()
  light: { color: THREE.Color; i: number; d: number }
  private star = new THREE.Mesh(WAND_GEO, STAR_MAT)
  private hoops: THREE.Mesh[] = []
  private moons: THREE.Mesh[] = []
  private heavy: boolean
  private size: number
  private dir = new THREE.Vector3()
  constructor(heavy: boolean, power: number) {
    this.heavy = heavy
    this.size = (heavy ? 1.35 : 0.8) * (0.75 + 0.25 * power)
    this.light = { color: TEAL, i: heavy ? 4 : 2, d: heavy ? 6 : 4 }
    const halo = new THREE.Mesh(WAND_GEO, HALO_MAT)
    halo.scale.setScalar(1.45)
    this.star.add(halo)
    this.obj.add(this.star, new THREE.Mesh(TAIL_GEO, HALO_MAT))
    if (heavy) {
      for (let i = 0; i < 2; i++) this.hoops.push(new THREE.Mesh(HOOP_GEO, HOOP_MAT))
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(WAND_GEO, STAR_MAT)
        m.scale.setScalar(0.3)
        this.moons.push(m)
      }
      this.obj.add(...this.hoops, ...this.moons)
    }
  }
  update(from: THREE.Vector3, to: THREE.Vector3, ms: number, fly: number, now: number, dt: number) {
    const k = Math.max(0, Math.min(1, ms / fly))
    const p = this.obj.position.lerpVectors(from, to, k)
    p.y += Math.sin(k * Math.PI) * 0.3
    this.dir.copy(to).sub(from).normalize()
    this.obj.lookAt(P.copy(p).add(this.dir))
    this.obj.scale.setScalar(this.size * Math.min(1, 0.4 + k * 5))
    const t = now / 1000
    this.star.rotation.z = t * (this.heavy ? 4 : 9)
    this.hoops.forEach((h, i) => h.rotation.set(Math.PI / 2 + t * 3 * (i ? -1 : 1), i ? 0.9 + t * 2 : t * 2, 0))
    this.moons.forEach((m, i) => {
      const a = t * 6 + (i * Math.PI * 2) / 3
      m.position.set(Math.cos(a) * 0.8, Math.sin(a) * 0.8, -0.25)
      m.rotation.z = -t * 8
    })
    for (let i = trailRate(this.heavy ? 80 : 45, dt); i--; )
      mote('glow', P.copy(p).addScaledVector(this.dir, -0.3 - Math.random() * 0.4).add(M.set(r(0.2), r(0.2), r(0.2))), M.set(r(0.3), r(0.3), r(0.3)), Math.random() < 0.3 ? WHITE : TEAL, this.heavy ? 0.44 : 0.33, 420, now, -0.4)
  }
  /** The star's four points flash out from where it hit. */
  land(now: number) {
    const p = this.obj.position
    const s = this.heavy ? 1.5 : 1
    for (let a = 0; a < 4; a++)
      for (let i = 0; i < 10; i++) {
        const v = (1 + i * 0.5) * s
        mote('glow', p, M.set(Math.sin((a * Math.PI) / 2) * v, Math.cos((a * Math.PI) / 2) * v, 0), i < 4 ? WHITE : TEAL, 0.5 * s, 320, now, -0.8)
      }
    spray('glow', p, this.heavy ? 50 : 22, TEAL, 3 * s, 0.4, 480, now, -0.4)
  }
  dispose() {
    this.obj.removeFromParent()
  }
}

/** Where things are this frame. */
export interface Places {
  feet: (f: Fid) => THREE.Vector3 | undefined
  drawing: (f: Fid) => THREE.Vector3 | undefined
  pack: (f: Fid) => PackView | undefined
}
interface Play {
  t: number
  ms: number
  /** k: 0..1 through it. */
  step: (k: number, now: number, dt: number) => void
  end?: () => void
}

export class MarkFx {
  private scene: THREE.Object3D
  private at: Places
  private seen = 0 // ids only go up
  private plays: Play[] = []
  private orbs = new Map<Fid, THREE.Mesh[]>()
  constructor(scene: THREE.Object3D, at: Places) {
    this.scene = scene
    this.at = at
  }

  update(snap: Snapshot, on: boolean, ids: readonly Fid[], now: number, dt: number) {
    if (on) {
      for (const m of snap.marks ?? []) {
        if (m.id <= this.seen) continue
        this.seen = m.id
        if (now - m.t < 400) this.start(m, now)
      }
    }
    for (const id of ids) this.dust(id, on ? (snap.dust[id] ?? 0) : 0, now, dt)
    if (this.plays.length) {
      this.plays = this.plays.filter((p) => {
        const k = (now - p.t) / p.ms
        if (on && k < 1) {
          p.step(Math.max(0, k), now, dt)
          return true
        }
        p.end?.()
        return false
      })
    }
  }

  private start(m: Mark, now: number) {
    const feet = this.at.feet(m.on)
    if (!feet) return
    const chest = new THREE.Vector3(feet.x, 1.8, feet.z)
    const from = this.at.feet(m.by) ?? feet
    switch (m.kind) {
      case 'stone': {
        // The stone the Golem was holding goes to pieces.
        const p = this.at.pack(m.on)?.stone(new THREE.Vector3()) ?? chest
        setFrame(this.scene, false)
        burst({ el: 'E', scale: 1, full: true }, p, now)
        spray('dust', p, 18, DIRT, 2, 0.55, 800, now, 0.8)
        spray('glow', p, 26, AMBER, 4, 0.3, 550, now, 0, 4)
        this.shatter(p, 5, now, 800, () => litRock(), 0.24, 3.2)
        break
      }
      case 'cancel': {
        // Their drawing is slashed through and breaks like glass.
        const p = (this.at.drawing(m.on) ?? chest).clone()
        for (const d of [1, -1])
          for (let i = 30; i--; ) {
            const k = i / 29 - 0.5
            mote('glow', P.set(p.x + k * 2.6, p.y + k * d * 1.9, p.z), M.set(k * 3, k * d * 2.4, 0), VIOLET, 1.1 * (1 - Math.abs(k)), 420, now, -1)
          }
        for (const d of [1, -1]) {
          const cut = new THREE.Mesh(SLASH_GEO, SLASH_MAT)
          cut.rotation.z = d * 0.63
          this.flash(cut, p, 1.7, d > 0 ? now : now + 70, 300)
        }
        spray('dust', p, 18, SHADE, 2, 0.5, 600, now, 0.6)
        this.shatter(p, 6, now, 650, () => new THREE.Mesh(SHARD_GEO, SHARD_MAT), 0.85, 3.4)
        break
      }
      case 'drain': {
        // Three quills stay in them; each second another pulse of their power bleeds out.
        const out = new THREE.Vector3().copy(from).sub(feet).setY(0).normalize()
        const side = new THREE.Vector3(out.z, 0, -out.x)
        const spots = [[-0.34, 1.95], [0.28, 1.6], [-0.04, 1.2]]
        const quills = spots.map(([x, y], i) => {
          const q = new THREE.Mesh(PIECE.quill, QUILL_MAT)
          q.userData.at = [x, y, 0.75 + i * 0.1]
          this.scene.add(q)
          return q
        })
        for (const p of this.plays) if (p.end && (p as { drain?: Fid }).drain === m.on) p.ms = 0 // a new peck restarts it
        const play: Play & { drain: Fid } = {
          drain: m.on, t: now, ms: PECK_TICKS * 1000 + 250,
          step: (k, at, dt) => {
            const s = k * play.ms
            const beat = s > 900 ? Math.exp(-(((s + 100) % 1000) / 220)) : 0 // just as each tick lands
            for (const q of quills) {
              const [x, y, z] = q.userData.at as number[]
              q.position.copy(feet).addScaledVector(side, x).addScaledVector(out, z).setY(y)
              q.lookAt(P.copy(q.position).addScaledVector(out, -1).setY(y - 0.35)) // tip in, tail out
              q.scale.setScalar(1.35 * Math.min(1, (1 - k) * 8))
              for (let i = perFrame(8 + 90 * beat, dt); i--; )
                mote('glow', P.copy(q.position).addScaledVector(out, 0.15), M.copy(out).multiplyScalar(0.7 + Math.random()).add(T.set(r(0.5), 0.5 - Math.random(), r(0.3))), Math.random() < 0.2 ? WHITE : VIOLET, 0.7, 680, at, -0.5, 2)
            }
          },
          end: () => quills.forEach((q) => q.removeFromParent()),
        }
        this.plays.push(play)
        break
      }
      case 'dust': {
        // The dust goes off, and what it heals runs back to the Summoner.
        const front = new THREE.Vector3().copy(from).sub(feet).setY(0).normalize().multiplyScalar(0.8).add(chest)
        for (const c of DUSTS) spray('glow', front, 26, c, 5, 0.95, 560, now, -0.8)
        this.flash(new THREE.Mesh(HOOP_GEO, PINK_MAT), front, 3, now, 420)
        this.shatter(front, 7, now, 750, () => new THREE.Mesh(WAND_GEO, PETAL_MAT), 0.45, 3.4)
        this.stream(chest, () => P.set(from.x, 1.6, from.z), 600, now, PINK, MINT, (at) => {
          for (let i = 26; i--; ) {
            const a = (i / 26) * Math.PI * 2
            mote('glow', P.set(from.x + Math.cos(a) * 0.8, 0.3 + Math.random() * 0.5, from.z + Math.sin(a) * 0.8), M.set(0, 1.6 + Math.random(), 0), i % 3 ? HEAL : PINK, 0.75, 800, at, -0.5)
          }
          this.rise(from, 1.9, HEAL_MAT, at, 600)
        })
        break
      }
      case 'guard': {
        // They take it for their wizard: shoved back, with a flash where it hit them.
        const pack = this.at.pack(m.on)
        pack?.shove(now)
        const out = from.z < feet.z ? -1 : 1
        for (const f of pack?.spots() ?? []) {
          const p = new THREE.Vector3(f.at.x, f.at.y + f.mid, f.at.z + out * 0.7)
          this.flash(new THREE.Mesh(HOOP_GEO, GUARD_MAT), p, 2, now, 320)
          spray('glow', p, 16, GOLD, 4, 0.4, 420, now, -0.4)
        }
        break
      }
      case 'haste':
      case 'mend': {
        // What the Wand hit for goes back to every familiar: quick streaks round it, or slow healing light.
        const mend = m.kind === 'mend'
        const src = new THREE.Vector3(from.x, 1.8, from.z) // whoever it hit
        for (const f of this.at.pack(m.on)?.spots() ?? []) {
          const mid = new THREE.Vector3(f.at.x, f.at.y + f.mid, f.at.z)
          this.stream(src, () => mid, mend ? 420 : 260, now, mend ? HEAL : TEAL, WHITE, (at) => {
            this.rise(f.at, f.mid * 2 + 0.2, mend ? HEAL_MAT : FLASH_MAT, at, mend ? 650 : 300)
            if (!mend) this.rise(f.at, f.mid * 2 + 0.2, FLASH_MAT, at + 130, 300)
            this.plays.push({
              t: at, ms: mend ? 650 : 420,
              step: (k, t, dt) => {
                for (let i = perFrame(mend ? 50 : 85, dt); i--; ) {
                  const a = mend ? Math.random() * Math.PI * 2 : k * 15 + (i % 2) * Math.PI + r(0.2)
                  const y = mend ? f.at.y + Math.random() * 0.6 : f.at.y + 0.2 + k * (f.mid + 0.6)
                  mote('glow', P.set(f.at.x + Math.cos(a) * 0.9, y, f.at.z + Math.sin(a) * 0.9), mend ? M.set(0, 1.3 + Math.random() * 0.6, 0) : M.set(-Math.sin(a) * 2, 0.3, Math.cos(a) * 2), Math.random() < 0.2 ? WHITE : mend ? HEAL : TEAL, mend ? 0.75 : 0.8, mend ? 750 : 300, t, -0.4)
                }
              },
            })
          })
        }
      }
    }
  }

  /** The Wand hit: its star flashes wide over them. */
  wandHit(at: THREE.Vector3, from: THREE.Vector3, heavy: boolean, now: number) {
    const p = new THREE.Vector3().copy(from).sub(at).setY(0).normalize().multiplyScalar(0.8).add(at)
    this.flash(new THREE.Mesh(WAND_GEO, FLASH_MAT), p, heavy ? 5 : 3, now, heavy ? 380 : 260)
    if (heavy) this.flash(new THREE.Mesh(HOOP_GEO, FLASH_MAT), p, 3, now, 420)
  }

  /** A shape that snaps open and thins away. */
  private flash(m: THREE.Mesh, at: THREE.Vector3, size: number, t: number, ms: number) {
    m.position.copy(at)
    m.visible = false
    this.scene.add(m)
    this.plays.push({
      t, ms,
      step: (k, now) => {
        m.visible = now >= t
        const open = size * (1 - (1 - k) ** 4)
        const thin = 1 - k ** 2
        m.scale.set(open, open * (m.geometry === HOOP_GEO ? 1 : thin), thin) // a hoop only grows
        if (m.geometry === WAND_GEO) m.scale.setScalar(size * Math.min(1, k * 6) * thin)
      },
      end: () => m.removeFromParent(),
    })
  }

  /** A hoop of light passing up over a body, from its feet to `high`. */
  private rise(feet: THREE.Vector3, high: number, mat: THREE.Material, t: number, ms: number) {
    const m = new THREE.Mesh(HOOP_GEO, mat)
    m.rotation.x = Math.PI / 2
    m.visible = false
    this.scene.add(m)
    this.plays.push({
      t, ms,
      step: (k, now) => {
        m.visible = now >= t
        m.position.set(feet.x, feet.y + 0.1 + ease(k) * high, feet.z)
        m.scale.setScalar(1.75 * Math.min(1, 0.5 + k * 4, (1 - k) * 5))
      },
      end: () => m.removeFromParent(),
    })
  }

  /** Solid pieces thrown out of `p`, tumbling and shrinking away. */
  private shatter(p: THREE.Vector3, n: number, now: number, ms: number, make: () => THREE.Mesh, size: number, speed: number) {
    const bits = Array.from({ length: n }, () => {
      const m = make()
      m.position.copy(p)
      this.scene.add(m)
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.6 + Math.random() * 0.6))
      v.y = Math.abs(v.y) + 1
      return { m, v, s: size * (0.7 + Math.random() * 0.8), spin: 5 + Math.random() * 8 }
    })
    this.plays.push({
      t: now, ms,
      step: (k, _now, dt) => {
        for (const b of bits) {
          b.v.y -= 9 * dt
          b.m.position.addScaledVector(b.v, dt)
          if (b.m.position.y < 0.1) {
            b.m.position.y = 0.1
            b.v.set(b.v.x * 0.5, Math.abs(b.v.y) * 0.35, b.v.z * 0.5)
          }
          b.m.rotation.x += b.spin * dt
          b.m.rotation.y += b.spin * 0.7 * dt
          b.m.scale.setScalar(b.s * Math.min(1, (1 - k) * 2.5))
        }
      },
      end: () => bits.forEach((b) => b.m.removeFromParent()),
    })
  }

  /** A ribbon of light from one spot to another, then `done`. */
  private stream(from: THREE.Vector3, to: () => THREE.Vector3, ms: number, now: number, a: THREE.Color, b: THREE.Color, done: (now: number) => void) {
    const src = from.clone()
    const dst = new THREE.Vector3()
    let over = false
    this.plays.push({
      t: now, ms: ms + 60,
      step: (k, at, dt) => {
        dst.copy(to())
        for (let i = perFrame(180, dt); i--; ) {
          const h = Math.max(0, Math.min(1, ease(Math.min(1, k)) - Math.random() * 0.08))
          P.lerpVectors(src, dst, h)
          P.y += Math.sin(h * Math.PI) * 0.9
          P.x += r(0.12)
          P.y += r(0.12)
          mote('glow', P, M.set(r(0.2), r(0.2), r(0.2)), i % 2 ? a : b, 1, 420, at, -1.2)
        }
        if (!over && k > 0.94) {
          over = true
          queueMicrotask(() => done(at))
        }
      },
    })
  }

  /** Fairy dust on someone: one bright speck circling them for each dust they carry. */
  private dust(id: Fid, n: number, now: number, dt: number) {
    let list = this.orbs.get(id)
    if (!n && !list) return
    const feet = this.at.feet(id)
    if (!list) this.orbs.set(id, (list = []))
    while (list.length < Math.min(n, DUST_MAX)) {
      const m = new THREE.Mesh(ORB_GEO, ORB_MATS[list.length % ORB_MATS.length])
      this.scene.add(m)
      list.push(m)
    }
    while (list.length > n) list.pop()!.removeFromParent()
    if (!list.length) this.orbs.delete(id)
    if (!feet) return
    const t = now / 1000
    list.forEach((m, i) => {
      const a = t * 2.4 + (i * Math.PI * 2) / list.length
      m.position.set(feet.x + Math.cos(a) * 1.2, 1.5 + Math.sin(t * 1.7 + i * 2) * 0.35, feet.z + Math.sin(a) * 1.2)
      m.scale.setScalar(1 + 0.15 * Math.sin(t * 9 + i))
      for (let j = perFrame(26, dt); j--; ) mote('glow', m.position, M.set(r(0.12), -0.15, r(0.12)), DUSTS[i % 3], 0.6, 560, now, -0.7)
    })
  }

  dispose() {
    for (const p of this.plays) p.end?.()
    this.plays = []
    for (const l of this.orbs.values()) for (const m of l) m.removeFromParent()
    this.orbs.clear()
  }
}
