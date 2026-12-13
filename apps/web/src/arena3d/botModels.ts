// Bot wizards in 3D (Dec 12): the shared wizard body plus each bot's own hair, beard, hat, body shape, prop and (on the
// top bots) aura, taken from its oil portrait. Storybook direction: each one's outline is its own, so it reads from
// across the arena. Faces stay shadowed with glowing eyes, like the players'.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { cloth, lathe, taperTube, WizardModel, ELEM_COLOR, ELEMS, type Elem, type Look } from './wizardModel'
import type { Difficulty } from '../battle'

/** `lift`: how far it floats off the floor. `top`: its highest point, so its drawing can sit above it. */
export type BotModel = { model: WizardModel; el: Elem; lift: number; top: number; update: (t: number, dt: number) => void; dispose: () => void }
/** A tower bot, or the training dummy (a second one stands beside it when you train against two). */
export type ModelId = Difficulty | 'dummy' | 'dummy2'
type P3 = [number, number, number]
type Place = { p?: P3; r?: P3; s?: P3 | number }

let puff: THREE.CanvasTexture | null = null
function puffTexture() {
  if (puff) return puff
  const c = (typeof document === 'undefined' ? new OffscreenCanvas(64, 64) : document.createElement('canvas')) as HTMLCanvasElement
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32)
  gr.addColorStop(0, 'rgba(255,255,255,.85)')
  gr.addColorStop(0.45, 'rgba(255,255,255,.35)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  puff = new THREE.CanvasTexture(c)
  puff.userData.cached = true
  return puff
}
const _m4 = new THREE.Matrix4()
const _v3p = new THREE.Vector3()
const _v3s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()

/** Builds one bot. Parts of one material on one parent are merged into a single mesh at the end, so a bot with 60
 *  small pieces still costs a fight only a handful of draws. */
