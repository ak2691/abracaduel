// A Summoner's familiars in the arena (design: plans/classes.md; models: familiarKit.ts). They stand either side of
// their wizard on a small circle, shrink as their life runs out, and show their state: the Dragon's chest swells as it
// breathes in, the Golem's stone floats in front, a Raven whose strike is ready wears a ring.
import * as THREE from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { LINK, SUMMON_CHARGES, isFamiliar, type FamiliarId, type FamiliarView } from '../classes'
import { FAMILIARS, familiarSkin, kitOf, needFamiliars, type FamiliarSkin } from './familiarKit'
import { AMBIENT, GEM_GEO, GEM_MAT, summonMotes } from './familiarFx'
import { litRock } from './spellFx'
import { numberTex } from './familiarIcons'

const RING = new THREE.TorusGeometry(0.8, 0.018, 6, 40)
const RAVEN_RING_MAT = new THREE.MeshBasicMaterial({ color: 0xb9a2ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
const FLAT = new THREE.PlaneGeometry(1, 1)
// Stances (Dec 15): nothing in the first stance; in the second, a faint "2" on the ground at the near edge of its
// circle, and the circle turns the other way. Links: the two circles pulse together while a pair is out.
const STANCE_POP_MS = 320
// Placeholder gems for empty Summoner familiar slots (shared geometry & material, no sigil circle underneath).
// On a Rally the gem itself flies at the target (GemBolt), and a new one grows in its place.
const GEM_GROW_MS = 450
const SIZE: Record<FamiliarId, number> = { wolf: 1.1, dragon: 1.05, golem: 1.05, fairy: 1.05, raven: 1.05 }
/** Where each one's attacks leave from: how high, and how far in front. */
const MOUTH: Record<FamiliarId, [number, number]> = { wolf: [1.15, 1.3], dragon: [1.05, 1.5], golem: [1.15, 1.2], fairy: [1.6, 0.4], raven: [1.6, 0.8] }
/** How far it throws itself forward, on top of its clip. */
const LUNGE: Partial<Record<FamiliarId, number>> = { wolf: 1.1, golem: 0.25 }
const APPEAR_MS = 750
const LEAVE_MS = 600
const GUARD_S = 0.3 // Intercept: how long the jump in front of the wizard takes
const HIT_MS = 420 // ...and the shove back when they take the hit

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
  private stanceMark: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  linked = false // a pair is out: the circles pulse together
  outer = 1 // which way is away from its wizard (+x or -x): where its stance number sits
  private stanceB = false
  private stanceAt = -1e9 // when it last flipped
  private spin = 0 // the summon circle's turn (it reverses in the second stance)
  bornAt: number
  private stoneAt = -1e9
  private attackAt = -1e9
  private swoopMs = 0 // the Raven's strike: it flies all the way there itself
  private target = new THREE.Vector3()
  private home = new THREE.Vector3()
  private yaw: number
  private phase: number // so two don't move in step
  private guard = 0 // 0..1: how far it has come out in front
  private shovedAt = -1e9

  constructor(id: FamiliarId, slot: number, foe: boolean, now: number, circleTex: THREE.Texture | null) {
    const kit = kitOf(id)!
    this.id = id
    this.slot = slot
    this.phase = slot * 0.7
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
    this.mixer = new THREE.AnimationMixer(model)
    this.idle = this.mixer.clipAction(kit.clips.idle).play()
    this.hit = this.mixer.clipAction(kit.clips.attack).play()
    const light = (color: THREE.ColorRepresentation, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
    this.circle = new THREE.Mesh(FLAT, light(SUMMON_CHARGES[id].color, circleTex))
    this.circle.rotation.x = -Math.PI / 2
    this.stanceMark = new THREE.Mesh(FLAT, new THREE.MeshBasicMaterial({ map: numberTex('2'), color: SUMMON_CHARGES[id].color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.stanceMark.rotation.x = -Math.PI / 2
    this.stanceMark.visible = false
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
    scene.add(this.g, this.circle, this.stanceMark)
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
  /** x, z: its place. front: where it goes while guarding (Intercept). foeAt: who it's after, when there is more than one foe. f null: it is leaving. Returns
   *  false once it has gone. */
  update(f: FamiliarView | null, x: number, z: number, foe: boolean, now: number, dt: number, guarding = false, front: [number, number] = [x, z], foeAt?: THREE.Vector3) {
    const id = this.id
    const t = now / 1000 + this.phase
    const since = (now - this.attackAt) / 1000
    const len = this.hit.getClip().duration
    const busy = since >= 0 && since < len
    const on = busy ? smooth(0, 0.05, since) * (1 - smooth(len - 0.25, len, since)) : 0
    this.idle.time = t % this.idle.getClip().duration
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
    // Turned to its target while it attacks, and while it waits if there are two to choose from.
    const aim = busy ? Math.atan2(this.home.x - this.target.x, this.home.z - this.target.z) : foeAt ? Math.atan2(at.x - foeAt.x, at.z - foeAt.z) : foe ? Math.PI : 0
    const turn = Math.atan2(Math.sin(aim - this.yaw), Math.cos(aim - this.yaw))
    this.yaw += turn * Math.min(1, dt * 14)
    this.g.rotation.y = this.yaw

    const breath = f?.breath ?? 0
    const size = SIZE[id] * (0.72 + 0.4 * (f?.life ?? 0.2))
    this.g.scale.setScalar(size)
    if (id === 'dragon') this.chest?.scale.setScalar(1 + 0.2 * breath * breath + (breath >= 1 ? 0.015 * Math.sin(t * 22) : 0))
    this.skin.mat.emissive.setScalar(0.85 + 0.15 * Math.sin(t * 2.4) + (id === 'dragon' ? 1.6 * breath * breath : 0) + (id === 'wolf' ? 0.45 * (f?.step ?? 0) : 0) + on * 0.6)

    const shown = this.leftAt ? 1 - (now - this.leftAt) / LEAVE_MS : (now - this.bornAt) / APPEAR_MS
    this.skin.show.value = Math.max(0, Math.min(1, shown))
    const open = smooth(0, 0.35, shown)
    const flare = this.leftAt ? 0 : 1 - Math.min(1, shown)
    this.circle.position.set(x, 0.035, z)
    const b = !!f?.b
    if (b !== this.stanceB) {
      this.stanceB = b
      this.stanceAt = now
    }
    this.spin += dt * 0.4 * (b ? -1.6 : 1)
    this.circle.rotation.z = this.spin
    // The "2": fades in on a flip, at the circle's edge nearest the camera.
    const pop = Math.min(1, (now - this.stanceAt) / STANCE_POP_MS)
    const markOn = (b ? pop : 1 - pop) * open
    this.stanceMark.visible = markOn > 0
    this.stanceMark.material.opacity = markOn * 0.8
    this.stanceMark.position.set(x + this.outer * 1.05, 0.04, z - ahead * 0.55)
    this.stanceMark.scale.setScalar(0.55)
    this.circle.scale.setScalar((air ? 1.7 : 2.1) * open * (1 + 0.35 * flare))
    this.circle.material.opacity = open * (0.4 + 0.6 * flare + (this.linked ? 0.25 + 0.25 * Math.sin(now / 420) : 0))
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
    this.stanceMark.material.dispose()
    this.stanceMark.removeFromParent()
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
  const bodies: Body[] = []
  for (const id of FAMILIARS) {
    if (!kitOf(id)) continue
    const b = new Body(id, 0, true, 0, circleTex)
    b.addTo(g)
    b.update({ id, life: 1, strike: true, stone: true, step: 0, breath: 0 }, 0, 0, true, 5000, 0.25, true)
    bodies.push(b)
  }
  g.traverse((o) => (o.frustumCulled = false))
  g.userData.dispose = () => {
    for (const b of bodies) b.dispose()
  }
  return g
}

/** One wizard's familiars. `at`: where the wizard stands; `foe`: it faces us. */
export class PackView {
  private bodies = new Map<FamiliarId, Body>()
  private leaving: Body[] = []
  private gems: THREE.Mesh[]
  private gemBack = [0, 0] // when each starts growing again (0: it's been there all along)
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
    this.gems = this.gemBack.map(() => new THREE.Mesh(GEM_GEO, GEM_MAT))
    for (const g of this.gems) {
      g.visible = false
      scene.add(g)
    }
  }

  /** `tall`: a portrait phone, where the wizard's left is off the screen, so both stand on its right. guard: Intercept
   *  is on. `showGems`: true for a Summoner so empty familiar slots display floating placeholder gems. */
  update(pack: FamiliarView[], now: number, _tall: boolean, guard = false, spot?: (id: string) => THREE.Vector3 | undefined, showGems = false) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000))
    this.last = now
    // Dec 15: the same for everyone, phone or not: a little in front of the wizard, one either side.
    const fwd = this.foe ? 1 : -1
    const z = this.at.z + fwd * 1.2
    const slotX = (slot: number) => this.at.x + (!slot ? 1.6 : -1.6)
    const gems = () => this.gems.forEach((_, s) => this.poseGem(s, showGems && !this.taken(s), slotX(s), z, now))
    if (!pack.length && !this.bodies.size && !this.leaving.length) return gems()
    for (const [id, b] of this.bodies) {
      if (pack.some((f) => f.id === id)) continue
      b.leftAt = now
      this.leaving.push(b)
      this.bodies.delete(id)
    }
    // Intercept: both step in close, side by side, right in front of the wizard.
    const fz = this.at.z + fwd * 2.1
    const fx = (b: Body) => this.at.x + (this.bodies.size < 2 ? 0 : !b.slot ? 1.15 : -1.15)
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
      b.outer = slotX(b.slot) >= this.at.x ? 1 : -1
      b.update(f, slotX(b.slot), z, this.foe, now, dt, guard, [fx(b), fz], f.to ? spot?.(f.to) : undefined)
    }
    if (this.leaving.length) {
      this.leaving = this.leaving.filter((b) => {
        const here = b.update(null, slotX(b.slot), z, this.foe, now, dt, guard, [fx(b), fz])
        if (!here) b.dispose()
        return here
      })
    }
    gems()
    this.poseLinks()
  }
  /** A pair out together: their circles pulse in time (what each link does is in the lesson and the Spellbook). */
  private poseLinks() {
    const two = this.bodies.size === 2 && LINK.on
    for (const b of this.bodies.values()) b.linked = two
  }
  /** A familiar stands there (or is just leaving). */
  private taken(slot: number) {
    for (const b of this.bodies.values()) if (b.slot === slot) return true
    return this.leaving.some((b) => b.slot === slot)
  }
  private poseGem(s: number, on: boolean, x: number, z: number, now: number) {
    const g = this.gems[s]
    const grown = smooth(0, GEM_GROW_MS, now - this.gemBack[s])
    g.visible = on && grown > 0
    if (!g.visible) return
    const t = now / 1000
    g.position.set(x, 1.25 + Math.sin(t * 2.2 + s * 1.7) * 0.12, z)
    g.rotation.set(0.2 * Math.sin(t + s), t * 1.1 + s, 0)
    g.scale.setScalar(grown)
  }
  /** Rally: an empty slot's gem leaves for the target, landing at `landAt`. Where it was (null: none is there). */
  throwGem(now: number, landAt: number, out: THREE.Vector3) {
    const s = this.gems.findIndex((g, i) => g.visible && now >= this.gemBack[i])
    if (s < 0) return null
    this.gemBack[s] = landAt
    this.gems[s].visible = false
    return out.copy(this.gems[s].position)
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
    for (const g of this.gems) g.removeFromParent()
    this.bodies.clear()
    this.leaving = []
  }
}
