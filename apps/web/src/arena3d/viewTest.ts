// Dev-only (view3d.html): drives the real 3D game view with a fake fight, so spell effects can be checked
// without a camera. window.__cast(el, shape, { by, to, tier, power, fly }) throws a bolt;
// window.__set(field, fid, value) sets a status (e.g. __set('doom', 'enemy', 2500)).
import { Arena3D } from './view'
import { PRESETS } from './wizardLooks'
import type { MapId } from './arenaMaps'
import type { Difficulty, Snapshot } from '../battle'
import type { Bolt, Fid, Mark } from '../combat'
import { SUMMON_CHARGES, type FamiliarView } from '../classes'

const canvas = document.getElementById('c') as HTMLCanvasElement
const view = new Arena3D(canvas, location.search.includes('team'), devicePixelRatio, { ally: location.search.includes('ally'), looks: { player: PRESETS[(new URLSearchParams(location.search).get('me') ?? 'F') as 'F'] }, bot: (new URLSearchParams(location.search).get('bot') ?? undefined) as Difficulty | undefined, map: (new URLSearchParams(location.search).get('map') ?? undefined) as MapId | undefined })
const fields: Record<string, Record<string, unknown>> = {}
const bolts: Bolt[] = []
const snap = new Proxy({ running: true, over: false, bolts, marks: [], enemyCast: null, aim: { player: 'enemy' }, summoner: true, fighters: [{ id: 'player', team: 'player', maxHp: 350, cls: 'summoner' }, { id: 'enemy', team: 'enemy', maxHp: 350 }] } as Record<string, unknown>, {
  get(t, k: string) {
    if (k in t) return t[k]
    return (fields[k] ??= {})
  },
}) as unknown as Snapshot
let id = 1
const w = window as unknown as Record<string, unknown>
w.__cast = (el: string, shape: string, o: Partial<Bolt> = {}) => {
  const by: Fid = o.by ?? 'player'
  const to: Fid = o.to ?? (by === 'player' ? 'enemy' : 'player')
  bolts.push({ id: id++, from: by === 'player' ? 'player' : 'enemy', by, to, name: '', color: '#ffffff', kind: 'hit', el, shape, tier: 'heavy', fly: 700, power: 1, t: Math.max(fake, performance.now()), parryable: true, ...o } as Bolt)
}
w.__set = (k: string, fid: Fid, v: unknown) => ((fields[k] ??= {})[fid] = v)
w.__parry = () => {
  const b = bolts[bolts.length - 1]
  if (b) b.parried = true
}
w.__miss = (f: Fid) => ((fields.staggered ??= {})[f] = 900)
// ?demo: statuses on both wizards and a stand-in drawing with the fingertip down (for screenshots).
const demo = new URLSearchParams(location.search).has('demo')
if (demo) {
  for (const [k, f, v] of [['burning', 'enemy', 1], ['static', 'enemy', 1], ['chill', 'player', 30], ['soaked', 'player', 3000]] as const) (w.__set as (a: string, b: string, c: unknown) => void)(k, f, v)
}
if (demo) {
  // Foes mid-drawing (a star and a zigzag), to check their drawings' size.
  const line = (c: [number, number][]) => c.slice(1).flatMap(([x, y], i) => Array.from({ length: 12 }, (_, k) => ({ x: c[i][0] + ((x - c[i][0]) * k) / 11, y: c[i][1] + ((y - c[i][1]) * k) / 11 })))
  const star = line(Array.from({ length: 6 }, (_, i) => [0.5 + 0.48 * Math.sin((i * 4 * Math.PI) / 5), 0.5 - 0.48 * Math.cos((i * 4 * Math.PI) / 5)]))
  const zig = line([[0.2, 0.05], [0.8, 0.35], [0.2, 0.65], [0.8, 0.95]])
  const cast = (points: typeof star, color: string, el: string) => ({ points, color, el, phase: 'draw', view: { fit: 'contain' } })
  Object.assign(snap, { enemyCast: cast(star, '#6be38a', 'A'), casts: { enemy: cast(star, '#6be38a', 'A'), enemy2: cast(zig, '#ffe14d', 'L'), ally: cast(star, '#ff8a5c', 'F') } })
}
const demoInk = (now: number) => {
  const pts = Array.from({ length: 40 }, (_, i) => ({ x: Number(new URLSearchParams(location.search).get('x') ?? 200) + i * 6, y: 300 - Math.sin(i / 6) * 90 }))
  const pen = pts[pts.length - 1]
  return { camPx: Number(new URLSearchParams(location.search).get('cam') ?? 640), box: { w: 640, h: 480, vw: 640, vh: 480 }, pts, W: 640, H: 480, color: new URLSearchParams(location.search).get('ink') ?? '#ff6a3d', power: Number(new URLSearchParams(location.search).get('pw') ?? 1), pen, down: true, pull: 0, t: now }
}
function frame(now: number) {
  requestAnimationFrame(frame)
  view.resize(innerWidth, innerHeight)
  for (let i = bolts.length - 1; i >= 0; i--) if (now - bolts[i].t > bolts[i].fly + 300) bolts.splice(i, 1)
  view.frame(snap, demo || pulling ? ({ ...demoInk(now), ...(pulling ? { pull: pulling, pts: [], pen: null, down: false } : {}) } as unknown as Parameters<typeof view.frame>[1]) : null, 'enemy', now)
}
requestAnimationFrame(frame)
w.__view = view
// ?pull=0.6 (with ?el=E): both wizards hold a super that far in, to look at the gathering energy.
const pulling = Number(new URLSearchParams(location.search).get('pull') ?? 0)
if (pulling) {
  const el = new URLSearchParams(location.search).get('el') ?? 'E'
  for (const f of ['player', 'enemy'] as const) (w.__set as (a: string, b: string, c: unknown) => void)('ready', f, { el, shape: 'h' })
  const c = { points: [], color: '#fff', el, phase: 'ready', pull: pulling, view: { fit: 'contain' } }
  Object.assign(snap, { enemyCast: c, casts: { enemy: c } })
}
// Steps frames by hand (a hidden pane doesn't animate): __step(60) runs a second of frames at once.
let fake = 0
w.__step = (n = 60) => {
  fake = Math.max(fake, performance.now())
  for (let i = 0; i < n; i++) {
    fake += 16.7
    view.resize(innerWidth, innerHeight)
    for (let j = bolts.length - 1; j >= 0; j--) if (fake - bolts[j].t > bolts[j].fly + 300) bolts.splice(j, 1)
    view.frame(snap, null, 'enemy', fake)
  }
}
// Familiars: __pack('player', { id: 'wolf', life: 1, step: 2 }, { id: 'dragon', breath: 1 }) puts them out; __order('wolf') attacks
// (name 'Swoop' for the Raven's strike); __look([x, y, z], [x, y, z]) moves the camera up close (no arguments: back to normal).
if (new URLSearchParams(location.search).has('summoner')) Object.assign(snap, { summoner: true, fighters: [{ id: 'player', cls: 'summoner' }, { id: 'enemy', cls: 'summoner' }] })
w.__pack = (fid: Fid, ...list: Partial<FamiliarView>[]) => (w.__set as (a: string, b: string, c: unknown) => void)('familiars', fid, list.map((f) => ({ life: 1, strike: false, stone: false, step: 0, breath: 0, ...f })))
// __rally(2): that many gems leave their empty slots.
w.__rally = (n = 2, o: Partial<Bolt> = {}) => {
  for (let i = 0; i < n; i++) (w.__cast as (a: string, b: string, c: object) => void)('pack', 'gem', { color: SUMMON_CHARGES.pack.color, tier: 'light', fly: 320 + i * 70, ...o })
}
w.__order = (el: string, o: Partial<Bolt> = {}) => (w.__cast as (a: string, b: string, c: object) => void)(el, 'line', { color: SUMMON_CHARGES[el].color, fly: 900, ...o })
// __mark('drain', 'enemy') plays a side effect on someone: stone, cancel, drain, dust, guard.
w.__mark = (kind: Mark['kind'], on: Fid, by: Fid = on === 'player' ? 'enemy' : 'player') => Object.assign(snap, { marks: [{ id: id++, kind, on, by, t: Math.max(fake, performance.now()) }] })
w.__look = (eye?: [number, number, number], at?: [number, number, number]) => (view.devLook = eye && at ? { eye, at } : null)
