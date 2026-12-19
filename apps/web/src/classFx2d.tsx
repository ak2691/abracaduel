// Dec 18: 2D art for the Summoner's familiars and the Enchanter's hexes, in the same hand-painted SVG style as the
// Elementalist art in effects2d.tsx (noise-warped glows, grainy solids, thin white highlights, a wispy trail).
// References: Pokémon's Bite/Crunch (two rows of fangs clamp shut on the target), Hearthstone (statuses live on the
// card's frame: frozen crust, poison drips), Slay the Spire intents (small animated icons say what's coming next).
import type { ReactElement } from 'react'
import type { Bolt, CombatView, Fid } from './combat'
import type { FamiliarId } from './classes'
import { ENCH } from './classes'

type Vars = React.CSSProperties & Record<`--${string}`, string | number>
type Stop = [number, string, number?]
const stops = (s: Stop[]) => s.map(([o, c, a], k) => <stop key={k} offset={o} stopColor={c} stopOpacity={a ?? 1} />)

/** Shared filters and the trail gradient, ids prefixed per bolt (several bolts can be on screen at once). */
function Defs({ id, c, mid }: { id: string; c: string; mid: string }) {
  return (
    <defs>
      <filter id={`${id}b`} filterUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140"><feGaussianBlur stdDeviation="3" /></filter>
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
      <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="0">{stops([[0, c, 0], [0.6, mid, 0.5], [1, mid, 0.9]])}</linearGradient>
    </defs>
  )
}

