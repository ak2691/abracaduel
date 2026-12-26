// Old 2D spell art (restored from d84e493 for 2D fights, Dec 18).
// Spell impact visuals: an element projectile flies across, then the target's half gets an element effect.
// Strength sets the size: light (line) < heavy (H, counter, heal) < signature.
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react'
import { TORN, type Bolt, type CombatView, type Fid, type Side } from './combat'
import { COMBO_CHARGES, COMBO_MIX, COUNTER, ELEMENTS, PUNCHES, QUICK, chargeInfo, isMixCounter, isValidSpell, shapesFor } from './spells'
import { bake } from './raster'
import { loadFxTextures } from './fxTextures'
import { handSpot } from './castFx'
import { FAR, MATE, depthFlight } from './arena25/layout'
import { entry } from './arena25/faces'
import { OFF_CENTRE, depthArt, type View } from './arena25/depthArt'
import { SHATTER_STEP_MS } from './fxTiming'
import { ENCHANTER_CHARGES, PACK, isFamiliar, type ClassId } from './classes'
import { CLASS_LOOKS, ClassStatusFx, FamiliarArrivals, PoisonDrip, SelfFx, classArt, classImpact, fxColor, Flame, FxFilters } from './classFx2d'

const COUNT = { light: 6, heavy: 14, signature: 30 }
/** A combo's impact uses both of its elements' particles. */
const partsOf = (el: string) => entry(COMBO_MIX, el) ?? (isMixCounter(el) ? [el[1], el[2]] : undefined)

/** Same numbers on every render for the same bolt (it re-renders about every 80 ms). */
function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 10000) / 10000
  }
}

type Vars = CSSProperties & Record<`--${string}`, string | number>

/** Expose doesn't fly: a scope settles on the target over its flight time and locks as it hits (classImpact). */
const inPlace = (b: Bolt, team: boolean) => b.el === 'ward' && b.kind === 'hit' && (!team || b.to === 'player')

/** The flying spells, over both halves: an element projectile from your half to theirs. */
export function BoltLayer({ bolts, team = false, deep = false }: { bolts: Bolt[]; team?: boolean; deep?: boolean }) {
  return (
    <div className="bolt-layer">
      {bolts.filter((b) => !b.parried && !inPlace(b, team)).map((b) => (
        b.shape === 'battlements' && b.kind === 'hit' ? (
          <QuakeRun key={b.id} b={b} team={team || deep} ice={deep ? iceOf(b, bolts) : undefined} />
        ) : b.name.startsWith('Shatter') && (b.runes?.length ?? 0) > 1 ? (
          // A chain goes rune by rune: each leaves a beat after the one before, on its own line, and they all arrive
          // together exactly when the spell lands (so nothing hits early or changes when to parry).
          [
            ...b.runes!.map((c, i) => <FlyingBolt key={`${b.id}-${i}`} b={b} team={team} deep={deep} rune={c} nth={i} ice={iceOf(b, bolts)} />),
            // The whole chain as one picture is only seen if this is the finishing blow (Finish.tsx): baked on the way, to be ready.
            <div key={`${b.id}-whole`} className="prebake" aria-hidden="true"><Projectile b={b} view={deep ? viewOf(b) : undefined} /></div>,
          ]
        ) : (
          <FlyingBolt key={b.id} b={b} team={team} deep={deep} caught={b.reflected ? caughtBy(b, bolts) : undefined} ice={iceOf(b, bolts)} />
        )
      ))}
      {deep && bolts.map((b) => { const ice = b.landed && iceOf(b, bolts); return ice && <IceHit key={`ice${b.id}`} b={b} ice={ice} /> })}
    </div>
  )
}

/** The Glacier a spell ends on, if any. */
const iceOf = (b: Bolt, bolts: Bolt[]) => (b.ice ? bolts.find((x) => x.id === b.ice) : undefined)

/** 2.5D: where a Glacier stands when `b` gets to it, and how far away that is (1 at your window, FAR at theirs). */
function iceSpot(layer: Element, b: Bolt, ice: Bolt) {
  const from = layer.parentElement?.querySelector(`[data-fid="${ice.by}"]`)
  const to = layer.parentElement?.querySelector(`[data-fid="${ice.to}"]`)
  if (!from || !to) return null
  const L = layer.getBoundingClientRect()
  const mid = (el: Element) => {
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2 - L.left, y: r.top + r.height * 0.5 - L.top }
  }
  const a = mid(from)
  const z = mid(to)
  const near = depthOf(from)
  const far = depthOf(to)
  const depth = near + (far - near) * Math.max(0, Math.min(1, (b.t + b.fly - ice.t) / ice.fly))
  const p = near === far ? 0 : (1 / depth - 1 / near) / (1 / far - 1 / near)
  return { x: a.x + (z.x - a.x) * p, y: a.y + (z.y - a.y) * p, depth }
}

/** A spell ends on a Glacier: chips fly off it, with what the ice lost. When that was the last of it, it goes to pieces. */
function IceHit({ b, ice }: { b: Bolt; ice: Bolt }) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<Vars | null>(null)
  useLayoutEffect(() => {
    const spot = iceSpot(ref.current!.parentElement!, b, ice)
    if (spot) setAt({ left: spot.x, top: spot.y, '--k': 1 / spot.depth, color: fxColor(b) } as Vars)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- measured once, as it hits
  const gone = !!ice.broken && (ice.hp ?? 0) <= 0 && !ice.landed
  const [broke] = useState(gone)
  const r = rng(b.id)
  return (
    <div ref={ref} className={`ice-hit ${broke ? 'broke' : ''}`} style={at ?? { visibility: 'hidden' }} aria-hidden="true">
      <i className="ring" />
      {Array.from({ length: broke ? 16 : 8 }, (_, i, n = broke ? 16 : 8) => {
        const a = ((i + r() * 0.7) / n) * Math.PI * 2
        const far = (broke ? 0.62 : 0.42) * (0.6 + r() * 0.6)
        return <i key={i} className="chip" style={{ '--dx': (Math.cos(a) * far).toFixed(3), '--dy': (Math.sin(a) * far + 0.12).toFixed(3), '--s': (broke ? 0.1 + r() * 0.13 : 0.06 + r() * 0.07).toFixed(3), '--spin': `${Math.round(r() * 500 - 250)}deg` } as Vars} />
      })}
      {b.iceDmg !== undefined && <b>{b.iceDmg ? `-${b.iceDmg}` : 'Blocked'}</b>}
    </div>
  )
}

/** What the ice looks like as it wears down: [its outline with chunks gone, cracks]. Drawn over the wall in projectileArt. */
const ICE_WEAR = [
  ['', ''],
  ['', 'M50 44L44 54 48 60 40 70M50 44L60 50 58 58M50 44L46 34'],
  ['polygon(-20% -20%, 58% -20%, 62% 34%, 70% 44%, 78% 40%, 92% 52%, 120% 50%, 120% 120%, -20% 120%)', 'M50 44L44 54 48 60 40 70 44 82M50 44L60 50 58 58 68 68 64 80M50 44L46 34 40 30M44 54L32 56M68 68L80 66'],
  ['polygon(-20% 46%, 24% 46%, 32% 38%, 40% 46%, 46% 28%, 54% 26%, 60% 42%, 70% 50%, 78% 44%, 94% 60%, 120% 60%, 120% 120%, -20% 120%)', 'M50 40L44 54 48 60 40 70 44 90M50 44L60 50 58 58 68 68 64 90M44 54L32 56 26 66M68 68L80 66 84 76M48 60L58 58M40 70L28 78M64 80L74 84'],
]
const wearOf = (b: Bolt) => {
  const left = b.hpMax ? (b.hp ?? 0) / b.hpMax : 1
  return left >= 1 ? 0 : left > 0.66 ? 1 : left > 0.33 ? 2 : 3
}

/** The Glacier itself: every hit knocks it back and flashes it white, and it cracks and loses chunks as its health goes. */
function IceWall({ b, children }: { b: Bolt; children: ReactElement }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef(b.hp)
  useEffect(() => {
    const was = last.current
    last.current = b.hp
    if (was === undefined || b.hp === undefined || b.hp >= was) return
    const back = b.from === 'enemy' ? -1 : 1
    const flash = ref.current?.querySelector('.ice-flash')
    flash?.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' })
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    ref.current?.animate(
      [{ transform: 'none' }, { transform: `translate(5%, ${back * 9}%) rotate(5deg) scale(${1 + back * 0.08})`, offset: 0.15 }, { transform: `translate(-4%, ${back * 5}%) rotate(-4deg)`, offset: 0.4 }, { transform: 'translate(2%, 0) rotate(2deg)', offset: 0.7 }, { transform: 'none' }],
      { duration: 420, easing: 'ease-out' },
    )
  }, [b.hp, b.from])
  const [cut, cracks] = ICE_WEAR[wearOf(b)]
  return (
    <div ref={ref} className="ice-wall">
      <div style={cut ? { clipPath: cut } : undefined}>
        {children}
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path d={cracks} className="dark" />
          <path d={cracks} className="lit" />
          <path className="ice-flash" d="M18 92L26 30 40 40 52 8 66 34 80 22 90 92Z" />
        </svg>
      </div>
    </div>
  )
}

const CRACK = '0,5 6,2 11,8 17,3 24,7 30,1 36,8 43,3 50,9 56,2 63,7 70,1 76,8 83,3 90,8 95,3 100,5'
/** One crack line; every other one's zigzag is mirrored for variety (inside the drawing: flipping the whole
 *  element would also flip which way it runs). */
const Crack = ({ n, fly, row, since }: { n: number; fly: number; row: number; since: number }) => (
  <svg className="quake-run" viewBox="0 0 100 10" preserveAspectRatio="none" style={{ '--fly': `${fly}ms`, '--row': `${row}%`, animationDelay: startAt(since, 0, fly) } as Vars}>
    <g transform={n % 2 ? 'matrix(1 0 0 -1 0 10)' : undefined}>
      <polyline className="glow" points={CRACK} />
      <polyline points={CRACK} />
    </g>
  </svg>
)

/** Earthquake: cracks race along the ground. 1v1: across the screen from your half to theirs. Team fights
 *  (Nov 26): from the caster's spot to the target's, angled like the other spells (tilted on a portrait phone). */
function QuakeRun({ b, team, ice }: { b: Bolt; team: boolean; ice?: Bolt }) {
  const since = useSinceThrow(b)
  const ref = useRef<HTMLDivElement>(null)
  const [path, setPath] = useState<Vars | null>(null)
  useLayoutEffect(() => {
    if (!team) return
    const layer = ref.current?.parentElement
    const duel = layer?.parentElement
    const from = duel?.querySelector(`[data-fid="${b.by}"]`)
    const to = duel?.querySelector(`[data-fid="${b.to}"]`)
    if (!layer || !from || !to || from === to) return
    const L = layer.getBoundingClientRect()
    const mid = (el: Element) => {
      const r = el.getBoundingClientRect()
      return [r.left + r.width / 2 - L.left, r.top + r.height / 2 - L.top]
    }
    const [x0, y0] = mid(from)
    const stop = ice && iceSpot(layer, b, ice)
    const [x1, y1] = stop ? [stop.x, stop.y] : mid(to)
    setPath({ left: x0, top: y0, width: Math.hypot(x1 - x0, y1 - y0), transform: `rotate(${(Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI}deg)` })
  }, [team, b.by, b.to, b.ice]) // eslint-disable-line react-hooks/exhaustive-deps -- measured as it appears, and if the ice in its way goes
  if (team)
    return (
      <div ref={ref} className="quake-path" style={path ?? { display: 'none' }}>
        {[4, 43, 82].map((row, n) => (
          <Crack key={n} n={n} fly={b.fly} row={row} since={since} />
        ))}
      </div>
    )
  return (
    <div ref={ref} className={`quake-1v1 from-${b.from}`}>
      {[21, 43, 65, 87].map((row, n) => (
        <Crack key={n} n={n} fly={b.fly} row={row} since={since} />
      ))}
    </div>
  )
}

// The page redraws about every 80 ms (250 ms with a menu open), so a spell can show up a little after it was thrown.
// Its animation starts from where the spell really is, so it reaches the target exactly when it lands. That needs bolt
// times on this page's clock (performance.now()); online, online.ts converts the server's.
let localClock = true
// eslint-disable-next-line react-refresh/only-export-components
export const setLocalBoltClock = (on: boolean) => {
  localClock = on
}
/** ms since the throw, as of when this bolt first appears on screen (0 without a local clock). */
const useSinceThrow = (b: Bolt) => useState(() => (localClock ? Math.max(0, Math.min(b.fly, performance.now() - b.t)) : 0))[0]
/** animation-delay for animations that start `at` ms after the throw, on something first drawn `since` ms after it. */
const startAt = (since: number, ...at: number[]) => at.map((ms) => `${Math.round(ms - since)}ms`).join(', ')

/** The spell this one was before it was parried back. */
const caughtBy = (back: Bolt, bolts: Bolt[]) => bolts.filter((x) => x.parried && x.to === back.by && x.by === back.to && x.t < back.t).pop()

/** The flight's own easing (fx2d.css, .bolt: cubic-bezier(0.5, 0, 0.9, 0.6)): how far along it is at `p` of its time. */
function flown(p: number) {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 12; i++) {
    const m = (lo + hi) / 2
    if (1.5 * m * (1 - m) ** 2 + 2.7 * m * m * (1 - m) + m ** 3 < p) lo = m
    else hi = m
  }
  return 1.8 * lo * lo * (1 - lo) + lo ** 3
}

