/* eslint-disable react-refresh/only-export-components -- drawings, not components with state */
// Dec 24: in 2.5D a spell flies into the picture or out of it, not across it. The flat art faces right, so anything with a
// face, a point or a tail looked like it was flying sideways. These are the same spells from the two sides you really see:
// 'away' is its back, heading for them; 'front' is its face, coming at you. Drawn upright, centred on 50,50, in the flat
// art's style (clean outlines, texture only inside).
import type { ReactElement } from 'react'
import type { Bolt } from '../combat'
import { Defs, Flame, stops } from '../classFx2d'

export type View = 'away' | 'front'

/** Both halves of something symmetrical, from its left half. */
const Both = ({ children }: { children: ReactElement }) => (
  <>
    {children}
    <g transform="translate(100 0) scale(-1 1)">{children}</g>
  </>
)

/** A flame seen along its flight: its tail points back the way it came, shortened by the depth. */
const DepthFlame = ({ id, view, x = 50, y = 50, s = 1, lean = 0 }: { id: string; view: View; x?: number; y?: number; s?: number; lean?: number }) => (
  <Flame id={id} transform={`translate(${x} ${y}) rotate(${(view === 'away' ? -90 : 90) + lean}) scale(${0.8 * s} ${1.12 * s}) translate(-60 -50)`} />
)

const ICE = ['#f4fbff', '#bfe6fb', '#7fc0e6', '#3f86b4', '#5aa6d8', '#a5d8f4']
const ICE_NEAR = [[50, 8], [80, 26], [80, 68], [50, 86], [20, 68], [20, 26]]
const ICE_BASE = [[50, 54], [68, 63], [68, 82], [50, 93], [32, 82], [32, 63]]
/** A spear of ice, end on: from the front its point comes at you, from behind you see its broken base and the point far off. */
function IceSpear({ id, view, transform }: { id: string; view: View; transform?: string }) {
  const ring = view === 'front' ? ICE_NEAR : ICE_BASE
  const [tx, ty] = view === 'front' ? [50, 54] : [50, 4]
  const poly = (p: number[][]) => `M${p.map((q) => q.join(' ')).join(' L')} Z`
  const outline = view === 'front' ? poly(ring) : poly([[50, 4], ring[1], ring[2], ring[3], ring[4], ring[5]])
  return (
    <g transform={transform}>
      <path d={outline} fill="#5fc8ff" opacity="0.5" filter={`url(#${id}b)`} />
      <g filter={`url(#${id}g)`}>
        {ring.map((p, k) => <path key={k} d={poly([[tx, ty], p, ring[(k + 1) % 6]])} fill={ICE[k]} />)}
        {view === 'away' && <path d={poly(ring)} fill="#d9f1fd" />}
      </g>
      {ring.map((p, k) => (view === 'front' || (k > 0 && k < 6)) && <path key={k} d={`M${tx} ${ty} L${p.join(' ')}`} stroke="#f4fbff" strokeWidth="0.6" opacity={view === 'away' && k > 1 && k < 5 ? 0 : 0.7} />)}
      {view === 'away' && <path d={`${poly(ring)} M40 66 L50 74 L62 68 M50 74 L48 86`} fill="none" stroke="#3f86b4" strokeWidth="0.7" opacity="0.7" />}
      <path d={outline} fill="none" stroke="#f4fbff" strokeWidth="1" strokeLinejoin="round" />
      {view === 'front' && <path d="M50 46 L52 52 L58 54 L52 56 L50 62 L48 56 L42 54 L48 52 Z" fill="#fff" />}
    </g>
  )
}

const ZAP = 'M58 0 L42 28 L51 31 L33 57 L45 60 L24 100 L68 53 L55 49 L70 25 L59 22 Z'
const Zap = ({ id, transform }: { id: string; transform?: string }) => (
  <g transform={transform} strokeLinejoin="round">
    <path d={ZAP} fill="#ffd23f" stroke="#ffd23f" strokeWidth="5" opacity="0.7" filter={`url(#${id}b)`} />
    <path d={ZAP} fill="#fff1a0" stroke="#ffd23f" strokeWidth="1.4" />
    <path d="M57 8 L48 27 L57 29 L41 54 L52 56 L34 84 L61 54 L50 51 L64 27 L55 25 Z" fill="#fff" />
  </g>
)