/** The flying art for a familiar's attack or an Enchanter spell (viewBox 0..100, flying right). Null: not ours. */
// eslint-disable-next-line react-refresh/only-export-components
export function classArt(b: Bolt): ReactElement | null {
  const id = `c${b.id}`
  const u = (n: string | number) => `url(#${id}${n})`
  const blur = u('b'), warp = u('w'), fine = u('f'), grain = u('g'), trail = u('t')
  const wisps = (cols: string[]) => (
    <g filter={fine} fill="none" strokeLinecap="round">
      <path d="M8 47 Q30 41 54 42" stroke={cols[0]} strokeWidth="0.7" opacity="0.7" />
      <path d="M14 55 Q34 58 56 56" stroke={cols[1]} strokeWidth="0.6" opacity="0.6" />
      <path d="M4 52 Q24 50 46 52" stroke={cols[2]} strokeWidth="0.5" opacity="0.5" />
    </g>
  )
  const el = b.el
  let art: ReactElement | null = null

  if (el === 'wolf')
    // Bite: a spectral wolf's open jaws, fangs bared, a cold grey-blue ghost trail (Pokémon's Bite, but flying).
    art = (
      <>
        <Defs id={id} c="#8fa3c8" mid="#d6e0f2" />
        <defs>
          <linearGradient id={`${id}1`} x1="0" y1="0" x2="0" y2="1">{stops([[0, '#eef3fb'], [0.55, '#a9b8d4'], [1, '#5d6c8c']])}</linearGradient>
          <radialGradient id={`${id}2`} cx="0.7" cy="0.5" r="0.6">{stops([[0, '#6a1a2a'], [0.6, '#2a0c18'], [1, '#12060c']])}</radialGradient>
        </defs>
        <path d="M0 50 Q24 28 46 34 L46 66 Q24 72 0 50 Z" fill={trail} opacity="0.7" filter={warp} />
        {wisps(['#d6e0f2', '#a9b8d4', '#ffffff'])}
        <path d="M30 32 Q56 16 84 28 Q96 34 95 44 L86 46 Q60 40 34 47 Z M32 54 Q60 60 86 56 L93 58 Q91 70 78 72 Q52 78 30 67 Z" fill="#b9c6de" opacity="0.55" filter={blur} />
        <path d="M34 46 Q60 40 87 44 L86 57 Q60 61 34 54 Z" fill={u(2)} />
        <g filter={grain}>
          <path d="M30 32 Q56 16 84 28 Q96 34 95 44 L86 46 Q60 40 34 47 Z" fill={u(1)} />
          <path d="M32 54 Q60 60 86 56 L93 58 Q91 70 78 72 Q52 78 30 67 Z" fill={u(1)} />
        </g>
        <g fill="#fbfdff" stroke="#3a4258" strokeWidth="0.4" strokeLinejoin="round">
          <path d="M80 44 L83.5 56 L87 45 Z" />
          <path d="M70 42.6 L72 49 L74 42.4 Z" /><path d="M61 42.8 L62.8 48 L64.6 42.6 Z" /><path d="M52 43.6 L53.6 47.6 L55.2 43.4 Z" />
          <path d="M76 57.6 L79.5 46.5 L83 57 Z" />
          <path d="M65 58.4 L67 53 L69 58.2 Z" /><path d="M56 58.8 L57.8 54.4 L59.6 58.8 Z" /><path d="M47 58 L48.4 54.6 L49.8 58 Z" />
        </g>
        <path d="M40 27 Q58 19 78 25" fill="none" stroke="#fff" strokeWidth="0.6" opacity="0.7" />
        <circle cx="62" cy="30" r="1.6" fill="#e9f4ff" filter={blur} /><circle cx="62" cy="30" r="0.8" fill="#fff" />
      </>
    )
  else if (el === 'dragon' && b.tier === 'signature')
    // Dragon blast: a roaring dragon's head made of fire (Spyro / Dragon Rage), horns swept back, a long flame mane.
    art = (
      <>
        <Defs id={id} c="#a01e06" mid="#ff6a1f" />
        <defs>
          <radialGradient id={`${id}1`} cx="0.75" cy="0.5" r="0.65">{stops([[0, '#fff4c8'], [0.2, '#ffd06a'], [0.5, '#ff6a1f'], [0.8, '#c8241a', 0.85], [1, '#5a0a08', 0]])}</radialGradient>
        </defs>
        <g filter={warp}>
          <path d="M0 50 Q20 22 52 28 L52 72 Q20 78 0 50 Z" fill={trail} opacity="0.75" />
          <path d="M36 50 Q44 28 66 30 L80 20 L77 33 Q94 40 96 50 Q94 60 80 64 L84 76 L68 68 Q44 70 36 50 Z" fill={u(1)} />
        </g>
        {wisps(['#ffb347', '#ff6a1f', '#ffd06a'])}
        <path d="M62 32 Q70 18 86 12 Q76 22 74 34 Z M62 68 Q70 82 86 88 Q76 78 74 66 Z" fill="#ffcf7a" stroke="#c8541a" strokeWidth="0.6" opacity="0.95" />
        <path d="M72 40 Q78 38 82 41" fill="none" stroke="#fff6d0" strokeWidth="2.2" strokeLinecap="round" filter={blur} />
        <path d="M72 40 Q78 38 82 41" fill="none" stroke="#2a0602" strokeWidth="0.9" strokeLinecap="round" />
        <path d="M80 54 Q88 54 94 51" fill="none" stroke="#5a0a08" strokeWidth="0.8" opacity="0.7" />
        <g fill="#ffb347"><circle cx="16" cy="36" r="0.8" /><circle cx="10" cy="62" r="0.6" /><circle cx="28" cy="70" r="0.7" /><circle cx="26" cy="30" r="0.5" /></g>
      </>
    )
  else if (el === 'dragon')
    // Spray: three quick flame spits in a fan.
    art = (
      <>
        <Defs id={id} c="#c8241a" mid="#ff6a1f" />
        <defs><radialGradient id={`${id}1`} cx="0.7" cy="0.5" r="0.6">{stops([[0, '#fff1b8'], [0.35, '#ff9a2a'], [0.75, '#d22a14', 0.8], [1, '#5a0a08', 0]])}</radialGradient></defs>
        <g filter={warp}>
          <path d="M6 50 Q30 40 58 44 L58 56 Q30 60 6 50 Z" fill={trail} opacity="0.7" />
          <ellipse cx="72" cy="50" rx="17" ry="11" fill={u(1)} />
          <ellipse cx="56" cy="34" rx="11" ry="7" fill={u(1)} />
          <ellipse cx="56" cy="66" rx="11" ry="7" fill={u(1)} />
        </g>
        <ellipse cx="78" cy="49" rx="5" ry="3.4" fill="#fff6d8" opacity="0.8" filter={fine} />
      </>
    )
  else if (el === 'golem')
    // Stone: a carved granite block, its rune glowing amber, tumbling end over end.
    art = (
      <>
        <Defs id={id} c="#6a4a2a" mid="#c49a5c" />
        <defs><linearGradient id={`${id}1`} x1="0.2" y1="0" x2="0.8" y2="1">{stops([[0, '#d6b689'], [0.5, '#8a6a42'], [1, '#3e2c18']])}</linearGradient></defs>
        <path d="M0 50 Q22 36 46 40 L46 60 Q22 64 0 50 Z" fill={trail} opacity="0.5" filter={warp} />
        <g fill="#c49a5c" opacity="0.7"><circle cx="18" cy="58" r="1.4" /><circle cx="30" cy="40" r="1.1" /><circle cx="10" cy="46" r="0.9" /></g>
        <g className="spin">
          <path d="M34 30 L66 22 L82 46 L74 76 L42 80 L26 56 Z" fill={u(1)} filter={grain} />
          <path d="M34 30 L54 50 L82 46 M54 50 L42 80" fill="none" stroke="#2a1c0c" strokeWidth="0.8" opacity="0.55" />
          <path d="M36 32 L64 24" stroke="#fff" strokeWidth="0.8" opacity="0.45" />
          <path d="M48 42 L56 36 L62 46 L54 60 L46 54 Z" fill="none" stroke="#ffb347" strokeWidth="3" opacity="0.6" filter={blur} />
          <path d="M48 42 L56 36 L62 46 L54 60 L46 54 Z" fill="none" stroke="#ffd98a" strokeWidth="0.9" strokeLinejoin="round" />
        </g>
      </>
    )
  else if (el === 'fairy')
    // Fairy dust: a tiny winged light leading a curling stream of pink glitter (Tinker Bell's trail).
    art = (
      <>
        <Defs id={id} c="#ff9ad5" mid="#ffd0ec" />
        <defs><radialGradient id={`${id}1`} cx="0.5" cy="0.5" r="0.5">{stops([[0, '#ffffff'], [0.35, '#ffe0f3'], [0.7, '#ff9ad5', 0.6], [1, '#ff9ad5', 0]])}</radialGradient></defs>
        <path d="M2 56 Q20 34 40 52 Q56 68 70 50" fill="none" stroke="#ff9ad5" strokeWidth="6" opacity="0.35" filter={blur} />
        <path d="M2 56 Q20 34 40 52 Q56 68 70 50" fill="none" stroke="#ffd0ec" strokeWidth="1" opacity="0.8" filter={fine} />
        <g fill="#fff">
          {[[8, 50, 1], [16, 42, 1.4], [26, 40, 0.9], [34, 48, 1.6], [44, 58, 1], [52, 62, 1.3], [60, 58, 0.8], [22, 60, 0.7], [40, 40, 0.6]].map(([x, y, r], k) => (
            <path key={k} d={`M${x} ${y - r * 2.4} L${x + r * 0.5} ${y - r * 0.5} L${x + r * 2.4} ${y} L${x + r * 0.5} ${y + r * 0.5} L${x} ${y + r * 2.4} L${x - r * 0.5} ${y + r * 0.5} L${x - r * 2.4} ${y} L${x - r * 0.5} ${y - r * 0.5} Z`} opacity={0.6 + (k % 3) * 0.15} />
          ))}
        </g>
        <g className="wobble" style={{ transformOrigin: '76px 48px' }}>
          <path d="M76 46 Q66 30 60 36 Q62 46 76 48 Z M76 46 Q86 30 92 36 Q90 46 76 48 Z" fill="#ffe6f6" opacity="0.75" stroke="#ff9ad5" strokeWidth="0.5" />
          <circle cx="76" cy="50" r="13" fill={u(1)} />
          <circle cx="76" cy="50" r="3.2" fill="#fff" />
        </g>
      </>
    )
  else if (el === 'raven') {
    // Peck: a raven folded into a dive, beak first. Swoop: wings flung wide, talons out.
    const swoop = b.name === 'Swoop'
    art = (
      <>
        <Defs id={id} c="#3a2a6a" mid="#9a86ff" />
        <defs><linearGradient id={`${id}1`} x1="0" y1="0" x2="0" y2="1">{stops([[0, '#4a3c74'], [0.5, '#221a3a'], [1, '#0e0a1a']])}</linearGradient></defs>
        <path d="M0 50 Q24 34 50 42 L50 58 Q24 66 0 50 Z" fill={trail} opacity="0.55" filter={warp} />
        {wisps(['#9a86ff', '#6a58c8', '#c8bcff'])}
        {swoop ? (
          <>
            <path d="M30 50 Q46 12 62 30 Q70 40 74 46 Q70 60 62 70 Q46 88 30 50 Z" fill="#9a86ff" opacity="0.4" filter={blur} />
            <g filter={grain}>
              <path d="M58 44 Q44 10 22 16 Q34 26 36 34 Q26 32 18 36 Q32 42 42 46 Z" fill={u(1)} />
              <path d="M58 56 Q44 90 22 84 Q34 74 36 66 Q26 68 18 64 Q32 58 42 54 Z" fill={u(1)} />
              <path d="M40 50 Q50 40 66 42 Q78 44 82 50 Q78 56 66 58 Q50 60 40 50 Z" fill={u(1)} />
            </g>
            <path d="M80 47 L94 50 L80 53 Z" fill="#d6c27a" />
            <path d="M58 60 L62 68 M64 59 L69 66" stroke="#d6c27a" strokeWidth="1" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M34 50 Q50 36 72 42 L92 50 L72 58 Q50 64 34 50 Z" fill="#9a86ff" opacity="0.45" filter={blur} />
            <g filter={grain}>
              <path d="M28 44 Q46 36 66 42 Q74 46 76 50 Q74 54 66 58 Q46 64 28 56 L36 50 Z" fill={u(1)} />
              <path d="M30 40 Q44 30 58 40 L44 46 Z" fill={u(1)} />
            </g>
            <path d="M75 46.5 L94 50 L75 53.5 Z" fill="#d6c27a" stroke="#6a5a2a" strokeWidth="0.4" />
          </>
        )}
        <circle cx={swoop ? 72 : 69} cy="47.5" r="1.8" fill="#c8bcff" filter={blur} />
        <circle cx={swoop ? 72 : 69} cy="47.5" r="0.8" fill="#fff" />
        <path d={swoop ? 'M46 44 Q58 40 70 43' : 'M40 45 Q54 39 66 43'} fill="none" stroke="#c8bcff" strokeWidth="0.5" opacity="0.7" />
      </>
    )
  } else if (b.shape === 'bomb_pop' || el === 'fury')
    // Hex Bomb: a riveted iron bomb with a red hex rune and a spitting fuse (the classic cartoon bomb).
    art = (
      <>
        <Defs id={id} c="#5a1010" mid="#ff5f6d" />
        <defs><radialGradient id={`${id}1`} cx="0.35" cy="0.3" r="0.75">{stops([[0, '#6a6478'], [0.5, '#2c2834'], [1, '#0c0a10']])}</radialGradient></defs>
        <path d="M0 50 Q22 36 44 42 L44 58 Q22 64 0 50 Z" fill={trail} opacity="0.5" filter={warp} />
        <g className="upright">
          <circle cx="62" cy="54" r="22" fill="#ff5f6d" opacity="0.35" filter={blur} />
          <circle cx="62" cy="54" r="20" fill={u(1)} filter={grain} />
          <rect x="56" y="30" width="12" height="7" rx="1.5" fill="#4a4456" />
          <path d="M62 30 Q64 20 72 18" fill="none" stroke="#8a6a42" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="73" cy="17" r="4.5" fill="#ffd06a" filter={blur} />
          <path d="M73 11 L74 15.5 L79 17 L74 18.5 L73 23 L72 18.5 L67 17 L72 15.5 Z" fill="#fff6d0" />
          <path d="M62 44 L70 49 L70 59 L62 64 L54 59 L54 49 Z" fill="none" stroke="#ff5f6d" strokeWidth="3" opacity="0.7" filter={blur} />
          <path d="M62 44 L70 49 L70 59 L62 64 L54 59 L54 49 Z" fill="none" stroke="#ffb0b6" strokeWidth="0.9" />
          <path d="M48 44 Q54 36 62 35" fill="none" stroke="#fff" strokeWidth="0.7" opacity="0.5" />
        </g>
      </>
    )
  else if (b.shape === 'line')
    // Light Hex (and Detonate): a small spinning hexagon rune around a hot core, in the charge's colour.
    art = (
      <>
        <Defs id={id} c={b.color} mid={b.color} />
        <path d="M2 50 Q28 40 54 44 L54 56 Q28 60 2 50 Z" fill={trail} opacity="0.6" filter={warp} />
        <circle cx="64" cy="50" r="20" fill={b.color} opacity="0.4" filter={blur} />
        <g className="spin" style={{ transformOrigin: '64px 50px' }}>
          <path d="M64 32 L79.6 41 L79.6 59 L64 68 L48.4 59 L48.4 41 Z" fill="none" stroke={b.color} strokeWidth="2" filter={fine} />
          <path d="M64 38 L74.4 44 L74.4 56 L64 62 L53.6 56 L53.6 44 Z" fill="none" stroke="#fff" strokeWidth="0.5" opacity="0.7" />
          <path d="M64 32 V38 M79.6 41 L74.4 44 M79.6 59 L74.4 56 M64 68 V62 M48.4 59 L53.6 56 M48.4 41 L53.6 44" stroke={b.color} strokeWidth="0.8" />
        </g>
        <circle cx="64" cy="50" r="3.2" fill="#fff" />
      </>
    )
  else if (el === 'blight')
    // Blight: a quivering glob of poison, bubbles rising in it, drips flung off behind.
    art = (
      <>
        <Defs id={id} c="#2a6a1a" mid="#7be06b" />
        <defs><radialGradient id={`${id}1`} cx="0.4" cy="0.38" r="0.65">{stops([[0, '#e6ffb0'], [0.35, '#9cf06a'], [0.75, '#3a9a2a'], [1, '#123a0a']])}</radialGradient></defs>
        <path d="M0 50 Q26 34 54 38 L54 62 Q26 66 0 50 Z" fill={trail} opacity="0.55" filter={warp} />
        <g fill="#5ac04a" filter={fine}><circle cx="14" cy="60" r="1.8" /><circle cx="26" cy="64" r="2.4" /><circle cx="36" cy="38" r="1.6" /><circle cx="20" cy="42" r="1.1" /></g>
        <g className="wobble" style={{ transformOrigin: '66px 50px' }}>
          <path d="M44 52 Q42 28 66 26 Q90 26 92 50 Q92 72 70 76 Q56 78 50 68 Q40 64 44 52 Z" fill={u(1)} filter={fine} />
          <g fill="none" stroke="#e6ffc8" strokeWidth="0.6" opacity="0.8"><circle cx="70" cy="44" r="4" /><circle cx="60" cy="58" r="2.6" /><circle cx="80" cy="60" r="2" /></g>
          <path d="M54 34 Q60 28 70 28" fill="none" stroke="#fff" strokeWidth="0.7" opacity="0.6" />
        </g>
      </>
    )
  else if (el === 'ward')
    // Expose: a long faceted cyan crystal spear, a hard white edge down its spine.
    art = (
      <>
        <Defs id={id} c="#1a5a8a" mid="#63d2ff" />
        <defs><linearGradient id={`${id}1`} x1="0" y1="0" x2="0" y2="1">{stops([[0, '#e6f9ff'], [0.5, '#63d2ff'], [1, '#1a5a8a']])}</linearGradient></defs>
        <path d="M0 50 Q24 42 46 46 L46 54 Q24 58 0 50 Z" fill={trail} opacity="0.6" filter={warp} />
        <path d="M20 50 L44 40 L96 50 L44 60 Z" fill="#63d2ff" opacity="0.45" filter={blur} />
        <path d="M20 50 L44 41 L96 50 L44 59 Z" fill={u(1)} filter={grain} />
        <path d="M20 50 L96 50 M44 41 L52 50 L44 59" fill="none" stroke="#f4fcff" strokeWidth="0.6" opacity="0.85" />
        <path d="M28 50 L44 44 L70 50" fill="none" stroke="#fff" strokeWidth="0.4" opacity="0.6" />
      </>
    )
  else if (el === 'veil')
    // Jinx: a spinning violet crescent dragging two loose chain links.
    art = (
      <>
        <Defs id={id} c="#4a2a8a" mid="#b58cff" />
        <path d="M0 50 Q24 38 48 42 L48 58 Q24 62 0 50 Z" fill={trail} opacity="0.55" filter={warp} />
        <g fill="none" stroke="#8a7aa8" strokeWidth="1.4"><ellipse cx="26" cy="50" rx="5" ry="3" /><ellipse cx="34" cy="50" rx="3" ry="5" /></g>
        <circle cx="64" cy="50" r="22" fill="#b58cff" opacity="0.35" filter={blur} />
        <g className="spin" style={{ transformOrigin: '64px 50px' }}>
          <path d="M64 28 A22 22 0 1 1 46 62 A16 16 0 1 0 64 28 Z" fill="#c8a8ff" filter={fine} />
          <path d="M64 28 A22 22 0 0 1 86 50" fill="none" stroke="#fff" strokeWidth="0.6" opacity="0.8" />
        </g>
      </>
    )
  else if (el === 'time')
    // Doom: a gold hourglass, sand pouring, ticking upright as it flies.
    art = (
      <>
        <Defs id={id} c="#8a6a1a" mid="#ffd166" />
        <path d="M0 50 Q24 38 48 42 L48 58 Q24 62 0 50 Z" fill={trail} opacity="0.5" filter={warp} />
        <g className="upright">
          <rect x="44" y="22" width="36" height="56" rx="6" fill="#ffd166" opacity="0.35" filter={blur} />
          <path d="M48 28 H76 Q76 42 64 50 Q76 58 76 72 H48 Q48 58 60 50 Q48 42 48 28 Z" fill="#fff3d0" opacity="0.35" stroke="#ffe7a0" strokeWidth="0.6" />
          <path d="M52 34 H72 Q70 42 62 48 Q54 42 52 34 Z M62 52 L62 62 M52 70 Q56 62 62 62 Q68 62 72 70 Z" fill="#ffc94a" stroke="#ffc94a" strokeWidth="0.8" />
          <rect x="44" y="24" width="36" height="4" rx="1.5" fill="#b88a2a" />
          <rect x="44" y="72" width="36" height="4" rx="1.5" fill="#b88a2a" />
        </g>
      </>
    )
  else if (el === 'verdict')
    // Execute: a broad executioner's axe, edge glowing orange, spinning in.
    art = (
      <>
        <Defs id={id} c="#8a2a0a" mid="#ff8a3d" />
        <defs><linearGradient id={`${id}1`} x1="0" y1="0" x2="1" y2="1">{stops([[0, '#f2eef8'], [0.5, '#a8a2b8'], [1, '#4a4458']])}</linearGradient></defs>
        <path d="M0 50 Q24 36 48 40 L48 60 Q24 64 0 50 Z" fill={trail} opacity="0.55" filter={warp} />
        <g className="spin" style={{ transformOrigin: '64px 50px' }}>
          <rect x="62" y="22" width="4" height="56" rx="1.5" fill="#6a4a2a" />
          <path d="M66 28 Q88 30 90 50 Q88 70 66 72 Q72 50 66 28 Z" fill={u(1)} filter={grain} />
          <path d="M66 28 Q88 30 90 50 Q88 70 66 72" fill="none" stroke="#ff8a3d" strokeWidth="3" opacity="0.7" filter={blur} />
          <path d="M66 28 Q88 30 90 50 Q88 70 66 72" fill="none" stroke="#ffd0a0" strokeWidth="0.8" />
        </g>
      </>
    )
  if (!art) return null
  return (
    <svg className="projectile" viewBox="0 0 100 100" aria-hidden="true">
      {art}
    </svg>
  )
}