/** Thrown from your hand: your own spells, not a familiar's attack, a shield letting go or the Glacier's wall. */
const byHand = (b: Bolt) => b.by === 'player' && b.kind === 'hit' && !b.reflected && b.el !== 'glacier' && b.name !== 'Shield burst' && !isFamiliar(b.el)

/** One flying spell. In team fights, and for anything that starts somewhere of its own (your hand, the spot where it was
 *  parried), its path is measured once as it appears: each fighter's window is marked data-fid.
 *  `rune` and `nth`: one crystal of a Shatter. `caught`: the spell this one was before a parry turned it round. */
/** 2.5D: you see the back of what flies away from your side and the face of what comes at you or your teammate. */
const viewOf = (b: Pick<Bolt, 'from'>): View => (b.from === 'enemy' ? 'front' : 'away')
/** 2.5D: how far away a window stands. */
const depthOf = (el: Element) => (el.classList.contains('you') ? 1 : el.classList.contains('ally') ? (innerHeight > innerWidth ? MATE : 1) : FAR)
const ECHOES = [0, 1, 2, 3]
const UPRIGHT = ['glacier', 'storm', 'pack']
/** Upright phone, with a teammate: a spell between you and the foe on your teammate's side would cross your teammate's window,
 *  so it swings round it, through the open side. Still starts and ends in the middle. Never a Glacier or what hits one:
 *  those meet on the straight line (iceSpot). */
function bendOf(duel: Element, from: Element, to: Element, b: Bolt) {
  const ally = innerHeight > innerWidth && !b.hpMax && !b.ice ? duel.querySelector('.duel-side.ally') : null
  const foe = from.classList.contains('you') ? to : to.classList.contains('you') ? from : null
  if (!ally || !foe) return 0
  const mid = (el: Element) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2 }
  const side = Math.sign(mid(ally) - innerWidth / 2)
  return (mid(foe) - innerWidth / 2) * side > innerWidth * 0.1 ? -side * innerWidth * 0.17 : 0
}

function FlyingBolt({ b, team, deep, rune, nth = 0, caught, ice }: { b: Bolt; team: boolean; deep?: boolean; rune?: string; nth?: number; caught?: Bolt; ice?: Bolt }) {
  const since = useSinceThrow(b)
  const ref = useRef<HTMLDivElement>(null)
  const [path, setPath] = useState<Vars | null>(null)
  const [hand, setHand] = useState(false)
  const echoes = useRef<(HTMLElement | null)[]>([])
  const run = useRef<{ go: Animation; x: number; y: number; start: number; stop: { x: number; y: number; depth: number }; time: number } | null>(null)
  useLayoutEffect(() => {
    const palm = byHand(b) ? handSpot(performance.now()) : null
    if (!team && !deep && !palm && !b.reflected && !rune) return
    const layer = ref.current?.parentElement
    const duel = layer?.parentElement
    const from = duel?.querySelector(`[data-fid="${b.by}"]`)
    const to = duel?.querySelector(`[data-fid="${b.to}"]`)
    if (!layer || !from || !to || from === to) return
    const L = layer.getBoundingClientRect()
    const at = (el: Element, fx: number, fy: number) => {
      const r = el.getBoundingClientRect()
      return [r.left + r.width * fx - L.left, r.top + r.height * fy - L.top]
    }
    const midY = team || deep ? 0.5 : 0.46
    const hand0 = palm && at(from, palm.x, palm.y)
    let [x0, y0] = hand0 ?? at(from, 0.5, midY)
    const stop = deep && ice ? iceSpot(layer, b, ice) : null // it ends on a Glacier
    const [x1, y1] = stop ? [stop.x, stop.y] : at(to, 0.5, midY)
    // Sideways: from wherever your hand is, it flies along the line from the middle of your window to the middle of theirs.
    if (deep && hand0 && innerWidth > innerHeight) {
      const [cx, cy] = at(from, 0.5, midY)
      const [dx, dy] = [x1 - cx, y1 - cy]
      const k = Math.max(-0.3, Math.min(0.3, ((hand0[0] - cx) * dx + (hand0[1] - cy) * dy) / (dx * dx + dy * dy || 1)))
      x0 = cx + dx * k
      y0 = cy + dy * k
    }
    const near = depthOf(from)
    const far = stop ? stop.depth : depthOf(to)
    let start = near
    let done = 0 // how much of the way it had gone before (a parry turned it round)
    if (caught && deep) {
      // The same turn in depth: how far away it had got, and where that is on the line between the two windows.
      const k = Math.min(1, (b.t + since - caught.t) / Math.max(1, caught.fly))
      start = far + (near - far) * k
      const p = (1 / start - 1 / far) / (1 / near - 1 / far)
      x0 = x1 + (x0 - x1) * p
      y0 = y1 + (y0 - y1) * p
      done = 1 - p
    } else if (caught) {
      // Parried a little before it reached them: it turns round right where it was last seen (`since`: this one shows up
      // a redraw or two after the parry, and the old one flew on until then).
      const k = flown(Math.min(1, (b.t + since - caught.t) / Math.max(1, caught.fly)))
      x0 = x1 + (x0 - x1) * k
      y0 = y1 + (y0 - y1) * k
    }
    const a = Math.atan2(y1 - y0, x1 - x0)
    const deg = (a * 180) / Math.PI
    const off = rune ? (nth % 2 ? 1 : -1) * (0.09 + 0.05 * nth) * Math.min(L.width, L.height) : 0
    setHand(!!palm)
    if (deep) {
      const wait = nth * SHATTER_STEP_MS
      const frames = depthFlight({ x: x0, y: y0 }, { x: x1, y: y1 }, start, far, { by: bendOf(duel!, from, to, b), done })
      const duration = Math.max(1, b.fly - wait)
      const go = ref.current!.animate(frames, { duration, delay: wait, fill: 'forwards' })
      go.currentTime = since
      if (stop) run.current = { go, x: x0, y: y0, start, stop, time: b.fly }
      // Its trail: soft lights on the same flight a moment later, so they shrink into the distance like the spell does.
      echoes.current.forEach((e, k) => {
        if (e) e.animate(frames, { duration, delay: wait + duration * 0.045 * (k + 1) }).currentTime = since
      })
    }
    // Drawn heading straight up (its back) or down (its face): turned to point the way it goes. What has a right way up
    // (creatures, an iceberg, a storm cloud) only leans.
    const turn = ((deg + (b.from === 'enemy' ? -90 : 90) + 540) % 360) - 180
    const lean = isFamiliar(b.el) || UPRIGHT.includes(b.el) ? Math.max(-24, Math.min(24, turn * 0.5)) : turn
    setPath({ '--lean': `${lean}deg`, '--x0': `${x0}px`, '--y0': `${y0}px`, '--x1': `${x1}px`, '--y1': `${y1}px`, '--turn': `${deg}deg`, '--up': `${-deg}deg`, '--lx': `${-Math.sin(a) * off}px`, '--ly': `${Math.cos(a) * off}px`, ...(hand0 && { '--hx': `${hand0[0]}px`, '--hy': `${hand0[1]}px` }) })
  }, [team, deep, b.by, b.to]) // eslint-disable-line react-hooks/exhaustive-deps -- measured once, as it appears
  // The Glacier in its way is gone: it flies on to its target from where it is.
  useLayoutEffect(() => {
    const was = run.current
    const to = ref.current?.closest('.duel')?.querySelector(`[data-fid="${b.to}"]`)
    if (!b.freed || !was || !to || !ref.current) return
    run.current = null
    const gone = Math.max(0, Math.min(was.time, Number(was.go.currentTime ?? 0)))
    const depth = was.start + ((was.stop.depth - was.start) * gone) / was.time
    const p = was.stop.depth === was.start ? 0 : (1 / depth - 1 / was.start) / (1 / was.stop.depth - 1 / was.start)
    const L = ref.current.parentElement!.getBoundingClientRect()
    const r = to.getBoundingClientRect()
    was.go.cancel()
    ref.current.animate(depthFlight({ x: was.x + (was.stop.x - was.x) * p, y: was.y + (was.stop.y - was.y) * p }, { x: r.left + r.width / 2 - L.left, y: r.top + r.height * 0.5 - L.top }, depth, depthOf(to)), { duration: Math.max(1, b.fly - gone), fill: 'forwards' })
  }, [b.freed]) // eslint-disable-line react-hooks/exhaustive-deps -- once, when the ice goes
  const aside = path && !deep && b.to !== 'player' && b.by !== 'player' // not yours, not at you: smaller, out of the way
  const late = nth * SHATTER_STEP_MS
  const look = rune ? { ...b, name: 'Shatter', runes: [rune], color: rune } : b
  return (
    <>
      {deep && ECHOES.map((k) => <i key={k} ref={(e) => { echoes.current[k] = e }} className={`echo25 tier-${b.tier}`} style={{ color: fxColor(look), '--k': k } as Vars} aria-hidden="true" />)}
      <div ref={ref} className={`bolt from-${b.from} ${b.kind} tier-${b.tier} el-${b.el} ${path ? 'path' : ''} ${aside ? 'aside' : ''} ${hand ? 'hand' : ''} ${path && b.reflected ? 'back' : ''} ${rune ? 'rune' : ''} ${deep ? 'deep' : ''} ${b.lobK ? 'super' : ''} ${b.el === 'raven' ? (b.name === 'Swoop' ? 'swoop' : 'peck') : ''}`} style={{ color: fxColor(look), '--fly': `${b.fly - late}ms`, '--k': b.lobK, animationDelay: `${late - since}ms`, ...path } as Vars}>
        <i className="speedlines" aria-hidden="true" />
        {!!b.lobK && <span className="super-trail" aria-hidden="true">{[0, 1, 2, 3, 4].map((k) => <i key={k} style={{ '--n': k } as Vars} />)}</span>}
        {deep && b.hpMax ? <IceWall b={b}><Projectile b={look} view={viewOf(b)} /></IceWall> : <Projectile b={look} view={deep ? viewOf(b) : undefined} />}
        {path && b.reflected && <i className={`turn-arc ${b.from}`} aria-hidden="true" />}
      </div>
      {path && hand && nth === 0 && (
        <div className={`cast-burst tier-${b.tier}`} style={{ color: fxColor(b), ...path } as Vars} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((k) => <i key={k} style={{ '--rot': `${(k - 3) * 21}deg` } as Vars} />)}
          <b />
        </div>
      )}
    </>
  )
}

/** Lightning's main channel, tail to head, and its hair-thin side branches. */
const BOLT_LINE = 'M2 56 L10 52 L14 54 L22 47 L27 49 L33 42 L38 51 L45 47 L50 49 L58 39 L60 46 L68 44 L74 48 L84 45 L98 46'
const BOLT_BRANCHES = 'M38 51 L41 56 L40 60 L44 66 M41 56 L46 58 M58 39 L61 34 L60 30 L65 25 M61 34 L65 35 M22 47 L23 41 L20 37 M74 48 L77 53 L76 57 M84 45 L87 41'

const MIX: Record<string, string> = { magma: 'F', storm: 'L', glacier: 'I', twilight: 'U', steam: 'W', thermal: 'I', plasma: 'L', sunfire: 'F', grave: 'U' }

type Stop = [number, string, number?]
/** Gradient stops: [offset, color, opacity]. */
const stops = (s: Stop[]) => s.map(([o, c, a], k) => <stop key={k} offset={o} stopColor={c} stopOpacity={a ?? 1} />)

/** What flies: drawn facing right (flipped for the enemy). Bigger for heavies and signatures.
 *  Dec 21 look, halfway between painted and flat: every shape has a clean outline, and the texture stays inside it
 *  (`paint` for fire, water and energy, `grain` for rock, ice, bone and steel). Gradients for form, thin lines for detail. */
