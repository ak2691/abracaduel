// Enchanter spell visuals (Dec 15, detailed Dec 16). Same rules as spellFx.ts: bolts are written in the fixed layout
// (FROM -> TO) and played inside a frame; statuses are world-space meshes and particles on the cursed or buffed wizard.
// Solid pieces (bomb, crystal, glob, crescent, clock, shackle) are Blender models (blender/enchant.py); the glow
// around them is a shared noise shader, so they read textured without any texture files.
// References: Veigar/Ryze rune orbs (Light Hex), Twitch/Singed poison (Blight), Vayne/Fiora vitals (Expose),
// Ziggs/Zilean bombs (Hex Bomb), Morgana's binding (Jinx), Zilean's clock (Doom, Hasten), Tryndamere's rage
// (Blood Rage), Vladimir's drain (Siphon), the summoner Cleanse (Purge).
// Cost: every material is shared per colour; one draw call per piece; particles go through the shared pools.
import * as THREE from 'three'
import { FROM, TARGET_G, TO, kit, mote, type Sig } from './spellFx'
import { PAINTED, SOLID } from './spellModels'
import type { HexView } from '../combat'

const { glow, dust, layer, fade, faceTo, freeGroup, trailRate, trailSize, trailLife, rnd } = kit
const clamp01 = (k: number) => Math.max(0, Math.min(1, k))
const easeOut = (k: number) => 1 - (1 - clamp01(k)) ** 2
const C = (hex: number | string) => new THREE.Color(hex)
const COL = {
  blight: C(0x7be06b), blightDark: C(0x2f6b1f), bile: C(0xc8ff6a),
  expose: C(0x63d2ff), white: C(0xffffff),
  fury: C(0xff5f6d), ember: C(0xffa040), smoke: C(0x3a2026),
  veil: C(0xb58cff), veilDark: C(0x3b1f66),
  time: C(0xffd166), verdict: C(0xff8a3d),
}
const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const DIR = new THREE.Vector3().subVectors(TO, FROM).normalize()

/** How long each Enchanter bolt takes to arrive in its own clock (view.ts ARRIVE). */
export const ENCH_ARRIVE: Record<string, number> = { hex: 520, blight: 900, expose: 760, bomb: 1000, pop: 120, jinx: 850 }

// ---- Shared materials ----

/** A glowing shell: bright at the rim, broken up by flowing noise (wisps, not a smooth ball). Additive. */
const SWIRL = new Map<string, THREE.ShaderMaterial>()
function swirl(color: number, strength = 1, speed = 1, grain = 3) {
  const key = `${color}/${strength}/${speed}/${grain}`
  let m = SWIRL.get(key)
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: { uTime: kit.uTime, uCol: { value: C(color) }, uK: { value: strength }, uS: { value: speed }, uG: { value: grain }, uOp: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ vec4 w = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-w.xyz); vP = position; gl_Position = projectionMatrix*w; }`,
      fragmentShader: `${kit.noise}
        uniform float uTime; uniform vec3 uCol; uniform float uK; uniform float uS; uniform float uG; uniform float uOp;
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){
          float rim = pow(1.0 - abs(dot(vN, vV)), 1.6);
          float n = fbm(vP * uG + vec3(0.0, -uTime * 1.3 * uS, uTime * 0.6 * uS));
          float wisp = smoothstep(0.42, 0.78, n);
          float streak = smoothstep(0.6, 0.9, fbm(vP * uG * 2.3 + vec3(uTime * 2.0 * uS, 0.0, 0.0)));
          float a = (rim * wisp * 1.1 + wisp * 0.45 + streak * 0.35) * (0.35 + rim) * uK * uOp;
          gl_FragColor = vec4(uCol * (0.7 + wisp * 0.6) * a, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    })
    SWIRL.set(key, m)
  }
  return m
}