/** Fangs for the bite's clamp: one row, pointing down (the lower row is the same flipped). */
const FANG_ROW = 'M0 0 H200 V8 L192 8 L184 40 L176 8 L150 8 L144 26 L138 8 L112 8 L106 22 L100 8 L94 22 L88 8 L62 8 L56 26 L50 8 L24 8 L16 40 L8 8 L0 8 Z'

/** What a familiar's attack or an Enchanter spell adds when it lands (on top of the shared hit flash and lines). */
// eslint-disable-next-line react-refresh/only-export-components
export function classImpact(b: Bolt, r: () => number, add: (cls: string, v: Vars) => void, parts: ReactElement[], d: (extra?: number) => string) {
  const el = b.el
  const n = b.tier === 'signature' ? 26 : b.tier === 'heavy' ? 14 : 8
  if (el === 'wolf') {
    // The jaws clamp shut on the target (upper row drops, lower row rises, they meet and snap), then puncture marks.
    parts.push(
      <div key={parts.length} className="bite" style={{ '--d': d() } as Vars}>
        <svg className="bite-up" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><path d={FANG_ROW} /></svg>
        <svg className="bite-dn" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><path d={FANG_ROW} /></svg>
      </div>,
    )
    for (let i = 0; i < 4; i++) add('p puncture', { '--x': `${(i < 2 ? -1 : 1) * (12 + (i % 2) * 22)}%`, '--y': i % 2 ? '-6%' : '6%', '--d': d(180), '--t': '700ms' })
  } else if (el === 'dragon') {
    add('fire-wash', { '--d': d(), '--t': b.tier === 'signature' ? '1100ms' : '500ms', '--from': b.from === 'player' ? '-100%' : '100%' })
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const dist = 60 + r() * (b.tier === 'signature' ? 360 : 140)
      add('p ember', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist * 0.7 - 60 - r() * 80}px`, '--s': `${5 + r() * 9}px`, '--d': d(r() * 80), '--t': `${600 + r() * 500}ms` })
    }
  } else if (el === 'golem') {
    for (let i = 0; i < n; i++)
      add('p rock', { '--x': `${(r() - 0.5) * 90}%`, '--s': `${8 + r() * 16}px`, '--rot': `${r() * 360}deg`, '--d': d(r() * 160), '--t': `${500 + r() * 400}ms` })
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.05 + r() * 0.9)
      add('p dust', { '--dx': `${Math.cos(a) * (90 + r() * 120)}px`, '--dy': `${Math.sin(a) * 40}px`, '--s': `${30 + r() * 30}px`, '--d': d(r() * 60), '--t': `${700 + r() * 300}ms` })
    }
  } else if (el === 'fairy') {
    for (let i = 0; i < 16; i++) add('p glitter', { '--x': `${(r() - 0.5) * 80}%`, '--s': `${4 + r() * 6}px`, '--rot': `${r() * 360}deg`, '--d': d(r() * 300), '--t': `${1000 + r() * 600}ms` })
  } else if (el === 'raven') {
    if (b.name === 'Swoop')
      // Talon rake: three slashes torn diagonally across the frame.
      for (let i = 0; i < 3; i++) add('rake', { '--i': i, '--d': d(i * 50), '--t': '520ms' })
    for (let i = 0; i < (b.name === 'Swoop' ? 7 : 4); i++)
      add('p feather', { '--x': `${(r() - 0.5) * 70}%`, '--s': `${10 + r() * 10}px`, '--rot': `${r() * 360}deg`, '--d': d(r() * 120), '--t': `${1100 + r() * 700}ms` })
  } else if (b.shape === 'bomb_pop') {
    add('bomb-blast', { '--d': d(), '--t': '700ms' })
    for (let i = 0; i < 18; i++) {
      const a = r() * Math.PI * 2
      const dist = 80 + r() * 300
      add('p ember', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${5 + r() * 10}px`, '--d': d(r() * 40), '--t': `${500 + r() * 400}ms` })
    }
  } else if (el === 'blight' && b.shape !== 'line') {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.1 + r() * 0.8)
      const dist = 60 + r() * 180
      add('p goo', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${6 + r() * 9}px`, '--d': d(r() * 60), '--t': `${600 + r() * 300}ms` })
    }
  } else if (el === 'ward' && b.shape !== 'line') {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const dist = 70 + r() * 180
      add('p shard', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--rot': `${(a * 180) / Math.PI}deg`, '--s': `${10 + r() * 14}px`, '--d': d(r() * 40), '--t': `${500 + r() * 300}ms` })
    }
  } else if (el === 'veil' && b.shape !== 'line') {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.1 + r() * 0.8)
      const dist = 60 + r() * 200
      add('p wisp', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${8 + r() * 12}px`, '--d': d(r() * 150), '--t': `${900 + r() * 500}ms` })
    }
  } else if (el === 'verdict' && b.shape !== 'line') {
    add('slash', { '--d': d(), '--t': '600ms' })
  } else if (el === 'time' && b.shape !== 'line') {
    for (let i = 0; i < 12; i++) add('p mote', { '--x': `${(r() - 0.5) * 70}%`, '--s': `${4 + r() * 6}px`, '--d': d(r() * 300), '--t': `${800 + r() * 400}ms` })
  }
}

