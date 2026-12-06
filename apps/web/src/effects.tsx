// Spell impact visuals: an element projectile flies across, then the target's half gets an element effect.
// Strength sets the size: light (line) < heavy (H, counter, heal) < signature.
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type RefObject } from 'react'
import { INTERRUPT_LOCK_MS, type Bolt, type CombatView, type Fid, type Side } from './combat'
import { COMBO_CHARGES, COMBO_MIX, COUNTER, ELEMENTS, PUNCHES, QUICK, chargeInfo, isMixCounter, shapesFor } from './spells'
import { bake } from './raster'
import { loadFxTextures } from './fxTextures'
import { CANT_ACT_NAME, ICON_NAMES, iconPath, type HandState, type RowIcon } from './statusIcons'

const SHAKE = { light: { px: 4, ms: 180 }, heavy: { px: 10, ms: 320 }, signature: { px: 22, ms: 650 } }
const COUNT = { light: 6, heavy: 14, signature: 30 }
/** A combo's impact uses both of its elements' particles. */
const partsOf = (el: string) => COMBO_MIX[el] ?? (isMixCounter(el) ? [el[1], el[2]] : undefined)

/** Same numbers on every render for the same bolt (it re-renders every 50 ms). */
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

/** The flying spells, over both halves: an element projectile from your half to theirs. */
export function BoltLayer({ bolts, team = false }: { bolts: Bolt[]; team?: boolean }) {
  return (
    <div className="bolt-layer">
      {bolts.filter((b) => !b.parried).map((b) => (
        b.shape === 'battlements' && b.kind === 'hit' ? (
          <QuakeRun key={b.id} b={b} team={team} />
        ) : (
          <FlyingBolt key={b.id} b={b} team={team} />
        )
      ))}
    </div>
  )
}

const CRACK = '0,5 6,2 11,8 17,3 24,7 30,1 36,8 43,3 50,9 56,2 63,7 70,1 76,8 83,3 90,8 95,3 100,5'
/** One crack line; every other one's zigzag is mirrored for variety (inside the drawing: flipping the whole
 *  element would also flip which way it runs). */
const Crack = ({ n, fly, row }: { n: number; fly: number; row: number }) => (
  <svg className="quake-run" viewBox="0 0 100 10" preserveAspectRatio="none" style={{ '--fly': `${fly}ms`, '--row': `${row}%` } as Vars}>
    <g transform={n % 2 ? 'matrix(1 0 0 -1 0 10)' : undefined}>
      <polyline className="glow" points={CRACK} />
      <polyline points={CRACK} />
    </g>
  </svg>
)

/** Earthquake: cracks race along the ground. 1v1: across the screen from your half to theirs. Team fights
 *  (Nov 26): from the caster's spot to the target's, angled like the other spells (tilted on a portrait phone). */
function QuakeRun({ b, team }: { b: Bolt; team: boolean }) {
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
    const [x1, y1] = mid(to)
    setPath({ left: x0, top: y0, width: Math.hypot(x1 - x0, y1 - y0), transform: `rotate(${(Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI}deg)` })
  }, [team, b.by, b.to])
  if (team)
    return (
      <div ref={ref} className="quake-path" style={path ?? { display: 'none' }}>
        {[4, 43, 82].map((row, n) => (
          <Crack key={n} n={n} fly={b.fly} row={row} />
        ))}
      </div>
    )
  return (
    <div ref={ref} className={`quake-1v1 from-${b.from}`}>
      {[21, 43, 65, 87].map((row, n) => (
        <Crack key={n} n={n} fly={b.fly} row={row} />
      ))}
    </div>
  )
}

// The screen updates the fight every 50 ms, so a spell can show up a little after it was thrown. With a
// local clock (practice, dummy: bolt times are performance.now()), its animation starts from where the
// spell really is, so it reaches the target exactly when it lands. Online, bolt times are the server's.
let localClock = false
export const setLocalBoltClock = (on: boolean) => {
  localClock = on
}
/** ms since the throw, as of when this bolt first appears on screen (0 without a local clock). */
const useSinceThrow = (b: Bolt) => useState(() => (localClock ? Math.max(0, Math.min(b.fly, performance.now() - b.t)) : 0))[0]