/** Raven seen from behind. Swoop spreads its wings; Peck keeps them half shut. */
const WING_OPEN = 'M46 40 Q34 20 2 6 L8 18 L0 20 L9 30 L3 35 L15 41 L11 48 L25 50 Q34 58 45 58 Z'
const WING_SHUT = 'M45 38 Q28 34 14 44 L20 48 L10 58 L20 59 L14 70 L26 67 L25 76 Q38 72 46 60 Z'

/** The spells whose flat art has a side to it. Null: the flat art already looks the same from every side. */
export function depthArt(b: Bolt, view: View): ReactElement | null {
  const id = `d${b.id}`
  const u = (n: string | number) => `url(#${id}${n})`
  const grain = u('g'), blur = u('b'), paint = u('m')
  const away = view === 'away'
  const sig = b.tier === 'signature'
  const heavy = b.tier === 'heavy' && b.shape === 'h'
  if (b.kind === 'counter') return null

  if (b.el === 'wolf') {
    const defs = (
      <>
        <Defs id={id} c="#5d6c8c" mid="#b9c6de" />
        <defs><linearGradient id={`${id}1`} x1="0.3" y1="0" x2="0.6" y2="1">{stops([[0, '#f2f6fd'], [0.45, '#a3b2d0'], [1, '#46536f']])}</linearGradient></defs>
      </>
    )
    return away ? (
      // Running at them, seen from above and behind: hind legs kicked back and tail nearest, then the back, then two ears.
      <>
        {defs}
        <Both>
          <g strokeLinejoin="round" stroke="#39425c" strokeWidth="0.8">
            <path d="M36 40 L25 32 L19 13 L22 6 L28 7 L30 14 L32 26 L44 33 Z" fill="#7385a9" />
            <path d="M39 60 L27 64 L22 77 L10 94 L12 99 L20 98 L31 82 L34 75 L45 74 Z" fill={u(1)} filter={grain} />
          </g>
        </Both>
        <path d="M50 26 L60 29 L69 35 L64 38 L67 45 L61 47 L59 58 L63 67 Q60 78 50 80 Q40 78 37 67 L41 58 L39 47 L33 45 L36 38 L31 35 L40 29 Z" fill={u(1)} filter={grain} stroke="#39425c" strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M50 32 L56 39 L53 43 L55 51 L52 56 L53 66 L50 72 L47 66 L48 56 L45 51 L47 43 L44 39 Z" fill="#46536f" opacity="0.7" />
        <path d="M34 1 L44 12 Q50 10 56 12 L66 1 L67 19 L72 27 L64 27 L62 34 L56 32 L50 38 L44 32 L38 34 L36 27 L28 27 L33 19 Z" fill={u(1)} filter={grain} stroke="#39425c" strokeWidth="0.8" strokeLinejoin="round" />
        <Both><path d="M36 6 L43 13.5 L36.5 19 Z" fill="#46536f" /></Both>
        <path d="M50 15 L54 23 L50 31 L46 23 Z" fill="#7385a9" opacity="0.8" />
        <path d="M47 68 Q39 78 41 87 L38 87 Q42 97 50 112 Q58 97 62 87 L59 87 Q61 78 53 68 Z" fill={u(1)} filter={grain} stroke="#39425c" strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M42.5 91 L46 95 L50 92 L54 95 L57.5 91 L50 110 Z" fill="#46536f" opacity="0.8" />
      </>
    ) : (
      // Bite: the whole head on, jaws open at you.
      <>
        {defs}
        <path d="M18 2 L38 20 Q50 16 62 20 L82 2 L85 33 L97 48 L87 54 L92 67 L78 69 L70 88 Q50 100 30 88 L22 69 L8 67 L13 54 L3 48 L15 33 Z" fill={u(1)} filter={grain} stroke="#39425c" strokeWidth="0.9" strokeLinejoin="round" />
        <Both><path d="M21 10 L34 23 L20 32 Z" fill="#39425c" /></Both>
        <path d="M38 20 Q50 16 62 20 L57 38 L50 43 L43 38 Z" fill="#7385a9" opacity="0.7" />
        <path d="M30 58 Q50 66 70 58 L66 84 Q50 95 34 84 Z" fill="#2a0c18" />
        <path d="M40 86 Q41 76 50 77 Q59 76 60 86 Q50 91 40 86 Z" fill="#c8506a" />
        <path d="M41 38 L50 43 L59 38 L68 54 L62 61 Q50 65 38 61 L32 54 Z" fill="#eef3fc" />
        <path d="M42 49 Q50 45 58 49 L55 56 L50 59 L45 56 Z" fill="#141a2a" /><path d="M45 49.5 Q49 47.6 53 48.6" fill="none" stroke="#fff" strokeWidth="0.9" opacity="0.7" />
        <Both>
          <>
            <path d="M20 37 L41 46 L30 51 Z" fill="#ffd45e" stroke="#2c3550" strokeWidth="1" strokeLinejoin="round" /><path d="M31 42 L35 44 L32.5 49 Z" fill="#141a2a" />
            <path d="M33.5 59 L38 77 L43.5 62 Z M45 62.6 L47 68 L49.4 63 Z M38 86.6 L42 74 L46 89 Z" fill="#fbfdff" />
            <path d="M12 54 L22 57 M16 66 L26 65" stroke="#46536f" strokeWidth="1.2" opacity="0.6" strokeLinecap="round" />
          </>
        </Both>
      </>
    )
  }

  if (b.el === 'dragon' && sig) {
    const defs = (
      <>
        <Defs id={id} c="#a01e06" mid="#ff6a1f" />
        <defs>
          <linearGradient id={`${id}1`} x1="0.3" y1="0" x2="0.6" y2="1">{stops([[0, '#ff9a52'], [0.4, '#d8361c'], [1, '#5a0a08']])}</linearGradient>
          <linearGradient id={`${id}2`} x1="1" y1="0.3" x2="0" y2="0.7">{stops([[0, '#8a1a10'], [0.6, '#d8461c'], [1, '#ff8a3a']])}</linearGradient>
          <radialGradient id={`${id}3`} cx="0.5" cy="0.5" r="0.5">{stops([[0, '#fffbe8'], [0.35, '#ffd97a'], [0.7, '#ff7a24'], [1, '#c8341a']])}</radialGradient>
        </defs>
      </>
    )
    return away ? (
      // Flying at them: tail nearest, wings wide, its own fire lighting up what's in front of its head.
      <>
        {defs}
        <circle cx="50" cy="17" r="24" fill="#ff7a24" opacity="0.6" filter={blur} />
        <DepthFlame id={id} view="front" y={22} s={0.42} />
        <Both>
          <g strokeLinejoin="round">
            <path d="M46 40 Q30 6 0 14 Q9 23 6 37 Q15 33 19 46 Q26 41 31 55 Q38 50 46 60 Z" fill={u(2)} filter={paint} stroke="#5a0a08" strokeWidth="1" />
            <path d="M46 42 Q26 22 0 14 M45 46 Q26 34 6 37 M45 51 Q32 44 19 46" fill="none" stroke="#ffb36a" strokeWidth="1.1" opacity="0.7" strokeLinecap="round" />
          </g>
        </Both>
        <path d="M42 28 Q50 22 58 28 L62 44 Q62 60 55 66 Q64 78 52 86 L60 90 L46 100 L38 88 L45 87 Q52 78 44 66 Q38 60 38 44 Z" fill={u(1)} filter={grain} stroke="#5a0a08" strokeWidth="1" strokeLinejoin="round" />
        <path d="M40 16 Q50 8 60 16 L61 27 Q50 36 39 27 Z" fill={u(1)} filter={grain} stroke="#5a0a08" strokeWidth="1" />
        <Both><path d="M42 18 Q32 18 25 31 Q36 30 45 26 Z" fill="#f0cf9a" stroke="#6a2410" strokeWidth="0.9" strokeLinejoin="round" /></Both>
        <path d="M50 27 L54 36 H46 Z M50 37 L55 47 H45 Z M50 48 L54.5 58 H45.5 Z M50 59 L53.5 67 H46.5 Z" fill="#f0cf9a" stroke="#6a2410" strokeWidth="0.7" strokeLinejoin="round" />
      </>
    ) : (
      // Head on, horns up, a ball of fire boiling in its open jaws.
      <>
        {defs}
        <Both><path d="M38 26 Q20 24 12 0 Q30 8 47 20 Z M28 40 Q12 40 2 28 Q18 30 32 32 Z" fill="#f0cf9a" stroke="#6a2410" strokeWidth="0.9" strokeLinejoin="round" /></Both>
        <path d="M36 22 Q50 12 64 22 L78 34 L88 52 L78 54 L82 68 L72 68 L68 88 Q50 104 32 88 L28 68 L18 68 L22 54 L12 52 L22 34 Z" fill={u(1)} filter={grain} stroke="#5a0a08" strokeWidth="1" strokeLinejoin="round" />
        <path d="M50 14 L54 24 H46 Z M50 25 L54 35 H46 Z" fill="#f0cf9a" stroke="#6a2410" strokeWidth="0.7" strokeLinejoin="round" />
        <path d="M42 34 H58 L65 53 Q50 60 35 53 Z" fill="#ff8a4a" opacity="0.65" />
        <path d="M30 55 Q50 62 70 55 L67 86 Q50 99 33 86 Z" fill="#3a0604" />
        <circle cx="50" cy="75" r="24" fill="#ff7a24" opacity="0.6" filter={blur} />
        <path d="M50 54 Q55 60 62 58 Q62 66 70 70 Q64 76 67 84 Q58 86 54 95 Q48 89 38 92 Q38 83 30 78 Q36 72 33 62 Q43 63 50 54 Z" fill={u(3)} filter={paint} />
        <Both>
          <>
            <path d="M22 37 L44 47 L30 50 Z" fill="#ffe98a" stroke="#5a0a08" strokeWidth="1.2" strokeLinejoin="round" /><path d="M33 42.5 L36 44 L34 48.6 Z" fill="#3a0604" />
            <path d="M44 50 Q42 47.6 40.6 50.6 Z" fill="#3a0604" stroke="#3a0604" strokeWidth="1.2" />
            <path d="M32 55.5 L36.5 70 L41 57.6 Z M43 58 L45.4 64 L48 58.6 Z M35 87.6 L38.6 77 L43 91.5 Z" fill="#fff3dc" />
          </>
        </Both>
      </>
    )
  }
  if (b.el === 'dragon')
    // Spray: the same three spits, fanned out in depth.
    return (
      <>
        <Defs id={id} c="#c8241a" mid="#ff6a1f" />
        <DepthFlame id={id} view={view} x={24} y={54} s={0.44} lean={away ? -16 : 16} />
        <DepthFlame id={id} view={view} x={76} y={54} s={0.44} lean={away ? 16 : -16} />
        <DepthFlame id={id} view={view} s={0.62} />
      </>
    )

  if (b.el === 'raven') {
    const swoop = b.name === 'Swoop'
    const wing = swoop ? WING_OPEN : WING_SHUT
    const defs = (
      <>
        <Defs id={id} c="#3a2a6a" mid="#9a86ff" />
        <defs>
          <linearGradient id={`${id}1`} x1="0.3" y1="0" x2="0.6" y2="1">{stops([[0, '#6a5aae'], [0.45, '#352a60'], [1, '#150f28']])}</linearGradient>
          <linearGradient id={`${id}2`} x1="0" y1="0" x2="0.8" y2="1">{stops([[0, '#7d6bd0'], [0.5, '#43367a'], [1, '#1c1434']])}</linearGradient>
        </defs>
      </>
    )
    const wings = (
      <Both>
        <g strokeLinejoin="round">
          <path d={wing} fill="#9a86ff" opacity="0.45" filter={blur} />
          <path d={wing} fill={u(2)} filter={grain} stroke="#b3a4ff" strokeWidth="0.8" />
          <path d={swoop ? 'M43 46 Q28 28 8 18 M43 51 Q28 40 9 30 M43 55 Q30 49 15 41' : 'M43 46 Q30 46 20 48 M43 52 Q32 56 20 59 M43 58 Q36 64 26 67'} fill="none" stroke="#c8bcff" strokeWidth="0.9" opacity="0.7" strokeLinecap="round" />
        </g>
      </Both>
    )
    if (away)
      return (
        <>
          {defs}
          {wings}
          <path d="M44 62 L32 92 L41 88 L45 97 L50 90 L55 97 L59 88 L68 92 L56 62 Z" fill="#2a2148" stroke="#7d6bd0" strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M50 64 V88 M47 64 L42 86 M53 64 L58 86" stroke="#7d6bd0" strokeWidth="0.8" opacity="0.7" />
          <path d="M50 20 Q62 22 63 42 Q63 62 50 72 Q37 62 37 42 Q38 22 50 20 Z" fill={u(1)} filter={grain} stroke="#b3a4ff" strokeWidth="0.7" />
          <path d="M50 2 L53 13 H47 Z" fill="#5b6072" stroke="#0e0a1a" strokeWidth="0.7" />
          <path d="M50 8 Q60 9 60 20 Q60 29 50 32 Q40 29 40 20 Q40 9 50 8 Z" fill={u(1)} filter={grain} stroke="#b3a4ff" strokeWidth="0.7" />
          <path d="M44 42 L50 46 L56 42 M43 51 L50 56 L57 51" fill="none" stroke="#7d6bd0" strokeWidth="1" opacity="0.8" />
        </>
      )
    const head = (
      <g>
        <path d="M50 6 L54 15 L62 10 L62 19 L72 18 L69 27 L79 32 L72 40 L76 51 L66 55 L60 68 H40 L34 55 L24 51 L28 40 L21 32 L31 27 L28 18 L38 19 L38 10 L46 15 Z" fill={u(1)} filter={grain} stroke="#b3a4ff" strokeWidth="0.8" strokeLinejoin="round" />
        <Both><g><circle cx="38" cy="38" r="5.5" fill="#c8bcff" filter={blur} /><path d="M29 31 L46 40" stroke="#120d22" strokeWidth="2.6" strokeLinecap="round" /><circle cx="38" cy="39.6" r="3.6" fill="#f2eeff" /><circle cx="39.4" cy="40.4" r="1.5" fill="#120d22" /></g></Both>
        {/* The beak points straight at you: four sides meeting at its tip. */}
        <g strokeLinejoin="round" stroke="#0e0a1a" strokeWidth="0.9">
          <path d="M50 36 L37 56 L50 66 Z" fill="#c9d0e4" /><path d="M50 36 L63 56 L50 66 Z" fill="#8d95ab" />
          <path d="M37 56 L50 82 L50 66 Z" fill="#5b6072" /><path d="M63 56 L50 82 L50 66 Z" fill="#3c4152" />
        </g>
      </g>
    )
    return swoop ? (
      // Stooping on you: wings wide, both feet out in front with the talons open.
      <>
        {defs}
        {wings}
        <path d="M38 40 H62 L60 72 Q50 82 40 72 Z" fill={u(1)} filter={grain} />
        <g transform="translate(22.5 8) scale(0.55)">{head}</g>
        <Both>
          <g strokeLinejoin="round" stroke="#5a4416" strokeWidth="0.9">
            <path d="M42 62 L36 76" stroke="#5a4416" strokeWidth="6" strokeLinecap="round" /><path d="M42 62 L36 76" stroke="#e0b84e" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M34 72 Q22 72 18 86 Q24 82 29 82 Q26 90 30 99 Q33 90 36 85 Q40 90 45 97 Q47 86 42 80 Q41 73 34 72 Z" fill="#f0cf6a" />
          </g>
        </Both>
      </>
    ) : (
      <>
        {defs}
        <g fill="#d6ccff">{[[12, 24, 2.4], [88, 30, 1.8], [82, 70, 2], [16, 66, 1.6]].map(([x, y, r], k) => <path key={k} d={`M${x} ${y - r * 2} L${x + r} ${y} L${x} ${y + r * 2} L${x - r} ${y} Z`} />)}</g>
        <g transform="translate(0 6)">{head}</g>
      </>
    )
  }

  if (b.el === 'F')
    return sig ? (
      // Meteor: the rock leads, its fire streams off the far or the near side of it.
      <>
        <Defs id={id} c="#ff3d1f" mid="#ffb13d" />
        <defs><linearGradient id={`${id}2`} x1="0.2" y1="0" x2="0.8" y2="1">{stops([[0, '#7a5034'], [0.5, '#3e2618'], [1, '#1a0e08']])}</linearGradient></defs>
        <DepthFlame id={id} view={view} s={1.24} />
        <g transform={`translate(-22 ${away ? -12 : 14})`}>
          <path d="M54 32 L72 22 L90 32 L94 54 L82 72 L60 74 L50 56 Z" fill={u(2)} filter={grain} />
          <path d="M62 34 L66 42 L60 50 L64 58 M74 44 L82 52 L80 62 M66 64 L72 58" fill="none" stroke="#ff8a2a" strokeWidth="2" opacity="0.6" filter={blur} />
          <path d="M62 34 L66 42 L60 50 L64 58 M74 44 L82 52 L80 62 M66 64 L72 58" fill="none" stroke="#ffd060" strokeWidth="0.7" strokeLinejoin="round" />
        </g>
      </>
    ) : (
      <>
        <Defs id={id} c="#ff5a1f" mid="#ff7a2a" />
        {heavy && <DepthFlame id={id} view={view} x={24} y={52} s={0.62} lean={away ? -12 : 12} />}
        {heavy && <DepthFlame id={id} view={view} x={76} y={52} s={0.62} lean={away ? 12 : -12} />}
        <DepthFlame id={id} view={view} />
      </>
    )

  if (b.el === 'I' && !sig)
    return (
      <>
        <Defs id={id} c="#bfe6fb" mid="#bfe6fb" />
        {heavy && <IceSpear id={id} view={view} transform="translate(-6 8) scale(0.52)" />}
        {heavy && <IceSpear id={id} view={view} transform="translate(54 8) scale(0.52)" />}
        <IceSpear id={id} view={view} transform={heavy ? 'translate(8 10) scale(0.84)' : 'translate(10 9) scale(0.8)'} />
      </>
    )

  if (b.el === 'L' && !sig)
    return (
      <>
        <Defs id={id} c="#ffd23f" mid="#fff1a0" />
        {heavy && <Zap id={id} transform="translate(-8 16) rotate(-10 50 50) scale(0.62)" />}
        {heavy && <Zap id={id} transform="translate(48 16) rotate(14 50 50) scale(0.62)" />}
        <Zap id={id} transform="translate(8 6) scale(0.88)" />
      </>
    )

  if (b.el === 'W' && sig)
    // Tidal Wave: a wall of water across the picture. Coming at you its lip curls over; going away you see its smooth back.
    return (
      <>
        <Defs id={id} c="#2f7bff" mid="#9fd0ff" />
        <defs><linearGradient id={`${id}1`} x1="0" y1="1" x2="0" y2="0">{stops([[0, '#0e2e6a'], [0.6, '#2f7bdc'], [1, away ? '#7ab8f4' : '#153f86']])}</linearGradient></defs>
        <path d="M-10 96 Q-12 50 6 40 Q18 22 34 26 Q50 12 66 26 Q82 22 94 40 Q112 50 110 96 Q50 88 -10 96 Z" fill={u(1)} filter={paint} />
        {away ? (
          <path d="M8 90 Q10 60 22 44 M30 88 Q32 56 40 38 M52 88 Q52 56 52 34 M72 88 Q70 58 64 40 M94 90 Q90 60 80 44" fill="none" stroke="#bfe0fa" strokeWidth="0.9" opacity="0.5" strokeLinecap="round" />
        ) : (
          <>
            <path d="M2 90 Q14 74 14 60 M26 88 Q34 74 33 58 M50 88 V60 M74 88 Q66 74 67 58 M98 90 Q86 74 86 60" fill="none" stroke="#9fd0ff" strokeWidth="1" opacity="0.55" strokeLinecap="round" />
            <path d="M-2 58 Q-2 42 8 38 Q18 20 34 25 Q50 10 66 25 Q82 20 92 38 Q102 42 102 58 Q96 50 90 60 Q84 50 77 62 Q70 50 62 64 Q56 52 50 65 Q44 52 38 64 Q30 50 23 62 Q16 50 10 60 Q4 50 -2 58 Z" fill="#bfe0fa" filter={paint} />
          </>
        )}
        <path d="M6 40 Q18 22 34 26 Q50 12 66 26 Q82 22 94 40" fill="none" stroke="#f4faff" strokeWidth={away ? 3.4 : 1.6} strokeLinecap="round" strokeLinejoin="round" />
        <g fill="#eef7ff" opacity="0.9"><circle cx="24" cy="16" r="2.4" /><circle cx="38" cy="10" r="1.8" /><circle cx="60" cy="7" r="2.6" /><circle cx="76" cy="14" r="2" /><circle cx="50" cy="3" r="1.4" /><circle cx="12" cy="28" r="1.6" /><circle cx="90" cy="25" r="1.8" /></g>
      </>
    )
  return null
}

/** Where the body of a flat drawing sits when it leaves room for a tail on its left: how far to shift it to the middle. */
export const OFF_CENTRE: Record<string, number> = { magma: 17, thermal: 18, plasma: 12, sunfire: 14, twilight: 14, W: 14, E: 10, golem: 4, fairy: 26, pack: 12 }
