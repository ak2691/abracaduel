// Dev-only mock (Dec 11): 7-element wizard character art pass (wizardModel.ts).
// Lineup of all 7 game elements (Fire, Ice, Water, Earth, Lightning, Angelic, Unholy), mix-and-match customizer for
// robes, hats, patterns, glowing eyes, and cuffed gloves, plus Charge/Draw/Push motions and the game's arena camera.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  ELEMS,
  ELEM_NAME,
  EYES,
  GLOVE_STYLES,
  HATS,
  PATTERNS,
  ROBES,
  WizardModel,
  setToon,
  type Elem,
  type GloveStyle,
  type HandPose,
  type Look,
  type Pattern,
} from './wizardModel'

// ---------- 7 elemental palettes & presets ----------
const PALETTES: Record<Elem, [string, string, string]> = {
  F: ['#b8322a', '#ffaa33', '#6b1a16'], // Fire: crimson, ember gold, charred maroon
  I: ['#4c94cc', '#e8f7ff', '#25527d'], // Ice: glacier blue, frost white, deep ice
  W: ['#235eb8', '#7ce0ff', '#153a78'], // Water: ocean blue, seafoam cyan, abyss navy
  E: ['#7d5634', '#d8c06e', '#476636'], // Earth: warm umber, sandstone gold, moss green
  L: ['#4e359e', '#ffe14d', '#2b1c63'], // Lightning: storm indigo, bolt yellow, thunder violet
  A: ['#e8e3d5', '#f0c44d', '#4cb878'], // Angelic: ivory cloth, radiant gold, serene emerald
  U: ['#261f33', '#a864e8', '#482a6b'], // Unholy: shadow slate, cursed violet, dread plum
}

const EYE_COLORS = ['#ffaa33', '#9cf0ff', '#6be8ff', '#e8c65a', '#ffe95c', '#8affb0', '#c87dff', '#ffffff']
const GLOVE_COLORS = ['#6e3f28', '#8c5a38', '#332d40', '#e8e3d5', '#8f3028', '#366494', '#5c3c8a', '#557044']

const pal = (el: Elem) => {
  const [main, trim, second] = PALETTES[el]
  return { main, trim, second }
}

const PRESETS: [Elem, Look][] = [
  ['F', { robe: 'F', hat: 'F', pattern: 'F', eyes: 'keen', gloveStyle: 'gauntlet', ...pal('F'), eyeColor: '#ffaa33', gloveColor: '#6e3f28' }],
  ['I', { robe: 'I', hat: 'I', pattern: 'I', eyes: 'oval', gloveStyle: 'banded', ...pal('I'), eyeColor: '#9cf0ff', gloveColor: '#e8e3d5' }],
  ['W', { robe: 'W', hat: 'W', pattern: 'W', eyes: 'round', gloveStyle: 'wrapped', ...pal('W'), eyeColor: '#6be8ff', gloveColor: '#366494' }],
  ['E', { robe: 'E', hat: 'E', pattern: 'E', eyes: 'oval', gloveStyle: 'gauntlet', ...pal('E'), eyeColor: '#e8c65a', gloveColor: '#8c5a38' }],
  ['L', { robe: 'L', hat: 'L', pattern: 'L', eyes: 'keen', gloveStyle: 'banded', ...pal('L'), eyeColor: '#ffe95c', gloveColor: '#332d40' }],
  ['A', { robe: 'A', hat: 'A', pattern: 'A', eyes: 'happy', gloveStyle: 'banded', ...pal('A'), eyeColor: '#8affb0', gloveColor: '#e8e3d5' }],
  ['U', { robe: 'U', hat: 'U', pattern: 'U', eyes: 'narrow', gloveStyle: 'wrapped', ...pal('U'), eyeColor: '#c87dff', gloveColor: '#332d40' }],
]

// ---------- page (side-by-side split so the sidebar never covers the 3D scene) ----------
document.body.style.cssText = 'margin:0;height:100vh;display:flex;overflow:hidden;background:#0b0a14;font-family:Rubik,system-ui,sans-serif;color:#eee'
const ui = document.createElement('div')
ui.style.cssText =
  'flex:0 0 300px;height:100vh;box-sizing:border-box;padding:12px;background:#0f0d1a;border-right:2px solid #c9a24b;font-size:14px;line-height:1.35;overflow-y:auto;overscroll-behavior:contain'