function FlyingBolt({ b, team }: { b: Bolt; team: boolean }) {
  const since = useSinceThrow(b)
  const ref = useRef<HTMLDivElement>(null)
  const [path, setPath] = useState<Vars | null>(null)
  // 2v2: the spell flies from its caster's spot to its target's (each fighter's spot is marked data-fid),
  // so a spell at your teammate never looks like it's coming at you. Measured once, when it appears.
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
    const [x1, y1] = mid(to)
    const deg = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI
    setPath({ '--x0': `${x0}px`, '--y0': `${y0}px`, '--x1': `${x1}px`, '--y1': `${y1}px`, '--turn': `${deg}deg`, '--up': `${-deg}deg` })
  }, [team, b.by, b.to])
  const aside = path && b.to !== 'player' && b.by !== 'player' // not yours, not at you: smaller, out of the way
  return (
    <div ref={ref} className={`bolt from-${b.from} ${b.kind} tier-${b.tier} el-${b.el} ${path ? 'path' : ''} ${aside ? 'aside' : ''}`} style={{ color: b.color, '--fly': `${b.fly}ms`, animationDelay: `-${since}ms`, ...path } as Vars}>
      <i className="speedlines" aria-hidden="true" />
      <Projectile b={b} />
    </div>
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
 *  Dec 5 textured look: no outlines or flat cartoon shapes. Gradients for form, noise-warped edges for fire,
 *  smoke and energy (the `warp`/`fine` filters), a grain texture on solid things (rock, ice, bone, steel), and
 *  only hair-thin lines for detail. Edges fade, so it hides less of their drawing. */
function projectileArt(b: Bolt): ReactElement | null {
  const el = MIX[b.el] ?? b.el
  const sig = b.tier === 'signature'
  const id = `p${b.id}`
  const blur = `url(#${id}b)`
  const warp = `url(#${id}w)` // noisy, licking edges (fire, smoke, mist)
  const fine = `url(#${id}f)` // a smaller ripple (energy, water, wisps)
  const grain = `url(#${id}g)` // a speckled surface texture for solid things
  const trail = `url(#${id}t)`
  const g = (n: string | number) => `url(#${id}${n})`
  /** Shared filters plus the trail gradient. */
  const defs = (c: string, mid: string) => (
    <defs>
      <filter id={`${id}b`} filterUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
        <feGaussianBlur stdDeviation="3" />
      </filter>
      <filter id={`${id}w`} filterUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
        <feTurbulence type="fractalNoise" baseFrequency="0.09 0.18" numOctaves="4" seed="3" />
        <feDisplacementMap in="SourceGraphic" scale="14" xChannelSelector="R" yChannelSelector="G" />
        <feGaussianBlur stdDeviation="0.5" />
      </filter>
      <filter id={`${id}f`} filterUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
        <feTurbulence type="fractalNoise" baseFrequency="0.14 0.3" numOctaves="3" seed="8" />
        <feDisplacementMap in="SourceGraphic" scale="8" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id={`${id}g`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="5" result="n" />
        <feColorMatrix in="n" values="0.5 0 0 0 0.62 0.5 0 0 0 0.62 0.5 0 0 0 0.62 0 0 0 0 1" result="m" />
        <feBlend in="SourceGraphic" in2="m" mode="multiply" result="x" />
        <feComposite in="x" in2="SourceGraphic" operator="in" />
      </filter>
      <linearGradient id={`${id}t`} x1="0" x2="1">
        <stop offset="0" stopColor={c} stopOpacity="0" />
        <stop offset="1" stopColor={mid} stopOpacity="0.7" />
      </linearGradient>
    </defs>
  )
  /** Thin wispy streaks behind a spell, rippled. */
  const wisps = (cols: string[]) => (
    <g filter={fine} fill="none" strokeLinecap="round">
      <path d="M8 47 Q30 41 54 42" stroke={cols[0]} strokeWidth="0.7" opacity="0.7" />
      <path d="M14 55 Q34 58 56 56" stroke={cols[1]} strokeWidth="0.6" opacity="0.6" />
      <path d="M22 44 Q40 38 58 46" stroke={cols[2]} strokeWidth="0.5" opacity="0.6" />
      <path d="M4 52 Q24 50 46 52" stroke={cols[1]} strokeWidth="0.5" opacity="0.5" />
    </g>
  )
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
          <radialGradient id={`${id}1`} cx="0.75" cy="0.5" r="0.6">{stops([[0, '#ffd06a'], [0.4, '#ff7a24'], [0.75, '#c8341a', 0.8], [1, '#5a1408', 0]])}</radialGradient>
          <linearGradient id={`${id}2`} x1="0.2" y1="0" x2="0.8" y2="1">{stops([[0, '#7a5034'], [0.5, '#3e2618'], [1, '#1a0e08']])}</linearGradient>
        </defs>
        <g filter={warp}>
          <path d="M0 50 Q30 18 70 20 L70 80 Q30 82 0 50 Z" fill={trail} opacity="0.6" />
          <ellipse cx="66" cy="50" rx="34" ry="30" fill={g(1)} />
        </g>
        {wisps(['#ffb347', '#ff8a2a', '#ffd06a'])}
        <path d="M54 32 L72 22 L90 32 L94 54 L82 72 L60 74 L50 56 Z" fill={g(2)} filter={grain} />
        <path d="M62 34 L66 42 L60 50 L64 58 M74 44 L82 52 L80 62 M66 64 L72 58" fill="none" stroke="#ff8a2a" strokeWidth="2" opacity="0.6" filter={blur} />
        <path d="M62 34 L66 42 L60 50 L64 58 M74 44 L82 52 L80 62 M66 64 L72 58" fill="none" stroke="#ffd060" strokeWidth="0.5" strokeLinejoin="round" />
      </>
    ) : (
      // Fireball: a noise-licked flame with its hot heart toward the front, thin wisps and embers behind.
      <>
        {defs('#ff5a1f', '#ff7a2a')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.72" cy="0.5" r="0.6">{stops([[0, '#fff4c8'], [0.18, '#ffd06a'], [0.45, '#ff8a2a'], [0.75, '#c8341a', 0.8], [1, '#5a1408', 0]])}</radialGradient>
        </defs>
        <g filter={warp}>
          <path d="M2 50 Q30 34 70 32 Q96 34 96 50 Q96 66 70 68 Q30 66 2 50Z" fill={trail} opacity="0.8" />
          <ellipse cx="66" cy="50" rx="30" ry="21" fill={g(1)} />
        </g>
        {wisps(['#ffb347', '#ff8a2a', '#ffd06a'])}
        <ellipse cx="74" cy="49" rx="9" ry="6" fill="#fff6d8" opacity="0.7" filter={fine} />
        <g fill="#ffb347"><circle cx="18" cy="38" r="0.7" /><circle cx="10" cy="60" r="0.5" /><circle cx="30" cy="66" r="0.6" /><circle cx="26" cy="33" r="0.4" /></g>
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
        <path d="M0 50 Q26 32 58 36 L58 64 Q26 68 0 50 Z" fill={trail} opacity="0.6" filter={warp} />
        <g fill="#e0501a" filter={fine}><circle cx="14" cy="58" r="1.6" /><circle cx="26" cy="63" r="2.2" /><circle cx="38" cy="60" r="2.8" /><circle cx="22" cy="44" r="1.3" /></g>
        <g className="wobble" style={{ transformOrigin: '66px 50px' }}>
          <path d="M44 50 Q44 26 66 24 Q90 24 92 48 Q94 72 70 76 Q54 78 48 66 Q38 66 44 50 Z" fill={g(1)} filter={fine} />
          <path d="M80 62 Q84 58 86 54 M60 70 Q66 70 70 68 M50 44 Q52 38 56 36" fill="none" stroke="#2a0802" strokeWidth="0.6" opacity="0.7" strokeLinecap="round" />
        </g>
      </>
    )
  else if (b.el === 'steam')
    // Steam: a rolling, wispy cloud, pale on top and grey-blue underneath, its edges torn by noise.
    art = (
      <>
        {defs('#cfd8df', '#ffffff')}
        <defs>
          <radialGradient id={`${id}1`} cx="0.4" cy="0.3" r="0.7">{stops([[0, '#ffffff', 0.95], [0.5, '#d4dee6', 0.85], [1, '#8a9aaa', 0]])}</radialGradient>
        </defs>
        <path d="M0 50 Q30 30 60 34 L60 66 Q30 70 0 50 Z" fill={trail} opacity="0.5" filter={warp} />
        <g className="spin" filter={warp}>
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
        <path d="M0 50 Q30 26 62 32 L62 68 Q30 74 0 50 Z" fill={trail} opacity="0.5" filter={warp} />
        <path d="M68 22 A28 28 0 0 0 68 78 Z" fill={g(1)} filter={warp} />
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
          <radialGradient id={`${id}1`} cx="0.45" cy="0.42" r="0.55">{stops([[0, '#fff0ff'], [0.3, '#ff9cff'], [0.7, '#b02ad8'], [1, '#4a0a6a', 0]])}</radialGradient>
        </defs>
        <path d="M0 50 Q30 30 60 36 L60 64 Q30 70 0 50 Z" fill={trail} opacity="0.6" filter={warp} />
        <circle cx="62" cy="50" r="30" fill="#e83dff" opacity="0.4" filter={blur} />
        <circle cx="62" cy="50" r="24" fill={g(1)} filter={fine} />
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
          <radialGradient id={`${id}1`} cx="0.5" cy="0.5" r="0.5">{stops([[0, '#fffbe8'], [0.35, '#ffd866'], [0.7, '#ff9a1a'], [1, '#c85a08', 0]])}</radialGradient>
        </defs>
        <path d="M0 50 Q30 30 60 36 L60 64 Q30 70 0 50 Z" fill={trail} opacity="0.6" filter={warp} />
        <circle cx="64" cy="50" r="30" fill="#ffc83a" opacity="0.45" filter={blur} />
        <g className="spin" style={{ transformOrigin: '64px 50px' }} stroke="#ffd866" strokeLinecap="round" opacity="0.85">
          {Array.from({ length: 16 }, (_, k) => {
            const a = (k * Math.PI) / 8
            const r1 = k % 2 ? 30 : 34
            return <line key={k} x1={64 + 18 * Math.cos(a)} y1={50 + 18 * Math.sin(a)} x2={64 + r1 * Math.cos(a)} y2={50 + r1 * Math.sin(a)} strokeWidth={k % 2 ? 0.5 : 0.8} />
          })}
        </g>
        <circle cx="64" cy="50" r="20" fill={g(1)} filter={warp} />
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
        <path d="M0 50 Q30 28 56 34 L56 66 Q30 72 0 50 Z" fill={trail} opacity="0.6" filter={warp} />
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
        <path d="M0 50 Q30 30 60 36 L60 64 Q30 70 0 50 Z" fill={trail} opacity="0.6" filter={warp} />
        <circle cx="64" cy="50" r="30" fill="#a07ad8" opacity="0.4" filter={blur} />
        <g className="spin" style={{ transformOrigin: '64px 50px' }} filter={fine}>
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
        <path d="M0 50 Q30 40 60 44 L60 56 Q30 60 0 50Z" fill={trail} opacity="0.5" filter={warp} />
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
          <path d="M2 98 L2 70 Q10 40 34 26 Q62 8 84 20 Q98 30 90 46 Q84 34 70 36 Q56 40 60 56 Q66 72 98 74 L98 98 Z" fill={g(1)} filter={fine} />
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
        <path d="M0 50 Q30 32 60 38 L60 62 Q30 68 0 50 Z" fill={trail} opacity="0.5" filter={warp} />
        <circle cx="64" cy="50" r="26" fill={g(1)} filter={fine} />
        <path d="M48 38 Q58 26 74 30" fill="none" stroke="#f0f8ff" strokeWidth="0.7" opacity="0.8" strokeLinecap="round" />
        <path d="M80 62 Q74 70 64 72" fill="none" stroke="#9fd0ff" strokeWidth="0.4" opacity="0.6" strokeLinecap="round" />
        {wisps(['#9fd0ff', '#5a9cf0', '#cfe6ff'])}
        <g fill="#7ab8ff"><circle cx="22" cy="42" r="1.4" /><circle cx="32" cy="62" r="1.8" /><circle cx="12" cy="56" r="1" /></g>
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
        <path d="M0 50 Q30 32 56 36 L56 64 Q30 68 0 50 Z" fill={trail} opacity="0.5" filter={warp} />
        <path d="M30 32 L58 20 L88 36 L90 64 L64 80 L34 70 Z" fill={g(1)} filter={grain} />
        <path d="M30 32 L66 52 L90 64 M58 20 L66 52 L34 70" fill="none" stroke="#2a1c0a" strokeWidth="0.35" opacity="0.5" />
        <path d="M46 40 L54 48 L50 58 M74 42 L78 52 M60 66 L68 70" fill="none" stroke="#2a1c0a" strokeWidth="0.6" strokeLinecap="round" opacity="0.8" />
        <path d="M34 34 L56 24" fill="none" stroke="#e2c08a" strokeWidth="0.5" opacity="0.7" />
        <g fill="#a07a48" opacity="0.7"><circle cx="18" cy="44" r="1" /><circle cx="26" cy="60" r="0.8" /><circle cx="10" cy="52" r="0.6" /></g>
      </>
    )
  else if ((el === 'L' && sig) || b.el === 'storm') return null // Thunderbolt and Storm don't fly: a storm forms over them and strikes
  else if (el === 'L')
    // Lightning: a thin, jagged white-hot channel in a yellow glow, with hair-thin side branches.
    art = (
      <>
        {defs('#ffd23f', '#fff1a0')}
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
        <path d="M0 50 Q20 30 40 34 L40 66 Q20 70 0 50 Z" fill={trail} opacity="0.6" filter={warp} />
        <rect x="22" y="14" width="74" height="72" rx="10" fill="#a05cd6" opacity="0.45" filter={blur} />
        <rect x="26" y="18" width="14" height="64" rx="2" fill={g(2)} filter={grain} />
        <path d="M40 22 H90 V78 H40 Z" fill={g(1)} filter={grain} />
        <path d="M88 22 V78" stroke="#f4f2fa" strokeWidth="0.6" />
        <path d="M44 60 L80 54 M48 30 L70 28" fill="none" stroke="#3a3450" strokeWidth="0.35" opacity="0.6" />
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
        <path d="M0 50 Q26 26 50 32 L50 68 Q26 74 0 50 Z" fill={trail} opacity="0.6" filter={warp} />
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
        <circle cx="60" cy="50" r="26" fill={b.color} opacity="0.5" filter={warp} />
        <circle cx="57" cy="47" r="12" fill={b.color} filter={fine} />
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
const MOVERS = '.spin, .wobble, .upright'
const BAKE_PX = 768 // canvas size for the -20..120 view (glows reach past the 0..100 box)

/** The top-level moving parts of an svg (not ones nested inside another moving part). */
const moversOf = (svg: Element) => [...svg.querySelectorAll(MOVERS)].filter((e) => !e.parentElement?.closest(MOVERS))

/** Splits a live projectile svg into a still body and its moving parts, and bakes each to an image. */
async function bakeLayers(key: string, svg: SVGSVGElement, color: string): Promise<Layer[]> {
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
  LAYERS.set(key, layers)
  return layers
}

const lookKey = (b: Pick<Bolt, 'kind' | 'el' | 'tier' | 'shape' | 'color'>) => `${b.kind}|${b.el}|${b.tier}|${b.shape ?? ''}|${b.color}`
/** Every spell look a fight can throw (the same kind, tier and color rules as combat.ts). */
function allLooks(): Bolt[] {
  const out: Bolt[] = []
  for (const el of [...Object.keys(ELEMENTS), ...Object.keys(COMBO_CHARGES)])
    for (const shape of [...shapesFor(el), COUNTER, QUICK]) {
      const self = (el === 'A' && shape !== COUNTER) || shape === 'veil'
      const kind: Bolt['kind'] = shape === COUNTER || shape === QUICK ? 'counter' : self ? 'heal' : 'hit'
      const p = PUNCHES.indexOf(shape)
      const tier: Bolt['tier'] = p === 0 || shape === QUICK ? 'light' : p === 1 || shape === COUNTER || el === 'A' ? 'heavy' : 'signature'
      out.push({ id: -1 - out.length, from: 'player', by: 'player', to: 'enemy', name: '', color: chargeInfo(el).color, kind, el, shape, tier, fly: 0, t: 0 })
    }
  return out.filter((b, i, a) => a.findIndex((x) => lookKey(x) === lookKey(b)) === i)
}
/** Bakes every spell look in the background, one at a time, as soon as the fight page opens (Dec 5): a look's first
 *  bake is heavy, and doing it mid-fight (the Archwizard throws almost every look) stuttered the arena. */
export const PreBake = memo(function PreBake() {
  const [look, setLook] = useState<Bolt | null>(null)
  useEffect(() => {
    const todo = allLooks().filter((b) => !LAYERS.has(lookKey(b)))
    let t = 0, tries = 0
    const next = () => {
      const b = todo[0]
      if (!b) return setLook(null)
      if (LAYERS.has(lookKey(b)) || ++tries > 50) { // done, or a look with no art: move on
        tries = 0
        todo.shift()
        t = window.setTimeout(next, 120) // a breather between bakes
        return
      }
      setLook(b)
      t = window.setTimeout(next, 60)
    }
    t = window.setTimeout(next, 300)
    return () => clearTimeout(t)
  }, [])
  return look && <div className="prebake" aria-hidden="true"><Projectile key={lookKey(look)} b={look} /></div>
})

/** What flies. Drawn live once per look, then baked into images (Dec 5): the textured art is heavy to redraw
 *  every frame while it flies, scales and turns. */
function Projectile({ b }: { b: Bolt }) {
  const key = lookKey(b)
  const [layers, setLayers] = useState(() => LAYERS.get(key))
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (layers) return
    const svg = ref.current?.querySelector('svg')
    if (!svg) return
    let live = true
    bakeLayers(key, svg, b.color).then((l) => live && setLayers(l))
    return () => {
      live = false
    }
  }, [key, layers, b.color])
  if (layers)
    return (
      <div className="projectile baked" aria-hidden="true">
        {layers.map((l, k) => l.url && <img key={k} src={l.url} className={l.cls} style={{ transformOrigin: l.origin }} alt="" />)}
      </div>
    )
  const art = projectileArt(b)
  return art && <div ref={ref} className="projectile-live">{art}</div>
}

/** Parry timing: a ring per spell flying at `side` that closes on impact and lights up when the parry
 *  window opens (the last parryMs: bigger spells open sooner). Pure CSS timing from the moment it appears. */
export function ParryRings({ side, bolts, windowMs }: { side: Side; bolts: Bolt[]; windowMs: number }) {
  return (
    <>
      {bolts
        .filter((b) => b.from !== side && b.parryable && !b.parried && !b.landed)
        .map((b) => (
          <div key={b.id} className="parry-ring" style={{ color: b.color, '--fly': `${b.fly}ms`, '--open': `${Math.max(0, b.fly - (b.parryMs ?? windowMs))}ms`, '--win': `${b.parryMs ?? windowMs}ms` } as Vars} />
        ))}
    </>
  )
}

/** Shake the half a spell lands on, harder for stronger spells (Earth shakes up and down). */
export function useShake(bolts: Bolt[], refs: Record<Side, RefObject<HTMLDivElement | null>>) {
  const done = useRef(new Set<number>())
  useEffect(() => {
    for (const b of bolts) {
      if (done.current.has(b.id)) continue
      if (b.kind === 'counter' && !b.landed) continue // wait to see if it hits
      done.current.add(b.id)
      if (b.kind !== 'hit' && b.kind !== 'counter') continue
      const target = b.from === 'player' ? 'enemy' : 'player'
      const { px, ms } = SHAKE[b.tier]
      const vert = b.el === 'E'
      const at = (k: number) => (vert ? `translate(0, ${k * px}px)` : `translate(${k * px}px, ${k * px * 0.35}px)`)
      refs[target].current?.animate(
        [0, -1, 0.8, -0.6, 0.4, -0.2, 0].map((k) => ({ transform: at(k) })),
        { duration: ms, delay: b.landed ? 0 : Math.max(0, b.fly - (localClock ? performance.now() - b.t : 0)), easing: 'ease-out' },
      )
    }
  }, [bolts, refs])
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
        if (b.parried) return null
        if (onTarget && b.kind === 'hit') return <Impact key={b.id} b={b} />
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

function Impact({ b, landed = false }: { b: Bolt; landed?: boolean }) {
  const r = rng(b.id)
  const n = COUNT[b.tier]
  const since = useSinceThrow(b)
  const delay = b.kind === 'heal' || landed ? 0 : Math.max(0, b.fly - since)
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
      let x = 20 + r() * 60
      const pts = [`${x},0`]
      for (let y = 10; y <= 100; y += 10) pts.push(`${(x = Math.max(2, Math.min(98, x + (r() - 0.5) * 22)))},${y}`)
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
  if (b.tier === 'signature' && b.kind === 'hit') signature(b, r, parts)
  if (b.kind !== 'counter') special(b, r, parts, delay)

  return (
    // A Lob lands: "Slow" before its name, same size as a normal hit (Dec 3).
    <div className={`impact ${b.kind} tier-${b.tier}`} style={{ color: b.color, '--d': d(), '--fly': d() } as Vars}>
      <div className="impact-flash" />
      {parts}
      <span className="impact-name">{b.kind === 'counter' ? 'Countered!' : b.lobK ? `Slow ${b.name}` : b.name}</span>
    </div>
  )
}

/** Ongoing effects on one half: silence greys it out, static crackles the edges, chill frosts them,
 *  burn flickers from below, regen pulses green, and a knock-off drops rubble. */
export function StatusFx({ side, view }: { side: Fid; view: CombatView }) {
  const silenced = view.silenced[side]
  const knocks = view.knocked[side]
  const seenKnocks = useRef(knocks)
  const [knockId, setKnockId] = useState<number | null>(null)
  useEffect(() => {
    if (knocks > seenKnocks.current) setKnockId(knocks)
    seenKnocks.current = knocks
  }, [knocks])
  // Stunned: a glowing edge only (Dec 5: the title and bar went; the status icons on the hand and name row say it).
  const r = rng(side === 'player' ? 7 : 13)
  const st = view.static[side]
  return (
    <div className="status-fx">
      {view.burning[side] && <div className="st-burn" />}
      {view.regen[side] && <div className="st-regen" />}
      {view.chill[side] > 0 && <div className="st-chill" />}
      {(view.aegisMs?.[side] ?? 0) > 0 && <div className="st-aegis" />}
      {view.mirror[side] > 0 && <div className="st-mirror" />}
      {view.shroud[side] > 0 && <div className="st-shroud" />}
      {view.fog[side] > 0 && <div className="st-steam" />}
      {view.storm[side] && (
        <div className={`st-storm ${st}`}>
          {st === 'on' && (
            <Strike pts={jag([`${20 + r() * 60},0`, `${30 + r() * 40},30`, `${20 + r() * 60},55`, `${30 + r() * 40},100`], r, 5)} />
          )}
        </div>
      )}
      {view.doom[side] > 0 && <div className="st-doom" />}
      {st && (
        <div className={`st-static ${st}`}>
          {st === 'on' &&
            Array.from({ length: 10 }, (_, i) => {
              const edge = i % 4
              const at = `${8 + r() * 84}%`
              const pos: Vars = edge === 0 ? { top: 0, left: at } : edge === 1 ? { bottom: 0, left: at } : edge === 2 ? { left: 0, top: at } : { right: 0, top: at }
              return <i key={i} style={{ ...pos, '--rot': `${r() * 360}deg`, '--d': `${r() * 150}ms` } as Vars} />
            })}
        </div>
      )}
      {silenced > 0 && <div className="st-silence" />}
      {knockId !== null && (
        <div key={knockId} className="st-knock" onAnimationEnd={() => setKnockId(null)}>
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} style={{ '--x': `${r() * 160}px`, '--rot': `${r() * 400 - 200}deg`, '--s': `${6 + r() * 10}px`, '--d': `${r() * 120}ms` } as Vars} />
          ))}
          <span>Knocked down!</span>
        </div>
      )}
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
      let x = 30 + r() * 40
      const pts = [`${x},-2`]
      const forks: string[] = []
      for (let y = 7; y <= 100; y += 7) {
        pts.push(`${(x = Math.max(10, Math.min(90, x + (r() - 0.5) * 26)))},${y}`)
        if (n === 0 && r() < 0.3) forks.push(`${x},${y} ${x + (r() - 0.5) * 30},${y + 10 + r() * 10}`)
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
      let x = 10 + c * 26 + r() * 10
      const pts = [`${x},100`]
      for (let y = 88; y >= 30 + r() * 30; y -= 8) pts.push(`${(x += (r() - 0.5) * 14)},${y}`)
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
    case 'aegis': // a dome of light settles over the caster
      parts.push(<div key={k()} className="fx-aegis" style={{ '--d': d() } as Vars} />)
      break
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
      let x = 50
      const pts = [`${x},-2`]
      for (let y = 8; y <= 100; y += 8) pts.push(`${(x = Math.max(15, Math.min(85, x + (r() - 0.5) * 40)))},${y}`)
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

/** Every status on a fighter, as one row of same-size icons under its health bar: debuffs edged red, buffs
 *  green, a bar under each that drains with its time (sized from when it started, so low power or early ends never
 *  confuse it). A number where it matters: chill's bonus, Doom's seconds. `hand`: your own "can't act"
 *  states are drawn on your hand instead, so they're left out here. */
export function StatusRow({ view, side, hand = false, max = 5 }: { view: CombatView; side: Fid; hand?: boolean; max?: number }) {
  const peaks = useRef<Record<string, number>>({})
  type It = { k: RowIcon; ms?: number; n?: string | number; good?: boolean; dim?: boolean }
  const st = view.static[side]
  const lk = view.locked?.[side] ?? 0
  const whiff = useRef(false) // a lockout's kind is decided when it starts (a whiff is the longer one)
  const lastLk = useRef(0)
  if (lk > lastLk.current + 60) whiff.current = lk > INTERRUPT_LOCK_MS
  lastLk.current = lk
  const can = !hand && canActState(view, side, whiff.current)
  const items = ([
    can && { k: can.k, ms: can.ms },
    view.doom[side] > 0 && { k: 'doom', ms: view.doom[side], n: Math.ceil(view.doom[side] / 1000) },
    view.chill[side] > 0 && { k: 'chill', ms: view.chillMs?.[side], n: view.chill[side] },
    st && { k: view.storm[side] ? 'storm' : 'static', dim: st === 'gap' },
    view.burning[side] && { k: 'burn' },
    view.exposed[side] > 0 && { k: 'exposed', ms: view.exposed[side], n: view.boost?.[side]?.exposed },
    (view.soaked?.[side] ?? 0) > 0 && { k: 'soaked', ms: view.soaked[side], n: view.boost?.[side]?.soaked },
    (view.grounded?.[side] ?? 0) > 0 && { k: 'grounded', ms: view.grounded[side] },
    view.fog[side] > 0 && { k: 'fog', ms: view.fog[side], n: view.fogShots?.[side] },
    view.noHeal[side] > 0 && { k: 'noHeal', ms: view.noHeal[side] },
    view.glacier[side] > 0 && { k: 'glacier', ms: view.glacier[side] },
    view.regen[side] && { k: 'regen', good: true },
    view.mirror[side] > 0 && { k: 'mirror', ms: view.mirror[side], good: true },
    (view.aegisMs?.[side] ?? 0) > 0 && { k: 'aegis', ms: view.aegisMs[side], n: view.aegisStored?.[side], good: true },
    view.shroud[side] > 0 && { k: 'shroud', ms: view.shroud[side], good: true },
    view.guard[side] > 0 && { k: 'guard', ms: view.guard[side], good: true, n: view.boost?.[side]?.guard },
    (view.blessed?.[side] ?? 0) > 0 && { k: 'blessed', ms: view.blessed[side], good: true, n: view.boost?.[side]?.blessed },
  ] as (It | false | null | undefined)[]).filter((x): x is It => !!x)
  // Each timer's length = its value when it first showed (or grew).
  const seen = new Set(items.map((t) => t.k))
  for (const k of Object.keys(peaks.current)) if (!seen.has(k as RowIcon)) delete peaks.current[k]
  for (const t of items) if (t.ms !== undefined && t.ms > (peaks.current[t.k] ?? 0)) peaks.current[t.k] = t.ms
  if (!items.length) return null
  const shown = items.length > max ? items.slice(0, max - 1) : items
  const more = items.length - shown.length
  return (
    <div className="status-row">
      {shown.map((t) => (
        <span key={t.k} className={`st-icon ${t.good ? 'good' : 'bad'} ${t.dim ? 'dim' : ''}`} title={ICON_NAMES[t.k]}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={iconPath(t.k)} />
          </svg>
          {t.n !== undefined && <b>{t.n}</b>}
          {t.ms !== undefined && (
            <i style={{ width: `${Math.min(1, t.ms / (peaks.current[t.k] || 1)) * 100}%` }} />
          )}
        </span>
      ))}
      {more > 0 && (
        <span className="st-more" title={items.slice(shown.length).map((t) => ICON_NAMES[t.k]).join(', ')}>
          +{more}
        </span>
      )}
    </div>
  )
}

/** Why a fighter can't act right now, and for how long (null = free). Your own shows on your hand. */
export function canActState(view: CombatView, side: Fid, whiff = false): { k: HandState; ms: number } | null {
  const locked = view.locked?.[side] ?? 0
  if (locked > 0) return { k: whiff ? 'whiffed' : 'interrupted', ms: locked }
  if (view.silenced[side] > 0) return { k: 'silenced', ms: view.silenced[side] }
  if ((view.staggered?.[side] ?? 0) > 0) return { k: 'staggered', ms: view.staggered[side] }
  if (view.fizzled[side] > 0) return { k: 'fizzled', ms: view.fizzled[side] }
  if ((view.recover?.[side] ?? 0) > 0) return { k: 'recover', ms: view.recover[side] }
  return null
}

/** The icons and what they mean (Info page, tutorial). `hand`: drawn as on your hand (red ring). */
export function IconLegend({ keys }: { keys: RowIcon[] }) {
  // The "can't act" causes share one symbol: listed once, as that.
  const name = (k: RowIcon) => (k === 'fizzled' && keys.includes('recover') ? CANT_ACT_NAME : ICON_NAMES[k])
  return (
    <ul className="icon-legend">
      {keys.map((k) => (
        <li key={k}>
          <span className={`st-icon ${k === 'regen' || k === 'aegis' || k === 'mirror' || k === 'shroud' || k === 'guard' || k === 'recover' ? 'good' : 'bad'}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={iconPath(k)} />
            </svg>
          </span>
          <span>{name(k)}</span>
        </li>
      ))}
    </ul>
  )
}