class Kit {
  readonly m: WizardModel
  readonly head: THREE.Group
  readonly body: THREE.Group
  lift = 0
  private parts: { parent: THREE.Object3D; mat: THREE.Material; geo: THREE.BufferGeometry }[] = []
  private ups: ((t: number) => void)[] = []
  private ends: (() => void)[] = []
  constructor(look: Look, seed: number) {
    this.m = new WizardModel(look, seed)
    this.head = this.m.head
    this.body = this.m.body
  }
  /** A solid toon colour. */
  flat(color: string, double = false) {
    return this.m.mat({ color, side: double ? THREE.DoubleSide : THREE.FrontSide })
  }
  /** A colour that shines by itself. */
  glow(color: string, opacity = 1) {
    const mat = this.m.mat({ color, emissive: true })
    if (opacity < 1) {
      mat.transparent = true
      mat.opacity = opacity
      mat.depthWrite = false
    }
    return mat
  }
  cloth(main: string, trim: string) {
    return this.m.cloth(cloth(main, trim, 'plain', 0, 4), true)
  }
  add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Place = {}) {
    const sc = typeof s === 'number' ? [s, s, s] : s
    const g = geo.index ? geo.toNonIndexed() : geo
    if (g !== geo) geo.dispose()
    _m4.compose(_v3p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _v3s.set(sc[0], sc[1], sc[2]))
    g.applyMatrix4(_m4)
    this.parts.push({ parent, mat, geo: g })
  }
  /** A group that moves on its own (props that float or circle). */
  group(parent: THREE.Object3D = this.m.root) {
    const g = new THREE.Group()
    parent.add(g)
    return g
  }
  each(f: (t: number) => void) {
    this.ups.push(f)
  }
  shape(x: number, y: number, z = x) {
    this.m.root.scale.set(x, y, z)
  }
  eyes(k: number) {
    this.m.eyes.children.forEach((e) => e.scale.setScalar(k))
  }

  // ----- hair and faces -----
  /** Locks of beard fanning from the jaw and falling over the chest. */
  beard(color: string, len: number, width: number, locks = 9) {
    const mat = this.flat(color)
    for (let i = 0; i < locks; i++) {
      const k = (i / (locks - 1)) * 2 - 1
      const a = k * 1.15
      const l = len * (1 - 0.42 * k * k)
      const pts: P3[] = [
        [Math.sin(a) * 0.4, -0.27 + 0.2 * k * k, Math.cos(a) * 0.36],
        [Math.sin(a) * 0.46 * width, -0.1 - l * 0.45, Math.cos(a) * 0.36 + 0.2],
        [Math.sin(a) * 0.22 * width, -0.1 - l, Math.cos(a) * 0.14 + 0.42],
      ]
      this.add(this.head, taperTube(pts, 0.145 * width, 0.62, 12, 8), mat)
    }
    this.mustache(color, 0.37, 0.13, 0.075)
  }
  mustache(color: string, wide: number, drop: number, thick: number) {
    const mat = this.flat(color)
    for (const s of [-1, 1]) this.add(this.head, taperTube([[0, -0.2, 0.45], [s * wide * 0.46, -0.19, 0.5], [s * wide, -0.2 - drop, 0.43]], thick, 0.7, 12, 8), mat)
  }
  /** `tilt` above 0 droops them kindly, below 0 is a scowl; `cock` lifts one. */
  brows(color: string, thick: number, tilt: number, cock = 0) {
    const mat = this.flat(color)
    for (const s of [-1, 1]) {
      const up = s === 1 ? cock : 0
      this.add(this.head, taperTube([[s * 0.07, 0.1 + tilt + up, 0.44], [s * 0.17, 0.15 + up, 0.43], [s * 0.3, 0.1 - tilt * 0.6 + up, 0.34]], thick, 0.5, 8, 6), mat)
    }
  }
  /** A glowing mouth line: `arc` how much of a smile, `tilt` one-sided. */
  grin(color: string, r: number, arc: number, tilt = 0, thick = 0.016) {
    this.add(this.head, new THREE.TorusGeometry(r, thick, 6, 18, arc), this.glow(color), { p: [0, -0.2 + r * 0.8, 0.415], r: [0.2, 0, Math.PI + (Math.PI - arc) / 2 + tilt] })
  }
  /** Hair combed back: locks swept from a parting over the brow, round the temples, up to the crown. */
  sweptHair(color: string, dark: string) {
    const mat = this.flat(color)
    const mat2 = this.flat(dark)
    this.add(this.head, new THREE.SphereGeometry(0.475, 24, 16), mat2, { p: [0, 0.06, -0.09] }) // the hair underneath
    const n = 8
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1) // 0 at the parting, 1 behind the ear
        const az = 0.12 + k * 1.75
        const low = 0.33 - 0.36 * Math.pow(k, 1.3)
        const pts: P3[] = [
          [s * Math.sin(az) * 0.45, low, Math.cos(az) * 0.43 - 0.02],
          [s * Math.sin(az) * 0.47, low + (0.46 - low) * 0.55, Math.cos(az) * 0.4 - 0.06],
          [s * Math.sin(az) * 0.16, 0.52, Math.cos(az) * 0.14 - 0.09],
        ]
        this.add(this.head, taperTube(pts, 0.1, 0.35, 10, 7), i % 2 ? mat2 : mat)
      }
  }
  /** Hair hanging from a centre parting, each side its own colours [light, dark], to `len` below the head's middle. */
  longHair(left: [string, string], right: [string, string], len: number, flare = 0.56) {
    for (const s of [-1, 1]) {
      const c = s < 0 ? right : left // seen from the front, its left is on our right
      const mats = [this.flat(c[0]), this.flat(c[1])]
      this.add(this.head, new THREE.SphereGeometry(0.478, 14, 16, s < 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), mats[1], { p: [0, 0.07, -0.1] })
      const n = 9
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1) // 0 beside the face, 1 down the back
        const az = 0.72 + k * 2.3
        const end = len * (0.82 + 0.18 * Math.sin(i * 2.1))
        const pts: P3[] = [
          [s * Math.sin(az) * 0.06, 0.53, 0.1 - k * 0.16],
          [s * Math.sin(az) * 0.46, 0.3, Math.cos(az) * 0.42],
          [s * Math.sin(az) * 0.53, -0.12, Math.cos(az) * 0.48],
          [s * Math.sin(az) * flare, -end, Math.cos(az) * (flare - 0.04)],
        ]
        this.add(this.head, taperTube(pts, 0.125, 0.32, 14, 7), mats[i % 2])
      }
      // The fringe, swept off the parting.
      for (const [az, y] of [[0.3, 0.3], [0.58, 0.2]]) this.add(this.head, taperTube([[0, 0.53, 0.12], [s * Math.sin(az) * 0.34, 0.44, Math.cos(az) * 0.36], [s * Math.sin(az) * 0.47, y, Math.cos(az) * 0.44]], 0.1, 0.4, 10, 7), mats[0])
    }
  }

  // ----- air around them (steady, never flashing) -----
  private puffs(n: number, color: (i: number) => string, opacity: number) {
    const out = Array.from({ length: n }, (_, i) => {
      const mat = new THREE.SpriteMaterial({ map: puffTexture(), color: color(i), transparent: true, opacity, depthWrite: false })
      const o = new THREE.Sprite(mat)
      this.m.root.add(o)
      return { o, mat }
    })
    this.ends.push(() => out.forEach((p) => p.mat.dispose()))
    return out
  }
  /** Slow smoke curling up behind the robe. */
  aura(colors: string[], n: number, spread: number) {
    const ps = this.puffs(n, (i) => colors[i % colors.length], 0)
    this.each((t) =>
      ps.forEach(({ o, mat }, i) => {
        const k = (t * 0.16 + i / n) % 1
        const a = i * 2.4
        o.position.set(Math.sin(a + t * 0.25) * spread * (1 - 0.45 * k), 0.15 + k * 3.1, 0.3 + Math.abs(Math.cos(a)) * 0.4) // its front is -z
        o.scale.setScalar(0.75 + k * 0.75)
        mat.opacity = 0.5 * Math.sin(k * Math.PI)
      }),
    )
  }
  /** Smoke rolling round the hem. */
  smokeHem(color: string) {
    const mat = new THREE.SpriteMaterial({ map: puffTexture(), color, transparent: true, opacity: 0.55, depthWrite: false })
    this.ends.push(() => mat.dispose())
    const ps = Array.from({ length: 12 }, () => {
      const o = new THREE.Sprite(mat)
      o.scale.set(1.05, 0.7, 1)
      this.m.root.add(o)
      return o
    })
    this.each((t) => {
      for (let i = 0; i < ps.length; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.3
        ps[i].position.set(Math.sin(a) * 0.85, 0.02 + Math.sin(t * 0.9 + i) * 0.06, Math.cos(a) * 0.85)
      }
    })
  }
  /** Small things circling, each in its own group; `face` turns them outward. */
  orbit(n: number, r: number, y: number, speed: number, make: (g: THREE.Group, i: number) => void) {
    const gs = Array.from({ length: n }, (_, i) => {
      const g = this.group()
      make(g, i)
      return g
    })
    this.each((t) =>
      gs.forEach((g, i) => {
        const a = t * speed + (i / n) * Math.PI * 2
        g.position.set(Math.sin(a) * r, y + Math.sin(t * 1.3 + i * 1.7) * 0.1, Math.cos(a) * r)
        g.rotation.y = a
      }),
    )
  }

  done(el: Elem): BotModel {
    const by = new Map<string, typeof this.parts>()
    for (const p of this.parts) {
      const key = p.parent.uuid + p.mat.uuid
      let list = by.get(key)
      if (!list) by.set(key, (list = []))
      list.push(p)
    }
    const geos: THREE.BufferGeometry[] = []
    for (const list of by.values()) {
      const g = mergeGeometries(list.map((p) => p.geo))
      list.forEach((p) => p.geo.dispose())
      geos.push(g)
      list[0].parent.add(new THREE.Mesh(g, list[0].mat))
    }
    this.parts = []
    this.ups.forEach((u) => u(0))
    const { m, ups, ends, lift } = this
    m.root.updateMatrixWorld(true)
    const top = new THREE.Box3().setFromObject(m.head).max.y + lift
    return {
      model: m,
      el,
      lift,
      top,
      update(t, dt) {
        m.update(t, dt)
        for (const u of ups) u(t)
      },
      dispose() {
        ends.forEach((e) => e())
        geos.forEach((g) => g.dispose())
        m.dispose()
      },
    }
  }
}

