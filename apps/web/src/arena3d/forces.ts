// Two effects that belong to a wizard rather than a spell (Dec 12):
// - Ki: the energy that gathers while a Slow spell is held. An aura climbs round the wizard, embers rise through it,
//   rings close in on its feet, and an orb swells between its hands. All of it grows with the hold (combat.ts lobDmg).
// - The air wall: a parry's two-hand push throws up a curved sheet of rushing air in front of the wizard.
// Both are built once per wizard and only shown while in use, so nothing compiles mid-fight.
import * as THREE from 'three'

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`
const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

/** A flame-shaped sheath: wide at the feet, drawn up to licking tips, hollow enough to see the wizard through. */
const AURA_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float t, k, a;
  uniform vec3 color;
  ${NOISE}
  void main() {
    float y = vUv.y, x = abs(vUv.x - 0.5) * 2.0;
    float up = t * (1.6 + k * 1.4);
    float n = noise(vec2(vUv.x * 7.0, y * 4.0 - up * 2.0)) * 0.65 + noise(vec2(vUv.x * 15.0, y * 8.0 - up * 3.6)) * 0.35;
    float top = 1.0 - smoothstep(0.35, 1.0, y + (n - 0.5) * 0.5);
    float edge = (0.52 + 0.22 * sin(min(y * 2.6, 1.6))) * (1.0 - y * y * 0.55) + (n - 0.5) * (0.18 + y * 0.5);
    float body = smoothstep(edge, edge - 0.34, x);
    float rim = smoothstep(0.42, 0.0, abs(x - edge + 0.16));
    float foot = smoothstep(0.0, 0.07, y);
    float glow = (body * 0.14 + rim * (0.34 + n * 0.5)) * top * foot;
    vec3 c = mix(color, vec3(1.0), smoothstep(0.75, 1.25, rim * (0.45 + n)) * (0.12 + 0.2 * k));
    gl_FragColor = vec4(c, clamp(glow * a, 0.0, 1.0));
    #include <colorspace_fragment>
  }`

const EMBERS = 18
const EMBER_GEO = new THREE.OctahedronGeometry(0.06, 0)
const ORB_GEO = new THREE.IcosahedronGeometry(1, 2)
const CLOSE_GEO = new THREE.RingGeometry(0.94, 1, 32)
const AURA_GEO = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
const WHITE = new THREE.Color(1, 1, 1)

export function makeKi(scene: THREE.Scene, halo: THREE.Texture) {
  const add = (color = 0xffffff, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })
  const u = { t: { value: 0 }, k: { value: 0 }, a: { value: 0 }, color: { value: new THREE.Color() } }
  const auraMat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: AURA_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  const aura = new THREE.Mesh(AURA_GEO, auraMat)
  const emberMat = add()
  const embers = new THREE.InstancedMesh(EMBER_GEO, emberMat, EMBERS)
  embers.frustumCulled = false
  const ringMats = [add(), add()]
  const rings = ringMats.map((rm) => {
    const r = new THREE.Mesh(CLOSE_GEO, rm)
    r.rotation.x = -Math.PI / 2
    return r
  })
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })
  const core = new THREE.Mesh(ORB_GEO, coreMat)
  core.renderOrder = 2 // white-hot, over its coloured shell
  const shellMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false })
  const shell = new THREE.Mesh(ORB_GEO, shellMat)
  const glowMat = new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  const glow = new THREE.Sprite(glowMat)
  const root = new THREE.Group()
  root.add(aura, embers, ...rings, core, shell, glow)
  root.visible = false
  scene.add(root)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  const c = new THREE.Color()
  let shown = 0 // eases in and out, so letting go never blinks off
  let held = 0
  return {
    root,
    /** `pull` 0..1 through the hold (0: not holding). `feet`: where the wizard stands; `hands`: where the orb sits. */
    update(pull: number, color: string, feet: THREE.Vector3, hands: THREE.Vector3, height: number, cam: THREE.Camera, t: number, dt: number) {
      shown += ((pull > 0 ? 1 : 0) - shown) * Math.min(1, dt * (pull > 0 ? 10 : 7))
      if (pull > 0) {
        held = pull
        c.set(color)
      }
      root.visible = shown > 0.02
      if (!root.visible) return
      const full = held >= 1
      u.t.value = t
      u.k.value = held
      u.a.value = shown * (0.55 + 0.75 * held)
      u.color.value.copy(c)
      // The aura stands behind the wizard as the camera sees it, so the body stays dark and clear against it.
      p.set(feet.x - cam.position.x, 0, feet.z - cam.position.z).normalize()
      aura.position.copy(feet).addScaledVector(p, 0.75)
      aura.rotation.y = Math.atan2(-p.x, -p.z)
      const grow = 0.75 + 0.45 * held
      aura.scale.set(4.6 * grow, (height + 1.3) * grow, 1)
      emberMat.color.copy(c).lerp(WHITE, 0.35)
      emberMat.opacity = shown
      const n = Math.round(6 + (EMBERS - 6) * held)
      embers.count = n
      for (let i = 0; i < n; i++) {
        const life = (t * (0.7 + 0.5 * held) + i * 0.618) % 1
        const a = i * 2.4 + life * 1.6
        const r = 1.35 - life * 0.45
        p.set(feet.x + Math.cos(a) * r, life * (height + 0.4), feet.z + Math.sin(a) * r)
        s.set(1, 1 + 2.6 * held, 1).multiplyScalar(Math.sin(life * Math.PI) * 1.2)
        embers.setMatrixAt(i, m.compose(p, q, s))
      }
      embers.instanceMatrix.needsUpdate = true
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i]
        const life = (t * 1.1 + i * 0.5) % 1
        ring.position.set(feet.x, 0.07, feet.z)
        ring.scale.setScalar(2.9 - 2 * life)
        ringMats[i].color.copy(c)
        ringMats[i].opacity = shown * Math.sin(life * Math.PI) * (0.4 + 0.6 * held)
      }
      const size = shown * (0.11 + 0.27 * held) * (1 + 0.05 * Math.sin(t * 14))
      core.position.copy(hands)
      core.scale.setScalar(size * (full ? 0.7 : 0.5))
      shell.position.copy(hands)
      shell.scale.setScalar(size)
      shellMat.color.copy(c)
      glow.position.copy(hands)
      glow.scale.setScalar(size * 4.2)
      glowMat.color.copy(c).multiplyScalar(0.7)
    },
    dispose() {
      root.removeFromParent()
      auraMat.dispose()
      emberMat.dispose()
      ringMats[0].dispose()
      ringMats[1].dispose()
      coreMat.dispose()
      shellMat.dispose()
      glowMat.dispose()
    },
  }
}
export type Ki = ReturnType<typeof makeKi>