/** The Summoner's and Enchanter's statuses, on the frame of the half (never a shape in the middle, so nothing
 *  covers the drawing): Blight drips from the top edge, Expose cracks the corners, Jinx chains the top and bottom,
 *  Doom's clock drains around the border, a Hex Bomb's fuse burns along the top toward the bomb, Blood Rage flares
 *  from the sides, Siphon pulls life in, fairy dust glitters on the edges, and Intercept walls the frame in stone. */
export function ClassStatusFx({ side, view }: { side: Fid; view: CombatView }) {
  const hx = view.hex?.[side]
  const doom = Math.max(hx?.doom ?? 0, view.doom[side] ?? 0)
  const dust = view.dust?.[side] ?? 0
  const bomb = hx?.bomb ?? 0
  return (
    <div className="status-fx class-fx">
      {(hx?.blight ?? 0) > 0 && (
        <div className="st-blight">
          <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0 H100 V4 Q96 4 95 9 Q94 13 92 9 Q90 4 84 5 Q80 6 79 14 Q78 18 76 13 Q75 6 66 5 Q60 4 58 8 Q57 11 55 8 Q52 4 44 5 Q38 6 37 12 Q36 16 34 12 Q32 5 24 5 Q18 5 17 9 Q16 12 14 9 Q12 4 6 5 Q2 5 0 4 Z" />
          </svg>
          <i style={{ '--x': '22%', '--d': '0s' } as Vars} /><i style={{ '--x': '55%', '--d': '0.9s' } as Vars} /><i style={{ '--x': '78%', '--d': '1.7s' } as Vars} />
        </div>
      )}
      {(view.exposed[side] ?? 0) > 0 && (
        <div className="st-expose">
          {['tl', 'tr', 'bl', 'br'].map((c) => (
            <svg key={c} className={c} viewBox="0 0 60 60" aria-hidden="true">
              <path d="M0 2 L18 10 L24 4 L34 16 M18 10 L14 24 L22 30 M14 24 L2 30 M34 16 L48 14 M24 4 L30 0" />
            </svg>
          ))}
        </div>
      )}
      {hx?.jinxed && <div className="st-jinx"><b /><b /></div>}
      {doom > 0 && <div className={`st-clock${doom < 1000 ? ' late' : ''}`} style={{ '--p': Math.min(1, doom / ENCH.DOOM_MS) } as Vars} />}
      {bomb > 0 && (
        <div className={`st-fuse${bomb < 1500 ? ' late' : ''}`} style={{ '--p': Math.min(1, bomb / ENCH.BOMB_MS), '--k': 1 + Math.min(0.25, (hx?.bombDmg ?? 0) / 200) } as Vars}>
          <span className="fuse" />
          <svg className="fuse-bomb" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="23" r="14" fill="#25212e" stroke="#ff5f6d" strokeWidth="1.5" />
            <rect x="16" y="6" width="8" height="5" rx="1" fill="#4a4456" />
            <path d="M20 16 L25 19 L25 26 L20 29 L15 26 L15 19 Z" fill="none" stroke="#ff8a94" strokeWidth="1.4" />
          </svg>
        </div>
      )}
      {(hx?.rage ?? 0) > 0 && <div className="st-rage" />}
      {(hx?.siphon ?? 0) > 0 && <div className="st-siphon" />}
      {(hx?.purge ?? 0) > 0 && <div className="st-purge" />}
      {dust > 0 && <div className={`st-dust n${Math.min(3, dust)}`} />}
      {(view.intercept?.[side] ?? 0) > 0 && <div className="st-wall" />}
    </div>
  )
}

