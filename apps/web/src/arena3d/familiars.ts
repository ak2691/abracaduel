// A Summoner's familiars in the arena (design: plans/classes.md; models: familiarKit.ts). They stand either side of
// their wizard on a small circle, shrink as their life runs out, and show their state: the Dragon's chest swells as it
// breathes in, the Golem's stone floats in front, a Raven whose strike is ready wears a ring.
import * as THREE from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { SUMMON_CHARGES, SURGE_SPEED, isFamiliar, type FamiliarId, type FamiliarView } from '../classes'
import { FAMILIARS, familiarSkin, kitOf, needFamiliars, type FamiliarSkin } from './familiarKit'
import { AMBIENT, summonMotes, surgeMotes } from './familiarFx'
import { litRock } from './spellFx'

const RING = new THREE.TorusGeometry(0.8, 0.018, 6, 40)
const RAVEN_RING_MAT = new THREE.MeshBasicMaterial({ color: 0xb9a2ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
const FLAT = new THREE.PlaneGeometry(1, 1)
const SIZE: Record<FamiliarId, number> = { wolf: 1.1, dragon: 1.05, golem: 1.05, fairy: 1.05, raven: 1.05 }
/** Where each one's attacks leave from: how high, and how far in front. */
const MOUTH: Record<FamiliarId, [number, number]> = { wolf: [1.15, 1.3], dragon: [1.05, 1.5], golem: [1.15, 1.2], fairy: [1.6, 0.4], raven: [1.6, 0.8] }
/** How far it throws itself forward, on top of its clip. */
const LUNGE: Partial<Record<FamiliarId, number>> = { wolf: 1.1, golem: 0.25 }
const APPEAR_MS = 750
const LEAVE_MS = 600
const GUARD_S = 0.3 // Intercept: how long the jump in front of the wizard takes
const HIT_MS = 420 // ...and the shove back when they take the hit

// Surge: a column of pale streaks racing up round it (one material for all, so it costs a draw each and no more).
const AURA = new THREE.CylinderGeometry(1.12, 0.85, 2.7, 20, 5, true).translate(0, 1.35, 0)
{
  // Fades out toward the top (black adds nothing).
  const y = AURA.attributes.position
  AURA.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: y.count }, (_, i) => Array(3).fill((1 - y.getY(i) / 2.7) ** 1.3)).flat(), 3))
}
const AURA_TEX = (() => {
  const [W, H] = [64, 64]
  const px = new Uint8Array(W * H * 4)
  for (let x = 0; x < W; x++) {
    const on = Math.abs(Math.sin(x * 12.9898) * 43758.5453) % 1
    const at = Math.floor((Math.abs(Math.sin(x * 78.233) * 12543.123) % 1) * H)
    for (let y = 0; y < H; y++) {
      const along = ((y - at + H) % H) / H // each streak: a bright head, a tail under it
      const v = on > 0.55 ? Math.round(255 * along ** 2.5) : 0
      px.fill(v, (y * W + x) * 4, (y * W + x) * 4 + 4)
    }
  }
  const t = new THREE.DataTexture(px, W, H)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
})()
const AURA_MAT = new THREE.MeshBasicMaterial({ map: AURA_TEX, color: 0xa9c6ea, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })

const TINT = new THREE.Color()
const smooth = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/** One familiar's body: its own skin and skeleton, posed by exact times so attacks always line up with their bolts. */
class Body {
  g = new THREE.Group()
  id: FamiliarId
  slot: number
  leftAt = 0
  private skin: FamiliarSkin
  private mixer: THREE.AnimationMixer
  private idle: THREE.AnimationAction
  private hit: THREE.AnimationAction
  private chest: THREE.Object3D | null = null
  private skeletons: THREE.Skeleton[] = []
  private circle: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private stone: THREE.Mesh | null = null
  private ring: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial> | null = null
  private bornAt: number
  private stoneAt = -1e9
  private attackAt = -1e9
  private swoopMs = 0 // the Raven's strike: it flies all the way there itself
  private target = new THREE.Vector3()
  private home = new THREE.Vector3()
  private yaw: number
  private clock = 0 // its idle's own time: faster while surging
  private rush = 0 // 0..1: how far Surge has taken hold
  private guard = 0 // 0..1: how far it has come out in front
  private shovedAt = -1e9
  private aura = new THREE.Mesh(AURA, AURA_MAT)