document.body.appendChild(ui)
const stage = document.createElement('div')
stage.style.cssText = 'flex:1;min-width:0;height:100vh;position:relative'
document.body.appendChild(stage)
const canvas = document.createElement('canvas')
canvas.style.cssText = 'display:block;width:100%;height:100%'
stage.appendChild(canvas)
const style = document.createElement('style')
style.textContent = `
  .row{display:flex;flex-wrap:wrap;gap:5px;margin:5px 0 9px}
  .row button{padding:5px 9px;border:0;background:#262338;color:#ddd;cursor:pointer;font:600 13px inherit;transition:background .12s,transform .12s}
  .row button:hover{background:#3a3555;transform:translateY(-1px)}
  .row button.on{background:#c9a24b;color:#15121f}
  .row button.sw{width:26px;height:26px;padding:0;border:2px solid #15121f}
  .row button.sw.on{border-color:#fff}
  h3{margin:0 0 1px;font-size:15px}
  .note{color:#a9a7b6;font-size:12.5px;margin:0 0 8px}
  #perf{position:fixed;right:12px;top:12px;font:600 12px ui-monospace,monospace;color:#b8f5b0;background:rgba(0,0,0,.5);padding:4px 7px;white-space:pre}
`
document.head.appendChild(style)
const perfEl = document.createElement('div')
perfEl.id = 'perf'
stage.appendChild(perfEl)

type View = 'lineup' | 'close' | 'arena' | 'hands'
type Motion = 'idle' | 'charge' | 'draw' | 'push'
const state = {
  view: 'lineup' as View,
  motion: 'charge' as Motion,
  sel: 0,
  chargeEl: null as Elem | null, // null = match the wizard's own element
  handPose: 'open' as HandPose, // used when inspecting Hands view
  toon: true,
  spin: false,
}
const looks: Look[] = PRESETS.map(([, l]) => ({ ...l }))

const patLabel = (p: Pattern) => (p === 'plain' ? 'Plain' : ELEM_NAME[p])

