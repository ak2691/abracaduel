// Dev-only mock (Dec 12, bots3d.html): all 13 bots in 3D (botModels.ts), up close next to their oil portraits and at
// real fight size in the arena. ?from=0&n=5 picks which stand in the lineup; ?view=fight&foe=3 shows a fight.
import * as THREE from 'three'
import { buildArena, MAPS } from './arenaMaps'
import { loadMyLook } from './wizardLooks'
import { WizardModel } from './wizardModel'
import { makeBot, type BotModel } from './botModels'
import { LADDER } from '../battle'
import { favColor } from '../botColors'
import { oilSvg } from '../oilPortraits'

const q = new URLSearchParams(location.search)
let view = q.get('view') ?? 'close' // close | fight
let foe = Number(q.get('foe') ?? 0)
let from = Number(q.get('from') ?? 0)
const perPage = () => Number(q.get('n')) || (innerWidth < 700 ? 2 : 5)

document.body.style.cssText = 'margin:0;height:100vh;overflow:hidden;background:#0b0a14;color:#eee;font:600 17px "Barlow Condensed",system-ui,sans-serif'
const canvas = document.createElement('canvas')
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'
const bar = document.createElement('div')
bar.style.cssText = 'position:fixed;left:10px;right:10px;bottom:10px;display:flex;flex-wrap:wrap;gap:6px'
const faces = document.createElement('div')
faces.style.cssText = 'position:fixed;top:10px;left:0;right:0;text-align:center;pointer-events:none'
const css = document.createElement('style')
css.textContent = 'button{min-height:44px;padding:0 14px;border:0;background:#1d1f28;color:#ddd;font:inherit;cursor:pointer}button:hover{background:#34364a}button.on{background:#34364a;box-shadow:inset 0 0 0 2px #8fd8ff}'
document.head.appendChild(css)
document.body.append(canvas, faces, bar)

const r = new THREE.WebGLRenderer({ canvas, antialias: true })
r.setPixelRatio(Math.min(devicePixelRatio, 1.5))
const scene = new THREE.Scene()
const arena = buildArena(MAPS[Number(q.get('map') ?? 1)].id)
scene.add(arena.group)
scene.fog = arena.fog
scene.background = arena.background
const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200)
const me = new WizardModel(loadMyLook())
scene.add(me.root)
let bots: BotModel[] = []
const GAP = 3

function pose(m: WizardModel, t: number, i: number) {
  const b = Math.sin(t * 1.8 + i) * 0.02
  m.setArm(0, new THREE.Vector3(-0.56, 1.6 + b, -0.78), new THREE.Vector3(-0.14, 0.24, -0.95), new THREE.Vector3(0.06, 0.94, -0.24))
  m.setPose(0, 'open')
  m.setArm(1, new THREE.Vector3(0.72, 1.16 + b, -0.2), new THREE.Vector3(0.16, -1, -0.18), new THREE.Vector3(-1, 0.12, -0.14))
}
function build() {
  bots.forEach((b) => b.dispose())
  const fight = view === 'fight'
  const n = perPage()
  const list = fight ? [LADDER[foe]] : LADDER.slice(from, from + n)
  bots = list.map((l) => makeBot(l.id))
  bots.forEach((b, i) => {
    b.model.setCharge(b.el, 0)
    scene.add(b.model.root)
    b.model.root.rotation.y = Math.PI
    if (fight) b.model.root.position.set(0.8, b.lift, -11)
    else b.model.root.position.set((i - (n - 1) / 2) * GAP, b.lift, -4)
  })
  me.root.visible = fight
  me.root.position.set(-2.6, 0, 8)
  me.root.rotation.y = -0.177
  faces.style.display = fight ? 'none' : 'grid'
  faces.style.gridTemplateColumns = `repeat(${n},1fr)`
  faces.innerHTML = list.map((l) => `<div><img width="84" height="84" alt="" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(oilSvg(l.id))}"><div>${l.name}</div></div>`).join('')
  const btn = (k: string, v: string | number, label: string, on = false) => `<button data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}">${label}</button>`
  bar.innerHTML =
    btn('view', 'close', 'Up close', !fight) +
    btn('view', 'fight', 'In a fight', fight) +
    (fight ? LADDER.map((l, i) => btn('foe', i, l.name, foe === i)).join('') : btn('from', Math.max(0, from - n), 'Back') + btn('from', from + n < LADDER.length ? from + n : from, 'Next'))
}
bar.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  const v = b.dataset.v!
  if (b.dataset.k === 'view') view = v
  else if (b.dataset.k === 'from') from = Number(v)
  else foe = Number(v)
  build()
})
build()
;(window as unknown as Record<string, unknown>).__bots = () => bots.map((b) => ({ top: +b.top.toFixed(2), draws: r.info.render.calls }))
/** Each bot's face as a square WebP data URL: the portraits in public/bots/<id>.webp are these. Rerun after changing a
 *  bot's model (await __faces() in this page's console, then save each one over its file). */
;(window as unknown as Record<string, unknown>).__faces = () => {
  const out: Record<string, string> = {}
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const fr = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true })
  const s = new THREE.Scene()
  s.add(new THREE.HemisphereLight(0xe8e2ff, 0x4a3c50, 2.2))
  const key = new THREE.DirectionalLight(0xffecd2, 2.4)
  key.position.set(3, 5, 6)
  s.add(key)
  const fc = new THREE.PerspectiveCamera(18, 1, 0.1, 50)
  const eye = new THREE.Vector3()
  for (const l of LADDER) {
    const b = makeBot(l.id)
    s.add(b.model.root)
    b.model.root.rotation.y = Math.PI - 0.22 // a touch turned, like a painted portrait
    pose(b.model, 1, 0)
    b.update(1, 0.016)
    s.background = new THREE.Color(favColor(l.id)).lerp(new THREE.Color(0x14151c), 0.86)
    s.updateMatrixWorld(true)
    b.model.head.getWorldPosition(eye)
    fc.position.set(eye.x, eye.y - 0.25, eye.z + 6.6)
    fc.lookAt(eye.x, eye.y + 0.26, eye.z)
    fr.render(s, fc)
    out[l.id] = c.toDataURL('image/webp', 0.9)
    b.dispose()
  }
  fr.dispose()
  return out
}
let last = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const t = now / 1000
  const dt = Math.min(0.05, t - last)
  last = t
  r.setSize(innerWidth, innerHeight, false)
  cam.aspect = innerWidth / innerHeight
  if (view === 'close') {
    // The whole lineup in frame, whatever the window's shape.
    cam.fov = 26
    const d = Math.max(15, (GAP * perPage()) / (2 * Math.tan((13 * Math.PI) / 180) * cam.aspect))
    cam.position.set(0, 2.9, -4 + d)
    cam.lookAt(0, 2.5, -4)
  } else {
    cam.fov = innerWidth < innerHeight ? 80 : 55
    cam.position.set(-0.8, 4.6, 15.6)
    cam.lookAt(0.2, 1.7, -6)
  }
  cam.updateProjectionMatrix()
  arena.update(t)
  bots.forEach((b, i) => {
    pose(b.model, t, i)
    b.update(t, dt)
  })
  pose(me, t, 9)
  me.update(t, dt)
  r.render(scene, cam)
}
requestAnimationFrame(frame)