/** Streaks of air rushing out from the palms across a curved sheet; a caught spell ripples it white. */
const AIR_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float life, hit;
  ${NOISE}
  void main() {
    vec2 d = (vUv - 0.5) * 2.0;
    float r = length(d), a = atan(d.y, d.x);
    float front = min(1.0, life * 3.4); // it spreads from the palms, then thins out
    float fade = 1.0 - smoothstep(0.35, 1.0, life);
    float sw = a * 3.0 + r * 3.5 - life * 5.0; // the streaks swirl
    float s1 = noise(vec2(sin(sw) * 2.2 + 7.0, r * 5.0 - life * 11.0));
    float s2 = noise(vec2(cos(sw) * 3.0 + 3.0, r * 8.0 - life * 15.0));
    float streak = smoothstep(0.5, 0.86, s1 * 0.6 + s2 * 0.5);
    float inside = smoothstep(front, front - 0.25, r) * (1.0 - smoothstep(0.86, 1.0, r));
    float rim = smoothstep(0.11, 0.0, abs(r - front * 0.9));
    float ripple = hit * smoothstep(0.09, 0.0, abs(r - life * 1.5)) * (1.0 - life);
    float torn = mix(smoothstep(life * 1.1 - 0.15, life * 1.1 + 0.15, s1), 1.0, hit); // a miss tears apart
    float alpha = ((0.14 + streak * 0.75) * inside + rim * 0.75 + ripple) * fade * torn * mix(0.6, 1.0, hit);
    vec3 c = mix(vec3(0.55, 0.64, 0.72), mix(vec3(0.62, 0.9, 1.0), vec3(1.0), streak * 0.6 + ripple), hit);
    gl_FragColor = vec4(c, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }`
const AIR_R = 2.5
// A square patch of a sphere, centred on the wizard's front (its local -z).
const AIR_GEO = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 18, 18)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i) * 2.1
    const b = pos.getY(i) * 1.7
    pos.setXYZ(i, Math.sin(a) * Math.cos(b) * AIR_R, Math.sin(b) * AIR_R, -Math.cos(a) * Math.cos(b) * AIR_R)
  }
  return g
})()
const AIR_MS = { hit: 700, miss: 420 }

export function makeAirWall(parent: THREE.Object3D) {
  const u = { life: { value: 0 }, hit: { value: 1 } }
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: AIR_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(AIR_GEO, mat)
  mesh.position.set(0, 1.75, 0.9)
  mesh.renderOrder = 9
  mesh.visible = false
  parent.add(mesh)
  return {
    /** `at`: when the push landed; `hit`: it caught something. */
    update(at: number | undefined, hit: boolean, now: number) {
      const life = at === undefined ? 1 : (now - at) / (hit ? AIR_MS.hit : AIR_MS.miss)
      mesh.visible = life >= 0 && life < 1
      if (!mesh.visible) return
      u.life.value = life
      u.hit.value = hit ? 1 : 0
      mesh.scale.setScalar(0.8 + 0.3 * Math.sqrt(life))
    },
    dispose() {
      mesh.removeFromParent()
      mat.dispose()
    },
  }
}
export type AirWall = ReturnType<typeof makeAirWall>
