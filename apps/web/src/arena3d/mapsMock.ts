// Dev-only mock (Dec 12): the arena maps' first pass (arenaMaps.ts), with the real wizards and spell effects on
// them so their colours can be judged in place. "Check light" measures the map alone (no wizards, spells or
// drawings) from the game camera: average brightness and the share of the screen that is near-black or very bright.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { MAPS, buildArena, CENTER, type Arena, type MapId } from './arenaMaps'
import { WizardModel, setToon, type Elem, type Look } from './wizardModel'
import { COMBOS, CRACKLE_MATS, ELS, FLY_MS, FROM, SIG_OF, TIER_SCALE, TO, animate, burst, dropSpell, initFx, makeSpell, updateFx, type Sig, type Spell } from './spellFx'

// ---------- page: the side panel never covers the scene ----------
document.body.style.cssText = 'margin:0;height:100vh;display:flex;overflow:hidden;background:#0b0a14;font-family:Rubik,system-ui,sans-serif;color:#eee'
const ui = document.createElement('div')
ui.style.cssText = 'width:270px;flex:none;padding:12px;overflow:auto;background:#141020;font-size:13px;line-height:1.35'
const wrap = document.createElement('div')
wrap.style.cssText = 'flex:1;position:relative;min-width:0'
const canvas = document.createElement('canvas')
canvas.style.cssText = 'width:100%;height:100%;display:block'
wrap.appendChild(canvas)
const perfEl = document.createElement('pre')
perfEl.style.cssText = 'position:absolute;right:8px;top:6px;margin:0;font:11px monospace;color:#9f9;background:#0008;padding:3px 6px'
wrap.appendChild(perfEl)
document.body.append(ui, wrap)
const style = document.createElement('style')
style.textContent = `h3{margin:12px 0 6px;font-size:14px}.row{display:flex;flex-wrap:wrap;gap:4px}
button{background:#2a2440;color:#eee;border:1px solid #3d355c;border-radius:4px;padding:4px 8px;cursor:pointer;font:inherit}
button:hover{background:#3a3260}button.on{background:#d9a93c;color:#1a1408;border-color:#d9a93c}
.note{color:#aaa;font-size:12px;margin:6px 0}.stat{font:10.5px/1.45 monospace;white-space:pre;color:#ddd}`
document.head.appendChild(style)

type View = 'game' | 'foe' | 'orbit'
const state = { map: 'tower' as MapId, view: 'game' as View, spells: true, drawing: true, stats: '' }
function renderUi() {
  const m = MAPS.find((x) => x.id === state.map)!
  const b = (k: string, v: string, label: string, on: boolean) => `<button data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}">${label}</button>`
  ui.innerHTML = `<h3>Map</h3><div class="row">${MAPS.map((x) => b('map', x.id, x.name, x.id === state.map)).join('')}</div>
    <p class="note">${m.mood}</p>
    <h3>View</h3><div class="row">${b('view', 'game', 'Game camera', state.view === 'game')}${b('view', 'foe', 'Foe side', state.view === 'foe')}${b('view', 'orbit', 'Orbit', state.view === 'orbit')}</div>
    <h3>Show</h3><div class="row">${b('spells', '', 'Spells', state.spells)}${b('drawing', '', 'Drawings', state.drawing)}</div>
    <h3>Light check</h3><div class="row">${b('check', '', 'Check light', false)}${b('checkAll', '', 'All maps', false)}</div>
    <p class="note">The map alone from the game camera. Aim: average 18–40%, under 3% near-black, under 2% very bright.</p>
    <div class="stat">${state.stats}</div>`
}
ui.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button')
  if (!t) return
  const k = t.dataset.k!
  const v = t.dataset.v!
  if (k === 'map') setMap(v as MapId)
  if (k === 'view') {
    state.view = v as View
    setView()
  }
  if (k === 'spells') state.spells = !state.spells
  if (k === 'drawing') state.drawing = !state.drawing
  if (k === 'check') state.stats = check()
  if (k === 'checkAll') {
    const keep = state.map
    state.stats = MAPS.map((x) => {
      setMap(x.id)
      return check()
    }).join('\n')
    setMap(keep)
  }
  renderUi()
})

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200)
const controls = new OrbitControls(camera, canvas)
controls.enableDamping = true
const fxRoot = new THREE.Group()
scene.add(fxRoot)
setToon(true)
initFx(fxRoot, camera)

// The real wizards, at the game's places (you in front, the foe across).
const look = (main: string, trim: string, second: string, el: Elem, eyeColor: string): Look => ({ robe: el, hat: el, pattern: el, eyes: 'oval', gloveStyle: 'banded', main, trim, second, eyeColor, gloveColor: '#332d40' })
const you = new WizardModel(look('#235eb8', '#7ce0ff', '#153a78', 'W', '#6be8ff'), 1)
const foe = new WizardModel(look('#b8322a', '#ffaa33', '#6b1a16', 'F', '#ffaa33'), 2)
you.root.position.set(-2.6, 0, 8)
foe.root.position.set(0.8, 0, -11)
foe.root.rotation.y = Math.PI
scene.add(you.root, foe.root)