const disc = (pts: [number, number][], seg = 36) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg)
/** Training dummy (Dec 12): a stuffed sack on a post, a bucket for a hat, stitched eyes, a target on its chest. */
const dummyOf = (band: string): { el: Elem; look: Look; build: (k: Kit) => void } => ({
  el: 'E',
  look: { robe: 'F', hat: 'none', pattern: 'plain', eyes: 'round', gloveStyle: 'wrapped', main: '#b8935a', trim: '#7a5a34', second: '#a37f4b', eyeColor: '#2c1c10', gloveColor: '#d8bd82' },
  build(k) {
    k.m.eyes.visible = false
    const sack = k.flat('#cfae74')
    const thread = k.flat('#3a2616')
    const straw = k.flat('#e8c95e')
    const wood = k.flat('#7d5630')
    const tin = k.flat('#98a2ad', true)
    k.add(k.head, new THREE.SphereGeometry(0.5, 24, 18), sack, { p: [0, 0.02, 0], s: [1, 1.04, 1] })
    k.add(k.head, new THREE.TorusGeometry(0.3, 0.05, 8, 24), thread, { p: [0, -0.42, 0], r: [Math.PI / 2, 0, 0] })
    // Stitched X eyes and a crooked seam of a mouth.
    for (const s of [-1, 1])
      for (const d of [-1, 1]) k.add(k.head, taperTube([[s * 0.18 - 0.085, 0.08 - d * 0.085, 0.47], [s * 0.18, 0.08, 0.5], [s * 0.18 + 0.085, 0.08 + d * 0.085, 0.47]], 0.03, 1, 6, 6), thread)
    k.add(k.head, taperTube([[-0.2, -0.16, 0.46], [0, -0.21, 0.485], [0.2, -0.14, 0.465]], 0.022, 1, 10, 6), thread)
    for (const x of [-0.12, 0, 0.12]) k.add(k.head, taperTube([[x, -0.13, 0.48], [x, -0.19, 0.495], [x, -0.25, 0.465]], 0.018, 1, 6, 6), thread)
    // Straw at the neck and from under the bucket.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      k.add(k.head, new THREE.ConeGeometry(0.045, 0.34 + (i % 3) * 0.06, 5), straw, { p: [Math.sin(a) * 0.4, -0.52, Math.cos(a) * 0.4], r: [Math.cos(a) * -0.9 + Math.PI, 0, Math.sin(a) * 0.9] })
      if (i % 2) k.add(k.head, new THREE.ConeGeometry(0.035, 0.26, 5), straw, { p: [Math.sin(a) * 0.5, 0.2, Math.cos(a) * 0.5 - 0.03], r: [Math.cos(a) * -0.5 + Math.PI, 0, Math.sin(a) * 0.5] })
    }
    // The bucket, tipped a little, with its handle hanging back.
    k.add(k.head, disc([[0.56, 0], [0.6, 0.02], [0.57, 0.05], [0.42, 0.55], [0.44, 0.58], [0.4, 0.6], [0.001, 0.6]], 24), tin, { p: [0, 0.24, 0], r: [-0.08, 0, 0.13] })
    k.add(k.head, new THREE.CylinderGeometry(0.545, 0.575, 0.09, 24, 1, true), k.flat(band, true), { p: [-0.02, 0.36, 0], r: [-0.08, 0, 0.13] })
    k.add(k.head, new THREE.TorusGeometry(0.57, 0.02, 6, 22, Math.PI), thread, { p: [0, 0.28, -0.02], r: [-2.2, 0, 0.13] })
    // The target on its chest.
    const rings: [number, string][] = [[0.36, band], [0.26, '#f3ead4'], [0.16, band], [0.07, '#f3ead4']]
    rings.forEach(([r, c], i) => k.add(k.body, new THREE.CylinderGeometry(r, r, 0.03, 26), k.flat(c), { p: [0, 1.36 + i * 0.004, 0.66 + i * 0.018], r: [Math.PI / 2 - 0.2, 0, 0] }))
    // The post it's tied to, and its crossbar.
    k.add(k.body, new THREE.CylinderGeometry(0.09, 0.11, 2.7, 10), wood, { p: [0, 1.35, -0.72] })
    k.add(k.body, new THREE.CylinderGeometry(0.075, 0.075, 2.5, 10), wood, { p: [0, 2.02, -0.62], r: [0, 0, Math.PI / 2] })
    k.add(k.body, new THREE.TorusGeometry(0.15, 0.045, 6, 14), k.flat('#e3d2a4'), { p: [0, 2.02, -0.68], r: [0, 0, 0.6] })
  },
})
const BOTS: Record<ModelId, { el: Elem; look: Look; build: (k: Kit) => void }> = {
  // Old groundskeeper, half asleep: short and round, soft cap, white tufts, a great white beard, his shovel on his back.
  pebble: {
    el: 'E',
    look: { robe: 'E', hat: 'none', pattern: 'E', eyes: 'narrow', gloveStyle: 'gauntlet', main: '#7a5433', trim: '#c9a860', second: '#5a6b34', eyeColor: '#ffd48a', gloveColor: '#8c5a38' },
    build(k) {
      k.shape(1.3, 0.9)
      k.head.scale.set(0.88, 1.2, 0.88)
      k.eyes(1.15)
      k.beard('#ece8dd', 1, 1.15)
      k.brows('#ece8dd', 0.07, 0.07)
      const tuft = k.flat('#dedacf')
      for (const s of [-1, 1]) for (const [y, z, r] of [[0.1, 0.02, 0.17], [0, -0.14, 0.18], [0.16, -0.12, 0.14]]) k.add(k.head, new THREE.IcosahedronGeometry(r, 1), tuft, { p: [s * 0.44, y, z] })
      const cap = k.cloth('#5a6b34', '#c9a860') // bald in his portrait, but a bare shadow head reads as a black ball
      k.add(k.head, lathe([[0.42, 0.25], [0.5, 0.33], [0.42, 0.48], [0.2, 0.57], [0.001, 0.59]], 12, 22), cap)
      k.add(k.head, new THREE.CylinderGeometry(0.34, 0.36, 0.03, 20, 1, false, -1.1, 2.2), cap, { p: [0, 0.27, 0.27], r: [0.1, 0, 0] })
      const g = k.group(k.body)
      g.position.set(0.15, 1.75, -0.62)
      g.rotation.z = -0.62
      const wood = k.flat('#8a6238')
      k.add(g, new THREE.CylinderGeometry(0.04, 0.04, 2.3, 10), wood)
      k.add(g, new THREE.TorusGeometry(0.12, 0.035, 8, 16), wood, { p: [0, -1.24, 0] })
      k.add(g, new THREE.SphereGeometry(0.3, 16, 12), k.flat('#8d949c'), { p: [0, 1.4, 0], s: [0.85, 1.25, 0.16] })
    },
  },
  // First-year who can't stop zapping: child-sized, big head, hair standing on end, wide eyes, sparks round his hair.
  ember: {
    el: 'L',
    look: { robe: 'L', hat: 'none', pattern: 'L', eyes: 'round', gloveStyle: 'banded', main: '#b8892a', trim: '#ffe98a', second: '#6a4a1c', eyeColor: '#bfe6ff', gloveColor: '#5a3d1a' },
    build(k) {
      k.shape(0.86, 0.76)
      k.head.scale.setScalar(1.28)
      k.eyes(1.2)
      k.brows('#f2c335', 0.035, 0.05, 0.03)
      k.grin('#fff6d8', 0.15, 2.3, 0, 0.026)
      const hair = k.flat('#f6c52e')
      const hair2 = k.flat('#d99f1c')
      k.add(k.head, new THREE.SphereGeometry(0.47, 22, 14), hair2, { p: [0, 0.1, -0.09] })
      // Spikes fanning from the skull, tallest on top; a short ragged fringe.
      for (let ring = 0; ring < 3; ring++) {
        const n = [5, 9, 11][ring]
        for (let i = 0; i < n; i++) {
          const az = (i / n) * Math.PI * 2 + ring * 0.4
          const out = [0.32, 0.8, 1.25][ring]
          const front = ring === 2 && Math.cos(az) > 0.35
          const l = front ? 0.2 : [0.62, 0.5, 0.36][ring] * (0.85 + 0.3 * ((i * 7) % 5) * 0.25)
          const d = new THREE.Vector3(Math.sin(az) * Math.sin(out), Math.cos(out), Math.cos(az) * Math.sin(out))
          const b = d.clone().multiplyScalar(0.36).add(new THREE.Vector3(0, 0.12, -0.05))
          const e = d.clone().multiplyScalar(0.42 + l).add(new THREE.Vector3(0, 0.16 + (front ? -0.06 : l * 0.25), -0.05))
          k.add(k.head, taperTube([b.toArray(), b.clone().lerp(e, 0.5).toArray(), e.toArray()] as P3[], 0.15, 0.75, 6, 6), (i + ring) % 2 ? hair : hair2)
        }
      }
      const spark = k.glow('#fff3a0')
      k.orbit(5, 0.95, 2.75, 1.3, (g) => {
        k.add(g, new THREE.OctahedronGeometry(0.075, 0), spark, { s: [0.6, 1.6, 0.4] })
        k.add(g, new THREE.OctahedronGeometry(0.075, 0), spark, { s: [1.6, 0.6, 0.4] })
      })
    },
  },
  // Prim frost teacher: tall and narrow, silver hair in a tall bun with icicle pins, a high white scarf, one brow up.
  frost: {
    el: 'I',
    look: { robe: 'I', hat: 'none', pattern: 'I', eyes: 'oval', gloveStyle: 'banded', main: '#2f5f8f', trim: '#e6f2fa', second: '#dbe8f2', eyeColor: '#a8ecff', gloveColor: '#e8eef5' },
    build(k) {
      k.shape(0.86, 1.12)
      k.sweptHair('#e9ecf2', '#b4bccb')
      const hair = k.flat('#e9ecf2')
      for (const s of [-1, 1]) k.add(k.head, taperTube([[s * 0.4, 0.16, 0.24], [s * 0.48, -0.06, 0.25], [s * 0.42, -0.26, 0.28], [s * 0.46, -0.4, 0.26]], 0.055, 0.6, 12, 7), hair)
      k.add(k.head, new THREE.SphereGeometry(0.25, 20, 14), hair, { p: [0, 0.72, -0.08], s: [1, 1.55, 1] })
      k.add(k.head, new THREE.TorusGeometry(0.21, 0.035, 8, 24), k.flat('#5aa9d6'), { p: [0, 0.56, -0.08], r: [Math.PI / 2, 0, 0] })
      k.brows('#e9ecf2', 0.03, -0.02, 0.06)
      k.add(k.body, new THREE.TorusGeometry(0.29, 0.11, 10, 24), k.flat('#f0f5fa'), { p: [0, 2.06, 0.02], r: [Math.PI / 2 + 0.1, 0, 0] })
      k.m.eyes.rotation.y = 0.12 // glancing aside
      const ice = k.glow('#a8ecff')
      for (const s of [-1, 1]) k.add(k.head, new THREE.OctahedronGeometry(0.1, 0), ice, { p: [s * 0.34, 0.95, -0.08], r: [0, 0, s * -0.85], s: [0.45, 3.4, 0.45] })
    },
  },
  // Healer, creepily nice: soft and wide, a ring of hair, a halo, a fixed glowing smile that doesn't reach the eyes.
  cleric: {
    el: 'A',
    look: { robe: 'A', hat: 'none', pattern: 'plain', eyes: 'round', gloveStyle: 'wrapped', main: '#8a6544', trim: '#e7d9b0', second: '#3f9a68', eyeColor: '#b8ffd2', gloveColor: '#e8e3d5' },
    build(k) {
      k.shape(1.16, 0.98)
      k.eyes(0.8)
      k.brows('#6b4a30', 0.035, 0.03)
      k.grin('#f4ffe9', 0.21, 2.2, 0, 0.032)
      const hair = k.flat('#6b4a30')
      for (let i = 0; i < 21; i++) {
        const az = 1.2 + (i / 20) * (Math.PI * 2 - 2.4)
        const x = Math.sin(az)
        const z = Math.cos(az)
        k.add(k.head, taperTube([[x * 0.39, 0.24, z * 0.39], [x * 0.445, 0.1, z * 0.445], [x * 0.44, -0.16 - (i % 2) * 0.06, z * 0.44]], 0.065, 0.3, 8, 6), hair)
      }
      const cap = k.cloth('#3f9a68', '#e7d9b0')
      k.add(k.head, lathe([[0.4, 0.21], [0.35, 0.32], [0.2, 0.42], [0.001, 0.46]], 10, 22), cap)
      const halo = k.group(k.head)
      k.add(halo, new THREE.TorusGeometry(0.42, 0.038, 10, 32), k.glow('#ffe478'))
      halo.rotation.x = Math.PI / 2 - 0.12
      k.each((t) => halo.position.set(0, 0.78 + Math.sin(t * 2) * 0.03, -0.03))
      // Heavy wooden beads, and a satchel of rolled bandages at the hip.
      const bead = k.flat('#c99a4a')
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * Math.PI * 2
        k.add(k.body, new THREE.SphereGeometry(0.06, 10, 8), bead, { p: [Math.sin(a) * 0.36, 1.83 - Math.cos(a) * 0.2, 0.3 + Math.cos(a) * 0.2] })
      }
      k.add(k.body, new THREE.BoxGeometry(0.42, 0.34, 0.2), k.flat('#5c3d24'), { p: [-0.52, 0.98, 0.34], r: [0, -0.75, 0] })
      const roll = k.flat('#f2ede0')
      for (const x of [-0.12, 0.02, 0.14]) k.add(k.body, new THREE.CylinderGeometry(0.065, 0.065, 0.2, 12), roll, { p: [-0.52 + x, 1.2, 0.34 + x * 0.9] })
    },
  },
  // Curse witch, sly: slim, a wide crooked hat, long straight black hair, a one-sided smirk, a raven on her shoulder.
  hexer: {
    el: 'U',
    look: { robe: 'U', hat: 'none', pattern: 'U', eyes: 'keen', gloveStyle: 'wrapped', main: '#4b2a6e', trim: '#b06be0', second: '#2c1a42', eyeColor: '#d78bff', gloveColor: '#2a2238' },
    build(k) {
      k.shape(0.92, 1.05)
      k.eyes(1.15)
      k.longHair(['#3d3350', '#2a2238'], ['#3d3350', '#2a2238'], 1.35, 0.6)
      k.grin('#d78bff', 0.13, 1.5, 0.38, 0.018)
      const hat = k.cloth('#4b2a6e', '#b06be0')
      k.add(k.head, disc([[0.36, 0.34], [0.75, 0.3], [1.16, 0.36], [1.18, 0.32], [0.75, 0.25], [0.36, 0.28]]), hat, { r: [0.02, 0, 0.1] })
      k.add(k.head, taperTube([[0, 0.28, 0], [-0.02, 0.72, -0.02], [-0.16, 1.06, -0.06], [0.04, 1.36, -0.1], [-0.2, 1.6, -0.12]], 0.48, 0.8, 26, 16), hat)
      k.add(k.head, new THREE.CylinderGeometry(0.44, 0.475, 0.12, 28, 1, true), k.flat('#b06be0', true), { p: [0, 0.39, 0] })
      // The raven.
      const r = k.group(k.body)
      r.position.set(-0.78, 1.94, 0.2)
      r.scale.setScalar(1.15)
      const black = k.flat('#55507a')
      k.add(r, new THREE.SphereGeometry(0.17, 14, 10), black, { p: [0, 0.14, 0], r: [0.5, 0, 0], s: [0.85, 1.35, 0.95] })
      k.add(r, new THREE.SphereGeometry(0.12, 12, 10), black, { p: [0, 0.38, 0.1] })
      k.add(r, new THREE.ConeGeometry(0.05, 0.2, 6), k.flat('#8a8398'), { p: [0, 0.36, 0.28], r: [Math.PI / 2, 0, 0] })
      k.add(r, new THREE.ConeGeometry(0.12, 0.4, 4), black, { p: [0, -0.04, -0.24], r: [-2.2, 0, 0], s: [1, 1, 0.4] })
      for (const s of [-1, 1]) k.add(r, new THREE.SphereGeometry(0.026, 8, 6), k.glow('#e9b5ff'), { p: [s * 0.075, 0.41, 0.18] })
      k.each((t) => (r.rotation.y = 0.35 * Math.sin(t * 0.6)))
    },
  },
  // Patient water master, serene: tall head, eyes shut, long white brows and mustache, a ribbon of water circling him.
  tide: {
    el: 'W',
    look: { robe: 'W', hat: 'none', pattern: 'W', eyes: 'happy', gloveStyle: 'wrapped', main: '#2f6fae', trim: '#f1f4f2', second: '#1c4474', eyeColor: '#a9ecff', gloveColor: '#366494' },
    build(k) {
      k.shape(0.94, 1.02)
      k.head.scale.set(0.95, 1.14, 0.95)
      k.m.eyes.children.forEach((e) => (e.rotation.z += Math.PI)) // shut, at peace
      const white = k.flat('#f1f1ea')
      for (const s of [-1, 1]) {
        k.add(k.head, taperTube([[s * 0.07, 0.17, 0.43], [s * 0.25, 0.21, 0.41], [s * 0.45, 0.02, 0.32], [s * 0.5, -0.38, 0.34]], 0.05, 0.45, 18, 7), white)
        k.add(k.head, taperTube([[0, -0.19, 0.45], [s * 0.22, -0.2, 0.5], [s * 0.33, -0.5, 0.52], [s * 0.36, -1.05, 0.6]], 0.075, 0.55, 20, 8), white)
      }
      // A wrapped head cloth, knotted behind.
      const wrap = k.cloth('#f1f4f2', '#7cc4ea')
      k.add(k.head, lathe([[0.45, 0.2], [0.49, 0.3], [0.42, 0.45], [0.22, 0.54], [0.001, 0.56]], 12, 24), wrap)
      k.add(k.head, new THREE.TorusGeometry(0.455, 0.05, 8, 28), k.flat('#4a94cc'), { p: [0, 0.24, 0], r: [Math.PI / 2, 0, 0] })
      for (const s of [-1, 1]) k.add(k.head, taperTube([[0, 0.24, -0.46], [s * 0.12, 0.05, -0.6], [s * 0.2, -0.35, -0.62]], 0.07, 0.35, 10, 6), k.flat('#4a94cc'))
      const water = k.glow('#6cc7ff', 0.6)
      const foam = k.glow('#e2f7ff')
      const ring = k.group()
      const path = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return new THREE.Vector3(Math.sin(a) * 1.18, Math.sin(a * 3) * 0.16, Math.cos(a) * 1.18) }), true)
      k.add(ring, new THREE.TubeGeometry(path, 90, 0.085, 8, true), water)
      for (let i = 0; i < 12; i++) k.add(ring, new THREE.SphereGeometry(0.05 + (i % 3) * 0.018, 8, 6), foam, { p: path.getPointAt(i / 12).add(new THREE.Vector3(0, 0.1 + (i % 2) * 0.07, 0)).toArray() as P3 })
      k.each((t) => {
        ring.position.y = 1.02 + Math.sin(t * 0.8) * 0.06
        ring.rotation.set(0.14, t * 0.55, 0, 'XYZ')
      })
    },
  },
  // Shadow caster: a deep hood, the face lost, two big slanted eyes; floats on violet smoke.
  zealot: {
    el: 'U',
    look: { robe: 'U', hat: 'none', pattern: 'plain', eyes: 'keen', gloveStyle: 'wrapped', main: '#382b52', trim: '#7a4fb8', second: '#241b38', eyeColor: '#e0c0ff', gloveColor: '#2a2238' },
    build(k) {
      k.shape(0.95, 1.12)
      k.lift = 0.3
      k.eyes(1.35)
      const hood = k.cloth('#382b52', '#5b3a86')
      const open = 1.35
      k.add(k.head, new THREE.SphereGeometry(0.57, 28, 18, Math.PI / 2 + open / 2, Math.PI * 2 - open, 0, Math.PI * 0.78), hood, { p: [0, 0.02, 0.02], s: [0.98, 1.16, 1.12] })
      k.add(k.head, taperTube([[0, 0.42, 0.02], [0, 0.72, -0.14], [0, 0.86, -0.46]], 0.36, 0.8, 14, 14), hood)
      k.add(k.body, lathe([[0.72, 1.42], [0.62, 1.75], [0.48, 2.02], [0.36, 2.22]], 14, 26), hood)
      k.aura(['#9a5cf0'], 14, 0.95)
      k.smokeHem('#6a3fb0')
    },
  },
  // Strict proctor, cross: square-shouldered, mortarboard, square glasses, a scowl, a giant red pencil on his back.
  warden: {
    el: 'E',
    look: { robe: 'F', hat: 'none', pattern: 'plain', eyes: 'narrow', gloveStyle: 'banded', main: '#34364a', trim: '#c9a24b', second: '#23242f', eyeColor: '#ffe2a0', gloveColor: '#e8e3d5' },
    build(k) {
      k.shape(1.14, 1.04, 1)
      k.head.scale.set(1.06, 1, 1)
      k.brows('#b9b9b9', 0.065, -0.07)
      const grey = k.flat('#a9abb0')
      for (const s of [-1, 1]) for (const [y, z] of [[0.12, 0.06], [0, -0.08], [0.14, -0.14]]) k.add(k.head, new THREE.BoxGeometry(0.14, 0.24, 0.2), grey, { p: [s * 0.42, y, z], r: [0, s * 0.2, 0] })
      const frame = k.flat('#d9b35a')
      for (const s of [-1, 1]) k.add(k.head, new THREE.TorusGeometry(0.165, 0.019, 4, 4), frame, { p: [s * 0.16, -0.01, 0.46], r: [0, s * 0.18, Math.PI / 4], s: [1.05, 0.9, 1] })
      k.add(k.head, new THREE.BoxGeometry(0.09, 0.025, 0.025), frame, { p: [0, 0.01, 0.48] })
      k.add(k.head, new THREE.TorusGeometry(0.14, 0.018, 6, 14, 1.9), k.glow('#ffe2a0'), { p: [0, -0.38, 0.4], r: [0.3, 0, (Math.PI - 1.9) / 2] }) // the frown
      const felt = k.cloth('#34364a', '#c9a24b')
      k.add(k.head, lathe([[0.45, 0.22], [0.45, 0.36], [0.4, 0.46]], 6, 26), felt)
      k.add(k.head, new THREE.BoxGeometry(1.12, 0.06, 1.12), felt, { p: [0, 0.49, 0], r: [0.04, Math.PI / 4, 0] })
      const gold = k.flat('#e2b74f')
      k.add(k.head, new THREE.SphereGeometry(0.055, 10, 8), gold, { p: [0, 0.54, 0] })
      k.add(k.head, taperTube([[0, 0.54, 0], [-0.4, 0.54, 0.16], [-0.68, 0.5, 0.2], [-0.7, 0.1, 0.22]], 0.026, 0.05, 18, 6), gold)
      k.add(k.head, new THREE.ConeGeometry(0.07, 0.24, 8), gold, { p: [-0.7, 0.04, 0.22] })
      const tab = k.flat('#f2f2ee')
      for (const s of [-1, 1]) k.add(k.body, new THREE.BoxGeometry(0.11, 0.34, 0.03), tab, { p: [s * 0.075, 1.82, 0.52], r: [-0.12, 0, s * 0.16] })
      const g = k.group(k.body)
      g.position.set(0.1, 1.75, -0.66)
      g.rotation.z = -0.66
      k.add(g, new THREE.CylinderGeometry(0.11, 0.11, 2.1, 6), k.flat('#c0392f'))
      k.add(g, new THREE.CylinderGeometry(0.02, 0.11, 0.28, 6), k.flat('#e6c79a'), { p: [0, 1.19, 0] })
      k.add(g, new THREE.ConeGeometry(0.045, 0.13, 6), k.flat('#4a2a2a'), { p: [0, 1.33, 0] })
      k.add(g, new THREE.CylinderGeometry(0.115, 0.115, 0.14, 12), gold, { p: [0, -1.1, 0] })
      k.add(g, new THREE.SphereGeometry(0.11, 12, 8), k.flat('#e79aa0'), { p: [0, -1.2, 0] })
    },
  },
  // Top of the class, cocky: athletic, a sharp high-top, one brow up, a lopsided grin, his spellbook floating open.
  adept: {
    el: 'W',
    look: { robe: 'L', hat: 'none', pattern: 'plain', eyes: 'narrow', gloveStyle: 'gauntlet', main: '#2b4fa8', trim: '#e2b74f', second: '#17285e', eyeColor: '#ffd98a', gloveColor: '#6e3f28' },
    build(k) {
      k.shape(1, 1.06)
      k.eyes(1.2)
      k.m.eyes.rotation.z = -0.05
      k.brows('#5b4034', 0.04, 0, 0.09)
      k.grin('#fff0cf', 0.16, 1.6, 0.35, 0.022)
      const hair = k.flat('#4c352b')
      const fade = k.flat('#3f2c25')
      k.add(k.head, new THREE.SphereGeometry(0.462, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), fade, { p: [0, 0.05, -0.07] })
      // The high-top: tight curls packed into a flat block, a straight hairline above the brow.
      for (let y = 0; y < 2; y++)
        for (let i = 0; i < 16; i++) {
          const az = (i / 16) * Math.PI * 2 + y * 0.2
          const rr = [0.3, 0.29][y]
          k.add(k.head, new THREE.IcosahedronGeometry(0.085, 0), hair, { p: [Math.sin(az) * rr, 0.36 + y * 0.11, Math.cos(az) * rr * 0.95 - 0.02], r: [i, y, 0] })
        }
      for (let i = 0; i < 14; i++) k.add(k.head, new THREE.IcosahedronGeometry(0.1, 0), hair, { p: [Math.sin(i * 2.4) * 0.075 * Math.sqrt(i), 0.5, Math.cos(i * 2.4) * 0.075 * Math.sqrt(i) - 0.02], r: [i, i, 0] })
      k.add(k.body, new THREE.SphereGeometry(0.1, 14, 10), k.flat('#f0c44d'), { p: [0, 1.9, 0.44], s: [1, 1, 0.6] })
      const g = k.group()
      const cover = k.flat('#8c2f3a')
      const page = k.flat('#f6efdc')
      const ink = k.glow('#4f9dff')
      for (const s of [-1, 1]) {
        k.add(g, new THREE.BoxGeometry(0.46, 0.6, 0.04), cover, { p: [s * 0.21, 0, 0.05], r: [0, s * 0.42, 0] })
        k.add(g, new THREE.BoxGeometry(0.42, 0.54, 0.07), page, { p: [s * 0.2, 0, 0], r: [0, s * 0.42, 0] })
        for (let i = 0; i < 4; i++) k.add(g, new THREE.BoxGeometry(0.26 - (i % 2) * 0.07, 0.03, 0.01), ink, { p: [s * 0.2, 0.17 - i * 0.11, -0.045], r: [0, s * 0.42, 0] })
      }
      k.each((t) => {
        g.position.set(1.22, 2.35 + Math.sin(t * 1.4) * 0.07, -0.1)
        g.rotation.set(0.2, 0.3 + Math.sin(t * 0.7) * 0.1, 0.06)
      })
    },
  },
  // The punisher, a cold glare: gaunt and tall, a sharp red hat, a pointed goatee, burning blades fanned behind him.
  magus: {
    el: 'F',
    look: { robe: 'F', hat: 'none', pattern: 'F', eyes: 'keen', gloveStyle: 'gauntlet', main: '#7c1f1f', trim: '#e0662f', second: '#3a1014', eyeColor: '#ff8a4a', gloveColor: '#3a1a18' },
    build(k) {
      k.shape(0.88, 1.16)
      k.eyes(1.1)
      k.brows('#a3563c', 0.035, -0.07)
      const dark = k.flat('#a3563c')
      k.add(k.head, taperTube([[0, -0.3, 0.4], [0, -0.48, 0.48], [0, -0.78, 0.52]], 0.12, 0.8, 12, 8), dark)
      for (const s of [-1, 1]) k.add(k.head, taperTube([[0, -0.2, 0.45], [s * 0.12, -0.2, 0.47], [s * 0.24, -0.27, 0.42]], 0.035, 0.6, 8, 6), dark)
      const hat = k.cloth('#8f2321', '#e0662f')
      k.add(k.head, disc([[0.36, 0.27], [0.68, 0.22], [1.0, 0.12], [1.02, 0.08], [0.68, 0.17], [0.36, 0.21]]), hat, { r: [0.06, 0, 0] })
      k.add(k.head, taperTube([[0, 0.2, 0], [0, 0.62, -0.02], [0.08, 0.98, -0.1], [0.28, 1.3, -0.24]], 0.47, 0.85, 22, 14), hat)
      k.add(k.head, new THREE.CylinderGeometry(0.44, 0.47, 0.12, 28, 1, true), k.flat('#e0662f', true), { p: [0, 0.32, 0] })
      const blade = k.glow('#ff7a36', 0.85)
      const edge = k.glow('#ffd9a0')
      for (let i = 0; i < 5; i++) {
        const g = k.group()
        k.add(g, new THREE.OctahedronGeometry(0.16, 0), blade, { p: [0, 1.22, 0], s: [0.8, 4, 0.28] })
        k.add(g, new THREE.OctahedronGeometry(0.16, 0), edge, { p: [0, 1.22, -0.03], s: [0.22, 3.4, 0.28] })
        k.add(g, new THREE.BoxGeometry(0.34, 0.06, 0.06), edge, { p: [0, 0.72, 0] })
        const a = (i - 2) * 0.56
        k.each((t) => {
          g.position.set(0, 1.45 + Math.sin(t * 1.1 + i) * 0.04, 0.6)
          g.rotation.z = a + Math.sign(a) * 0.35 // open in the middle, behind his hat
        })
        if (i === 2) g.visible = false
      }
      k.aura(['#c23a1c', '#ff7a36'], 12, 0.95)
    },
  },
  // The shapeshifter: two of everything. Half green, half violet, a mask over one eye, spare faces floating beside her.
  archmage: {
    el: 'A',
    look: { robe: 'W', hat: 'none', pattern: 'plain', eyes: 'oval', gloveStyle: 'banded', main: '#1f5a43', trim: '#d8b04a', second: '#5a2f94', eyeColor: '#c9ffe0', gloveColor: '#5c3c8a' },
    build(k) {
      k.shape(0.94, 1.08)
      k.longHair(['#8b4fe0', '#6532b0'], ['#37b870', '#248a52'], 0.5, 0.6)
      k.brows('#2f3a3a', 0.03, 0, 0.05)
      // The half mask, over her left eye.
      const mask = k.flat('#9a5cf0')
      k.add(k.head, new THREE.SphereGeometry(0.2, 18, 12), mask, { p: [0.17, 0.0, 0.36], r: [0, 0.36, 0], s: [0.95, 0.8, 0.42] })
      k.add(k.head, new THREE.SphereGeometry(0.06, 12, 8), k.glow('#f3e2ff'), { p: [0.2, 0.0, 0.445], r: [0, 0.36, 0], s: [1, 1.2, 0.5] })
      const gold = k.flat('#e2b74f')
      k.add(k.head, new THREE.TorusGeometry(0.46, 0.028, 8, 30), gold, { p: [0, 0.3, -0.06], r: [Math.PI / 2 + 0.25, 0, 0] })
      const eye = k.flat('#14101e')
      const spots: P3[] = [[-1.12, 2.75, 0.15], [1.12, 2.8, 0.15], [1.22, 1.75, 0.3]]
      spots.forEach((at, i) => {
        const g = k.group()
        k.each((t) => {
          g.position.set(at[0], at[1] + Math.sin(t * 1.2 + i * 2) * 0.08, at[2])
          g.rotation.set(0.1, Math.PI - at[0] * 0.25 + Math.sin(t * 0.6 + i) * 0.25, 0)
        })
        const face = k.flat(['#37b870', '#f0e6cc', '#8b4fe0'][i])
        k.add(g, new THREE.SphereGeometry(0.22, 18, 14), face, { s: [0.9, 1.2, 0.4] })
        for (const s of [-1, 1]) k.add(g, new THREE.SphereGeometry(0.05, 10, 8), eye, { p: [s * 0.08, 0.05, 0.075], r: [0, 0, s * [0.3, -0.4, 0][i]], s: [1.1, i === 2 ? 1 : 0.5, 0.5] })
        k.add(g, new THREE.TorusGeometry(0.075, 0.014, 6, 12, Math.PI), eye, { p: [0, i === 1 ? -0.13 : -0.07, 0.08], r: [0, 0, i === 1 ? 0 : Math.PI] })
      })
      k.aura(['#37b870', '#8b4fe0'], 14, 1)
    },
  },
  // The mirror who remembers, cold and wistful: tall, long silver hair, a high collar, a ring of broken mirror behind.
  lich: {
    el: 'I',
    look: { robe: 'U', hat: 'none', pattern: 'plain', eyes: 'oval', gloveStyle: 'banded', main: '#5a6484', trim: '#dfe8f5', second: '#2f3650', eyeColor: '#dff4ff', gloveColor: '#cfd6e4' },
    build(k) {
      k.shape(0.88, 1.18)
      k.longHair(['#e6eaf4', '#b3bbcf'], ['#e6eaf4', '#b3bbcf'], 1.75, 0.62)
      k.brows('#cfd6e4', 0.028, 0.06)
      k.add(k.head, new THREE.OctahedronGeometry(0.09, 0), k.glow('#dff4ff'), { p: [0, 0.36, 0.43], s: [0.7, 1.3, 0.5] })
      const ring = k.group()
      ring.position.set(0, 1.95, 0.62)
      const glass = k.glow('#b9dcf5', 0.8)
      const light = k.glow('#f4fbff')
      for (let i = 0; i < 11; i++) {
        const a = 0.62 + (i / 10) * (Math.PI * 2 - 1.24) // open at the top, where her drawing goes
        const r = 1.12 + (i % 2) * 0.1
        const h = 1.7 + ((i * 5) % 4) * 0.3
        k.add(ring, new THREE.OctahedronGeometry(0.15, 0), glass, { p: [Math.sin(a) * r, Math.cos(a) * r, 0], r: [0, 0, -a + 0.2 * (i % 3 - 1)], s: [0.85, h, 0.22] })
        k.add(ring, new THREE.OctahedronGeometry(0.15, 0), light, { p: [Math.sin(a) * r - 0.03, Math.cos(a) * r, -0.03], r: [0, 0, -a + 0.2 * (i % 3 - 1)], s: [0.16, h * 0.8, 0.2] })
      }
      k.each((t) => (ring.rotation.z = Math.sin(t * 0.5) * 0.06))
      k.aura(['#a9c4ea'], 12, 0.95)
    },
  },
  // The finale: bigger than everyone, a great ivory hat pulled low, two pale glints, a long white beard, blue smoke,
  // and one stone of each element circling him, since he uses them all.
  ascendant: {
    el: 'A',
    look: { robe: 'A', hat: 'none', pattern: 'A', eyes: 'narrow', gloveStyle: 'banded', main: '#efe6cc', trim: '#cfa23c', second: '#2c4f9e', eyeColor: '#cfe6ff', gloveColor: '#b9ad92' },
    build(k) {
      k.shape(1.12, 1.12)
      k.eyes(1.25)
      const hat = k.cloth('#efe6cc', '#cfa23c')
      k.add(k.head, disc([[0.43, 0.2], [0.84, 0.18], [1.2, 0.08], [1.22, 0.04], [0.84, 0.13], [0.43, 0.14]]), hat)
      k.add(k.head, taperTube([[0, 0.12, 0], [0, 0.6, -0.02], [0.06, 1.02, -0.06], [0.34, 1.3, -0.12], [0.72, 1.16, -0.14], [0.86, 0.92, -0.14]], 0.47, 0.66, 30, 18), hat)
      k.add(k.head, new THREE.CylinderGeometry(0.43, 0.465, 0.15, 28, 1, true), k.flat('#cfa23c', true), { p: [0, 0.25, 0] })
      k.beard('#f1eee6', 1.45, 0.95)
      k.orbit(ELEMS.length, 1.35, 1.75, 0.5, (g, i) => k.add(g, new THREE.OctahedronGeometry(0.12, 0), k.glow(ELEM_COLOR[ELEMS[i]]), { s: [0.75, 1.3, 0.75] }))
      k.aura(['#4f86ff'], 12, 1.05)
    },
  },
  dummy: dummyOf('#c8412f'),
  dummy2: dummyOf('#2f6fc8'),
}

export function makeBot(id: ModelId): BotModel {
  const b = BOTS[id]
  const k = new Kit(b.look, id.length * 3 + id.charCodeAt(0))
  b.build(k)
  return k.done(b.el)
}