/** A familiar's face for its power chip while it's out (big simple shapes, like the 3D models). */
export function FamiliarFace({ id }: { id: FamiliarId }) {
  switch (id) {
    case 'wolf':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M5 4 L12 11 L20 11 L27 4 L27 16 Q27 23 16 29 Q5 23 5 16 Z" fill="#b9c6de" />
          <path d="M8 8 L11 12 M24 8 L21 12" stroke="#6a7896" strokeWidth="1.4" />
          <path d="M11 22 Q16 30 21 22 Q16 25 11 22 Z" fill="#e9eef8" />
          <path d="M8 15 L13 17 L8 18 Z M24 15 L19 17 L24 18 Z" fill="#1c2236" />
          <path d="M14 22 L16 25 L18 22 Z" fill="#1c2236" />
        </svg>
      )
    case 'dragon':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M6 3 L11 12 M26 3 L21 12" stroke="#ffd0a0" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M7 12 Q16 6 25 12 L26 20 Q22 29 16 29 Q10 29 6 20 Z" fill="#ff5f57" />
          <path d="M9 16 L14 18 L10 19 Z M23 16 L18 18 L22 19 Z" fill="#ffe14d" />
          <circle cx="13.5" cy="25" r="1.1" fill="#5a0a08" /><circle cx="18.5" cy="25" r="1.1" fill="#5a0a08" />
        </svg>
      )
    case 'golem':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M6 6 L26 5 L28 25 L16 29 L4 25 Z" fill="#c49a5c" />
          <path d="M6 13 H26" stroke="#7a5a33" strokeWidth="2.6" />
          <rect x="9" y="15" width="5" height="3" fill="#ffb347" /><rect x="18" y="15" width="5" height="3" fill="#ffb347" />
          <path d="M11 23 H21" stroke="#5a4020" strokeWidth="1.6" />
          <path d="M18 6 L16 10 L19 12" fill="none" stroke="#7a5a33" strokeWidth="1" />
        </svg>
      )
    case 'fairy':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 15 Q5 2 2 9 Q3 17 16 17 Z M16 15 Q27 2 30 9 Q29 17 16 17 Z" fill="#ffe0f3" opacity="0.9" />
          <circle cx="16" cy="19" r="8" fill="#ff9ad5" />
          <circle cx="13" cy="18.5" r="1.4" fill="#3a1030" /><circle cx="19" cy="18.5" r="1.4" fill="#3a1030" />
          <path d="M13.5 22.5 Q16 24.5 18.5 22.5" fill="none" stroke="#3a1030" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M16 7 L16.8 9.6 L19 10 L16.8 10.6 L16 13 L15.2 10.6 L13 10 L15.2 9.6 Z" fill="#fff" />
        </svg>
      )
    case 'raven':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M4 18 Q4 6 15 5 Q24 5 25 13 L31 16 L25 18 Q22 27 13 27 Q4 26 4 18 Z" fill="#3a2e5e" />
          <path d="M25 13 L31 16 L25 18 Z" fill="#d6c27a" />
          <circle cx="18" cy="13" r="2.4" fill="#c8bcff" /><circle cx="18.4" cy="12.8" r="1" fill="#120c1c" />
          <path d="M6 12 Q10 7 15 7" fill="none" stroke="#9a86ff" strokeWidth="1" />
        </svg>
      )
  }
}