function renderUi() {
  const L = looks[state.sel]
  const btn = (g: string, v: string, label: string, on: boolean) => `<button data-g="${g}" data-v="${v}" class="${on ? 'on' : ''}">${label}</button>`
  const sw = (g: string, v: string, on: boolean) =>
    `<button data-g="${g}" data-v="${v}" class="sw ${on ? 'on' : ''}" title="${v}" style="background:${v}"></button>`
  const palOn = ELEMS.find((e) => PALETTES[e][0] === L.main)
  ui.innerHTML = `
    <h3>View</h3>
    <div class="row">${btn('view', 'lineup', 'Lineup (7)', state.view === 'lineup')}${btn('view', 'close', 'Up close', state.view === 'close')}${btn('view', 'arena', 'In the arena', state.view === 'arena')}${btn('view', 'hands', 'Gloved hand', state.view === 'hands')}</div>
    <h3>Element Preset</h3>
    <div class="row">${PRESETS.map(([el], i) => btn('sel', String(i), ELEM_NAME[el], state.sel === i)).join('')}</div>
    <p class="note">${
      state.view === 'lineup'
        ? 'All 7 game elements sharing one uniform shadow-head base model. Click a wizard to pick it; drag to orbit.'
        : state.view === 'arena'
          ? 'Exact game camera: selected wizard is you, next element is the foe.'
          : state.view === 'hands'
            ? 'Close-up on the cuffed cartoon glove & floating charge marker. Drag to orbit from every angle.'
            : 'Drag to orbit, scroll to zoom.'
    }</p>
    <h3>Motion</h3>
    <div class="row">${(['idle', 'charge', 'draw', 'push'] as Motion[]).map((m) => btn('motion', m, m[0].toUpperCase() + m.slice(1), state.motion === m)).join('')}${btn('spin', '', 'Spin', state.spin)}</div>
    <h3>Charge Marker</h3>
    <div class="row">${btn('chargeEl', '', 'Match', state.chargeEl === null)}${ELEMS.map((e) => btn('chargeEl', e, ELEM_NAME[e], state.chargeEl === e)).join('')}</div>
    <p class="note">Floating elemental aura & shape over the charging hand (no ASL hand tracking shown).</p>
    ${state.view === 'hands' ? `<h3>Glove Pose</h3><div class="row">${(['relaxed', 'open', 'point'] as HandPose[]).map((p) => btn('handPose', p, p, state.handPose === p)).join('')}</div>` : ''}
    <h3>Robe</h3><div class="row">${ROBES.map((v) => btn('robe', v, ELEM_NAME[v], L.robe === v)).join('')}</div>
    <h3>Hat</h3><div class="row">${HATS.map((v) => btn('hat', v, ELEM_NAME[v], L.hat === v)).join('')}</div>
    <h3>Robe Pattern</h3><div class="row">${PATTERNS.map((v) => btn('pattern', v, patLabel(v), L.pattern === v)).join('')}</div>
    <h3>Palette</h3><div class="row">${ELEMS.map((e) => btn('pal', e, ELEM_NAME[e], palOn === e)).join('')}</div>
    <h3>Glowing Eyes</h3>
    <div class="row">${EYES.map((v) => btn('eyes', v, v, L.eyes === v)).join('')}</div>
    <div class="row">${EYE_COLORS.map((c) => sw('eyeColor', c, L.eyeColor === c)).join('')}</div>
    <h3>Gloves</h3>
    <div class="row">${GLOVE_STYLES.map((v) => btn('gloveStyle', v, v, L.gloveStyle === v)).join('')}</div>
    <div class="row">${GLOVE_COLORS.map((c) => sw('gloveColor', c, L.gloveColor === c)).join('')}</div>
    <h3>Look</h3><div class="row">${btn('rand', '', 'Randomize', false)}${btn('reset', '', 'Reset preset', false)}${btn('toon', '', state.toon ? 'Shading: toon' : 'Shading: soft', state.toon)}</div>`
}

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
ui.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  const v = b.dataset.v ?? ''
  const L = looks[state.sel]
  const g = b.dataset.g
  let rebuild = false
  switch (g) {
    case 'view':
      state.view = v as View
      setView()
      break
    case 'sel':
      state.sel = Number(v)
      setView()
      break
    case 'motion':
      state.motion = v as Motion
      break
    case 'spin':
      state.spin = !state.spin
      break
    case 'chargeEl':
      state.chargeEl = v ? (v as Elem) : null
      if (state.motion === 'idle') state.motion = 'charge'
      break
    case 'handPose':
      state.handPose = v as HandPose
      break
    case 'robe':
    case 'hat':
    case 'pattern':
    case 'eyes':
    case 'eyeColor':
    case 'gloveColor':
      ;(L as Record<string, unknown>)[g] = v
      rebuild = true
      break
    case 'gloveStyle':
      L.gloveStyle = v as GloveStyle
      rebuild = true
      break
    case 'pal':
      Object.assign(L, pal(v as Elem))
      rebuild = true
      break
    case 'rand':
      Object.assign(L, {
        robe: pick(ROBES),
        hat: pick(HATS),
        pattern: pick(PATTERNS),
        eyes: pick(EYES),
        gloveStyle: pick(GLOVE_STYLES),
        ...pal(pick(ELEMS)),
        eyeColor: pick(EYE_COLORS),
        gloveColor: pick(GLOVE_COLORS),
      })
      rebuild = true
      break
    case 'reset':
      Object.assign(L, PRESETS[state.sel][1])
      rebuild = true
      break
    case 'toon':
      state.toon = !state.toon
      setToon(state.toon)
      for (let i = 0; i < wiz.length; i++) build(i)
      setView()
      break
  }
  if (rebuild) {
    build(state.sel)
    setView()
  }
  renderUi()
})

// ---------- scene (matches arena3d/view.ts lighting & floor) ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1530)
scene.fog = new THREE.Fog(0x1a1530, 28, 76)
scene.add(new THREE.HemisphereLight(0x9a8cff, 0x2a1a10, 1.15))
const sun = new THREE.DirectionalLight(0xffe2b0, 1.4)
sun.position.set(5, 10, 4)
scene.add(sun)
const rim = new THREE.DirectionalLight(0x9ab8ff, 0.65)
rim.position.set(-4, 6, -8)
scene.add(rim)
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x3b3350, roughness: 0.9 }))
floor.rotation.x = -Math.PI / 2
scene.add(floor)
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200)
const controls = new OrbitControls(camera, canvas)
controls.enableDamping = true
controls.autoRotateSpeed = 1.5

