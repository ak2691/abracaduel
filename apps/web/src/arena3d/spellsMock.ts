// Dev-only mock (Dec 10): the five main elements' charges (light and heavy) in 3D, taken from the 2D art in
// effects.tsx: Fire is a flame-licked ball with embers, Ice a long faceted crystal in cold mist, Water a
// rippling orb with droplets, Earth a tumbling boulder in dust, Lightning a jagged white-hot channel (no ball).
// "Up close" parks one spell in the middle with fake wind, so you can drag around it and see it from any side.
// Cost: geometries and materials are shared per element; trail particles all go through two pooled Points.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { COMBOS, CRACKLE_MATS, EL, ELS, FLY_MS, FROM, SIG_OF, TIER_SCALE, TO, animate, burst, dropSpell, initFx, makeSpell, setSpellTrails, updateFx, type El, type Sig, type Spell, type Tier, type TrailMode } from './spellFx'

// ---------- page ----------
document.body.style.cssText = 'margin:0;height:100vh;overflow:hidden;background:#0b0a14;font-family:Rubik,system-ui,sans-serif;color:#eee'
const canvas = document.createElement('canvas')
canvas.style.cssText = 'display:block;width:100%;height:100%'
document.body.appendChild(canvas)
const ui = document.createElement('div')
ui.style.cssText = 'position:fixed;left:12px;top:12px;width:290px;padding:12px;background:rgba(15,13,26,.92);border-left:3px solid #c9a24b;font-size:14px;line-height:1.35'
document.body.appendChild(ui)
const style = document.createElement('style')
style.textContent = `
  .row{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 10px}
  .row button{padding:6px 10px;border:0;background:#262338;color:#ddd;cursor:pointer;font:600 14px inherit;transition:background .12s,transform .12s}
  .row button:hover{background:#3a3555;transform:translateY(-1px)}
  .row button.on{background:#c9a24b;color:#15121f}
  h3{margin:0 0 2px;font-size:16px}
  .note{color:#a9a7b6;font-size:13px;margin:0}
  #perf{position:fixed;right:12px;top:12px;font:600 12px ui-monospace,monospace;color:#b8f5b0;background:rgba(0,0,0,.5);padding:4px 7px;white-space:pre}
`
document.head.appendChild(style)
const perfEl = document.createElement('div')
perfEl.id = 'perf'
document.body.appendChild(perfEl)

const state = { combo: 'thermal', el: 'all' as El | 'all', tier: 'heavy' as Tier, core: true, view: 'fly' as 'fly' | 'close' | 'target', trails: 'clean' as TrailMode }
function renderUi() {
  const btn = (group: string, v: string, label: string, on: boolean) => `<button data-g="${group}" data-v="${v}" class="${on ? 'on' : ''}">${label}</button>`
  ui.innerHTML = `
    <h3>View</h3>
    <div class="row">${btn('view', 'fly', 'In the arena', state.view === 'fly')}${btn('view', 'close', 'Up close', state.view === 'close')}${btn('view', 'target', 'From the target', state.view === 'target')}</div>
    <h3>Element</h3>
    <div class="row">${btn('el', 'all', 'All', state.el === 'all')}${ELS.map((e) => btn('el', e, EL[e].name, state.el === e)).join('')}</div>
    <h3>Charge</h3>
    <div class="row">${btn('tier', 'light', 'Light', state.tier === 'light')}${btn('tier', 'heavy', 'Heavy', state.tier === 'heavy')}${btn('tier', 'signature', 'Signature', state.tier === 'signature')}${btn('tier', 'combo', 'Combo', state.tier === 'combo')}${btn('core', state.core ? '0' : '1', state.core ? 'Primed: on' : 'Primed: off', state.core)}</div>
    <h3>Trails</h3>
    <div class="row">${btn('trails', 'clean', 'Clean', state.trails === 'clean')}${btn('trails', 'full', 'Full', state.trails === 'full')}${btn('trails', 'off', 'Off', state.trails === 'off')}</div>
    ${state.tier === 'combo' ? `<h3>Combo</h3><div class="row">${COMBOS.map(([id, name]) => btn('combo', id, name, state.combo === id)).join('')}</div>` : ''}
    <p class="note">White sparks circling a spell mean it's primed: it will apply its effect. In the game only Lightning's Static can drop off (below 70% power).</p>
    <p class="note">${state.view === 'close' ? 'Drag to look around it, scroll to zoom.' : 'Fired at the dummy on a loop.'}</p>`
}
ui.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  const v = b.dataset.v!
  switch (b.dataset.g) {
    case 'view':
      state.view = v as 'fly' | 'close' | 'target'
      setView()
      break
    case 'el':
      state.el = v as El | 'all'
      break
    case 'tier':
      state.tier = v as Tier
      // Signatures play out across the arena, so they need an arena camera.
      if ((state.tier === 'signature' || state.tier === 'combo') && state.view === 'close') {
        state.view = 'fly'
        setView()
      }
      break
    case 'combo':
      state.combo = v
      for (const g of sigs.splice(0)) g.dispose()
      lastShot = -1e9
      break
    case 'core':
      state.core = v === '1'
      break
    case 'trails':
      state.trails = v as TrailMode
      setSpellTrails(state.trails)
      break
  }
  if (state.view === 'close' && b.dataset.g !== 'view') showcase()
  renderUi()
})
renderUi()