  constructor(id: FamiliarId, slot: number, foe: boolean, now: number, circleTex: THREE.Texture | null) {
    const kit = kitOf(id)!
    this.id = id
    this.slot = slot
    this.bornAt = now
    this.yaw = foe ? Math.PI : 0
    this.skin = familiarSkin(id)
    const model = clone(kit.root)
    model.rotation.y = Math.PI // the file's front is +z
    model.traverse((o) => {
      if (/^chest/.test(o.name)) this.chest ??= o
      const m = o as THREE.SkinnedMesh
      if (!m.isSkinnedMesh) return
      m.material = this.skin.mat
      m.frustumCulled = false // its box is the rest pose's
      this.skeletons.push(m.skeleton)
    })
    this.g.add(model)
    this.aura.visible = false
    this.g.add(this.aura)
    this.mixer = new THREE.AnimationMixer(model)
    this.idle = this.mixer.clipAction(kit.clips.idle).play()
    this.hit = this.mixer.clipAction(kit.clips.attack).play()
    const light = (color: THREE.ColorRepresentation, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
    this.circle = new THREE.Mesh(FLAT, light(SUMMON_CHARGES[id].color, circleTex))
    this.circle.rotation.x = -Math.PI / 2
    if (id === 'golem') {
      this.stone = litRock()
      this.stone.scale.setScalar(0.8)
      this.stone.visible = false
      this.g.add(this.stone)
    }
    if (id === 'raven') {
      this.ring = new THREE.Mesh(RING, RAVEN_RING_MAT)
      this.ring.position.y = 1.62
      this.g.add(this.ring)
    }
  }
  addTo(scene: THREE.Object3D) {
    scene.add(this.g, this.circle)
  }
  attack(target: THREE.Vector3, now: number, swoopMs: number) {
    this.attackAt = now
    this.target.copy(target)
    this.swoopMs = swoopMs
  }
  /** It took a hit for its wizard. */
  shove(now: number) {
    this.shovedAt = now
  }
  /** x, z: its place. front: where it goes while guarding (Intercept). f null: it is leaving. Returns
   *  false once it has gone. */
  update(f: FamiliarView | null, x: number, z: number, foe: boolean, now: number, dt: number, surging = false, guarding = false, front: [number, number] = [x, z]) {
    const id = this.id
    const t = now / 1000 + this.slot * 0.7
    const since = (now - this.attackAt) / 1000
    const len = this.hit.getClip().duration
    const busy = since >= 0 && since < len
    const on = busy ? smooth(0, 0.05, since) * (1 - smooth(len - 0.25, len, since)) : 0
    this.rush = Math.max(0, Math.min(1, this.rush + (surging ? dt : -dt) / 0.25))
    this.clock += dt * (1 + this.rush * (SURGE_SPEED - 1))
    this.idle.time = (this.clock + this.slot * 0.7) % this.idle.getClip().duration
    this.hit.time = Math.max(0, Math.min(len, since))
    this.idle.setEffectiveWeight(1 - on)
    this.hit.setEffectiveWeight(on)
    this.mixer.update(0)

    const air = id === 'fairy' || id === 'raven'
    const ahead = foe ? 1 : -1
    const at = this.g.position
    this.guard = Math.max(0, Math.min(1, this.guard + (guarding ? dt : -dt) / GUARD_S))
    if (this.guard) {
      const k = smooth(0, 1, this.guard)
      x += (front[0] - x) * k
      z += (front[1] - z) * k
    }
    this.home.set(x, air ? 0.1 + Math.sin(t * 1.7) * 0.1 : 0, z)
    at.copy(this.home)
    at.y += Math.sin(Math.PI * this.guard) * 0.55 // a leap there, and back
    const shove = (now - this.shovedAt) / HIT_MS
    if (shove >= 0 && shove < 1) at.z -= ahead * 0.6 * Math.sin(Math.PI * Math.sqrt(shove))
    at.z += ahead * (LUNGE[id] ?? 0) * smooth(0.08, 0.24, since) * (1 - smooth(0.34, 0.75, since))
    if (this.swoopMs && since >= 0) {
      // Out in a straight dive, back in a wide climbing turn.
      const out = since / (this.swoopMs / 1000)
      const back = (since - this.swoopMs / 1000) / 0.75
      if (back >= 1) this.swoopMs = 0
      else {
        const k = out < 1 ? out * out * (2 - out) : 1 - smooth(0, 1, back)
        const arc = out < 1 ? 0 : Math.sin(Math.PI * back)
        at.lerp(this.target, k * 0.96)
        at.x += arc * 2.2 * (this.slot ? -1 : 1)
        at.y = this.home.y * (1 - k) + arc * 1.6
      }
    }
    // Turned to its target while it attacks.
    const aim = busy ? Math.atan2(this.home.x - this.target.x, this.home.z - this.target.z) : foe ? Math.PI : 0
    const turn = Math.atan2(Math.sin(aim - this.yaw), Math.cos(aim - this.yaw))
    this.yaw += turn * Math.min(1, dt * 14)
    this.g.rotation.y = this.yaw

    const breath = f?.breath ?? 0
    const size = SIZE[id] * (0.72 + 0.4 * (f?.life ?? 0.2))
    this.g.scale.setScalar(size)
    if (id === 'dragon') this.chest?.scale.setScalar(1 + 0.2 * breath * breath + (breath >= 1 ? 0.015 * Math.sin(t * 22) : 0))
    this.skin.mat.emissive.setScalar(0.85 + 0.15 * Math.sin(t * 2.4) + (id === 'dragon' ? 1.6 * breath * breath : 0) + (id === 'wolf' ? 0.45 * (f?.step ?? 0) : 0) + on * 0.6)
    if (this.rush) this.skin.mat.emissive.multiply(TINT.setRGB(1 + 0.15 * this.rush, 1 + 0.3 * this.rush, 1 + 0.6 * this.rush))

    const shown = this.leftAt ? 1 - (now - this.leftAt) / LEAVE_MS : (now - this.bornAt) / APPEAR_MS
    this.skin.show.value = Math.max(0, Math.min(1, shown))
    const open = smooth(0, 0.35, shown)
    const flare = this.leftAt ? 0 : 1 - Math.min(1, shown)
    this.circle.position.set(x, 0.035, z)
    this.circle.rotation.z = t * 0.4
    this.circle.scale.setScalar((air ? 1.7 : 2.1) * open * (1 + 0.35 * flare))
    this.circle.material.opacity = open * (0.4 + 0.6 * flare)
    this.aura.visible = this.rush > 0 && shown >= 1
    if (this.aura.visible) {
      this.aura.scale.set(0.8 + 0.2 * this.rush, this.rush * (air ? 1 : 0.85), 0.8 + 0.2 * this.rush)
      this.aura.rotation.y = t * 2.2
      AURA_TEX.offset.y = -(t * 1.5) % 1
      if (surging) surgeMotes(at, size, ahead, now, dt)
    }
    if (shown < 1) summonMotes(id, this.home, now, dt)
    else if (f) AMBIENT[id](at, size, ahead, f, now, dt)

    if (this.stone) {
      const up = !!f?.stone
      if (up && !this.stone.visible) this.stoneAt = now
      this.stone.visible = up
      const k = smooth(0, 450, now - this.stoneAt) // pulled out of the ground
      this.stone.position.set(0, -0.3 + k * (1.35 + 0.05 * Math.sin(t * 2)), -1.05)
      this.stone.rotation.set(t * 0.3, t * 0.5, (1 - k) * 2)
    }
    if (this.ring) {
      this.ring.visible = !!f?.strike && shown >= 1
      this.ring.rotation.set(Math.PI / 2 + 0.2 * Math.sin(t * 1.3), 0.2 * Math.cos(t * 1.3), 0)
      this.ring.scale.setScalar(1 + 0.04 * Math.sin(t * 5))
    }
    return !this.leftAt || shown > 0
  }
  dispose() {
    this.g.removeFromParent()
    this.circle.removeFromParent()
    this.mixer.stopAllAction()
    for (const s of this.skeletons) s.dispose()
    this.skin.mat.dispose()
    this.circle.material.dispose()
  }
}

/** A small still one (the charge in a wizard's hand). Null until the models are in. */
export function familiarMini(id: FamiliarId) {
  const kit = kitOf(id)
  if (!kit) {
    void needFamiliars()
    return null
  }
  const g = clone(kit.root)
  const { mat } = familiarSkin(id)
  g.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    m.material = mat
    m.frustumCulled = false
  })
  g.rotation.y = Math.PI
  return g
}