const wiz: WizardModel[] = []
const rings: THREE.Mesh[] = []
function build(i: number) {
  const pos = wiz[i]?.root.position.clone()
  const rot = wiz[i]?.root.rotation.y
  wiz[i]?.dispose()
  const w = new WizardModel(looks[i], i + 1)
  w.root.userData.index = i
  if (pos) w.root.position.copy(pos)
  if (rot !== undefined) w.root.rotation.y = rot
  scene.add(w.root)
  wiz[i] = w
  if (!rings[i]) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.1, 40), new THREE.MeshBasicMaterial({ color: 0xc9a24b, transparent: true, opacity: 0.8 }))
    r.rotation.x = -Math.PI / 2
    scene.add(r)
    rings[i] = r
  }
  ;(rings[i].material as THREE.MeshBasicMaterial).color.set(looks[i].trim)
}
PRESETS.forEach((_, i) => build(i))

const N = PRESETS.length
function lineupAt(i: number) {
  // Gentle curved arc for all 7 elemental wizards so every silhouette has breathing room.
  const a = ((i - (N - 1) / 2) / (N - 1)) * 1.48
  return new THREE.Vector3(Math.sin(a) * 10.6, 0, 10.6 - Math.cos(a) * 10.6)
}

function setView() {
  controls.autoRotate = state.spin
  const foe = (state.sel + 1) % N
  wiz.forEach((w, i) => {
    let show = true
    if (state.view === 'lineup') {
      w.root.position.copy(lineupAt(i))
      w.root.rotation.y = Math.atan2(w.root.position.x, w.root.position.z - 16.5) // face camera (-z is front)
    } else if (state.view === 'arena') {
      show = i === state.sel || i === foe
      if (i === state.sel) w.root.position.set(-2.6, 0, 8)
      else w.root.position.set(0.8, 0, -11)
      w.root.rotation.y = i === state.sel ? 0 : Math.PI
    } else {
      show = i === state.sel
      w.root.position.set(0, 0, 0)
      w.root.rotation.y = Math.PI
    }
    w.root.visible = show
    rings[i].visible = show
    rings[i].position.set(w.root.position.x, 0.02, w.root.position.z)
  })
  controls.enabled = state.view !== 'arena'
  if (state.view === 'lineup') {
    camera.fov = 42
    const aspect = Math.max(0.5, stage.clientWidth / Math.max(1, stage.clientHeight))
    const dist = 21.5 * Math.max(1, 1.35 / aspect)
    camera.position.set(0, 4.7, dist)
    controls.target.set(0, 1.9, 2.0)
  } else if (state.view === 'close') {
    camera.fov = 40
    camera.position.set(1.6, 3.0, 6.4)
    controls.target.set(0, 2.0, 0)
  } else if (state.view === 'hands') {
    // Generous 3/4 close-up framing the entire seamless glove (cuff, palm, thumb, fingers) + floating charge marker.
    camera.fov = 36
    camera.position.set(1.58, 2.08, 2.22)
    controls.target.set(0.54, 1.84, 0.86)
  } else {
    camera.fov = 55
    camera.position.set(-0.8, 5.0, 14)
    camera.lookAt(0.2, 2.6, -6)
  }
  camera.updateProjectionMatrix()
  if (controls.enabled) controls.update()
}

// Click a wizard in the lineup to select it.
const ray = new THREE.Raycaster()
let downAt: { x: number; y: number } | null = null
canvas.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }))
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5 || state.view !== 'lineup') return
  const rect = canvas.getBoundingClientRect()
  ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera)
  const hit = ray.intersectObjects(
    wiz.map((w) => w.root),
    true,
  )[0]
  let o: THREE.Object3D | null = hit?.object ?? null
  while (o && o.userData.index === undefined) o = o.parent
  if (o) {
    state.sel = o.userData.index as number
    renderUi()
  }
})

// ---------- motions (wizard frame: front is -z, +x is right hand [1], -x is left charging hand [0]) ----------
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
function idleArm(w: WizardModel, i: 0 | 1, t: number) {
  // Held cleanly outside the bell skirt & hip pouches so sleeves and gloves never clip the robe body.
  const s = i ? 1 : -1
  w.setArm(i, v3(s * 0.72, 1.16 + Math.sin(t * 2 + i) * 0.025, -0.16), v3(s * 0.16, -1, -0.18), v3(-s, 0.12, -0.14))
  w.setPose(i, 'relaxed')
}