// ---------- scene (the game's arena camera and layout) ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1530)
scene.fog = new THREE.Fog(0x1a1530, 25, 70)
scene.add(new THREE.HemisphereLight(0x9a8cff, 0x2a1a10, 1.1))
const sun = new THREE.DirectionalLight(0xffe2b0, 1.6)
sun.position.set(5, 10, 4)
scene.add(sun)
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200)
const controls = new OrbitControls(camera, canvas)
controls.enableDamping = true
controls.autoRotate = true
controls.autoRotateSpeed = 1.2
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x2b2238 }))
floor.rotation.x = -Math.PI / 2
scene.add(floor)
function wizard(color: number, x: number, z: number) {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color })
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 12), mat)
  body.position.y = 1.1
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: 0xe0b896 }))
  head.position.y = 2.45
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1, 12), mat)
  hat.position.y = 3.1
  g.add(body, head, hat)
  g.position.set(x, 0, z)
  scene.add(g)
  return g
}
const wizards = [wizard(0x3a5ad0, -2.6, 8), wizard(0xa83a3a, 0.8, -11)]
const CLOSE_AT = new THREE.Vector3(0, 2.5, 0)
const WIND = new THREE.Vector3(1, 0, 0) // "flight" direction up close

// ---------- in the arena (flying) and up close (parked) ----------
type Shot = { spell: Spell; t0: number; last: THREE.Vector3 }
const shots: Shot[] = []
let nextEl = 0
let shown: Spell | null = null

function pickEl(): El {
  return state.el === 'all' ? ELS[nextEl++ % ELS.length] : state.el
}
/** Straight at them; only Earth (a thrown boulder) keeps a small arc. */
function pathAt(k: number, out: THREE.Vector3, el: El) {
  out.lerpVectors(FROM, TO, k)
  if (el === 'E') out.y += Math.sin(k * Math.PI) * 0.9
  return out
}
function showcase() {
  if (shown) dropSpell(shown)
  shown = makeSpell(pickEl(), TIER_SCALE[state.tier], state.core)
  lastShot = performance.now()
}
function setView() {
  wizards[1].visible = true
  const close = state.view === 'close'
  for (const s of shots.splice(0)) dropSpell(s.spell)
  for (const g of sigs.splice(0)) g.dispose()
  if (shown) dropSpell(shown)
  shown = null
  controls.enabled = close
  for (const w of wizards) w.visible = !close
  if (close) {
    camera.position.set(1.5, 3.4, 5)
    controls.target.copy(CLOSE_AT)
    showcase()
  } else if (state.view === 'target') {
    // Over the dummy's shoulder, looking back at the caster: what the target sees coming.
    // The dummy is hidden here: you're standing in its place.
    wizards[1].visible = false
    camera.position.set(0.8, 3.2, -13.5)
    camera.lookAt(FROM.x, 2.2, FROM.z)
  } else {
    camera.position.set(-0.8, 5.0, 14)
    camera.lookAt(0.2, 2.6, -6)
  }
}


const sigs: Sig[] = []
let recoilAt = -1e9
initFx(scene, camera)
// ---------- loop ----------
let last = 0
let lastShot = -1e9
let frames = 0
let since = 0
let worst = 0
const ZERO = new THREE.Vector3()
const windV = new THREE.Vector3()
function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  for (const m of CRACKLE_MATS) m.resolution.set(innerWidth, innerHeight)
}
addEventListener('resize', resize)
resize()
setView()