// eslint-disable-next-line react-refresh/only-export-components
export function projectileArt(b: Bolt, view?: View): ReactElement | null {
  if (!view) return flatArt(b)
  const own = depthArt(b, view)
  if (own) return <svg className="projectile" viewBox="0 0 100 100" aria-hidden="true">{own}</svg>
  // The rest look the same from every side: without their tail, moved to the middle.
  const flat = flatArt(b, view)
  const dx = b.kind === 'counter' ? 0 : (entry(OFF_CENTRE, b.el) ?? 0)
  return flat && (
    <svg className="projectile" viewBox="0 0 100 100" data-centred="" aria-hidden="true">
      <g transform={`translate(${-dx} 0)`}>{flat.props.children}</g>
    </svg>
  )
}

/** The side view. With `view`, the same without what trails behind it. */
function flatArt(b: Bolt, view?: View): ReactElement<{ children: ReactElement }> | null {
  // Familiars and Enchanter spells have their own art (classFx2d.tsx).
  if (b.kind !== 'counter') {
    const own = classArt(b, view)
    if (own) return own as ReactElement<{ children: ReactElement }>
  }
  const el = entry(MIX, b.el) ?? b.el
  const sig = b.tier === 'signature'
  const id = `p${b.id}`
  const blur = `url(#${id}b)`
  const warp = `url(#${id}w)` // a slow wave (trails, mist)
  const fine = `url(#${id}f)` // a smaller wave (energy, water, wisps)
  const grain = `url(#${id}g)` // a speckled surface texture for solid things
  const paint = `url(#${id}m)` // painted light and dark streaks inside a shape
  const trail = `url(#${id}t)`
  const g = (n: string | number) => `url(#${id}${n})`
  /** Shared filters plus the trail gradient. */
  const defs = (c: string, mid: string) => (
    <defs>
      <FxFilters id={id} />
      <linearGradient id={`${id}t`} x1="0" x2="1">
        <stop offset="0" stopColor={c} stopOpacity="0" />
        <stop offset="1" stopColor={mid} stopOpacity="0.7" />
      </linearGradient>
    </defs>
  )
  /** Thin wispy streaks behind a spell, rippled. */
  const wisps = (cols: string[]) => !view && (
    <g filter={fine} fill="none" strokeLinecap="round">
      <path d="M8 47 Q30 41 54 42" stroke={cols[0]} strokeWidth="0.7" opacity="0.7" />
      <path d="M14 55 Q34 58 56 56" stroke={cols[1]} strokeWidth="0.6" opacity="0.6" />
      <path d="M22 44 Q40 38 58 46" stroke={cols[2]} strokeWidth="0.5" opacity="0.6" />
      <path d="M4 52 Q24 50 46 52" stroke={cols[1]} strokeWidth="0.5" opacity="0.5" />
    </g>
  )
  const heavy = b.tier === 'heavy' && b.shape === 'h' // a heavy is its own thing, not a light one drawn bigger
  let art: ReactElement
  if (b.kind === 'counter')
    // A counterspell: a thin rippling ring of the element that beats theirs, a faint glow, spinning.
    art = (
      <>
        {defs(b.color, '#fff')}
        <circle cx="50" cy="50" r="30" fill="none" stroke={b.color} strokeWidth="8" opacity="0.45" filter={blur} />
        <g className="spin" filter={fine}>
          <circle cx="50" cy="50" r="30" fill="none" stroke={b.color} strokeWidth="2.2" />
          <circle cx="50" cy="50" r="26" fill="none" stroke={b.color} strokeWidth="0.6" opacity="0.7" />
          <path d="M24 40 A28 28 0 0 1 62 22" fill="none" stroke="#fff" strokeWidth="0.6" opacity="0.7" />
        </g>
      </>
    )
  else if (b.el === 'F') // only Fire itself: Magma and Sunfire (fire mixes) have their own art below
    art = sig ? (
      // Meteor: a grainy dark rock, lit on top, thin glowing lava seams, inside licking fire.
      <>
        {defs('#ff3d1f', '#ffb13d')}
        <defs>
          <linearGradient id={`${id}2`} x1="0.2" y1="0" x2="0.8" y2="1">{stops([[0, '#7a5034'], [0.5, '#3e2618'], [1, '#1a0e08']])}</linearGradient>
        </defs>
        <Flame id={id} transform="translate(0 -23) scale(1.04 1.46)" />
        {wisps(['#ffb347', '#ff8a2a', '#ffd06a'])}
        <path d="M54 32 L72 22 L90 32 L94 54 L82 72 L60 74 L50 56 Z" fill={g(2)} filter={grain} />
        <path d="M62 34 L66 42 L60 50 L64 58 M74 44 L82 52 L80 62 M66 64 L72 58" fill="none" stroke="#ff8a2a" strokeWidth="2" opacity="0.6" filter={blur} />
        <path d="M62 34 L66 42 L60 50 L64 58 M74 44 L82 52 L80 62 M66 64 L72 58" fill="none" stroke="#ffd060" strokeWidth="0.5" strokeLinejoin="round" />
      </>
    ) : (
      // Fireball: a clean-edged flame with its hot heart toward the front, embers behind.
      <>
        {defs('#ff5a1f', '#ff7a2a')}
        {/* Heavy: a three-headed blaze, two flames streaming off a bigger one. */}
        {heavy && <Flame id={`${id}`} transform="translate(-4 -8) scale(0.62)" />}
        {heavy && <Flame id={`${id}`} transform="translate(-4 46) scale(0.62)" />}
        <Flame id={id} transform={heavy ? 'translate(6 -4) scale(0.98 1.08)' : undefined} />
        {!view && <g fill="#ffb347"><circle cx="18" cy="38" r="0.7" /><circle cx="10" cy="60" r="0.5" /><circle cx="30" cy="66" r="0.6" /><circle cx="26" cy="33" r="0.4" /></g>}
      </>
    )
  else if (b.el === 'magma')
    // Magma: a wobbling glob, molten in the middle, crusting dark and grainy at the rim, thin drips behind.
    art = (
      <>
        {defs('#c22a08', '#ff6a1f')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.45" cy="0.42" r="0.6">{stops([[0, '#ffd060'], [0.3, '#ff8a24'], [0.65, '#c8341a'], [1, '#3a0c04']])}</radialGradient>
        </defs>
        {!view && <path d="M0 50 Q26 32 58 36 L58 64 Q26 68 0 50 Z" fill={trail} opacity="0.6" filter={warp} />}
        {!view && <g fill="#e0501a" filter={fine}><circle cx="14" cy="58" r="1.6" /><circle cx="26" cy="63" r="2.2" /><circle cx="38" cy="60" r="2.8" /><circle cx="22" cy="44" r="1.3" /></g>}
        <g className="wobble" style={{ transformOrigin: '66px 50px' }}>
          <path d="M44 50 Q44 26 66 24 Q90 24 92 48 Q94 72 70 76 Q54 78 48 66 Q38 66 44 50 Z" fill={g(1)} filter={paint} />
          <path d="M80 62 Q84 58 86 54 M60 70 Q66 70 70 68 M50 44 Q52 38 56 36" fill="none" stroke="#2a0802" strokeWidth="0.6" opacity="0.7" strokeLinecap="round" />
        </g>
      </>
    )
  else if (b.el === 'steam')
    // Steam: a rolling, wispy cloud, pale on top and grey-blue underneath, in clean round puffs.
    art = (
      <>
        {defs('#cfd8df', '#ffffff')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.4" cy="0.3" r="0.7">{stops([[0, '#ffffff'], [0.55, '#dbe4ea'], [1, '#9fb0be']])}</radialGradient>
        </defs>
        {!view && <path d="M0 50 Q30 30 60 34 L60 66 Q30 70 0 50 Z" fill={trail} opacity="0.5" filter={warp} />}
        <g className="spin" filter={paint} opacity="0.94">
          {[[36, 44, 13], [42, 58, 15], [60, 60, 17], [50, 36, 16], [66, 44, 18]].map(([x, y, r], k) => (
            <circle key={k} cx={x} cy={y} r={r} fill={g(1)} />
          ))}
        </g>
        {wisps(['#ffffff', '#cfd8df', '#e8eef2'])}
      </>
    )
  else if (b.el === 'thermal')
    // Thermal Shock: a ball half flame, half ice, the two bleeding together along a thin dark crack.
    art = (
      <>
        {defs('#ff6aa8', '#ffffff')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.3" cy="0.4" r="0.7">{stops([[0, '#ffd06a'], [0.5, '#ff7a24'], [1, '#8a1e08']])}</radialGradient>
          <linearGradient id={`${id}2`} x1="0" y1="0" x2="0.4" y2="1">{stops([[0, '#e8f7ff'], [0.5, '#8ccbef'], [1, '#2d6f9e']])}</linearGradient>
        </defs>
        {!view && <path d="M0 50 Q30 26 62 32 L62 68 Q30 74 0 50 Z" fill={trail} opacity="0.5" filter={warp} />}
        <path d="M68 22 A28 28 0 0 0 68 78 Z" fill={g(1)} filter={paint} />
        <path d="M68 22 A28 28 0 0 1 68 78 Z" fill={g(2)} filter={grain} />
        <path d="M74 30 L80 40 M76 60 L84 54" fill="none" stroke="#f4fbff" strokeWidth="0.4" opacity="0.8" />
        <path d="M68 22 L62 36 L72 48 L62 60 L70 78" fill="none" stroke="#3a2040" strokeWidth="0.6" strokeLinejoin="round" opacity="0.8" />
      </>
    )
  else if (b.el === 'plasma')
    // Plasma: a rippling magenta ball of energy, glowing, hair-thin tendrils curling round it.
    art = (
      <>
        {defs('#e83dff', '#ff9cff')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.45" cy="0.42" r="0.55">{stops([[0, '#fff0ff'], [0.3, '#ff9cff'], [0.7, '#b02ad8'], [1, '#5a1080']])}</radialGradient>
        </defs>
        {!view && <path d="M0 50 Q30 30 60 36 L60 64 Q30 70 0 50 Z" fill={trail} opacity="0.6" filter={warp} />}
        <circle cx="62" cy="50" r="30" fill="#e83dff" opacity="0.4" filter={blur} />
        <circle cx="62" cy="50" r="24" fill={g(1)} filter={paint} />
        <g className="spin" style={{ transformOrigin: '62px 50px' }} filter={fine}>
          <path d="M62 50 Q52 36 62 26 Q72 36 62 50 Q48 54 42 64 Q56 66 62 50 Q76 54 82 64 Q68 66 62 50" fill="none" stroke="#ffd6ff" strokeWidth="0.6" opacity="0.9" />
        </g>
      </>
    )
  else if (b.el === 'sunfire')
    // Sunfire: a blazing little sun, a rippling white-gold core and many thin turning rays.
    art = (
      <>
        {defs('#ffb81f', '#ffd866')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.5" cy="0.5" r="0.5">{stops([[0, '#fffbe8'], [0.35, '#ffd866'], [0.7, '#ff9a1a'], [1, '#d8640c']])}</radialGradient>
        </defs>
        {!view && <path d="M0 50 Q30 30 60 36 L60 64 Q30 70 0 50 Z" fill={trail} opacity="0.6" filter={warp} />}
        <circle cx="64" cy="50" r="30" fill="#ffc83a" opacity="0.45" filter={blur} />
        <g className="spin" style={{ transformOrigin: '64px 50px' }} stroke="#ffd866" strokeLinecap="round" opacity="0.85">
          {Array.from({ length: 16 }, (_, k) => {
            const a = (k * Math.PI) / 8
            const r1 = k % 2 ? 30 : 34
            return <line key={k} x1={64 + 18 * Math.cos(a)} y1={50 + 18 * Math.sin(a)} x2={64 + r1 * Math.cos(a)} y2={50 + r1 * Math.sin(a)} strokeWidth={k % 2 ? 0.5 : 0.8} />
          })}
        </g>
        <circle cx="64" cy="50" r="18" fill={g(1)} filter={paint} />
      </>
    )
  else if (b.el === 'grave')
    // Grave: a weathered, grainy tombstone with a thin carved cross, in a cold torn violet mist.
    art = (
      <>
        {defs('#6a4a8c', '#9a7ac0')}
        <defs>
          <linearGradient id={`${id}1`} x1="0" y1="0" x2="1" y2="0.6">{stops([[0, '#b4a8c2'], [0.5, '#7a6c8c'], [1, '#3e3250']])}</linearGradient>
        </defs>
        {!view && <path d="M0 50 Q30 28 56 34 L56 66 Q30 72 0 50 Z" fill={trail} opacity="0.6" filter={warp} />}
        <circle cx="66" cy="54" r="28" fill="#6a4a8c" opacity="0.5" filter={blur} />
        <g className="upright">
          <path d="M52 80 L52 40 A14 14 0 0 1 80 40 L80 80 Z" fill={g(1)} filter={grain} />
          <path d="M66 46 v24 M60 54 h12" fill="none" stroke="#2a2038" strokeWidth="1" />
          <path d="M66.6 46 v24 M60 54.6 h12" fill="none" stroke="#c8bcd6" strokeWidth="0.3" opacity="0.6" />
          <path d="M56 36 Q60 28 68 27" fill="none" stroke="#d8cee4" strokeWidth="0.4" opacity="0.7" />
          <path d="M44 82 Q66 74 88 82" fill="none" stroke="#9a7ac0" strokeWidth="5" opacity="0.5" filter={warp} />
        </g>
      </>
    )
  else if (b.el === 'twilight')
    // Twilight: a rippling disc of pale light and deep violet turning into each other, a faint glow.
    art = (
      <>
        {defs('#a07ad8', '#d6c4f2')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.4" cy="0.4" r="0.6">{stops([[0, '#ffffff'], [0.6, '#e2d6f6'], [1, '#a07ad8']])}</radialGradient>
          <radialGradient id={`${id}2`} cx="0.6" cy="0.6" r="0.6">{stops([[0, '#4a2a74'], [1, '#14081f']])}</radialGradient>
        </defs>
        {!view && <path d="M0 50 Q30 30 60 36 L60 64 Q30 70 0 50 Z" fill={trail} opacity="0.6" filter={warp} />}
        <circle cx="64" cy="50" r="30" fill="#a07ad8" opacity="0.4" filter={blur} />
        <g className="spin" style={{ transformOrigin: '64px 50px' }} filter={paint}>
          <circle cx="64" cy="50" r="24" fill={g(1)} />
          <path d="M64 26 A24 24 0 0 1 64 74 A12 12 0 0 1 64 50 A12 12 0 0 0 64 26 Z" fill={g(2)} />
          <circle cx="64" cy="50" r="24" fill="none" stroke="#f2ecfb" strokeWidth="0.4" opacity="0.7" />
        </g>
      </>
    )
  else if (b.el === 'glacier')
    // Advancing Glacier: a wall of grainy, translucent ice, hair-thin facet edges and cracks.
    art = (
      <>
        {defs('#7fd0ff', '#e8f8ff')}
        <defs>
          <linearGradient id={`${id}1`} x1="0" y1="0" x2="0.3" y2="1">{stops([[0, '#e8f7ff'], [0.45, '#8ccbef'], [1, '#2d6f9e']])}</linearGradient>
        </defs>
        <g className="upright">
          <path d="M8 94 Q40 84 96 94" fill="none" stroke="#dff4ff" strokeWidth="6" opacity="0.4" filter={warp} />
          <path d="M18 92 L26 30 L40 40 L52 8 L66 34 L80 22 L90 92 Z" fill={g(1)} filter={grain} />
          <path d="M26 30 L36 92 M40 40 L44 40 L58 60 L52 8 M66 34 L58 60 L74 60 L80 22 M58 60 L44 92 M74 60 L90 92" fill="none" stroke="#f4fbff" strokeWidth="0.4" opacity="0.65" />
          <path d="M30 60 L34 66 M62 74 L68 80 M48 50 L50 56" fill="none" stroke="#163f60" strokeWidth="0.35" opacity="0.6" />
        </g>
      </>
    )
  else if (el === 'I' && sig)
    // Frozen Prison: a cage of grainy translucent ice bars with thin bright edges, in a faint cold mist.
    art = (
      <>
        {defs('#5fc8ff', '#dff6ff')}
        <defs>
          <linearGradient id={`${id}1`} x1="0" x2="1">{stops([[0, '#e8f7ff'], [0.4, '#8ccbef'], [1, '#2d6f9e']])}</linearGradient>
          <linearGradient id={`${id}2`} x1="0" y1="0" x2="0" y2="1">{stops([[0, '#e8f7ff'], [1, '#5aa6d8']])}</linearGradient>
        </defs>
        <g className="upright">
          <rect x="10" y="8" width="80" height="84" rx="12" fill="#bfe6fb" opacity="0.3" filter={blur} />
          {[26, 42, 58, 74].map((x) => (
            <g key={x}>
              <path d={`M${x - 5} 14 L${x} 10 L${x + 5} 14 L${x + 5} 86 L${x} 90 L${x - 5} 86 Z`} fill={g(1)} filter={grain} />
              <path d={`M${x - 2} 16 L${x - 2} 80 M${x + 1} 40 L${x + 3} 46`} fill="none" stroke="#f4fbff" strokeWidth="0.4" opacity="0.7" />
            </g>
          ))}
          <path d="M10 10 Q50 5 90 10 L90 16 Q50 12 10 16 Z" fill={g(2)} filter={grain} />
          <path d="M10 84 Q50 80 90 84 L90 92 Q50 88 10 92 Z" fill={g(2)} filter={grain} />
        </g>
      </>
    )
  else if (el === 'I')
    // Ice shard: one long translucent crystal, grainy frost inside, hair-thin facet lines and cracks, cold mist.
    art = (
      <>
        {defs('#bfe6fb', '#bfe6fb')}
        <defs>
          <linearGradient id={`${id}1`} x1="0" y1="0" x2="0" y2="1">{stops([[0, '#e8f7ff'], [0.5, '#8ccbef'], [1, '#2d6f9e']])}</linearGradient>
          <linearGradient id={`${id}2`} x1="0" x2="1">{stops([[0, '#1f5a85', 0.6], [1, '#bfe6fb', 0.9]])}</linearGradient>
          <clipPath id={`${id}c`}><path d="M14 50 L26 43 L62 37 L98 50 L62 63 L24 57Z" /></clipPath>
        </defs>
        {!view && <path d="M0 50 Q30 40 60 44 L60 56 Q30 60 0 50Z" fill={trail} opacity="0.5" filter={warp} />}
        {/* Heavy: a volley, two shorter spears flanking the long one. */}
        {heavy && ['M10 24 L22 17 L52 15 L80 27 L50 34 L20 30Z', 'M6 74 L18 69 L48 65 L76 74 L46 84 L16 81Z'].map((p) => (
          <g key={p}>
            <path d={p} fill={g(1)} filter={grain} />
            <path d={p} fill="none" stroke="#f4fbff" strokeWidth="0.6" opacity="0.8" />
          </g>
        ))}
        <g clipPath={g('c')}>
          <g filter={grain}>
            <rect width="100" height="100" fill={g(1)} />
            <path d="M14 50 L98 50 L62 63 L24 57Z" fill={g(2)} opacity="0.7" />
          </g>
          <path d="M40 39 L46 62 M62 37 L58 63" stroke="#f4fbff" strokeWidth="0.3" opacity="0.55" />
          <path d="M30 46 L70 44 L82 47" stroke="#f4fbff" strokeWidth="0.4" fill="none" opacity="0.7" />
          <path d="M50 52 L55 57 M66 51 L71 56 M36 53 L38 56" stroke="#163f60" strokeWidth="0.3" opacity="0.6" />
        </g>
        <path d="M26 43 L62 37 L98 50" fill="none" stroke="#f4fbff" strokeWidth="0.4" opacity="0.8" />
        <g fill="#cdeeff" opacity="0.8"><path d="M6 41 L8.5 40 L9 41.6 L6.6 42.4Z" /><path d="M4 59 L6 58.4 L6.4 60 L4.4 60.4Z" /><path d="M28 33 L30.5 32.6 L30.8 34 L28.4 34.4Z" /></g>
      </>
    )
  else if (el === 'W')
    art = sig ? (
      // Tidal Wave: a rippling curl of water, deep blue base to pale crest, thin foam lines torn off the lip.
      <>
        {defs('#2f7bff', '#9fd0ff')}
        <defs>
          <linearGradient id={`${id}1`} x1="0" y1="1" x2="0.4" y2="0">{stops([[0, '#0e2e6a'], [0.6, '#2f7bdc'], [1, '#bfe0fa']])}</linearGradient>
        </defs>
        <g className="upright">
          <path d="M2 98 L2 70 Q10 40 34 26 Q62 8 84 20 Q98 30 90 46 Q84 34 70 36 Q56 40 60 56 Q66 72 98 74 L98 98 Z" fill={g(1)} filter={paint} />
          <g filter={fine} fill="none" stroke="#eef7ff" strokeLinecap="round">
            <path d="M36 30 Q60 14 82 22" strokeWidth="0.6" opacity="0.8" />
            <path d="M20 50 Q30 36 44 30" strokeWidth="0.4" opacity="0.6" />
            <path d="M64 60 Q72 70 94 72" strokeWidth="0.4" opacity="0.5" />
          </g>
          <g fill="#eef7ff" filter={warp} opacity="0.85"><circle cx="90" cy="16" r="3" /><circle cx="84" cy="10" r="2.2" /><circle cx="96" cy="26" r="2" /><circle cx="78" cy="14" r="1.8" /></g>
        </g>
      </>
    ) : (
      // Water orb: a rippling ball of water, deep below, pale above, a thin curved sheen, fine droplets behind.
      <>
        {defs('#2f7bff', '#7ab8ff')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.4" cy="0.35" r="0.65">{stops([[0, '#cfe6ff'], [0.35, '#6aaaf6'], [0.75, '#2a6ad0'], [1, '#0e2e6a']])}</radialGradient>
        </defs>
        {!view && <path d="M0 50 Q30 32 60 38 L60 62 Q30 68 0 50 Z" fill={trail} opacity="0.5" filter={warp} />}
        {!view && <path d="M64 25 Q40 28 8 45 Q24 47 32 50 Q22 54 16 60 Q42 70 64 75 Z" fill="#2a6ad0" filter={paint} />}
        <circle cx="64" cy="50" r="26" fill={g(1)} filter={paint} />
        <path d="M42 54 Q52 47 62 53 Q74 60 87 52 M47 64 Q57 59 68 65" fill="none" stroke="#bfe0ff" strokeWidth="1" opacity="0.6" strokeLinecap="round" />
        <path d="M48 38 Q58 26 74 30" fill="none" stroke="#f0f8ff" strokeWidth="0.7" opacity="0.8" strokeLinecap="round" />
        <path d="M80 62 Q74 70 64 72" fill="none" stroke="#9fd0ff" strokeWidth="0.4" opacity="0.6" strokeLinecap="round" />
        {/* Heavy: a whirling ring of water round the ball, throwing two more off its rim. */}
        {heavy && (
          <g className="spin" style={{ transformOrigin: '64px 50px' }}>
            <path d="M64 12 A38 38 0 0 1 100 38 Q86 24 64 21 Z M64 88 A38 38 0 0 1 28 62 Q42 76 64 79 Z" fill="#6aaaf6" filter={paint} />
            <path d="M64 12 A38 38 0 0 1 100 38 M64 88 A38 38 0 0 1 28 62" fill="none" stroke="#e6f3ff" strokeWidth="1" strokeLinecap="round" />
            <circle cx="98" cy="46" r="6" fill={g(1)} /><circle cx="30" cy="54" r="6" fill={g(1)} />
          </g>
        )}
        {wisps(['#9fd0ff', '#5a9cf0', '#cfe6ff'])}
        {!view && <g fill="#7ab8ff"><circle cx="22" cy="42" r="1.4" /><circle cx="32" cy="62" r="1.8" /><circle cx="12" cy="56" r="1" /></g>}
      </>
    )
  else if (el === 'E' && sig) return null // Earthquake doesn't fly: their half just shakes
  else if (el === 'E')
    // Boulder: a grainy rock lit from the top left, thin cracks, a torn dust trail.
    art = (
      <>
        {defs('#8a6a40', '#a8865a')}
        <defs>
          <linearGradient id={`${id}1`} x1="0.1" y1="0" x2="0.8" y2="1">{stops([[0, '#c49a62'], [0.5, '#8a6a3c'], [1, '#3e2c14']])}</linearGradient>
        </defs>
        {!view && <path d="M0 50 Q30 32 56 36 L56 64 Q30 68 0 50 Z" fill={trail} opacity="0.5" filter={warp} />}
        {/* Heavy: a landslide. Slabs of rock ride above, below and behind the boulder. */}
        {heavy && (
          <>
            <path d="M34 20 L46 4 L70 6 L78 18 L60 24 L44 28 Z M40 78 L62 86 L82 78 L74 96 L50 98 Z M10 34 L24 26 L30 40 L18 48 Z M6 62 L22 56 L28 70 L14 80 Z M0 48 L8 46 L10 54 L2 56 Z" fill={g(1)} filter={grain} />
            <path d="M34 20 L46 4 L70 6 L78 18 M10 34 L24 26 L30 40 M6 62 L22 56 L28 70 M40 78 L62 86 L82 78" fill="none" stroke="#e8c88a" strokeWidth="1" strokeLinejoin="round" opacity="0.55" />
          </>
        )}
        <path d="M30 32 L58 20 L88 36 L90 64 L64 80 L34 70 Z" fill={g(1)} filter={grain} />
        <path d="M30 32 L66 52 L90 64 M58 20 L66 52 L34 70" fill="none" stroke="#2a1c0a" strokeWidth="0.35" opacity="0.5" />
        <path d="M46 40 L54 48 L50 58 M74 42 L78 52 M60 66 L68 70" fill="none" stroke="#2a1c0a" strokeWidth="0.6" strokeLinecap="round" opacity="0.8" />
        <path d="M34 34 L56 24" fill="none" stroke="#e2c08a" strokeWidth="0.5" opacity="0.7" />
        {!view && <g fill="#a07a48" opacity="0.7"><circle cx="18" cy="44" r="1" /><circle cx="26" cy="60" r="0.8" /><circle cx="10" cy="52" r="0.6" /></g>}
      </>
    )
  else if ((el === 'L' && sig) || b.el === 'storm') return null // Thunderbolt and Storm don't fly: a storm forms over them and strikes
  else if (el === 'L')
    // Lightning: a thin, jagged white-hot channel in a yellow glow, with hair-thin side branches.
    art = (
      <>
        {defs('#ffd23f', '#fff1a0')}
        {/* Heavy: a forked strike, the same bolt with two more splitting off to its sides. */}
        {heavy && ['translate(6 -20) rotate(-7 98 46) scale(0.86)', 'translate(6 30) rotate(7 98 46) scale(0.86)'].map((t) => (
          <g key={t} transform={t} fill="none" strokeLinejoin="round" strokeLinecap="round">
            <path d={BOLT_LINE} stroke="#ffd23f" strokeWidth="5" opacity="0.7" filter={blur} />
            <path d={BOLT_LINE} stroke="#fff1a0" strokeWidth="1.6" />
          </g>
        ))}
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={BOLT_LINE} stroke="#ffd23f" strokeWidth="5" opacity="0.8" filter={blur} />
          <path d={BOLT_LINE} stroke="#fff1a0" strokeWidth="1.4" />
          <path d={BOLT_LINE} stroke="#ffffff" strokeWidth="0.5" />
          <path d={BOLT_BRANCHES} stroke="#fff1a0" strokeWidth="0.45" opacity="0.85" />
        </g>
      </>
    )
  else if (b.shape === 'blade')
    // Execute: a grainy steel guillotine blade, thin honed edge, a dark wooden back, a torn violet aura.
    art = (
      <>
        {defs('#a05cd6', '#c58bff')}
        <defs>
          <linearGradient id={`${id}1`} x1="0" y1="0" x2="0.3" y2="1">{stops([[0, '#dcd8e8'], [0.5, '#8a84a0'], [1, '#4a4460']])}</linearGradient>
          <linearGradient id={`${id}2`} x1="0" x2="1">{stops([[0, '#8a6040'], [1, '#3e2614']])}</linearGradient>
        </defs>
        {!view && <path d="M0 50 Q20 30 40 34 L40 66 Q20 70 0 50 Z" fill={trail} opacity="0.6" filter={warp} />}
        <rect x="22" y="14" width="74" height="72" rx="10" fill="#a05cd6" opacity="0.45" filter={blur} />
        <rect x="26" y="18" width="14" height="64" rx="2" fill={g(2)} filter={grain} />
        <path d="M40 22 H90 V78 H40 Z" fill={g(1)} filter={grain} />
        <path d="M88 22 V78" stroke="#f4f2fa" strokeWidth="0.6" />
        <path d="M44 60 L80 54 M48 30 L70 28" fill="none" stroke="#3a3450" strokeWidth="0.35" opacity="0.6" />
      </>
    )
  else if (el === 'time')
    // Doom: a grainy pale skull, in the Time charge's yellow (Dec 19): old gold bone, burnt sockets with hot glints, amber smoke.
    art = (
      <>
        {defs('#b8780e', '#ffd166')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.4" cy="0.3" r="0.75">{stops([[0, '#fff0c2'], [0.55, '#d9a83c'], [1, '#5c3a0c']])}</radialGradient>
          <radialGradient id={`${id}2`} cx="0.5" cy="0.7" r="0.6">{stops([[0, '#ffc64a'], [0.6, '#a8640a', 0.8], [1, '#3a1c00', 0]])}</radialGradient>
        </defs>
        {!view && <path d="M0 50 Q26 26 50 32 L50 68 Q26 74 0 50 Z" fill={trail} opacity="0.6" filter={warp} />}
        <g className="upright">
          <ellipse cx="64" cy="42" rx="30" ry="34" fill={g(2)} filter={warp} />
          <path d="M64 16 Q90 16 92 42 Q93 55 83 59 L82 72 Q74 80 64 80 Q54 80 46 72 L45 59 Q35 55 36 42 Q38 16 64 16 Z" fill={g(1)} filter={grain} />
          <ellipse cx="54" cy="45" rx="7.5" ry="8.5" fill="#1a0e02" filter={fine} />
          <ellipse cx="74" cy="45" rx="7.5" ry="8.5" fill="#1a0e02" filter={fine} />
          <circle cx="55" cy="46" r="2.4" fill="#ffb31a" filter={blur} />
          <circle cx="75" cy="46" r="2.4" fill="#ffb31a" filter={blur} />
          <circle cx="55" cy="46" r="0.9" fill="#fff3c4" />
          <circle cx="75" cy="46" r="0.9" fill="#fff3c4" />
          <path d="M61 59 L64 52.6 L67 59 Z" fill="#241302" />
          <path d="M53 68.4 h22 M58 65 v7 M63 65 v7 M68 65 v7 M73 65 v7" fill="none" stroke="#3a2206" strokeWidth="0.5" />
          <path d="M44 28 Q50 20 60 18" fill="none" stroke="#ffffff" strokeWidth="0.4" opacity="0.6" />
        </g>
      </>
    )
  else if (el === 'U')
    // Doom: a grainy pale skull, deep shadow sockets with violet glints, ghost fire licking up behind it.
    art = (
      <>
        {defs('#8a3fd6', '#b07ae8')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.4" cy="0.3" r="0.75">{stops([[0, '#f2eefa'], [0.55, '#c8bedc'], [1, '#6a5a84']])}</radialGradient>
          <radialGradient id={`${id}2`} cx="0.5" cy="0.7" r="0.6">{stops([[0, '#c58bff'], [0.6, '#6a2ab0', 0.8], [1, '#2a0a50', 0]])}</radialGradient>
        </defs>
        {!view && <path d="M0 50 Q26 26 50 32 L50 68 Q26 74 0 50 Z" fill={trail} opacity="0.6" filter={warp} />}
        <g className="upright">
          <ellipse cx="64" cy="42" rx="30" ry="34" fill={g(2)} filter={warp} />
          <path d="M64 16 Q90 16 92 42 Q93 55 83 59 L82 72 Q74 80 64 80 Q54 80 46 72 L45 59 Q35 55 36 42 Q38 16 64 16 Z" fill={g(1)} filter={grain} />
          <ellipse cx="54" cy="45" rx="7.5" ry="8.5" fill="#1e1030" filter={fine} />
          <ellipse cx="74" cy="45" rx="7.5" ry="8.5" fill="#1e1030" filter={fine} />
          <circle cx="55" cy="46" r="2.4" fill="#c58bff" filter={blur} />
          <circle cx="75" cy="46" r="2.4" fill="#c58bff" filter={blur} />
          <circle cx="55" cy="46" r="0.9" fill="#e6c2ff" />
          <circle cx="75" cy="46" r="0.9" fill="#e6c2ff" />
          <path d="M61 59 L64 52.6 L67 59 Z" fill="#2e1848" />
          <path d="M53 68.4 h22 M58 65 v7 M63 65 v7 M68 65 v7 M73 65 v7" fill="none" stroke="#4a3a60" strokeWidth="0.5" />
          <path d="M44 28 Q50 20 60 18" fill="none" stroke="#ffffff" strokeWidth="0.4" opacity="0.6" />
        </g>
      </>
    )
  else
    art = (
      <>
        {defs(b.color, '#fff')}
        <circle cx="58" cy="50" r="24" fill={b.color} opacity="0.5" filter={blur} />
        <path d="M58 20 Q63 45 88 50 Q63 55 58 80 Q53 55 28 50 Q53 45 58 20 Z" fill={b.color} filter={paint} />
        <path d="M58 34 Q61 47 74 50 Q61 53 58 66 Q55 53 42 50 Q55 47 58 34 Z" fill="#fff" opacity="0.7" />
      </>
    )
  return (
    <svg className="projectile" viewBox="0 0 100 100" aria-hidden="true">
      {art}
    </svg>
  )
}

/** A baked projectile: one still image for the body, one per moving part (spin, wobble, upright). */
type Layer = { url: string; cls: string; origin: string }
const LAYERS = new Map<string, Layer[]>()
const BAKING = new Map<string, Promise<Layer[]>>() // under way: a look thrown twice at once bakes once
const FAILED = new Map<string, number>() // how many times a look didn't come out whole
const BAKE_TRIES = 3
const MOVERS = '.spin, .wobble, .upright'
const BAKE_PX = 768 // canvas size for the -20..120 view (glows reach past the 0..100 box)

/** The top-level moving parts of an svg (not ones nested inside another moving part). */
const moversOf = (svg: Element) => [...svg.querySelectorAll(MOVERS)].filter((e) => !e.parentElement?.closest(MOVERS))

/** Splits a live projectile svg into a still body and its moving parts, and bakes each to an image. */
function bakeLayers(key: string, svg: SVGSVGElement, color: string): Promise<Layer[]> {
  const p = BAKING.get(key) ?? bakeNow(key, svg, color).finally(() => BAKING.delete(key))
  BAKING.set(key, p)
  return p
}
async function bakeNow(key: string, svg: SVGSVGElement, color: string): Promise<Layer[]> {
  const pct = (x: number, y: number) => `${((x + 20) / 1.4).toFixed(2)}% ${((y + 20) / 1.4).toFixed(2)}%`
  const movers = moversOf(svg)
  const metas = movers.map((m) => {
    const cls = m.getAttribute('class') ?? ''
    const kind = cls.includes('upright') ? 'upright' : cls.includes('wobble') ? 'wobble' : 'spin'
    let origin = pct(50, 50)
    const st = (m as SVGGElement).style.transformOrigin
    if (kind === 'upright') {
      const bb = (m as SVGGraphicsElement).getBBox()
      origin = pct(bb.x + bb.width / 2, bb.y + bb.height / 2)
    } else if (svg.hasAttribute('data-centred')) {
      origin = pct(50, 50)
    } else if (st) {
      const [x, y] = st.split(' ').map(parseFloat)
      origin = pct(x, y)
    }
    return { kind, origin }
  })
  const copy = () => {
    const c = svg.cloneNode(true) as SVGSVGElement
    c.setAttribute('viewBox', '-20 -20 140 140')
    c.removeAttribute('class')
    return c
  }
  const base = copy()
  moversOf(base).forEach((m) => m.remove())
  const glow = { color, blur: BAKE_PX * 0.03 }
  const out: Promise<Layer>[] = [bake(`${key}|base`, base.outerHTML, BAKE_PX, glow).then((url) => ({ url, cls: '', origin: '50% 50%' }))]
  metas.forEach((meta, i) => {
    const c = copy()
    let keep: Element = moversOf(c)[i]
    keep.removeAttribute('class')
    ;(keep as SVGGElement).style.transformOrigin = ''
    while (keep.parentElement && keep !== c) {
      const parent: Element = keep.parentElement
      ;[...parent.children].forEach((sib) => sib !== keep && sib.tagName !== 'defs' && sib.remove())
      keep = parent
    }
    out.push(bake(`${key}|${i}`, c.outerHTML, BAKE_PX, glow).then((url) => ({ url, cls: meta.kind, origin: meta.origin })))
  })
  const layers = await Promise.all(out)
  // A picture that failed has no url. Such a set isn't kept, so the look's next throw bakes it again, but not for ever:
  // after BAKE_TRIES, whatever did come out has to do.
  const tries = (FAILED.get(key) ?? 0) + 1
  if (layers.every((l) => l.url) || tries >= BAKE_TRIES) LAYERS.set(key, layers)
  else FAILED.set(key, tries)
  return layers
}

// Swoop is in the key: it matches Peck in everything else, and the two used to show the same cached picture.
// So are a Shatter's runes: every chain of 2 or more is the same colour, and showed the first one's crystals (Dec 21).
const lookKey = (b: Pick<Bolt, 'kind' | 'el' | 'tier' | 'shape' | 'color' | 'name' | 'runes'>, view?: View) => `${view ?? ''}|${b.kind}|${b.el}|${b.tier}|${b.shape ?? ''}|${b.color}|${b.name === 'Swoop' ? 'swoop' : ''}|${b.runes?.join() ?? ''}`
/** Every spell look a fight can throw (the same kind, tier and color rules as combat.ts). */
// eslint-disable-next-line react-refresh/only-export-components
export function allLooks(): Bolt[] {
  const out: Bolt[] = []
  for (const el of [...Object.keys(ELEMENTS), ...Object.keys(COMBO_CHARGES)])
    for (const shape of [...shapesFor(el), COUNTER, QUICK].filter((s) => isValidSpell(el, s))) { // not what's switched off (Angelic, Unholy, counterspells)
      const self = (el === 'A' && shape !== COUNTER) || shape === 'veil'
      const kind: Bolt['kind'] = shape === COUNTER || shape === QUICK ? 'counter' : self ? 'heal' : 'hit'
      const p = PUNCHES.indexOf(shape)
      const tier: Bolt['tier'] = p === 0 || shape === QUICK ? 'light' : p === 1 || shape === COUNTER || el === 'A' ? 'heavy' : 'signature'
      out.push({ id: -1 - out.length, from: 'player', by: 'player', to: 'enemy', name: '', color: chargeInfo(el).color, kind, el, shape, tier, fly: 0, t: 0 })
    }
  // Dec 19: the Summoner's and Enchanter's looks too (their first throw used to bake mid-fight).
  for (const l of CLASS_LOOKS) out.push({ id: -1 - out.length, from: 'player', by: 'player', to: 'enemy', kind: 'hit', fly: 0, t: 0, ...l })
  return out.filter((b, i, a) => a.findIndex((x) => lookKey(x) === lookKey(b)) === i)
}
const WARMED = new Set<string>() // looks whose landing has been drawn once
const WARM_AT_ONCE = 6 // each one stays up about a second: embers and thorns come in late
const WARM_MS = 1200
const lookClass = (b: Bolt): ClassId => (isFamiliar(b.el) || b.el === PACK ? 'summoner' : b.el in ENCHANTER_CHARGES ? 'enchanter' : 'elementalist')

/** Bakes every spell look in the background, one at a time, as soon as the fight page opens (Dec 5): a look's first
 *  bake is heavy, and doing it mid-fight (the Archwizard throws almost every look) stuttered the arena.
 *  `foes`: the other classes in the fight, with a space between two (a string, so memo sees it hasn't changed). */
export const PreBake = memo(function PreBake({ cls, foes = '', deep = false }: { cls: ClassId; foes?: string; deep?: boolean }) {
  const [look, setLook] = useState<{ b: Bolt; view?: View; again: number } | null>(null)
  // Each look's landing plays once too, too faint to see (Dec 23). The first time an effect is drawn the graphics card
  // builds the programs for it, which froze the fight for up to half a second on the first Shatter.
  const [warm, setWarm] = useState<Bolt[]>([])
  useEffect(() => {
    loadFxTextures() // the landings below are drawn with them
    // Your own class first: that's what you throw first. Then what's thrown at you.
    const turn = (b: Bolt) => (lookClass(b) === cls ? 0 : foes.split(' ').includes(lookClass(b)) ? 1 : 2)
    const views: (View | undefined)[] = deep ? ['away', 'front'] : [undefined]
    const todo = allLooks()
      .flatMap((b) => views.map((view) => ({ b, view, art: !!projectileArt(b, view) }))) // Earthquake, Thunderbolt and Storm have nothing that flies
      .filter(({ b, view, art }) => (art && !LAYERS.has(lookKey(b, view))) || !WARMED.has(lookKey(b)))
      .sort((x, y) => turn(x.b) - turn(y.b))
    let t = 0, tries = 0, waits = 0
    const next = () => {
      // The landings are drawn with the textures: wait for those (2 s at most).
      if (!document.documentElement.classList.contains('tx') && ++waits < 20) {
        t = window.setTimeout(next, 100)
        return
      }
      const item = todo[0]
      if (!item) {
        setLook(null)
        t = window.setTimeout(() => setWarm([]), WARM_MS)
        return
      }
      const { b, view, art } = item
      if (!WARMED.has(lookKey(b))) {
        WARMED.add(lookKey(b))
        setWarm((w) => [...w.slice(1 - WARM_AT_ONCE), b])
      }
      if (!art || LAYERS.has(lookKey(b, view)) || ++tries > 50) { // done, nothing to bake, or taking too long: move on
        tries = 0
        todo.shift()
        t = window.setTimeout(next, 120) // a breather between bakes
        return
      }
      const again = FAILED.get(lookKey(b, view)) ?? 0 // it didn't come out: a fresh drawing bakes again
      setLook((l) => (l?.b === b && l.view === view && l.again === again ? l : { b, view, again }))
      t = window.setTimeout(next, 60)
    }
    t = window.setTimeout(next, 300)
    return () => clearTimeout(t)
  }, [cls, foes, deep])
  return (
    <>
      {look && <div className="prebake" aria-hidden="true"><Projectile key={`${lookKey(look.b, look.view)}|${look.again}`} b={look.b} view={look.view} /></div>}
      {warm.length > 0 && (
        <div className="fx-warm" aria-hidden="true">
          {warm.map((b) => <Impact key={b.id} b={{ ...b, name: b.name || 'Spell' }} />)}
          {/* What stays on a half afterwards, and the edge that says a spell is coming: only for the first second. */}
          {warm.length < WARM_AT_ONCE && (
            <div className="status-fx class-fx">
              {['burn', 'regen', 'chill', 'shroud', 'steam', 'static on'].map((k) => <div key={k} className={`st-${k}`} />)}
              <PoisonDrip />
              <div className="target-rim"><i style={{ inset: '3px', color: '#fff' }} /></div>
            </div>
          )}
        </div>
      )}
    </>
  )
})

/** What flies. Drawn live once per look, then baked into images (Dec 5): the textured art is heavy to redraw
 *  every frame while it flies, scales and turns. */
export function Projectile({ b, view }: { b: Bolt; view?: View }) {
  const key = lookKey(b, view)
  const [layers, setLayers] = useState(() => LAYERS.get(key))
  const ref = useRef<HTMLDivElement>(null)
  const glow = fxColor(b)
  useLayoutEffect(() => {
    if (layers) return
    const svg = ref.current?.querySelector('svg')
    if (!svg) return
    let live = true
    bakeLayers(key, svg, glow).then((l) => live && setLayers(l))
    return () => {
      live = false
    }
  }, [key, layers, glow])
  if (layers)
    return (
      <div className="projectile baked" aria-hidden="true">
        {b.trail?.map((c, k) => <i key={`t${k}`} className="rune-trail" style={{ background: c, '--k': 0.5 ** k, '--at': k } as Vars} />)}
        {layers.map((l, k) => l.url && <img key={k} src={l.url} className={l.cls} style={{ transformOrigin: l.origin }} alt="" />)}
      </div>
    )
  const art = projectileArt(b, view)
  return art && <div ref={ref} className="projectile-live">{art}</div>
}

/** Parry timing: a ring per spell flying at `side` that closes on impact and lights up when the parry
 *  window opens (the last parryMs: bigger spells open sooner). Pure CSS timing, counted from the throw. */
export function ParryRings({ side, bolts, windowMs }: { side: Side; bolts: Bolt[]; windowMs: number }) {
  return (
    <>
      {bolts
        .filter((b) => b.from !== side && b.parryable && !b.parried && !b.landed)
        .map((b) => <ParryRing key={b.id} b={b} win={b.parryMs ?? windowMs} />)}
    </>
  )
}
function ParryRing({ b, win }: { b: Bolt; win: number }) {
  const since = useSinceThrow(b)
  return <div className="parry-ring" style={{ color: b.color, '--fly': `${b.fly}ms`, '--win': `${win}ms`, animationDelay: startAt(since, 0, Math.max(0, b.fly - win)) } as Vars} />
}

/** What lands on one half. */
/** Fine jitter between a strike's points (two extra kinks per segment), so it reads as real lightning or a real
 *  crack, not a few long straight segments. */
function jag(pts: string[], r: () => number, amt = 3): string {
  const p = pts.map((q) => q.split(',').map(Number))
  const out: number[][] = [p[0]]
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1]
    const [x1, y1] = p[i]
    for (const t of [1 / 3, 2 / 3]) out.push([x0 + (x1 - x0) * t + (r() - 0.5) * amt, y0 + (y1 - y0) * t + (r() - 0.5) * amt * 0.5])
    out.push(p[i])
  }
  return out.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ')
}

/** A lightning strike or crack (Dec 5 textured look): a hair-thin bright core inside two soft glow layers, all plain
 *  strokes (no drop-shadow filters, which were slow and looked flat). Colors come from the CSS per kind. */
function Strike({ pts, forks = [], className = '', style }: { pts: string; forks?: string[]; className?: string; style?: Vars }) {
  return (
    <svg className={`strike ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" style={style}>
      {['g2', 'g1', 'core'].map((c) => (
        <g key={c} className={c}>
          <polyline points={pts} />
          {forks.map((f, i) => (
            <polyline key={i} className="fork" points={f} />
          ))}
        </g>
      ))}
    </svg>
  )
}

export function Impacts({ side, bolts }: { side: Side; bolts: Bolt[] }) {
  useEffect(loadFxTextures, [])
  return (
    <>
      {bolts.map((b) => {
        const onTarget = b.from !== side
        if (b.parried || b.ice || b.broken) return null // it ended on a Glacier, or it's a Glacier that broke (IceHit)
        if (onTarget && b.kind === 'hit') return b.freed ? b.landed && <Impact key={b.id} b={b} landed /> : <Impact key={b.id} b={b} />
        if (onTarget && b.kind === 'counter' && b.landed) return <Impact key={b.id} b={b} landed />
        if (!onTarget && b.kind === 'heal') return <Impact key={b.id} b={b} />
        if (onTarget && b.kind === 'missed')
          return (
            <div key={b.id} className="impact fizzle" style={{ color: '#999' }}>
              <span className="impact-name">Missed</span>
            </div>
          )
        if (!onTarget && b.kind === 'fizzle')
          return (
            <div key={b.id} className="impact fizzle" style={{ color: b.color }}>
              <span className="impact-name">{b.name}</span>
            </div>
          )
        return null
      })}
    </>
  )
}

/** Heavies, signatures and supers hang for a moment as they connect: the landing's own pictures stop, then go on.
 *  Only the picture. The fight, the sounds and your drawing never wait for it. */
const HANG_MS = { light: 0, heavy: 60, signature: 90 }

export function Impact({ b, landed = false }: { b: Bolt; landed?: boolean }) {
  const r = rng(b.id)
  const box = useRef<HTMLDivElement>(null)
  const n = COUNT[b.tier]
  const since = useSinceThrow(b)
  const delay = b.kind === 'heal' || landed ? 0 : Math.max(0, b.fly - since)
  useEffect(() => {
    const hang = b.kind === 'hit' ? Math.max(HANG_MS[b.tier], b.lobK ? 100 : 0) : 0
    if (!hang || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let held: Animation[] = []
    const go = () => {
      held.forEach((a) => a.playState === 'paused' && a.play())
      held = []
    }
    let t = window.setTimeout(() => {
      held = box.current?.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && !((a.effect as KeyframeEffect).target as Element).classList.contains('hitflash')) ?? [] // the white flash never lingers
      held.forEach((a) => a.pause())
      t = window.setTimeout(go, hang)
    }, delay + 45)
    return () => {
      clearTimeout(t)
      go()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- once per landing
  const el = b.kind === 'counter' ? 'counter' : b.el
  const els = partsOf(el) ?? [el]
  const parts: ReactElement[] = []
  const add = (cls: string, v: Vars) => parts.push(<i key={parts.length} className={cls} style={v} />)
  const d = (extra = 0) => `${delay + extra}ms`

  // Magma and Sunfire bring their own look (special()), not Fire's ember burst, so the three fire spells differ.
  if (els.includes('F') && b.el !== 'magma' && b.el !== 'sunfire')
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const dist = 60 + r() * (b.tier === 'signature' ? 380 : 200)
      add('p ember', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist * 0.7 - 60 - r() * 80}px`, '--s': `${5 + r() * 9}px`, '--d': d(r() * 80), '--t': `${600 + r() * 500}ms` })
    }
  if (els.includes('I') || el === 'counter') {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const dist = 70 + r() * (b.tier === 'signature' ? 340 : 180)
      add('p shard', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--rot': `${(a * 180) / Math.PI}deg`, '--s': `${10 + r() * 16}px`, '--d': d(r() * 40), '--t': `${500 + r() * 300}ms` })
    }
    if (els.includes('I') && b.tier !== 'light') add('frost', { '--d': d(), '--t': b.tier === 'signature' ? '1800ms' : '900ms' })
  }
  if (els.includes('W')) {
    const rings = b.tier === 'light' ? 1 : b.tier === 'heavy' ? 2 : 4
    for (let i = 0; i < rings; i++) add('ring', { '--d': d(i * 140), '--t': `${700 + i * 60}ms`, '--end': b.tier === 'signature' ? 40 : 22 })
    for (let i = 0; i < n / 2; i++) {
      const a = -Math.PI * (0.15 + r() * 0.7)
      const dist = 60 + r() * 160
      add('p drop', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${5 + r() * 7}px`, '--d': d(r() * 60), '--t': `${600 + r() * 300}ms` })
    }
  }
  if (els.includes('E'))
    for (let i = 0; i < n; i++)
      add('p rock', { '--x': `${(r() - 0.5) * 90}%`, '--s': `${8 + r() * (b.tier === 'signature' ? 26 : 14)}px`, '--rot': `${r() * 360}deg`, '--d': d(r() * 200), '--t': `${500 + r() * 400}ms` })
  if (els.includes('L')) {
    const bolts = b.tier === 'light' ? 3 : b.tier === 'heavy' ? 5 : 0
    add('lflash', { '--d': d(), '--t': b.tier === 'heavy' ? '420ms' : '300ms' })
    for (let k = 0; k < bolts; k++) {
      const lo = k % 2 ? 82 : 3 // down the two sides, never through the middle
      let x = lo + r() * 15
      const pts = [`${x},0`]
      for (let y = 10; y <= 100; y += 10) pts.push(`${(x = Math.max(lo, Math.min(lo + 15, x + (r() - 0.5) * 14)))},${y}`)
      parts.push(
        <Strike key={parts.length} className="crack" pts={jag(pts, r)} style={{ '--d': d(k * 70), '--t': '420ms' } as Vars} />,
      )
    }
  }
  if (els.includes('A'))
    for (let i = 0; i < n; i++)
      add('p sparkle', { '--x': `${(r() - 0.5) * 70}%`, '--s': `${4 + r() * 7}px`, '--d': d(r() * 400), '--t': `${800 + r() * 500}ms` })

  if (els.includes('U'))
    // Curses: violet wisps curl up and away.
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.1 + r() * 0.8)
      const dist = 60 + r() * 220
      add('p wisp', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${8 + r() * 14}px`, '--d': d(r() * 150), '--t': `${900 + r() * 600}ms` })
    }

  // Approved VFX pass (Dec 4, mockup-vfx "Adjusted"): a 2-frame white-then-dark flash, thin burst lines, diamond
  // sparks and 4-point stars on every landed hit. No ring.
  if (b.kind === 'hit') {
    add('hitflash', { '--d': d() })
    const lines = b.tier === 'light' ? 8 : b.tier === 'heavy' ? 12 : 16
    for (let i = 0; i < lines; i++) add('burst', { '--rot': `${(i / lines) * 360 + r() * 14}deg`, '--len': `${70 + r() * (b.tier === 'light' ? 60 : 130)}px`, '--d': d(r() * 30) })
    const sparks = b.tier === 'light' ? 5 : b.tier === 'heavy' ? 9 : 14
    for (let i = 0; i < sparks; i++) {
      const a = r() * Math.PI * 2
      const dist = 50 + r() * (b.tier === 'light' ? 90 : 170)
      add(r() < 0.6 ? 'p diamond' : 'p star4', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${6 + r() * 10}px`, '--d': d(r() * 60), '--t': `${380 + r() * 280}ms` })
    }
  }
  if (b.kind === 'hit') classImpact(b, r, add, parts, d)
  if (b.tier === 'signature' && b.kind === 'hit') signature(b, r, parts)
  if (b.kind !== 'counter') special(b, r, parts, delay)

  return (
    // A Lob lands: "Slow" before its name, same size as a normal hit (Dec 3).
    <div ref={box} className={`impact ${b.kind} tier-${b.tier} ${b.kind === 'heal' && isFamiliar(b.el) ? 'call' : ''}`} style={{ color: fxColor(b), '--d': d(), '--fly': d() } as Vars}>
      <div className="impact-flash" />
      {b.kind === 'hit' && !!b.lobK && <><i className="super-rim" /><i className="super-rim late" /></>}
      {parts}
      <span className="impact-name">{b.kind === 'counter' ? 'Countered!' : b.lobK ? `Slow ${b.name}` : b.name}</span>
    </div>
  )
}

/** One corner's ice: shards fanning out of it, from [angle, length, width]. */
const shards = (fan: number[][]) =>
  fan.map(([deg, l, w]) => {
    const [x, y] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
    const p = (along: number, side: number) => `${(x * along - (y * side * w) / 2).toFixed(1)} ${(y * along + (x * side * w) / 2).toFixed(1)}`
    return { body: `M${p(0, 1)}L${p(l * 0.72, 1)}L${p(l, 0)}L${p(l * 0.72, -1)}L${p(0, -1)}Z`, glint: `M0 0L${p(l * 0.88, 0)}` }
  })
const ICE_TOP = shards([[6, 100, 17], [24, 72, 16], [45, 88, 20], [66, 66, 16], [84, 96, 17]])
const ICE_LOW = shards([[52, 46, 17], [69, 64, 16], [84, 92, 17]]) // climbs the side only: the spell buttons are along the bottom

/** Chilled: ice in every corner, bigger the more extra damage the next hit does (`pct`). */
const Ice = memo(function Ice({ pct }: { pct: number }) {
  return (
    <div className="st-chill" style={{ '--ice': `${(5 + Math.min(80, pct) * 0.4).toFixed(1)}cqmin` } as Vars}>
      {['tl', 'tr', 'bl', 'br'].map((c) => (
        <svg key={c} className={c} viewBox="0 0 100 100" aria-hidden="true">
          {(c[0] === 't' ? ICE_TOP : ICE_LOW).map((s) => (
            <g key={s.body}>
              <path className="ice" d={s.body} />
              <path className="glint" d={s.glint} />
            </g>
          ))}
        </svg>
      ))}
    </div>
  )
})

const WET = [[3, 16, 0], [6, 44, 1.1], [2.5, 68, 0.5], [95, 26, 0.8], [92, 52, 0.2], [96, 74, 1.4]] // drops: x%, y%, delay s
/** Soaked: standing in water, with drops running down the sides. */
const Soaked = memo(function Soaked() {
  return (
    <div className="st-soaked">
      {WET.map(([x, y, d]) => (
        <svg key={y} className="drop" viewBox="0 0 10 16" style={{ left: `${x}%`, top: `${y}%`, '--d': `${-d}s` } as Vars} aria-hidden="true">
          <path d="M5 .8C8 6 9.300 8 9.300 11A4.300 4.300 0 0 1 .7 11C.7 8 2 6 5 .8Z" fill="#5aa8ff" stroke="#17427a" />
          <path d="M3.200 9.500v3" stroke="#e4f5ff" strokeWidth="1.500" strokeLinecap="round" />
        </svg>
      ))}
      <svg className="pool" viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 14V6Q6 1 12 5T26 5 40 5 54 5 68 5 82 5 100 5V14Z" fill="#3f93e6" />
        <path d="M0 6Q6 1 12 5T26 5 40 5 54 5 68 5 82 5 100 5" fill="none" stroke="#d8f0ff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
})

/** Grounded: rocks heaped up in both bottom corners, holding them down. */
const Grounded = memo(function Grounded() {
  return (
    <div className="st-grounded">
      {['bl', 'br'].map((c) => (
        <svg key={c} className={c} viewBox="0 0 100 130" aria-hidden="true">
          <g fill="#8a6238" stroke="#33200f" strokeWidth="5" strokeLinejoin="round">
            <path d="M-6 46L8 20 30 24 38 50 24 74-6 74Z" />
            <path d="M-6 74L14 58 42 66 54 92 40 112-6 112Z" />
            <path d="M44 136L48 96 74 88 96 106 100 136Z" />
            <path d="M-6 136L-4 104 26 92 54 106 58 136Z" fill="#a0744a" />
          </g>
          <path d="M8 34L22 32M10 72L32 74M8 112L26 104 42 112M60 104L74 99" fill="none" stroke="#dcb27c" strokeWidth="6" strokeLinecap="round" />
        </svg>
      ))}
    </div>
  )
})

/** The fire that climbs a side is a flipbook, like the Dragon's (flameSheet in fxTextures.ts): BURN_FRAMES pictures stacked in
 *  one drawing that jumps up one picture at a time, so only a transform moves. Each tongue stretches and whips on its own
 *  beat, and licks break off and rise. Each picture is 80 wide x 100 tall. fx2d.css repeats the number of frames. */
const BURN_FRAMES = 12
const BURN = Array.from({ length: BURN_FRAMES }, (_, f) => {
  const t = f / BURN_FRAMES
  const wave = (p: number, beat = 1) => Math.sin((t * beat + p) * Math.PI * 2)
  const pt = (x: number, y: number) => `${x.toFixed(1)} ${(f * 100 + Math.max(4, Math.min(100, y))).toFixed(1)}`
  /** Three tongues, tallest against the edge. `k`: size, `p`: where in its beat it starts. */
  const fire = (k: number, p: number) => {
    let [x, y] = [-6, 100 - 46 * k]
    let d = `M${pt(x, 100)}L${pt(x, y)}`
    for (const [tipX, tall, endX, endY, q, beat] of [[9, 84, 24, 40, 0, 1], [32, 60, 44, 14, 0.35, 2], [55, 42, 68, 0, 0.7, 1]]) {
      const tip = [(tipX + 9 * wave(p + q)) * k, 100 - tall * k * (0.86 + 0.14 * wave(p + q + 0.2, beat))]
      const end = [(endX + 2 * wave(p + q + 0.5)) * k, 100 - endY * k * (1 + 0.12 * wave(p + q, beat))]
      const bend = 7 * k * wave(p + q + 0.22) // the body swings ahead of the tip, so the tongue whips instead of tilting
      d += `C${pt(x + bend, y - (y - tip[1]) * 0.45)} ${pt(tip[0] - 7 * k + bend, tip[1] + (y - tip[1]) * 0.3)} ${pt(tip[0], tip[1])}`
      d += `C${pt(tip[0] + 2 * k + bend, tip[1] + (end[1] - tip[1]) * 0.35)} ${pt(end[0] + 6 * k + bend, end[1] - (end[1] - tip[1]) * 0.35)} ${pt(end[0], end[1])}`
      ;[x, y] = end
    }
    return d // left open: the outline skips the bottom edge, which would show as a line above the next picture
  }
  const licks = [[16, 46, 0], [38, 62, 0.4], [27, 54, 0.72]].map(([x0, y0, p]) => {
    const u = (t + p) % 1
    const r = 6 * (1 - u) // drawn wide: the picture is squeezed to about a quarter of its width
    const [x, y] = [x0 + 5 * Math.sin((u + p) * Math.PI * 2), y0 - u * 40]
    return r < 2 ? '' : `M${pt(x + r * 0.8, y - r * 1.3)}C${pt(x + r * 0.6, y - r * 0.6)} ${pt(x + r * 2.6, y + r * 0.7)} ${pt(x, y + r * 0.7)}C${pt(x - r * 2.6, y + r * 0.7)} ${pt(x - r * 0.8, y - r * 0.4)} ${pt(x + r * 0.8, y - r * 1.3)}Z`
  })
  return { licks: licks.join(''), outer: fire(1, 0), inner: fire(0.62, 0.4) }
})
const BURN_PATHS = { licks: BURN.map((b) => b.licks).join(''), outer: BURN.map((b) => b.outer).join(''), inner: BURN.map((b) => b.inner).join('') }
/** Burning: flames up both sides, clear of the spell buttons and of Soaked's water along the bottom. */
const Burning = memo(function Burning() {
  return (
    <div className="st-burn">
      {['l', 'r'].map((c) => (
        <div key={c} className={c}>
          <svg viewBox={`0 0 80 ${BURN_FRAMES * 100}`} preserveAspectRatio="none" aria-hidden="true">
            <path className="outer" d={BURN_PATHS.licks} />
            <path className="outer" d={BURN_PATHS.outer} />
            <path className="inner" d={BURN_PATHS.inner} />
          </svg>
        </div>
      ))}
    </div>
  )
})

/** A jagged line all the way round a window: how far in from the edge (in %) each point sits, `n` points a side. */
const rim = (n: number, deep: number[]) => {
  const at = (i: number) => deep[i % deep.length]
  const along = Array.from({ length: n - 1 }, (_, i) => ((i + 1) / n) * 100)
  const corner = deep[0]
  return [
    [corner, corner], ...along.map((p, i) => [p, at(i + 1)]),
    [100 - corner, corner], ...along.map((p, i) => [100 - at(i + 2), p]),
    [100 - corner, 100 - corner], ...along.map((p, i) => [100 - p, 100 - at(i + 1)]),
    [corner, 100 - corner], ...along.map((p, i) => [at(i + 2), 100 - p]),
  ].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')
}

const ICED = `M0 0H100V100H0ZM${rim(12, [3, 1.6, 4.4, 2, 5.2, 1.8, 3.6])}Z`
/** Frozen: iced in all the way round, on top of the chill's ice in the corners. */
const Frozen = memo(function Frozen() {
  return (
    <svg className="st-frozen" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={ICED} fillRule="evenodd" />
    </svg>
  )
})

const SPARKS = [rim(9, [1.6, 3.4, 0.8, 2.8, 1]), rim(9, [1.6, 0.9, 3.2, 1.2, 3.6])]
/** Static: lightning round the edge while it's on, its faint outline until the next pulse. */
const StaticEdge = memo(function StaticEdge({ on }: { on: boolean }) {
  return (
    <div className={`st-static ${on ? 'on' : 'gap'}`}>
      {(on ? SPARKS : SPARKS.slice(0, 1)).map((d) => (
        <svg key={d} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="dark" d={`M${d}Z`} />
          <path className="lit" d={`M${d}Z`} />
        </svg>
      ))}
    </div>
  )
})

/** Ongoing effects on one half: frozen ices the whole edge, static runs lightning round it, chill grows ice in the corners,
 *  soaked fills with water, grounded piles up rocks, burn sends flames up the sides, regen pulses green, and a knock-off drops rubble (a Thorn Shatter's rips crystal up and out). */
/** `deep` (2.5D): familiars travel to their place beside the window instead (arena25/Travel.tsx). */
export function StatusFx({ side, view, deep = false }: { side: Fid; view: CombatView; deep?: boolean }) {
  const silenced = view.silenced[side]
  const knocks = view.knocked[side]
  const seenKnocks = useRef(knocks)
  const [knock, setKnock] = useState<{ id: number; torn: boolean } | null>(null)
  const torn = view.notes.filter((n) => n.side === side && !n.ok).pop()?.name === TORN
  useEffect(() => {
    if (knocks > seenKnocks.current) setKnock({ id: knocks, torn })
    seenKnocks.current = knocks
  }, [knocks, torn])
  // Can't act: your hand shows a ring, and their eyes go dizzy (Frame25). Only Frozen adds a picture here.
  const r = rng(side === 'player' ? 7 : 13)
  const rubble = rng(knock?.id ?? 0) // its own numbers: with the storm's, it jumped whenever a strike came or went
  const st = view.static[side]
  return (
    <div className="status-fx">
      {/* Thorn's poison ticks too, but it has its own drip (ClassStatusFx), not fire. */}
      {view.burning[side] && !(view.hex?.[side]?.blight ?? 0) && <Burning />}
      {view.regen[side] && <div className="st-regen" />}
      {(view.soaked?.[side] ?? 0) > 0 && <Soaked />}
      {(view.grounded?.[side] ?? 0) > 0 && <Grounded />}
      {silenced > 0 && <Frozen />}
      {view.chill[side] > 0 && <Ice key={view.chill[side]} pct={view.chill[side]} />}
      {view.shroud[side] > 0 && <div className="st-shroud" />}
      {view.fog[side] > 0 && <div className="st-steam" />}
      {view.storm[side] && (
        <div className={`st-storm ${st}`}>
          {st === 'on' && (
            [4, 84].map((lo) => <Strike key={lo} pts={jag([0, 30, 55, 100].map((y) => `${lo + r() * 12},${y}`), r, 3)} />) // down the sides: the middle is for drawing
          )}
        </div>
      )}
      {/* Storm has its own rain and bolts. */}
      {st && !view.storm[side] && <StaticEdge on={st === 'on'} />}
      {knock && (
        <div key={knock.id} className={`st-knock${knock.torn ? ' torn' : ''}`} onAnimationEnd={(e) => e.target === e.currentTarget && setKnock(null)}>
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} style={{ '--x': knock.torn ? `${5 + i * 10}%` : `${rubble() * 160}px`, '--rot': `${rubble() * 400 - 200}deg`, '--s': `${6 + rubble() * 10}px`, '--d': `${rubble() * 120}ms` } as Vars} />
          ))}
          <span>{knock.torn ? TORN : 'Knocked down!'}</span>
        </div>
      )}
      <ClassStatusFx side={side} view={view} />
      {!deep && <FamiliarArrivals out={view.familiars[side]} mine={side === 'player'} />}
      <SelfFx side={side} view={view} deep={deep} />
    </div>
  )
}

/** Each signature's own big visual, on top of its element's burst. Pieces with --d: 0ms start
 *  while the name is still flying, so they arrive together. */
function signature(b: Bolt, r: () => number, parts: ReactElement[]) {
  const k = () => parts.length
  const fromLeft = b.from === 'player' // the caster's side, as the target sees it
  if (b.el === 'F') {
    // Meteor: the rock itself flies over, then it craters: a dust shockwave, a scorch and rock chunks flung out.
    parts.push(<div key={k()} className="sig-scorch" />, <div key={k() + 1} className="sig-shock" />)
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI * (0.05 + r() * 0.9)
      const dist = 120 + r() * 260
      parts.push(<i key={k()} className="p chunk" style={{ '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist * 0.8}px`, '--rot': `${r() * 540 - 270}deg`, '--s': `${10 + r() * 16}px`, '--d': `calc(var(--fly) + ${Math.round(r() * 60)}ms)`, '--t': `${900 + r() * 500}ms` } as Vars} />)
    }
  }
  if (b.el === 'I')
    // Frozen Prison: ice bars slam down over the half and hold for the silence, then shatter.
    // Four thin bars, kept toward the edges so the middle (where they draw) stays clear.
    [6, 22, 76, 92].forEach((x, i) => parts.push(<div key={k()} className="sig-bar" style={{ '--x': `${x}%`, '--d2': `${i * 40}ms` } as Vars} />))
  if (b.el === 'L') {
    // Thunderbolt: no projectile. A storm cloud gathers over them while it would fly, then one huge
    // bolt strikes and their whole half flashes white.
    parts.push(
      <div key={k()} className="sig-cloud" style={{ '--d': '0ms', '--t': `${b.fly}ms` } as Vars}>
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} style={{ '--x': `${8 + r() * 84}%`, '--d': `${r() * b.fly * 0.8}ms` } as Vars} />
        ))}
      </div>,
    )
    parts.push(<div key={k()} className="sig-dark" />)
    for (let n = 0; n < 3; n++) {
      const lo = n % 2 ? 80 : 4 // down the two sides, never through the middle
      let x = lo + r() * 16
      const pts = [`${x},-2`]
      const forks: string[] = []
      for (let y = 7; y <= 100; y += 7) {
        pts.push(`${(x = Math.max(lo, Math.min(lo + 16, x + (r() - 0.5) * 16)))},${y}`)
        if (n === 0 && r() < 0.3) forks.push(`${x},${y} ${x + (r() - 0.5) * 12},${y + 10 + r() * 10}`)
      }
      parts.push(
        <Strike key={k()} className={`sig-bolt ${n ? 'thin' : ''}`} pts={jag(pts, r, 4)} forks={forks.map((f) => jag(f.split(' '), r, 3))} />,
      )
    }
    parts.push(<div key={k()} className="sig-whiteout" />)
  }
  if (b.el === 'storm')
    // Storm (Water + Lightning): not one big strike but weather. A blue-grey rain front rolls in
    // over their half and sets in; the 5 pulses then strike one by one (StatusFx, st-storm).
    parts.push(
      <div key={k()} className="sig-cloud storm" style={{ '--d': '0ms', '--t': `${b.fly}ms` } as Vars}>
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ '--x': `${4 + r() * 92}%`, '--d': `${r() * b.fly * 0.8}ms` } as Vars} />
        ))}
      </div>,
      <div key={k() + 1} className="sig-rainwash" />,
    )
  if (b.el === 'E')
    // Earthquake: cracks run up from the ground.
    for (let c = 0; c < 4; c++) {
      let x = 5 + c * 28 + r() * 6
      const pts = [`${x},100`]
      for (let y = 88; y >= (c === 0 || c === 3 ? 35 : 74); y -= 7) pts.push(`${(x += (r() - 0.5) * 8)},${y}`)
      parts.push(
        <Strike key={k()} className="sig-crack earth" pts={jag(pts, r, 2.5)} style={{ '--d2': `${c * 60}ms` } as Vars} />,
      )
    }
  if (b.el === 'W')
    // Tidal Wave: the wave that flew over crashes through the half.
    parts.push(
      <div key={k()} className={`sig-wave ${fromLeft ? 'from-left' : 'from-right'}`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M0,100 L0,30 Q10,10 20,28 T40,26 T60,24 T80,28 T100,22 L100,100 Z" />
        </svg>
      </div>,
    )
}