function animateWizard(w: WizardModel, i: number, motion: Motion, t: number) {
  const myElem: Elem = state.chargeEl ?? PRESETS[i][0]
  if (state.view === 'hands') {
    // Showcase the seamless gloved hand clearly in front with the chosen pose & floating charge marker.
    idleArm(w, 1, t)
    if (state.handPose === 'point') {
      // Point pose held naturally upward & forward like drawing on camera, with a smooth wrist bend from the forearm.
      w.setArm(0, v3(-0.54, 1.72 + Math.sin(t * 1.6) * 0.015, -0.76), v3(0.08, 0.78, -0.62), v3(0.28, 0.56, -0.78))
    } else {
      w.setArm(0, v3(-0.56, 1.66 + Math.sin(t * 1.6) * 0.015, -0.78), v3(-0.14, 0.24, -0.95), v3(0.06, 0.94, -0.24))
    }
    w.setPose(0, state.handPose)
    w.setCharge(state.handPose === 'open' ? myElem : null, 0)
    return
  }

  if (motion === 'idle') {
    idleArm(w, 0, t)
    idleArm(w, 1, t)
    w.setCharge(null)
  } else if (motion === 'charge') {
    // Left hand held comfortably forward & slightly below chest-level so markers never clip wide hat brims.
    w.setArm(0, v3(-0.56, 1.66 + Math.sin(t * 1.8) * 0.025, -0.78), v3(-0.14, 0.24, -0.95), v3(0.06, 0.94, -0.24))
    w.setPose(0, 'open')
    w.setCharge(myElem, 0)
    idleArm(w, 1, t)
  } else if (motion === 'draw') {
    // Left hand holds the charge; right gloved hand points naturally UPWARD & forward tracing in front of the body.
    w.setArm(0, v3(-0.58, 1.64 + Math.sin(t * 1.8) * 0.02, -0.72), v3(-0.14, 0.24, -0.95), v3(0.06, 0.94, -0.24))
    w.setPose(0, 'open')
    w.setCharge(myElem, 0)
    w.setArm(1, v3(0.52 + Math.sin(t * 2.2) * 0.2, 1.66 + Math.sin(t * 4.4) * 0.14, -0.78), v3(-0.08, 0.78, -0.62), v3(-0.28, 0.56, -0.78))
    w.setPose(1, 'point')
  } else {
    // Push / parry thrust forward with both open gloved hands, cleanly outside the chest.
    w.setCharge(null)
    const k = (t % 1.6) / 1.6
    const thrust = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45
    const e = thrust * thrust * (3 - 2 * thrust)
    for (const hi of [0, 1] as const) {
      const s = hi ? 1 : -1
      w.setArm(hi, v3(s * 0.48, 1.68, -0.46 - e * 0.54), v3(s * 0.05, 1, -0.14), v3(0, 0, -1))
      w.setPose(hi, e > 0.28 ? 'open' : 'relaxed')
    }
  }
}

// ---------- loop ----------
function resize() {
  const w = Math.max(1, stage.clientWidth)
  const h = Math.max(1, stage.clientHeight)
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()
setView()
renderUi()
;(window as unknown as { __scene: THREE.Scene; __cam: THREE.Camera; __wiz: WizardModel[]; __setView: (v: View) => void }).__scene = scene
;(window as unknown as { __cam: THREE.Camera }).__cam = camera
;(window as unknown as { __wiz: WizardModel[] }).__wiz = wiz
;(window as unknown as { __setView: (v: View) => void }).__setView = (v: View) => {
  state.view = v
  setView()
  renderUi()
}

let last = 0
let frames = 0
let since = 0
let worst = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, (now - (last || now)) / 1000)
  if (last) worst = Math.max(worst, now - last)
  last = now
  const t = now / 1000
  controls.autoRotate = state.spin
  if (controls.enabled) controls.update()
  const foe = (state.sel + 1) % N
  wiz.forEach((w, i) => {
    if (!w.root.visible) return
    let m = state.motion
    if (state.view === 'arena' && i === foe) m = 'charge'
    else if (state.view === 'lineup' && m === 'push' && i !== state.sel) m = 'idle'
    animateWizard(w, i, m, t + i * 0.37)
    w.update(t, dt)
  })
  renderer.render(scene, camera)
  frames++
  if (!since) since = now
  if (now - since > 500) {
    perfEl.textContent = `${Math.round((frames * 1000) / (now - since))} fps  slowest ${Math.round(worst)} ms\ndraws ${renderer.info.render.calls}  tris ${renderer.info.render.triangles}`
    frames = 0
    since = now
    worst = 0
  }
}
requestAnimationFrame(frame)