/** One of each, to draw once while a fight loads: everything is then on the graphics card before the first call. Kept
 *  (not disposed) until the arena goes, so their compiled skins stay. */
export function warmPack(circleTex: THREE.Texture | null) {
  const g = new THREE.Group()
  for (const id of FAMILIARS) {
    if (!kitOf(id)) continue
    const b = new Body(id, 0, true, 0, circleTex)
    b.addTo(g)
    b.update({ id, life: 1, strike: true, stone: true, step: 0, breath: 0 }, 0, 0, true, 5000, 0.25, true)
  }
  g.traverse((o) => (o.frustumCulled = false))
  return g
}

/** One wizard's familiars. `at`: where the wizard stands; `foe`: it faces us. */
export class PackView {
  private bodies = new Map<FamiliarId, Body>()
  private leaving: Body[] = []
  private scene: THREE.Scene
  private at: THREE.Vector3
  private foe: boolean
  private circleTex: THREE.Texture | null
  private last = 0
  constructor(scene: THREE.Scene, at: THREE.Vector3, foe: boolean, circleTex: THREE.Texture | null) {
    this.scene = scene
    this.at = at
    this.foe = foe
    this.circleTex = circleTex
  }

  /** `tall`: a portrait phone, where the wizard's left is off the screen, so both stand on its right. surge, guard: those Pack
   *  commands are on. */
  update(pack: FamiliarView[], now: number, tall: boolean, surge = false, guard = false) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000))
    this.last = now
    if (!pack.length && !this.bodies.size && !this.leaving.length) return
    for (const [id, b] of this.bodies) {
      if (pack.some((f) => f.id === id)) continue
      b.leftAt = now
      this.leaving.push(b)
      this.bodies.delete(id)
    }
    const z = this.at.z + (this.foe ? 0.5 : -0.5)
    const x = (b: Body) => this.at.x + (!b.slot ? 2 : tall && !this.foe ? 3.9 : -2)
    const fz = this.at.z + (this.foe ? 2.1 : -2.1)
    // Yours stand toward the middle, on the way to your foe: straight in front, you'd hide them from the camera.
    const fx = (b: Body) => this.at.x + (this.foe ? 0 : 1.5) + (this.bodies.size < 2 ? 0 : (b.slot ? 1 : -1) * (this.foe ? 1.1 : 0.85))
    for (const f of pack) {
      let b = this.bodies.get(f.id)
      if (!b) {
        if (!kitOf(f.id)) {
          void needFamiliars()
          continue
        }
        b = new Body(f.id, [...this.bodies.values()].some((o) => o.slot === 0) ? 1 : 0, this.foe, now, this.circleTex)
        b.addTo(this.scene)
        this.bodies.set(f.id, b)
      }
      b.update(f, x(b), z, this.foe, now, dt, surge, guard, [fx(b), fz])
    }
    if (this.leaving.length) {
      this.leaving = this.leaving.filter((b) => {
        const here = b.update(null, x(b), z, this.foe, now, dt, false, guard, [fx(b), fz])
        if (!here) b.dispose()
        return here
      })
    }
  }
  /** They took a hit for their wizard. */
  shove(now: number) {
    for (const b of this.bodies.values()) b.shove(now)
  }
  private find(el: string) {
    return isFamiliar(el) ? (this.bodies.get(el) ?? this.leaving.find((b) => b.id === el)) : undefined
  }
  /** `el` attacks now. swoopMs: the Raven's strike, how long its dive takes. */
  attack(el: string, target: THREE.Vector3, now: number, swoopMs = 0) {
    this.find(el)?.attack(target, now, swoopMs)
  }
  /** Where `el`'s attacks leave from (null: it isn't here). */
  from(el: string, target: THREE.Vector3, out: THREE.Vector3) {
    const b = this.find(el)
    if (!b) return null
    const [h, far] = MOUTH[b.id]
    const size = b.g.scale.x
    out.copy(target).sub(b.g.position).setY(0).normalize().multiplyScalar(far * size).add(b.g.position)
    return out.setY(b.g.position.y + h * size)
  }
  /** Each familiar that is out: where it stands, and how high its middle is. */
  spots() {
    return [...this.bodies.values()].map((b) => ({ at: b.g.position, mid: (b.id === 'fairy' || b.id === 'raven' ? 1.55 : 0.8) * b.g.scale.x }))
  }
  /** Where the Golem holds its stone (null: no Golem). */
  stone(out: THREE.Vector3) {
    const b = this.find('golem')
    if (!b) return null
    out.set(0, 1.05, -1.05)
    return b.g.localToWorld(out)
  }
  dispose() {
    for (const b of [...this.bodies.values(), ...this.leaving]) b.dispose()
    this.bodies.clear()
    this.leaving = []
  }
}