/** Angelic, Unholy and combo spells: one look each, on top of their particles. */
function special(b: Bolt, r: () => number, parts: ReactElement[], delay: number) {
  const k = () => parts.length
  const d = (extra = 0) => `${delay + extra}ms`
  switch (b.shape) {
    case 'mirror': // a glassy sheen sweeps across
      parts.push(<div key={k()} className="fx-mirror" style={{ '--d': d() } as Vars} />)
      break
    case 'veil': // dark fog rolls over the caster
      parts.push(<div key={k()} className="fx-shroud" style={{ '--d': d() } as Vars} />)
      break
    case 'volcano': // lava wells up from below and spits molten globs that fall back
      parts.push(<div key={k()} className="fx-lava" style={{ '--d': d() } as Vars} />)
      for (let i = 0; i < 16; i++)
        parts.push(<i key={k()} className="p glob" style={{ '--x': `${(r() - 0.5) * 90}%`, '--h': `${14 + r() * 22}vh`, '--s': `${12 + r() * 16}px`, '--d': d(150 + r() * 500), '--t': `${800 + r() * 400}ms` } as Vars} />)
      break
    case 'iceberg': // the glacier crushes in, snow everywhere
    case 'thermo': // hot and cold at once
      for (let i = 0; i < 26; i++)
        parts.push(<i key={k()} className="p snow" style={{ '--x': `${(r() - 0.5) * 100}%`, '--s': `${4 + r() * 6}px`, '--d': d(r() * 500), '--t': `${900 + r() * 700}ms` } as Vars} />)
      break
    case 'puff': // steam rolls over them
      parts.push(<div key={k()} className="fx-steam" style={{ '--d': d() } as Vars} />)
      break
    case 'sun': // a sun rises over them: turning rays, beams of light down, golden motes drifting up
      parts.push(<div key={k()} className="fx-sun" style={{ '--d': d() } as Vars} />, <div key={k() + 1} className="fx-sunburst" style={{ '--d': d() } as Vars} />)
      for (let i = 0; i < 4; i++) parts.push(<div key={k()} className="fx-beam" style={{ '--x': `${14 + i * 24 + r() * 8}%`, '--d': d(120 + i * 90) } as Vars} />)
      for (let i = 0; i < 14; i++)
        parts.push(<i key={k()} className="p mote" style={{ '--x': `${(r() - 0.5) * 80}%`, '--s': `${4 + r() * 6}px`, '--d': d(200 + r() * 600), '--t': `${1000 + r() * 600}ms` } as Vars} />)
      break
    case 'tomb': // a grave's gloom
      parts.push(<div key={k()} className="fx-shroud" style={{ '--d': d() } as Vars} />)
      break
    case 'plasma': {
      parts.push(<div key={k()} className="sig-dark" style={{ '--d': d(100) } as Vars} />)
      let x = 90
      const pts = [`${x},-2`]
      for (let y = 8; y <= 100; y += 8) pts.push(`${(x = Math.max(80, Math.min(97, x + (r() - 0.5) * 22)))},${y}`)
      parts.push(
        <Strike key={k()} className="sig-bolt plasma" pts={jag(pts, r, 4)} style={{ '--d': d(150) } as Vars} />,
      )
      break
    }
    case 'yinyang': // light and dark split the half and spin
      parts.push(<div key={k()} className="fx-twilight" style={{ '--d': d() } as Vars} />)
      break
  }
}