// Stand-in drawings: a stroke in each element colour where your drawing and the foe's float in the game.
const INK = ['#ff6a2a', '#9fd8ff', '#3d8bff', '#a8865a', '#ffd23f', '#ff6df0', '#c8a2ff']
function inkSprite(seed: number) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.lineCap = 'round'
  g.lineJoin = 'round'
  INK.forEach((color, i) => {
    g.beginPath()
    for (let k = 0; k <= 30; k++) {
      const x = 20 + k * 7.2
      const y = 30 + i * 32 + Math.sin(k * 0.5 + seed + i) * 9
      if (k) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.strokeStyle = 'rgba(10,5,25,.75)'
    g.lineWidth = 11
    g.stroke()
    g.strokeStyle = color
    g.lineWidth = 6
    g.stroke()
  })
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false, transparent: true }))
  sp.renderOrder = 10
  return sp
}
const myInk = inkSprite(1)
myInk.position.set(-2.3, 2.6, 4.2)
myInk.scale.setScalar(2.4)
const foeInk = inkSprite(3)
foeInk.position.set(0.8, 2.4, -9.2)
foeInk.scale.setScalar(1.6)
scene.add(myInk, foeInk)

let arena: Arena | null = null
function setMap(id: MapId) {
  arena?.dispose()
  state.map = id
  arena = buildArena(id)
  scene.add(arena.group)
  scene.fog = arena.fog
  scene.background = arena.background
}
function setView() {
  controls.enabled = state.view === 'orbit'
  if (state.view === 'game') {
    camera.position.set(-0.8, 5.0, 14)
    camera.lookAt(0.2, 2.6, -6)
  } else if (state.view === 'foe') {
    // The other side's game camera: what your opponent sees.
    camera.position.set(1.6, 5.0, -17)
    camera.lookAt(-1.6, 2.6, 3)
  } else {
    camera.position.set(22, 16, 26)
    controls.target.copy(CENTER)
    controls.update()
  }
}

/** Renders the map alone from the game camera into a small target and measures its brightness. */
function check() {
  const keep = { v: state.view, hidden: [you.root.visible, myInk.visible] }
  state.view = 'game'
  setView()
  const hide = [you.root, foe.root, myInk, foeInk, fxRoot]
  hide.forEach((o) => (o.visible = false))
  const W = 320
  const H = Math.round((W * canvas.clientHeight) / Math.max(1, canvas.clientWidth))
  const rt = new THREE.WebGLRenderTarget(W, H)
  rt.texture.colorSpace = THREE.SRGBColorSpace
  renderer.setRenderTarget(rt)
  renderer.render(scene, camera)
  const px = new Uint8Array(W * H * 4)
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, px)
  renderer.setRenderTarget(null)
  rt.dispose()
  hide.forEach((o) => (o.visible = true))
  let sum = 0
  let dark = 0
  let bright = 0
  for (let i = 0; i < W * H; i++) {
    // Relative luminance of the sRGB pixel (what the eye reads as brightness).
    const lin = (v: number) => {
      const c = v / 255
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    }
    const L = 0.2126 * lin(px[i * 4]) + 0.7152 * lin(px[i * 4 + 1]) + 0.0722 * lin(px[i * 4 + 2])
    const perceived = L <= 0.008856 ? L * 9.033 : 1.16 * Math.cbrt(L) - 0.16 // 0..1 lightness
    sum += perceived
    if (perceived < 0.1) dark++
    if (perceived > 0.85) bright++
  }
  state.view = keep.v
  setView()
  const n = W * H
  const name = MAPS.find((m) => m.id === state.map)!.name.slice(0, 14).padEnd(14)
  return `${name} ${((sum / n) * 100).toFixed(0).padStart(2)}%  d${((dark / n) * 100).toFixed(1)}% b${((bright / n) * 100).toFixed(1)}%`
}

// ---------- spells on a loop, both ways, so colours can be judged against each map ----------
type Shot = { spell: Spell; t0: number; back: boolean }
const shots: Shot[] = []
const sigs: Sig[] = []
let nextShot = 0
let nextSig = 0
let el = 0
let combo = 0
const A = new THREE.Vector3()
const B = new THREE.Vector3()
const P = new THREE.Vector3()
const D = new THREE.Vector3()
const ZERO = new THREE.Vector3()

function resize() {
  const w = wrap.clientWidth
  const h = wrap.clientHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  for (const m of CRACKLE_MATS) m.resolution.set(w, h)
}
addEventListener('resize', resize)
resize()
setMap(state.map)
setView()
renderUi()
;(window as unknown as Record<string, unknown>).__scene = scene
;(window as unknown as Record<string, unknown>).__cam = camera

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
  if (controls.enabled) controls.update()
  arena?.update(t)
  myInk.visible = foeInk.visible = state.drawing
  if (state.spells) {
    if (now > nextShot) {
      nextShot = now + 650
      shots.push({ spell: makeSpell(ELS[el++ % ELS.length], TIER_SCALE.heavy, el % 3 === 0), t0: now, back: el % 2 === 0 })
    }
    if (now > nextSig && !sigs.length) {
      nextSig = now + 2500
      const all = [...COMBOS.map(([, , f]) => f), ...Object.values(SIG_OF)]
      sigs.push(all[combo++ % all.length](now, true))
    }
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]
    const k = (now - s.t0) / FLY_MS
    A.copy(s.back ? TO : FROM).setY(s.back ? 2.4 : 2.6)
    B.copy(s.back ? FROM : TO)
    if (s.back) B.set(-2.6, 1.8, 8)
    if (k >= 1 || !state.spells) {
      if (k >= 1) burst(s.spell, s.spell.obj.position, now)
      dropSpell(s.spell)
      shots.splice(i, 1)
      continue
    }
    P.lerpVectors(A, B, k)
    D.subVectors(B, A).normalize()
    animate(s.spell, P, D, ZERO, now, dt)
  }
  for (let i = sigs.length - 1; i >= 0; i--)
    if (!state.spells || !sigs[i].update(now, dt)) {
      sigs[i].dispose()
      sigs.splice(i, 1)
    }
  foe.update(t, dt)
  you.update(t, dt)
  updateFx(now, dt)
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