// Dev: __at(ms) restarts the current combo so it's `ms` in right now (for checking poses).
;(window as unknown as { __scene: THREE.Scene; __cam: THREE.Camera }).__scene = scene
;(window as unknown as { __cam: THREE.Camera }).__cam = camera
;(window as unknown as { __at: (ms: number) => void }).__at = (ms) => {
  for (const g of sigs.splice(0)) g.dispose()
  const now = performance.now()
  sigs.push(COMBOS.find(([id]) => id === state.combo)![2](now - ms, state.core))
  lastShot = now
}
// Dev: __freeze(true) stops time (it still draws), to look around a pose with __cam.
let frozen = false
;(window as unknown as { __freeze: (b: boolean) => void }).__freeze = (b) => (frozen = b)
// Dev: __sheet(shots, cols, w, h) plays each effect to an exact moment and returns one contact sheet (a canvas).
// shot: { id: combo id or element letter for its signature, ms, cam?: [x, y, z, lookX, lookY, lookZ], fov? }
type SheetShot = { id: string; ms: number; cam?: number[]; fov?: number; hideTarget?: boolean }
;(window as unknown as { __sheet: unknown }).__sheet = (list: SheetShot[], cols = 3, w = 480, h = 300) => {
  frozen = true
  for (const g of sigs.splice(0)) g.dispose()
  for (const s of shots.splice(0)) dropSpell(s.spell)
  const sheet = document.createElement('canvas')
  sheet.width = cols * w
  sheet.height = Math.ceil(list.length / cols) * h
  const g2 = sheet.getContext('2d')!
  const cam = new THREE.PerspectiveCamera(55, w / h, 0.1, 200)
  initFx(scene, cam)
  renderer.setPixelRatio(1)
  renderer.setSize(w, h, false)
  for (const m of CRACKLE_MATS) m.resolution.set(w, h)
  let clock = performance.now()
  const info: string[] = []
  list.forEach((shot, i) => {
    // Let the last effect's particles die first.
    for (let k = 0; k < 80; k++) updateFx((clock += 50), 0.05)
    const c = shot.cam ?? [-0.8, 5, 14, 0.2, 2.6, -6]
    cam.position.set(c[0], c[1], c[2])
    cam.lookAt(c[3], c[4], c[5])
    cam.fov = shot.fov ?? 55
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const make = COMBOS.find(([id]) => id === shot.id)?.[2] ?? SIG_OF[shot.id as El]
    const sig = make(clock, state.core)
    for (let t = 0; t < shot.ms; t += 16) {
      clock += 16
      sig.update(clock, 0.016)
      updateFx(clock, 0.016)
    }
    wizards[1].visible = !shot.hideTarget
    renderer.render(scene, cam)
    g2.drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h, w, h)
    g2.fillStyle = '#fff'
    g2.font = '14px sans-serif'
    g2.fillText(`${shot.id} ${shot.ms}ms  ${renderer.info.render.calls} draws  ${Math.round(renderer.info.render.triangles / 1000)}k tris`, (i % cols) * w + 8, Math.floor(i / cols) * h + 18)
    info.push(`${shot.id}@${shot.ms}: ${renderer.info.render.calls} draws, ${renderer.info.render.triangles} tris`)
    sig.dispose()
  })
  wizards[1].visible = true
  initFx(scene, camera)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  resize()
  frozen = false
  sheet.id = 'sheet'
  sheet.style.cssText = 'position:fixed;inset:0;z-index:9;max-width:100vw;max-height:100vh;margin:auto;background:#000'
  document.getElementById('sheet')?.remove()
  document.body.appendChild(sheet)
  return info
}
function frame(now: number) {
  requestAnimationFrame(frame)
  if (frozen) {
    renderer.render(scene, camera)
    return
  }
  const dt = Math.min(0.05, (now - (last || now)) / 1000)
  if (last) worst = Math.max(worst, now - last)
  last = now
  if (state.view === 'close') {
    controls.update()
    // Parked in the air with wind blowing past, so its trail streams out as if it were flying.
    if (state.el === 'all' && now - lastShot > 2500) showcase()
    if (shown) animate(shown, CLOSE_AT, WIND, windV.copy(WIND).multiplyScalar(-8), now, dt)
  } else {
    if (state.tier === 'combo') {
      // One at a time, each played out in full.
      if (!sigs.length && now - lastShot > 1600) {
        lastShot = now
        sigs.push(COMBOS.find(([id]) => id === state.combo)![2](now, state.core))
      }
    } else if (state.tier === 'signature') {
      if (now - lastShot > 3000) {
        lastShot = now
        sigs.push(SIG_OF[pickEl()](now, state.core))
      }
    } else if (now - lastShot > 600) {
      lastShot = now
      shots.push({ spell: makeSpell(pickEl(), TIER_SCALE[state.tier], state.core), t0: now, last: FROM.clone() })
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]
      const k = (now - s.t0) / FLY_MS
      if (k >= 1) {
        burst(s.spell, s.spell.obj.position, now)
        recoilAt = now
        dropSpell(s.spell)
        shots.splice(i, 1)
        continue
      }
      const p = pathAt(k, new THREE.Vector3(), s.spell.el)
      const dir = pathAt(Math.min(1, k + 0.01), new THREE.Vector3(), s.spell.el).sub(p).normalize()
      s.last.copy(p)
      animate(s.spell, p, dir, ZERO, now, dt)
    }
  }
  for (let i = sigs.length - 1; i >= 0; i--)
    if (!sigs[i].update(now, dt)) {
      sigs[i].dispose()
      sigs.splice(i, 1)
    }
  updateFx(now, dt)
  const rk = (now - recoilAt) / 320
  wizards[1].rotation.x = rk < 1 ? -Math.sin(Math.min(1, rk * 3) * Math.PI * 0.5) * (1 - rk) * 0.3 : 0
  renderer.render(scene, camera)
  frames++
  if (!since) since = now
  if (now - since > 500) {
    perfEl.textContent = `${Math.round((frames * 1000) / (now - since))} fps  slowest ${Math.round(worst)} ms\ndraws ${renderer.info.render.calls}`
    frames = 0
    since = now
    worst = 0
  }
}
requestAnimationFrame(frame)