/** A flat rune circle: an outer and inner band with a ring of glyph marks and ticks between. Additive. */
const RUNES = new Map<string, THREE.ShaderMaterial>()
function rune(color: number, glyphs = 12) {
  const key = `${color}/${glyphs}`
  let m = RUNES.get(key)
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: { uTime: kit.uTime, uCol: { value: C(color) }, uN: { value: glyphs }, uOp: { value: 1 } },
      vertexShader: `varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uCol; uniform float uN; uniform float uOp; varying vec2 vU;
        float band(float r, float a, float b, float s){ return smoothstep(a - s, a, r) * (1.0 - smoothstep(b, b + s, r)); }
        void main(){
          float r = length(vU); float a = atan(vU.y, vU.x) / 6.2831853 + 0.5;
          float outer = band(r, 0.93, 0.99, 0.015);
          float inner = band(r, 0.62, 0.65, 0.012);
          float g = fract(a * uN);
          float glyph = band(r, 0.72, 0.86, 0.01) * (step(0.15, g) * step(g, 0.3) + step(0.45, g) * step(g, 0.55) * step(0.79, r) + step(0.7, g) * step(g, 0.85) * step(r, 0.79));
          float ticks = band(r, 0.66, 0.7, 0.01) * step(0.5, fract(a * uN * 4.0));
          float c = max(max(outer, inner), max(glyph, ticks * 0.7));
          gl_FragColor = vec4(uCol * c * uOp, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    })
    RUNES.set(key, m)
  }
  return m
}

/** Fire for the bomb blast: hot noise that breaks into licks toward the edge, fading with uOp. */
const BLAST = new THREE.ShaderMaterial({
  uniforms: { uTime: kit.uTime, uOp: { value: 1 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){ vec4 w = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-w.xyz); vP = position; gl_Position = projectionMatrix*w; }`,
  fragmentShader: `${kit.noise}
    uniform float uTime; uniform float uOp; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){
      float face = abs(dot(vN, vV));
      float n = fbm(vP * 2.6 + vec3(0.0, -uTime * 3.0, 0.0));
      float a = smoothstep(0.25, 0.75, n * (0.4 + face)) * uOp;
      vec3 col = mix(vec3(1.0, 0.25, 0.3), vec3(1.0, 0.85, 0.55), smoothstep(0.55, 0.95, n * face));
      gl_FragColor = vec4(col * a, 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
})

/** Per-use copy of a shared shader (so one effect can fade on its own) that still shares its program. */
function own(m: THREE.ShaderMaterial) {
  const c = m.clone()
  c.uniforms = { ...m.uniforms, uOp: { value: 1 }, ...(m.uniforms.uCol && { uCol: { value: (m.uniforms.uCol.value as THREE.Color).clone() } }) }
  return c
}
const setOp = (o: THREE.Mesh, op: number) => ((o.material as THREE.ShaderMaterial).uniforms.uOp.value = op)

// Shared shapes.
const SPHERE = new THREE.SphereGeometry(1, 24, 16)
const DISC = new THREE.CircleGeometry(1, 48)
const HEX = new THREE.CircleGeometry(1, 6)

/** A flat rune circle that grows and fades where a spell lands. */
function runeShock(at: THREE.Vector3, color: number, flat: boolean, glyphs = 12) {
  const m = new THREE.Mesh(DISC, own(rune(color, glyphs)))
  m.position.copy(at)
  if (flat) m.rotation.x = -Math.PI / 2
  else faceTo(m, FROM)
  layer().add(m)
  return m
}
function growShock(m: THREE.Mesh, k: number, size: number, spin = 0) {
  m.scale.setScalar(0.3 + easeOut(k) * size)
  m.rotateZ(spin)
  setOp(m, 1 - clamp01(k))
}

/** How a bolt looks around its head (Dec 16, to match the Elementalist's charges): a soft halo, a wake streak
 *  behind it, a rune flash where it leaves the caster and a flash with falling debris where it lands. */
interface Look { color: number; halo: number; wake: number; face?: boolean; debris?: THREE.Color }
const WAKE = new THREE.ConeGeometry(0.32, 1.6, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.95)
const SPAWN_MS = 140

/** A straight bolt: `head` flies FROM -> TO in `fly` ms; `trail` runs each flying frame; `hit` once on landing,
 *  then `after` for `tail` ms. `arc`: how high it lobs. */
function bolt(t0: number, fly: number, head: THREE.Object3D, trail: (p: THREE.Vector3, now: number, dt: number, k: number) => void, hit: (now: number) => void, after: (k: number, now: number) => void, tail: number, arc = 0, extra: THREE.Object3D[] = [], look?: Look): Sig {
  const root = new THREE.Group()
  root.add(head)
  const col = C(look?.color ?? 0xffffff)
  const halo = look ? kit.glowSprite(look.color, look.halo) : null
  if (halo) {
    ;(halo.material as THREE.SpriteMaterial).opacity = 0.55
    root.add(halo)
  }
  const wake = look ? new THREE.Mesh(WAKE, own(swirl(look.color, 1.4, 3, 2.5))) : null
  if (wake) {
    wake.scale.set(look!.wake, look!.wake, look!.wake * 1.7)
    root.add(wake)
  }
  const launch = look ? new THREE.Mesh(DISC, own(rune(look.color, 8))) : null
  if (launch) {
    launch.position.copy(FROM)
    faceTo(launch, TO)
    layer().add(launch)
  }
  const flash = look ? kit.glowSprite(look.color, 1) : null
  if (flash) {
    flash.position.copy(TO)
    flash.visible = false
    layer().add(flash)
  }
  layer().add(root)
  const prev = new THREE.Vector3().copy(FROM)
  const dir = new THREE.Vector3()
  let landed = false
  let spawned = false
  return {
    t0,
    update(now, dt) {
      const k = now - t0
      if (launch) {
        const s = k / 320
        launch.visible = s < 1
        if (s < 1) {
          launch.scale.setScalar(0.2 + easeOut(s) * 0.6)
          launch.rotateZ(dt * 6)
          setOp(launch, 1 - s)
        }
        if (!spawned) {
          spawned = true
          for (let i = 0; i < 26; i++) glow(FROM, tmp.randomDirection().multiplyScalar(2.2), i % 3 ? col : COL.white, 0.2, 300, now, -0.5)
        }
      }
      if (k < fly) {
        const f = k / fly
        root.position.lerpVectors(FROM, TO, f)
        root.position.y += Math.sin(f * Math.PI) * arc
        root.scale.setScalar(0.2 + 0.8 * easeOut(k / SPAWN_MS))
        dir.subVectors(root.position, prev)
        if (dir.lengthSq() > 1e-8) {
          dir.normalize()
          if (wake) wake.lookAt(tmp.copy(root.position).add(dir))
          if (look?.face) head.lookAt(tmp.copy(root.position).add(dir))
        }
        prev.copy(root.position)
        trail(root.position, now, dt, k)
      } else {
        if (!landed) {
          landed = true
          root.visible = false
          hit(now)
          for (let i = 0; i < 40; i++) glow(TO, tmp.randomDirection().multiplyScalar(4 + Math.random() * 3), i % 2 ? col : COL.white, 0.22, 420, now, -0.4)
          if (look?.debris) for (let i = 0; i < 22; i++) dust(TO, tmp.randomDirection().multiplyScalar(3).setY(2 + Math.random() * 3), look.debris, 0.18, 900, now, 0, 9)
        }
        const a = clamp01((k - fly) / tail)
        if (flash) {
          const s = clamp01((k - fly) / 260)
          flash.visible = s < 1
          flash.scale.setScalar(look!.halo * (1.6 + s * 2.4))
          ;(flash.material as THREE.SpriteMaterial).opacity = 0.9 * (1 - s)
        }
        after(a, now)
      }
      return k < fly + tail
    },
    dispose() {
      freeGroup(root)
      if (launch) freeGroup(launch)
      if (flash) freeGroup(flash)
      for (const e of extra) freeGroup(e)
    },
  }
}

// ---- Bolts ----

/** Light Hex: a hot core inside a swirling shell in the charge's colour, framed by a spinning hexagon of runes. */
export function lightHex(t0: number, full: boolean, color: string): Sig {
  const col = C(color)
  const g = new THREE.Group()
  const core = new THREE.Mesh(SPHERE, swirl(0xffffff, 0.9, 2, 5))
  core.scale.setScalar(0.14)
  const shell = new THREE.Mesh(SPHERE, swirl(col.getHex(), 1, 2.4, 4))
  shell.scale.setScalar(0.3)
  const face = new THREE.Group()
  const hex = new THREE.Mesh(HEX, rune(col.getHex(), 6))
  hex.scale.setScalar(0.62)
  const ring = new THREE.Mesh(DISC, rune(col.getHex(), 18))
  ring.scale.setScalar(0.42)
  face.add(hex, ring)
  g.add(core, shell, face)
  if (full) g.add(kit.coverMesh(0.4))
  const shock = { m: null as THREE.Mesh | null }
  return bolt(t0, ENCH_ARRIVE.hex, g, (p, now, dt) => {
    face.lookAt(kit.camera().position)
    hex.rotation.z = now / 110
    ring.rotation.z = -now / 160
    for (let i = trailRate(150, dt); i--; ) glow(tmp.copy(p).add(tmp2.set(rnd(0.3), rnd(0.3), rnd(0.3))), tmp2.set(rnd(0.4), rnd(0.4), rnd(0.4)), Math.random() < 0.3 ? COL.white : col, trailSize(0.18 + Math.random() * 0.1), trailLife(280), now, -1)
    for (let i = trailRate(12, dt); i--; ) dust(tmp.copy(p).addScaledVector(DIR, -0.4), tmp2.set(rnd(0.2), 0.15, rnd(0.2)), col, trailSize(0.4), trailLife(380), now, 0.8)
  }, (now) => {
    shock.m = runeShock(TO, col.getHex(), false, 6)
    for (let i = 0; i < 28; i++) glow(TO, tmp.randomDirection().multiplyScalar(2.5 + Math.random() * 2), i % 3 ? col : COL.white, 0.2, 340, now, -0.5)
  }, (k) => shock.m && growShock(shock.m, k, 1.6, 0.05), 340, 0, [], { color: col.getHex(), halo: 1.4, wake: 0.7 })
}

/** Blight: a lumpy glob of poison wrapped in toxic fumes, dripping as it flies; it splashes into a bubbling pool. */
export function blight(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const blob = new THREE.Mesh(SOLID.glob, PAINTED.ooze)
  blob.scale.setScalar(0.85)
  const fumes = new THREE.Mesh(SPHERE, swirl(0x7be06b, 0.8, 1.4, 3.5))
  fumes.scale.setScalar(0.6)
  g.add(blob, fumes)
  if (full) g.add(kit.coverMesh(0.55))
  const pool = new THREE.Mesh(DISC, own(swirl(0x5fd04a, 1, 0.6, 2)))
  pool.rotation.x = -Math.PI / 2
  pool.position.copy(TARGET_G).setY(0.05)
  pool.visible = false
  const ring = { m: null as THREE.Mesh | null }
  return bolt(t0, ENCH_ARRIVE.blight, g, (p, now, dt) => {
    const w = 1 + Math.sin(now / 60) * 0.08
    blob.scale.set(0.85 * w, 0.85 / w, 0.85 * w)
    blob.rotation.x += dt * 2
    blob.rotation.y += dt * 1.3
    for (let i = trailRate(80, dt); i--; ) dust(tmp.copy(p).add(tmp2.set(rnd(0.35), -0.25, rnd(0.35))), tmp2.set(rnd(0.2), -0.3, rnd(0.2)), Math.random() < 0.5 ? COL.blight : COL.blightDark, trailSize(0.24), trailLife(650), now, 0, 6)
    for (let i = trailRate(22, dt); i--; ) dust(tmp.copy(p).addScaledVector(DIR, -0.6), tmp2.set(rnd(0.3), 0.25, rnd(0.3)), COL.blightDark, trailSize(0.7), trailLife(700), now, 1.2)
    for (let i = trailRate(70, dt); i--; ) glow(tmp.copy(p).addScaledVector(DIR, -0.4).add(tmp2.set(rnd(0.5), rnd(0.5), rnd(0.5))), tmp2.set(rnd(0.3), 0.3, rnd(0.3)), COL.bile, trailSize(0.22), trailLife(380), now, -0.8)
  }, (now) => {
    layer().add(pool)
    pool.visible = true
    ring.m = runeShock(tmp.copy(TARGET_G).setY(0.07), 0x7be06b, true, 9)
    for (let i = 0; i < 46; i++) dust(TO, tmp.randomDirection().multiplyScalar(2.6).setY(1 + Math.random() * 2), i % 2 ? COL.blight : COL.blightDark, 0.3, 900, now, 0, 6)
    for (let i = 0; i < 28; i++) dust(tmp2.copy(TARGET_G).add(tmp.set(rnd(2.4), 0.2, rnd(2.4))), tmp.set(rnd(0.3), 0.5, rnd(0.3)), COL.blightDark, 0.9, 1100, now, 0.8)
  }, (k) => {
    if (ring.m) growShock(ring.m, k, 2.4, 0.02)
    pool.scale.setScalar(0.4 + easeOut(k * 2) * 1.6)
    setOp(pool, 1 - k)
  }, 700, 0, [pool], { color: 0x7be06b, halo: 2.2, wake: 1.2, face: true, debris: COL.blightDark })
}

/** Expose: a faceted cyan crystal spear with frost-light around it; it shatters a rune circle on them. */
export function expose(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const spear = new THREE.Mesh(SOLID.crystal, PAINTED.gem)
  spear.scale.setScalar(0.9)
  const aura = new THREE.Mesh(SPHERE, swirl(0x63d2ff, 0.7, 2.5, 4))
  aura.scale.set(0.3, 0.3, 0.95)
  g.add(spear, aura)
  if (full) g.add(kit.coverMesh(0.45))
  const ring = { m: null as THREE.Mesh | null }
  return bolt(t0, ENCH_ARRIVE.expose, g, (p, now, dt) => {
    faceTo(g, TO)
    spear.rotation.z = now / 140
    for (let i = trailRate(130, dt); i--; ) glow(tmp.copy(p).addScaledVector(DIR, -0.7).add(tmp2.set(rnd(0.25), rnd(0.25), rnd(0.25))), tmp2.set(0, 0, 0), Math.random() < 0.4 ? COL.white : COL.expose, trailSize(0.15), trailLife(460), now, -0.3)
    // A spiral of glints winding round its flight.
    const a = now / 45
    for (let i = trailRate(40, dt); i--; ) glow(tmp.copy(p).add(tmp2.set(Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0)), tmp2.set(0, 0, 0), COL.expose, trailSize(0.12), trailLife(300), now)
  }, (now) => {
    ring.m = runeShock(TO, 0x63d2ff, false, 8)
    for (let i = 0; i < 36; i++) glow(TO, tmp.randomDirection().multiplyScalar(4 + Math.random() * 2), i % 2 ? COL.expose : COL.white, 0.16, 420, now, -0.2, 2)
  }, (k) => ring.m && growShock(ring.m, k, 2.1, -0.04), 420, 0, [], { color: 0x63d2ff, halo: 1.8, wake: 0.8, debris: COL.expose })
}

/** Hex Bomb: a riveted iron bomb with red runes, tumbling in a high lob with its fuse spitting sparks. */
export function hexBomb(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const bomb = new THREE.Mesh(SOLID.hexbomb, PAINTED.iron)
  bomb.scale.setScalar(0.75)
  const heat = new THREE.Mesh(SPHERE, swirl(0xff5f6d, 0.55, 1.5, 3))
  heat.scale.setScalar(0.5)
  g.add(bomb, heat)
  if (full) g.add(kit.coverMesh(0.5))
  return bolt(t0, ENCH_ARRIVE.bomb, g, (p, now, dt) => {
    bomb.rotation.x += dt * 5
    bomb.rotation.z += dt * 2
    const fuse = tmp2.set(0, 0.55, 0).applyQuaternion(bomb.quaternion).add(p)
    for (let i = trailRate(110, dt); i--; ) glow(fuse, tmp.set(rnd(1.8), 0.8 + Math.random(), rnd(1.8)), Math.random() < 0.5 ? COL.ember : COL.white, trailSize(0.13), trailLife(260), now, 0, 2)
    for (let i = trailRate(18, dt); i--; ) dust(tmp.copy(p).addScaledVector(DIR, -0.5), tmp2.set(rnd(0.2), 0.3, rnd(0.2)), COL.smoke, trailSize(0.5), trailLife(600), now, 0.8)
  }, (now) => {
    for (let i = 0; i < 18; i++) glow(TO, tmp.randomDirection().multiplyScalar(2), COL.ember, 0.18, 260, now)
  }, () => {}, 100, 2.6, [], { color: 0xff5f6d, halo: 1.8, wake: 0.9, debris: COL.ember })
}

/** The Hex Bomb going off: a ball of licking fire, a rune circle scorched on the ground, sparks and smoke. */
export function bombPop(t0: number, full: boolean): Sig {
  const ball = new THREE.Mesh(SPHERE, own(BLAST))
  const core = new THREE.Mesh(SPHERE, own(swirl(0xffd0a0, 1.2, 3, 4)))
  ball.position.copy(TO)
  core.position.copy(TO)
  layer().add(ball, core)
  const scorch = runeShock(tmp.copy(TARGET_G).setY(0.08), 0xff5f6d, true, 6)
  const T = ENCH_ARRIVE.pop
  let blown = false
  return {
    t0,
    update(now) {
      const k = now - t0
      if (k >= T && !blown) {
        blown = true
        const n = full ? 100 : 80
        for (let i = 0; i < n; i++) glow(TO, tmp.randomDirection().multiplyScalar(3 + Math.random() * 4), i % 3 ? COL.fury : COL.ember, 0.36, 520, now, -0.5, 1.5)
        for (let i = 0; i < 30; i++) dust(TO, tmp.randomDirection().multiplyScalar(2.2), COL.smoke, 1.1, 1100, now, 1, -0.3)
        for (let i = 0; i < 20; i++) dust(tmp2.copy(TARGET_G).add(tmp.set(rnd(1), 0.1, rnd(1))), tmp.randomDirection().setY(0).multiplyScalar(4), COL.smoke, 0.8, 800, now, 0.8)
      }
      const f = clamp01((k - T) / 480)
      ball.visible = core.visible = scorch.visible = k >= T
      ball.scale.setScalar(0.5 + easeOut(f) * 2.4)
      ball.rotation.y = f * 2
      core.scale.setScalar(0.3 + easeOut(f) * 1.3)
      setOp(ball, 1 - f * f)
      setOp(core, 1 - clamp01(f * 1.6))
      growShock(scorch, f, 3.4, 0.03)
      return k < T + 520
    },
    dispose() {
      freeGroup(ball)
      freeGroup(core)
      freeGroup(scorch)
    },
  }
}

/** Jinx: a carved violet crescent spinning edge over edge in a shroud of dark wisps; on them the light is sucked in. */
export function jinx(t0: number, full: boolean): Sig {
  const g = new THREE.Group()
  const moon = new THREE.Mesh(SOLID.crescent, PAINTED.gem)
  moon.scale.setScalar(1.2)
  const wisp = new THREE.Mesh(SPHERE, swirl(0x8a5ad8, 0.7, 1.8, 3))
  wisp.scale.setScalar(0.55)
  g.add(moon, wisp)
  if (full) g.add(kit.coverMesh(0.5))
  const ring = { m: null as THREE.Mesh | null }
  return bolt(t0, ENCH_ARRIVE.jinx, g, (p, now, dt) => {
    g.lookAt(kit.camera().position)
    moon.rotation.y = 0
    moon.rotation.z = -now / 110
    for (let i = trailRate(110, dt); i--; ) dust(tmp.copy(p).add(tmp2.set(rnd(0.6), rnd(0.6), rnd(0.6))), tmp2.set(rnd(0.2), -0.6, rnd(0.2)), Math.random() < 0.5 ? COL.veil : COL.veilDark, trailSize(0.3), trailLife(600), now, 0.3)
    for (let i = trailRate(30, dt); i--; ) glow(tmp.copy(p).add(tmp2.set(rnd(0.8), rnd(0.8), rnd(0.8))), tmp2.set(0, 0, 0), COL.veil, trailSize(0.14), trailLife(400), now)
  }, (now) => {
    ring.m = runeShock(TO, 0xb58cff, false, 7)
    for (let i = 0; i < 40; i++) {
      tmp.randomDirection().multiplyScalar(1.8)
      glow(tmp2.copy(TO).add(tmp), tmp.multiplyScalar(-3), COL.veil, 0.24, 500, now)
    }
  }, (k) => {
    if (!ring.m) return
    ring.m.scale.setScalar(2.4 * (1 - easeOut(k)) + 0.1)
    ring.m.rotateZ(0.08)
    setOp(ring.m, 1 - k)
  }, 460, 0, [], { color: 0xb58cff, halo: 2, wake: 1.1 })
}

/** Which Enchanter effect a bolt gets (null: none, the plain ball). */
export function enchanterSig(el: string, shape: string, full: boolean, color: string): { sig: Sig; arrive: number } | null {
  const mk = (sig: Sig, k: keyof typeof ENCH_ARRIVE) => ({ sig, arrive: ENCH_ARRIVE[k] })
  if (shape === 'line') return mk(lightHex(0, full, color), 'hex')
  if (shape === 'bomb_pop') return mk(bombPop(0, full), 'pop')
  if (el === 'blight') return mk(blight(0, full), 'blight')
  if (el === 'ward') return mk(expose(0, full), 'expose')
  if (el === 'fury') return mk(hexBomb(0, full), 'bomb')
  if (el === 'veil') return mk(jinx(0, full), 'jinx')
  return null
}

// ---- Statuses on a wizard (world space) ----

/** Status particles: a size up on the spells' own (they're seen at fight distance). */
const puff = (pool: 'glow' | 'dust', at: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, size: number, life: number, now: number, grow = 0, grav = 0) => mote(pool, at, v, c, size * 1.8, life, now, grow, grav)
const BODY = new THREE.SphereGeometry(1, 20, 14)

/** One wizard's Enchanter statuses: Doom's clock, a stuck Hex Bomb, Expose's crystals, Jinx's chain, Blight's pool,
 *  the caster's own buffs (Blood Rage, Siphon, Purge) and Hasten's flash. Call update every frame. */
export class EnchanterStatus {
  readonly g = new THREE.Group()
  private clock = new THREE.Group()
  private hand: THREE.Mesh
  private dial: THREE.Mesh
  private bomb = new THREE.Group()
  private bombHeat: THREE.Mesh
  private shards = new THREE.Group()
  private exposeRing: THREE.Mesh
  private shackle: THREE.Mesh
  private pool: THREE.Mesh
  private rageAura: THREE.Mesh
  private rageRing: THREE.Mesh
  private siphonRing: THREE.Mesh
  private purgeRing: THREE.Mesh
  private hasten: THREE.Mesh
  private hastenAt = -1e9
  private was = { doom: 0, rage: 0, siphon: 0, purge: 0, bomb: 0, t: 0 }
  private sweep: THREE.Mesh
  private sweepAt = -1e9

  constructor() {
    // Doom: Blender's gold clock frame over a dark dial of turning runes; its hand sweeps once over the 3 s.
    this.dial = new THREE.Mesh(DISC, own(rune(0xffd166, 12)))
    this.dial.scale.setScalar(0.68)
    const back = new THREE.Mesh(DISC, fade(0x1a1204, false))
    ;(back.material as THREE.MeshBasicMaterial).opacity = 0.7
    back.scale.setScalar(0.8)
    back.position.z = -0.02
    this.hand = new THREE.Mesh(SOLID.clockhand, PAINTED.gem)
    this.hand.position.z = 0.05
    this.clock.add(back, this.dial, new THREE.Mesh(SOLID.clock, PAINTED.steel), this.hand)
    this.clock.position.y = 4.3
    // Hex Bomb: the riveted bomb by their shoulder, heat swirling round it.
    this.bombHeat = new THREE.Mesh(SPHERE, own(swirl(0xff5f6d, 0.8, 2, 3)))
    this.bomb.add(new THREE.Mesh(SOLID.hexbomb, PAINTED.iron), this.bombHeat)
    this.bomb.position.set(0.95, 2.6, 0)
    // Expose: three crystals circling the chest, points in, over a turning rune circle.
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(SOLID.crystal, PAINTED.gem)
      const a = (i / 3) * Math.PI * 2
      s.position.set(Math.sin(a) * 1.05, 0, Math.cos(a) * 1.05)
      s.scale.setScalar(0.5)
      s.lookAt(0, 0, 0)
      this.shards.add(s)
    }
    this.shards.position.y = 1.9
    this.exposeRing = new THREE.Mesh(DISC, own(rune(0x63d2ff, 8)))
    this.exposeRing.rotation.x = -Math.PI / 2
    this.exposeRing.scale.setScalar(1.3)
    // Jinx: a chain round the waist.
    this.shackle = new THREE.Mesh(SOLID.shackle, PAINTED.iron)
    this.shackle.scale.setScalar(0.78)
    // Blight: a bubbling green pool at the feet.
    this.pool = new THREE.Mesh(DISC, own(swirl(0x5fd04a, 0.9, 0.5, 2.2)))
    this.pool.rotation.x = -Math.PI / 2
    this.pool.position.y = 0.04
    this.pool.scale.setScalar(1.2)
    // Blood Rage: a red heat haze round the body and a rune circle under it.
    this.rageAura = new THREE.Mesh(BODY, own(swirl(0xff3b4a, 0.5, 2.2, 2.4)))
    this.rageAura.scale.set(1.0, 1.9, 1.0)
    this.rageAura.position.y = 1.7
    this.rageRing = new THREE.Mesh(DISC, own(rune(0xff5f6d, 6)))
    this.rageRing.rotation.x = -Math.PI / 2
    this.rageRing.position.y = 0.06
    this.rageRing.scale.setScalar(1.25)
    // Siphon: a green rune circle at the chest that life spirals into.
    this.siphonRing = new THREE.Mesh(DISC, own(rune(0x7be06b, 10)))
    this.siphonRing.rotation.x = -Math.PI / 2
    this.siphonRing.scale.setScalar(1.0)
    // Purge: an orange rune circle held at chest height until the next hit.
    this.purgeRing = new THREE.Mesh(DISC, own(rune(0xff8a3d, 12)))
    this.purgeRing.rotation.x = -Math.PI / 2
    this.purgeRing.scale.setScalar(0.9)
    // Hasten: a gold clock circle that whirls out from them when their clocks jump ahead.
    this.hasten = new THREE.Mesh(DISC, own(rune(0xffd166, 12)))
    // A ring sweeping up the body when a buff starts (and when a Doom clock is broken).
    this.sweep = new THREE.Mesh(DISC, own(rune(0xffffff, 12)))
    this.sweep.rotation.x = -Math.PI / 2
    this.g.add(this.clock, this.bomb, this.shards, this.exposeRing, this.shackle, this.pool, this.rageAura, this.rageRing, this.siphonRing, this.purgeRing, this.hasten, this.sweep)
    this.hideAll()
  }

  private hideAll() {
    for (const c of this.g.children) c.visible = false
  }

  update(hx: HexView | undefined, exposedMs: number, feet: THREE.Vector3, cam: THREE.Camera, doomMs: number, now: number, dt: number) {
    this.g.position.copy(feet)
    if (!hx) {
      this.hideAll()
      return
    }
    const ring = (r: number, y0: number, y1: number) => {
      const a = Math.random() * Math.PI * 2
      const rr = r * (0.75 + Math.random() * 0.35)
      return tmp.set(feet.x + Math.cos(a) * rr, feet.y + y0 + Math.random() * (y1 - y0), feet.z + Math.sin(a) * rr)
    }
    const n = (perSec: number) => kit.count(perSec, dt)

    // Hasten: a clock jumped ahead by more than this frame's time.
    const step = (now - this.was.t) + 400
    if ((this.was.doom - hx.doom > step && hx.doom > 0) || (this.was.bomb - hx.bomb > step && hx.bomb > 0)) this.hastenAt = now
    const h = (now - this.hastenAt) / 700
    this.hasten.visible = h < 1
    if (h < 1) {
      this.hasten.position.y = 2
      this.hasten.lookAt(cam.position)
      this.hasten.rotateZ(-h * 9)
      this.hasten.scale.setScalar(0.8 + easeOut(h) * 2.4)
      setOp(this.hasten, 1 - h)
      for (let i = n(120); i--; ) {
        const a = Math.random() * Math.PI * 2
        puff('glow', tmp2.set(feet.x + Math.cos(a) * 1.4, feet.y + 0.6 + Math.random() * 3, feet.z + Math.sin(a) * 1.4), tmp.set(-Math.sin(a) * 5, 0, Math.cos(a) * 5), COL.time, 0.14, 260, now)
      }
    }

    // Doom.
    this.clock.visible = hx.doom > 0
    if (hx.doom > 0) {
      const left = clamp01(hx.doom / Math.max(doomMs, 1))
      this.clock.lookAt(cam.position)
      this.hand.rotation.z = -(1 - left) * Math.PI * 2
      this.dial.rotation.z = now / 2000
      const late = hx.doom < 1000
      const beat = late ? 1 + Math.max(0, Math.sin(now / 70)) * 0.12 : 1
      this.clock.scale.setScalar(0.7 * easeOut((doomMs - hx.doom) / 250) * beat)
      setOp(this.dial, late ? 0.6 + 0.4 * Math.max(0, Math.sin(now / 70)) : 0.7)
      for (let i = n(12); i--; ) puff('glow', tmp2.copy(feet).add(tmp.set(rnd(1.4), 4.3 + rnd(1.4), rnd(1.4))), tmp.set(0, -0.3, 0), late ? COL.verdict : COL.time, 0.14, 700, now)
    } else if (this.was.doom > 0) {
      const at = tmp2.copy(feet).setY(feet.y + 4.3)
      for (let i = 0; i < 36; i++) puff('glow', at, tmp.randomDirection().multiplyScalar(3), i % 2 ? COL.time : COL.white, 0.18, 450, now)
      this.sweepAt = now
      ;(this.sweep.material as THREE.ShaderMaterial).uniforms.uCol.value.setHex(0xffd166)
    }

    // Hex Bomb: pulses faster as the fuse runs down, swells as hits add to it.
    this.bomb.visible = hx.bomb > 0
    if (hx.bomb > 0) {
      const speed = 3 + (1 - clamp01(hx.bomb / 5000)) * 14
      const swell = 0.5 + clamp01(hx.bombDmg / 48) * 0.45
      const born = this.was.bomb ? 1 : 0.2
      this.bomb.scale.setScalar(swell * born)
      this.bomb.rotation.y = now / 1400
      const beat = Math.max(0, Math.sin((now / 1000) * speed * Math.PI))
      this.bombHeat.scale.setScalar(0.48 + beat * 0.14)
      setOp(this.bombHeat, 0.6 + beat * 0.6)
      const fuse = tmp2.set(0.95, 2.6 + 0.6 * swell, 0).add(feet)
      for (let i = n(44); i--; ) puff('glow', fuse, tmp.set(rnd(1.4), 0.8 + Math.random(), rnd(1.4)), Math.random() < 0.5 ? COL.ember : COL.white, 0.12, 240, now, 0, 2)
      for (let i = n(4); i--; ) puff('dust', fuse, tmp.set(rnd(0.2), 0.6, rnd(0.2)), COL.smoke, 0.3, 700, now, 0.6)
    }

    // Expose: crystals turning round them, a rune circle on the ground.
    this.shards.visible = this.exposeRing.visible = exposedMs > 0
    if (exposedMs > 0) {
      this.shards.rotation.y = now / 900
      this.shards.position.y = 1.9 + Math.sin(now / 400) * 0.08
      this.exposeRing.position.y = 0.05
      this.exposeRing.rotation.z = -now / 1600
      setOp(this.exposeRing, 0.75)
      for (let i = n(8); i--; ) puff('glow', ring(1.05, 1.5, 2.3), tmp2.set(0, 0, 0), COL.expose, 0.13, 500, now)
    }

    // Blight: a pool at the feet, bubbles and green drips.
    this.pool.visible = hx.blight > 0
    if (hx.blight > 0) {
      setOp(this.pool, 0.8)
      for (let i = n(12); i--; ) puff('dust', ring(0.65, 0.1, 0.4), tmp2.set(rnd(0.15), 0.6, rnd(0.15)), COL.blight, 0.28, 1100, now, 0.5)
      for (let i = n(9); i--; ) puff('dust', ring(0.55, 1.2, 2.6), tmp2.set(0, -0.2, 0), COL.blightDark, 0.18, 650, now, 0, 5)
      for (let i = n(6); i--; ) puff('dust', ring(0.9, 0.02, 0.1), tmp2.set(rnd(0.3), 0.15, rnd(0.3)), COL.blightDark, 0.7, 1200, now, 0.6)
    }

    // Jinx: a chain round the waist, sagging and turning, the strength draining down off them.
    this.shackle.visible = hx.jinxed
    if (hx.jinxed) {
      this.shackle.position.y = 1.35 + Math.sin(now / 300) * 0.05
      this.shackle.rotation.set(Math.sin(now / 500) * 0.18, now / 900, Math.cos(now / 600) * 0.12)
      for (let i = n(20); i--; ) puff('dust', ring(0.6, 1.4, 2.6), tmp2.set(rnd(0.1), -0.9, rnd(0.1)), Math.random() < 0.5 ? COL.veil : COL.veilDark, 0.24, 900, now)
    }

    // Blood Rage: a red heat haze, a turning rune circle, flames off the shoulders and embers off the ground.
    this.rageAura.visible = this.rageRing.visible = hx.rage > 0
    if (hx.rage > 0) {
      const pulse = 0.75 + Math.sin(now / 160) * 0.2
      setOp(this.rageAura, pulse)
      this.rageRing.rotation.z = now / 700
      setOp(this.rageRing, pulse)
      for (let i = n(40); i--; ) puff('glow', ring(0.55, 1.6, 2.8), tmp2.set(rnd(0.3), 1.4 + Math.random(), rnd(0.3)), Math.random() < 0.6 ? COL.fury : COL.ember, 0.3, 420, now, -0.5)
      for (let i = n(14); i--; ) puff('glow', ring(1.1, 0.02, 0.1), tmp2.set(rnd(0.2), 1 + Math.random(), rnd(0.2)), COL.fury, 0.18, 600, now)
    }

    // Siphon: green life spiralling in to a rune circle at the chest.
    this.siphonRing.visible = hx.siphon > 0
    if (hx.siphon > 0) {
      this.siphonRing.position.y = 1.9
      this.siphonRing.rotation.z = -now / 500
      setOp(this.siphonRing, 0.7 + Math.sin(now / 200) * 0.2)
      for (let i = n(30); i--; ) {
        const a = Math.random() * Math.PI * 2
        const from = tmp2.set(feet.x + Math.cos(a) * 1.9, feet.y + 0.6 + Math.random() * 2.4, feet.z + Math.sin(a) * 1.9)
        const v = tmp.set(feet.x - from.x, feet.y + 1.9 - from.y, feet.z - from.z).multiplyScalar(1.6)
        v.x += -Math.sin(a) * 1.4
        v.z += Math.cos(a) * 1.4
        puff('glow', from, v, Math.random() < 0.3 ? COL.white : COL.blight, 0.16, 600, now)
      }
    }

    // Purge: an orange rune circle held round the chest until the next hit, light rising off it.
    this.purgeRing.visible = hx.purge > 0
    if (hx.purge > 0) {
      this.purgeRing.position.y = 2.1 + Math.sin(now / 350) * 0.08
      this.purgeRing.rotation.z = now / 450
      setOp(this.purgeRing, 0.8)
      for (let i = n(16); i--; ) puff('glow', ring(0.85, 2.0, 2.2), tmp2.set(0, 0.6, 0), Math.random() < 0.3 ? COL.white : COL.verdict, 0.15, 600, now)
    }

    // A buff starting: a rune circle sweeps up the body.
    const start = (k: 'rage' | 'siphon' | 'purge', col: number) => {
      if (hx[k] > 0 && !this.was[k]) {
        this.sweepAt = now
        ;(this.sweep.material as THREE.ShaderMaterial).uniforms.uCol.value.setHex(col)
      }
    }
    start('rage', 0xff5f6d)
    start('siphon', 0x7be06b)
    start('purge', 0xff8a3d)
    const s = (now - this.sweepAt) / 650
    this.sweep.visible = s < 1
    if (s < 1) {
      this.sweep.position.y = 0.1 + easeOut(s) * 3.4
      this.sweep.scale.setScalar(1.5 - s * 0.6)
      this.sweep.rotation.z = s * 4
      setOp(this.sweep, 1 - s)
    }
    this.was = { doom: hx.doom, rage: hx.rage, siphon: hx.siphon, purge: hx.purge, bomb: hx.bomb, t: now }
  }

  dispose() {
    freeGroup(this.g)
  }
}
