// Dec 18: 2D art for the Summoner's familiars and the Enchanter's hexes, in the same hand-painted SVG style as the
// Elementalist art in effects2d.tsx (noise-warped glows, grainy solids, thin white highlights, a wispy trail).
// References: Pokémon's Bite/Crunch (two rows of fangs clamp shut on the target), Hearthstone (statuses live on the
// card's frame: frozen crust, poison drips), Slay the Spire intents (small animated icons say what's coming next).
import { memo, useState, type ReactElement } from 'react'
import type { Bolt, CombatView, Fid } from './combat'
import type { EnchanterId, FamiliarId } from './classes'
import { DUST_MAX, ENCH, ENCHANTER_CHARGES, ENCHANTER_SHAPE, SUMMON_CHARGES } from './classes'
import { DOOM_MS } from './combatTypes'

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
    // Bite: a ghost wolf's head in profile, ears back, jaws open (the silhouette says wolf before any detail does).
    art = (
      <>
        <Defs id={id} c="#5d6c8c" mid="#b9c6de" />
        <defs><linearGradient id={`${id}1`} x1="0.2" y1="0" x2="0.6" y2="1">{stops([[0, '#f2f6fd'], [0.45, '#a3b2d0'], [1, '#46536f']])}</linearGradient></defs>
        <path d="M0 48 Q16 30 36 34 L36 70 Q16 70 0 48 Z" fill={trail} opacity="0.6" filter={warp} />
        <path d="M58 50 L91 46 L87 67 L58 60 Z" fill="#2a0c18" />
        <path d={WOLF_HEAD} fill={u(1)} filter={grain} />
        <path d="M37 12 L48 29 L40 33 Z" fill="#39425c" opacity="0.75" />
        <path d="M51 27 Q62 27 68 33 L91 39" fill="none" stroke="#fff" strokeWidth="0.9" opacity="0.8" />
        <path d="M44 34 L34 46 L42 48 L32 60 L44 62" fill="none" stroke="#46536f" strokeWidth="1.2" opacity="0.6" strokeLinejoin="round" />
        <path d="M59 36 L69 40 L60 42 Z" fill="#ffe39a" /><path d="M88 38.5 L95 41 L92 45 Z" fill="#141a2a" />
        <g fill="#fbfdff">
          <path d="M82 47.6 L86 60 L89.5 47 Z M74 48.8 L76 55.5 L78.5 48 Z M67 50 L69 54.5 L71 49.2 Z" />
          <path d="M79 64 L82 53 L85 65.6 Z M71 61.6 L73.4 56 L75.6 63 Z" />
        </g>
      </>
    )
  else if (el === 'dragon' && b.tier === 'signature')
    // Dragon blast: a dragon's head in profile, horns swept back, fire boiling out of its open jaws.
    art = (
      <>
        <Defs id={id} c="#a01e06" mid="#ff6a1f" />
        <defs>
          <linearGradient id={`${id}1`} x1="0.2" y1="0" x2="0.5" y2="1">{stops([[0, '#ff9a52'], [0.4, '#d8361c'], [1, '#5a0a08']])}</linearGradient>
          <radialGradient id={`${id}2`} cx="0.6" cy="0.5" r="0.55">{stops([[0, '#fff4c8'], [0.3, '#ffd06a'], [0.65, '#ff6a1f', 0.9], [1, '#a01e06', 0]])}</radialGradient>
        </defs>
        <path d="M0 52 Q16 20 52 26 L52 78 Q16 84 0 52 Z" fill={trail} opacity="0.8" filter={warp} />
        {wisps(['#ffb347', '#ff6a1f', '#ffd06a'])}
        <path d="M40 37 Q26 28 24 10 Q36 20 52 30 Z M52 31 Q42 20 44 5 Q54 14 62 30 Z" fill="#f0cf9a" stroke="#6a2410" strokeWidth="0.8" />
        <path d="M18 58 Q26 40 40 35 Q56 26 72 34 L90 36 Q98 39 95 46 L90 49 L66 52 L60 57 L66 61 L86 66 Q90 70 83 74 L62 75 Q44 78 34 70 L30 78 L27 66 Z" fill={u(1)} filter={grain} />
        <path d="M56 57 Q66 46 90 47 Q104 56 88 67 Q68 66 56 57 Z" fill={u(2)} filter={warp} />
        <path d="M64 38 L76 41 L65 43.5 Z" fill="#ffe98a" /><path d="M60 35 L78 39" stroke="#5a0a08" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="90" cy="40.5" r="1.1" fill="#3a0604" />
        <path d="M44 42 L52 50 M36 48 L46 57 M32 58 L44 64" stroke="#ffb36a" strokeWidth="1" opacity="0.55" strokeLinecap="round" />
        <path d="M80 48.6 L82.5 55 L85 48.2 Z M72 49.8 L74 54.6 L76 49.2 Z M78 64.4 L80.6 58 L83 65.6 Z" fill="#fff3dc" />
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
    // Two moves, two silhouettes. Peck is small and horizontal: one long beak, dragging stolen sparks of power.
    // Swoop is tall and wide: the whole bird, wings open, gold talons first. Never mistake one for the other.
    const claws = 'M66 41 Q80 26 97 35 Q84 35 75 45 Z M66 43 Q82 39 97 47 Q83 46 74 48.5 Z'
    const wing = 'M54 46 Q46 26 60 3 L51 14 L48 2 L43 15 L36 5 L35 19 L26 11 L28 25 L18 21 L25 34 L14 36 Q30 44 40 50 Z'
    const flip = 'matrix(1 0 0 -1 0 100)'
    art =
      b.name === 'Swoop' ? (
        <>
          <Defs id={id} c="#3a2a6a" mid="#9a86ff" />
          <defs><linearGradient id={`${id}1`} x1="0" y1="0" x2="0.8" y2="1">{stops([[0, '#6f5cc0'], [0.5, '#3a2e66'], [1, '#17112a']])}</linearGradient></defs>
          {[undefined, flip].map((t, k) => (
            <g key={k} transform={t}>
              <path d={wing} fill="#9a86ff" opacity="0.5" filter={blur} />
              <path d={wing} fill={u(1)} />
              <path d="M54 46 Q46 26 60 3 M43 15 L46 34 M35 19 L40 38 M28 25 L35 42" fill="none" stroke="#d6ccff" strokeWidth="0.9" opacity="0.75" strokeLinecap="round" />
              <path d={claws} fill="#f0cf6a" stroke="#5a4416" strokeWidth="0.7" strokeLinejoin="round" />
            </g>
          ))}
          <path d="M8 43 L34 48 L34 52 L8 57 L14 50 Z" fill="#2a2148" />
          <path d="M30 50 Q44 39 62 43 L72 50 L62 57 Q44 61 30 50 Z" fill="#2a2148" stroke="#9a86ff" strokeWidth="0.7" />
        </>
      ) : (
        <>
          <Defs id={id} c="#3a2a6a" mid="#9a86ff" />
          <defs><linearGradient id={`${id}1`} x1="0.3" y1="0" x2="0.6" y2="1">{stops([[0, '#5a4c96'], [0.4, '#2c2350'], [1, '#120d22']])}</linearGradient></defs>
          <g fill="#d6ccff">
            {[[10, 44, 2.4], [20, 58, 1.8], [4, 55, 1.4]].map(([x, y, r], k) => <path key={k} d={`M${x} ${y - r * 2} L${x + r} ${y} L${x} ${y + r * 2} L${x - r} ${y} Z`} />)}
          </g>
          <path d="M22 62 L15 54 L25 52 L18 43 L31 42 Q38 31 51 32 Q62 34 65 44 L64 53 Q58 61 50 62 L50 70 L43 65 L38 73 L35 66 L26 70 Z" fill={u(1)} filter={grain} />
          <path d="M62 38 Q80 41 97 51 L80 54 Q70 57 60 56 Q66 47 62 38 Z" fill="#5b6072" stroke="#0e0a1a" strokeWidth="0.8" />
          <path d="M63 39 Q80 42 97 51" fill="none" stroke="#c9d0e4" strokeWidth="1" opacity="0.9" /><path d="M64 49 L97 51" stroke="#0e0a1a" strokeWidth="0.9" />
          <path d="M30 43 Q40 33 54 34" fill="none" stroke="#b3a4ff" strokeWidth="1.4" opacity="0.9" strokeLinecap="round" />
          <path d="M34 50 L42 53 L37 58 M44 54 L50 58 L46 63" fill="none" stroke="#7d6bd0" strokeWidth="1" opacity="0.7" />
          <circle cx="56" cy="43" r="2.6" fill="#c8bcff" filter={blur} /><circle cx="56" cy="43" r="1.9" fill="#f2eeff" />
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
    // Expose: a scope's sight picture. (Only flies at teammates in team fights; on you or a lone foe it settles in place.)
    art = (
      <g className="upright">
        <circle cx="50" cy="50" r="34" fill="#0b0f16" opacity="0.35" />
        <path d={SCOPE} fill="none" stroke="#0b0f16" strokeWidth="5" strokeLinecap="round" />
        <path d={SCOPE} fill="none" stroke="#f2f5fb" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="50" cy="50" r="3" fill="#ff4a3d" stroke="#0b0f16" strokeWidth="0.8" />
      </g>
    )
  else if (el === 'veil')
    // Jinx: a shackle of moonlight, open and about to snap shut, its chain dragging behind.
    art = (
      <>
        <Defs id={id} c="#4a2a8a" mid="#b58cff" />
        <defs><linearGradient id={`${id}1`} x1="0" y1="0" x2="0.3" y2="1">{stops([[0, '#f0e6ff'], [0.4, '#b58cff'], [1, '#4a2a8a']])}</linearGradient></defs>
        <path d="M0 50 Q20 42 38 45 L38 55 Q20 58 0 50 Z" fill={trail} opacity="0.5" filter={warp} />
        <g fill="none" stroke="#2c1a50" strokeWidth="4.4"><ellipse cx="11" cy="53" rx="7" ry="4" /><ellipse cx="33" cy="51" rx="7" ry="4" /><path d="M16 52.6 H28" strokeLinecap="round" /></g>
        <g fill="none" stroke="#c8a8ff" strokeWidth="2.4"><ellipse cx="11" cy="53" rx="7" ry="4" /><ellipse cx="33" cy="51" rx="7" ry="4" /><path d="M16 52.6 H28" strokeLinecap="round" /></g>
        <path d="M88 30 A27 27 0 1 0 88 70 L80 63 A17 17 0 1 1 80 37 Z" fill="#b58cff" opacity="0.5" filter={blur} />
        <path d="M88 30 A27 27 0 1 0 88 70 L80 63 A17 17 0 1 1 80 37 Z" fill={u(1)} filter={grain} stroke="#2c1a50" strokeWidth="0.9" strokeLinejoin="round" />
        <path d="M84 31 A23 23 0 0 0 48 41" fill="none" stroke="#fff" strokeWidth="1" opacity="0.75" strokeLinecap="round" />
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
          <path d="M50 8 H56 V94 H50 Z" fill="#6a4426" stroke="#2a180a" strokeWidth="0.8" /><path d="M50 74 H56 M50 79 H56 M50 84 H56" stroke="#d6b07a" strokeWidth="1.4" />
          <path d="M56 18 L68 21 Q82 18 91 8 Q103 38 89 70 Q82 54 68 47 L56 46 Z" fill={u(1)} filter={grain} stroke="#2c2836" strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M91 8 Q103 38 89 70" fill="none" stroke="#ff8a3d" strokeWidth="4" opacity="0.8" filter={blur} /><path d="M91 8 Q103 38 89 70" fill="none" stroke="#ffe0bd" strokeWidth="1.4" />
          <path d="M44 24 L50 27 V39 L44 42 Z" fill="#5a5468" />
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

const WOLF_HEAD = 'M22 62 L13 55 L22 50 L11 42 L24 40 L19 27 L34 32 L37 9 L51 27 Q62 27 68 33 L91 39 Q97 41 94 46 L90 48 L62 51 L58 55 L64 59 L86 65 Q90 68 85 72 L66 74 Q52 76 44 70 L36 79 L34 68 L24 73 Z'

/** Expose's scope: the ring, four hairs that stop short of the middle, and range ticks on the lower one. */
const SCOPE = 'M84 50 A34 34 0 1 1 16 50 A34 34 0 1 1 84 50 M50 8 V41 M50 59 V92 M8 50 H41 M59 50 H92 M46 66 H54 M47 73 H53 M46 80 H54'

/** Fangs for the bite's clamp: one row, pointing down (the lower row is the same flipped). */
const FANG_ROW = 'M12 4 L27 40 L36 2 Z M44 1 L54 22 L62 0 Z M68 0 L76 16 L84 0 Z M90 0 L100 14 L110 0 Z M116 0 L124 16 L132 0 Z M138 0 L146 22 L156 1 Z M164 2 L173 40 L188 4 Z'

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
  } else if (el === 'raven' && b.name === 'Swoop') {
    // Swoop: the wings' shadow drops over the frame and the talons tear three gashes through it.
    add('wing-shade', { '--d': d(), '--t': '520ms' })
    parts.push(
      <svg key={parts.length} className="gash" viewBox="0 0 100 100" style={{ '--d': d(), '--t': '560ms' } as Vars} aria-hidden="true">
        <path d="M30 2 Q34 46 10 96 Q24 48 24 4 Z M56 0 Q60 48 34 100 Q50 50 49 1 Z M82 4 Q84 50 60 96 Q75 50 75 5 Z" />
      </svg>,
    )
    for (let i = 0; i < 6; i++)
      add('p feather', { '--x': `${(r() - 0.5) * 70}%`, '--s': `${12 + r() * 10}px`, '--rot': `${r() * 360}deg`, '--d': d(r() * 120), '--t': `${900 + r() * 500}ms` })
  } else if (el === 'raven') {
    // Peck: three quick jabs, and sparks of power pulled out toward the raven.
    for (let i = 0; i < 3; i++) add('p jab', { '--x': `${(i - 1) * 34}px`, '--y': `${i % 2 ? -22 : 14}px`, '--d': d(i * 70), '--t': '300ms' })
    for (let i = 0; i < 6; i++)
      add('p stolen', { '--x': `${(r() - 0.5) * 80}px`, '--y': `${(r() - 0.5) * 70}px`, '--s': `${8 + r() * 6}px`, '--d': d(90 + r() * 200), '--t': `${500 + r() * 200}ms`, '--go': b.from === 'player' ? '-45cqw' : '45cqw' })
  } else if (b.shape === 'bomb_pop') {
    // Hex Bomb going off: no bomb flies. The red rim surges inward for exactly the parry time, then it blows.
    add('bomb-rush', { '--d': '0ms', '--t': d() })
    add('bomb-blast', { '--d': d(), '--t': '460ms' })
    add('bomb-blast core', { '--d': d(30), '--t': '380ms' })
    for (let i = 0; i < 12; i++) {
      const a = r() * Math.PI * 2
      const dist = 80 + r() * 260
      add('p ember', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${8 + r() * 12}px`, '--d': d(r() * 40), '--t': `${500 + r() * 400}ms` })
    }
  } else if (el === 'blight' && b.shape !== 'line') {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.1 + r() * 0.8)
      const dist = 60 + r() * 180
      add('p goo', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${6 + r() * 9}px`, '--d': d(r() * 60), '--t': `${600 + r() * 300}ms` })
    }
  } else if (el === 'ward' && b.shape !== 'line') {
    // Expose: a scope drifts over them and steadies for exactly the flight time, then locks: the ring clamps in and the
    // dot goes hot on the weak spot. Thin lines only, so a drawing under it still shows.
    parts.push(
      <svg key={parts.length} className="scope" viewBox="0 0 100 100" style={{ '--d': '0ms', '--t': d() } as Vars} aria-hidden="true">
        <path className="edge" d={SCOPE} />
        <path className="line" d={SCOPE} />
        <circle cx="50" cy="50" r="1.8" />
      </svg>,
      <svg key={parts.length + 1} className="scope-lock" viewBox="0 0 100 100" style={{ '--d': d(), '--t': '620ms' } as Vars} aria-hidden="true">
        <path d="M30 40 V30 H40 M60 30 H70 V40 M70 60 V70 H60 M40 70 H30 V60" />
        <circle cx="50" cy="50" r="3.4" />
      </svg>,
    )
  } else if (el === 'veil' || el === 'time') {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.1 + r() * 0.8)
      const dist = 60 + r() * 200
      add(el === 'time' ? 'p wisp gold' : 'p wisp', { '--dx': `${Math.cos(a) * dist}px`, '--dy': `${Math.sin(a) * dist}px`, '--s': `${8 + r() * 12}px`, '--d': d(r() * 150), '--t': `${900 + r() * 500}ms` })
    }
  } else if (el === 'verdict' && b.shape !== 'line') {
    add('slash', { '--d': d(), '--t': '600ms' })
  }
}

/** Every look above, so PreBake can draw them before the fight needs them. */
// eslint-disable-next-line react-refresh/only-export-components
export const CLASS_LOOKS: Pick<Bolt, 'el' | 'shape' | 'tier' | 'name' | 'color'>[] = [
  ...(
    [['wolf', 'light', 'Bite'], ['dragon', 'signature', 'Dragon blast'], ['dragon', 'light', 'Spray'], ['golem', 'heavy', 'Stone'], ['fairy', 'light', 'Fairy dust'], ['raven', 'light', 'Peck'], ['raven', 'light', 'Swoop']] as const
  ).map(([el, tier, name]) => ({ el, tier, name, shape: '', color: SUMMON_CHARGES[el].color })),
  ...Object.entries(ENCHANTER_CHARGES).flatMap(([el, c]) => [
    { el, tier: 'signature' as const, name: '', shape: ENCHANTER_SHAPE[el as EnchanterId] as string, color: c.color },
  ]),
]

/** A spell's glow. Expose is a pale scope (Ward's cyan read as ice). */
// eslint-disable-next-line react-refresh/only-export-components
export const fxColor = (b: Pick<Bolt, 'el' | 'shape' | 'color'>) => (b.el === 'ward' ? '#cfd6e4' : b.color)

const CORNERS = ['tl', 'tr', 'bl', 'br']
/** One corner of Aegis's armour on the frame. */
const PLATE = 'M0 0 H58 L49 11 H19 Q11 11 11 19 V49 L0 58 Z'

/** A warning that builds (Doom, Hex Bomb): no bar, no number. The rim's glow deepens and grows inward as `p` goes 0 to 1.
 *  Painted once; only its opacity and scale change. */
const Dread = ({ kind, p, late }: { kind: 'doom' | 'bomb'; p: number; late: boolean }) => (
  <div className={`st-dread ${kind}${late ? ' late' : ''}`} style={{ '--p': Math.max(0, Math.min(1, p)).toFixed(3) } as Vars}>
    <b />
    <i />
  </div>
)

/** Fixed spots for fairy dust around the edges (x%, y%, size), so it looks scattered, not tiled. */
const DUST_SPOTS = [[3, 12, 13], [84, 5, 12], [39, 97, 9], [97, 58, 13], [22, 3, 11], [3, 70, 9], [72, 96, 12], [96, 22, 9], [8, 4, 8], [14, 95, 12], [61, 4, 9], [93, 88, 9], [4, 40, 10], [47, 3, 7], [96, 40, 7]]

/** The Summoner's and Enchanter's statuses, on the frame of the half (never a shape in the middle, so nothing
 *  covers the drawing). Each has its own place and shape, so colour is never the only difference:
 *  Blight drips from the top, Jinx chains the top and bottom, Siphon roots the bottom corners, Blood Rage flames up
 *  the sides, Aegis plates the corners, Expose sights in from the middle of each edge, dust sparkles around the edge, Intercept bricks it
 *  in. Doom (smoke) and Hex Bomb (hot corners) close in from the rim as their time runs out. */
export function ClassStatusFx({ side, view }: { side: Fid; view: CombatView }) {
  const hx = view.hex?.[side]
  const hexDoom = hx?.doom ?? 0
  const doom = Math.max(hexDoom, view.doom[side] ?? 0)
  const dust = view.dust?.[side] ?? 0
  const bomb = hx?.bomb ?? 0
  const aegis = view.aegisMs?.[side] ?? 0
  const stored = view.aegisStored?.[side] ?? 0
  return (
    <div className="status-fx class-fx">
      {doom > 0 && <Dread kind="doom" p={1 - doom / (hexDoom ? ENCH.DOOM_MS : DOOM_MS)} late={doom < 900} />}
      {bomb > 0 && <Dread kind="bomb" p={1 - bomb / ENCH.BOMB_MS} late={bomb < 900} />}
      {(hx?.blight ?? 0) > 0 && (
        <div className="st-blight">
          <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0 H100 V4 Q96 4 95 9 Q94 13 92 9 Q90 4 84 5 Q80 6 79 14 Q78 18 76 13 Q75 6 66 5 Q60 4 58 8 Q57 11 55 8 Q52 4 44 5 Q38 6 37 12 Q36 16 34 12 Q32 5 24 5 Q18 5 17 9 Q16 12 14 9 Q12 4 6 5 Q2 5 0 4 Z" />
          </svg>
          <i style={{ '--x': '22%', '--d': '0s' } as Vars} /><i style={{ '--x': '55%', '--d': '0.9s' } as Vars} /><i style={{ '--x': '78%', '--d': '1.7s' } as Vars} />
        </div>
      )}
      {(view.exposed[side] ?? 0) > 0 && (
        // Under the scope: its hairs reach in from the middle of each edge and its ring cuts the corners, so the whole
        // half reads as the sight picture while the middle stays clear.
        <div className="st-scope">
          {CORNERS.map((c) => (
            <svg key={c} className={c} viewBox="0 0 60 60" aria-hidden="true">
              <path className="dark" d="M0 0 H60 Q8 8 0 60 Z" />
              <path className="rim" d="M60 1 Q9 9 1 60" />
            </svg>
          ))}
          {['t', 'r', 'b', 'l'].map((c) => <b key={c} className={c}><i /><i /></b>)}
        </div>
      )}
      {aegis > 0 && (
        // What it has stored shows as light in the metal, and it burns brightest just before it fires back by itself.
        <div className="st-plates whole" style={{ '--p': Math.max(1 - Math.exp(-stored / 6), stored ? 1 - aegis / 1200 : 0).toFixed(2) } as Vars}>
          <u />
          {stored > 0 && <em key={stored} />}
          {CORNERS.map((c) => (
            <svg key={c} className={c} viewBox="0 0 60 60" aria-hidden="true">
              <path className="metal" d={PLATE} />
              <path className="trim" d="M4 49 V14 Q4 4 14 4 H49" />
              <circle cx="17" cy="17" r="2.6" />
            </svg>
          ))}
        </div>
      )}
      {hx?.jinxed && <div className="st-jinx"><b /><b /></div>}
      {(hx?.rage ?? 0) > 0 && (
        <div className="st-rage">
          {['l', 'r'].map((c) => (
            <svg key={c} className={c} viewBox="0 0 20 100" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 100 V2 Q5 10 4 18 Q10 12 9 4 Q15 18 9 30 Q8 34 11 34 Q15 32 15 26 Q20 42 12 54 Q10 58 13 58 Q17 57 18 51 Q21 72 11 84 Q8 92 9 100 Z" />
              <path className="hot" d="M0 100 V24 Q5 32 4 42 Q9 46 5 58 Q10 66 6 78 Q4 90 5 100 Z" />
            </svg>
          ))}
        </div>
      )}
      {(hx?.siphon ?? 0) > 0 && (
        <div className="st-siphon">
          {['bl', 'br'].map((c) => (
            <svg key={c} className={c} viewBox="0 0 100 100" aria-hidden="true">
              <path d="M0 100 Q18 92 22 74 Q25 56 14 40 M22 74 Q34 66 36 52 M0 92 Q10 78 8 60 Q7 44 2 34 M0 100 Q26 98 44 88 Q60 80 78 88 M44 88 Q50 76 62 72 M20 97 Q50 99 92 97" />
            </svg>
          ))}
        </div>
      )}
      {(hx?.purge ?? 0) > 0 && <div className="st-purge" />}
      {dust > 0 && (
        <div className="st-dust">
          {DUST_SPOTS.slice(0, Math.round((DUST_SPOTS.length * Math.min(dust, DUST_MAX)) / DUST_MAX)).map(([x, y, s], k) => (
            <i key={k} style={{ left: `${x}%`, top: `${y}%`, '--s': `${s}px`, '--d': `${-(k % 5) * 0.35}s` } as Vars} />
          ))}
        </div>
      )}
      {(view.intercept?.[side] ?? 0) > 0 && <div className="st-wall" />}
    </div>
  )
}

/** The words the fight floats over you when you cast something on yourself. */
const SELF_CAST = /^(Siphon!|Aegis!|Blood Rage!|Hasten!|Shroud!|Purge)/

/** What you do to yourself, shown the moment it happens (read off the fight's own "+12" and "Aegis!" floats, so it can
 *  only show when it really applied). A self-cast closes a ring of its colour on the frame; a heal lifts green sparks up
 *  the sides, more for more HP; lifesteal first drags red drops across from their side, then the green comes up. */
export function SelfFx({ side, view }: { side: Fid; view: CombatView }) {
  const leeching = (view.hex?.[side]?.siphon ?? 0) > 0
  return (
    <div className="self-fx">
      {view.floats.map((f) => {
        if (f.side !== side) return null
        const hp = /^\+(\d+)/.exec(f.text)
        if (hp) return <Heal key={f.id} id={f.id} amount={+hp[1]} leech={leeching && f.color === ENCHANTER_CHARGES.blight.color} mine={side === 'player'} />
        if (SELF_CAST.test(f.text)) return <i key={f.id} className="self-ring" style={{ color: f.text === 'Aegis!' ? '#ffd98a' : f.color }} />
        if (f.text === 'Doom popped!') return <i key={f.id} className="doom-snap" />
        return null
      })}
      {view.notes.map((n) => (n.side === side && n.name === 'Doom!' ? <i key={n.id} className="doom-snap" /> : null))}
    </div>
  )
}

/** Memoized: the fight redraws 40 times a second, a heal's sparks only need laying out once. `leech` is fixed when it
 *  starts, so a Siphon running out mid-effect doesn't change it. */
const Heal = memo(function Heal({ id, amount, leech, mine }: { id: number; amount: number; leech: boolean; mine: boolean }) {
  const [steal] = useState(leech)
  const n = Math.max(2, Math.min(10, Math.round(amount / 2.5)))
  const at = (k: number, m: number) => (((id * 37 + k * 61) % 97) / 97) * m
  return (
    <div className={`heal-fx${steal ? ' steal' : ''}`} style={{ '--big': Math.min(1, 0.45 + amount / 40) } as Vars}>
      <b />
      {steal && Array.from({ length: Math.min(6, n) }, (_, k) => <i key={`d${k}`} className="drop" style={{ '--y': `${18 + at(k, 46)}%`, '--from': mine ? '100cqw' : '-18px', '--go': `${(mine ? -1 : 1) * (52 + at(k + 3, 30))}cqw`, '--d': `${k * 45}ms` } as Vars} />)}
      {Array.from({ length: n }, (_, k) => <i key={k} className="spark" style={{ [k % 2 ? 'right' : 'left']: `${1 + at(k, 9)}%`, '--s': `${9 + at(k + 5, 9)}px`, '--d': `${(steal ? 300 : 0) + at(k + 9, 260)}ms` } as Vars} />)}
    </div>
  )
})

/** A familiar's emblem for its power chip. Five different outlines that still read at 34px: a wolf mask head-on, a horned
 *  dragon in profile, a golem's shoulders, a winged fairy, a raven's beak. Flat facets in a few tones, like the models. */
export function FamiliarFace({ id }: { id: FamiliarId }) {
  return <svg viewBox="0 0 32 32" aria-hidden="true">{FACES[id]}</svg>
}
const FACES: Record<FamiliarId, ReactElement> = {
  wolf: (
    <>
      <path d="M4 2 L12 8.5 H20 L28 2 L28.5 14 L31.5 20 L25 23 L16 31 L7 23 L0.5 20 L3.5 14 Z" fill="#7585a8" />
      <path d="M12 8.5 H20 L22 15 L16 19 L10 15 Z" fill="#a9b8d6" />
      <path d="M6 6.5 L10.6 10.3 L6.4 13 Z M26 6.5 L21.4 10.3 L25.6 13 Z" fill="#2c3550" />
      <path d="M16 15 L20.5 21 L16 30 L11.5 21 Z" fill="#eef3fc" />
      <path d="M5.8 14.6 L13 18 L8.6 19.4 Z M26.2 14.6 L19 18 L23.4 19.4 Z" fill="#ffd45e" />
      <path d="M13 21 H19 L16 24.6 Z" fill="#141a2a" />
    </>
  ),
  dragon: (
    <>
      <path d="M19 9.5 L11 6.5 L1 7.5 L9.5 10.5 L14 13.5 Z M23 9.5 L18 3.5 L9 1 L14.5 6 L18 10.5 Z" fill="#ffdba8" />
      <path d="M14 13.5 L9.5 10.5 L1 7.5 L10 8.6 L18 10.5 Z M18 10.5 L14.5 6 L9 1 L16 5.2 L21 9.8 Z" fill="#d99a5c" />
      <path d="M1 30 Q2 14 12 10 Q20 7 25 11 L31 15 Q32 19 28 20 L20 20.5 L18 23 L27 25 Q26 29 20 29 L12 27 L11 31 Z" fill="#c9302c" />
      <path d="M12 10 Q20 7 25 11 L31 15 L17 14.5 L8 20 Q8 13 12 10 Z" fill="#ff6f5c" />
      <path d="M17.5 13 L24 15.2 L18.5 17.4 Z" fill="#ffe96b" />
      <path d="M21 20.4 L22.6 23.4 L24.2 20.2 Z M26 20.2 L27 22.6 L28.4 19.9 Z" fill="#fff" />
    </>
  ),
  golem: (
    <>
      <path d="M0.5 31 L1.5 19 L8 14 H24 L30.5 19 L31.5 31 Z" fill="#86653c" />
      <path d="M1.5 19 L8 14 L11 20 L6 25 Z M30.5 19 L24 14 L21 20 L26 25 Z" fill="#c79e62" />
      <path d="M9 4 L14 1.5 L21 2 L25 7.5 L24 15 L19.5 18.5 L11.5 18 L7.5 13 Z" fill="#dcb67c" />
      <path d="M7.5 13 L8.2 8.4 L14.5 9.8 L16 7.6 L17.8 9.6 L24.8 7.6 L24 15 L19.5 18.5 L11.5 18 Z" fill="#b48a50" />
      <path d="M9.4 9.4 L14.8 10.8 L14 13.6 L10 13 Z M23.4 9 L17.8 10.6 L18.4 13.4 L22.8 12.6 Z" fill="#2a1c0c" />
      <path d="M10.8 10.8 L13.6 11.4 L13.1 12.7 L11 12.4 Z M22 10.4 L19 11.2 L19.3 12.6 L21.6 12.2 Z" fill="#ffc24d" />
      <path d="M12 15.6 H20.4 L19 16.9 H13.2 Z" fill="#5a4022" />
      <path d="M9 4 L14 1.5 L17 1.7 L13.6 4.6 L10.4 6.4 Z" fill="#7fa650" />
      <path d="M16 20 L20 24.5 L16 29 L12 24.5 Z" fill="#ffb63d" />
    </>
  ),
  fairy: (
    <>
      <path d="M15 16 Q8 0 1 4 Q-1 14 14 19 Z M17 16 Q24 0 31 4 Q33 14 18 19 Z" fill="#ffe1f2" />
      <path d="M14 18 Q4 17 4 25 Q8 30 15 21 Z M18 18 Q28 17 28 25 Q24 30 17 21 Z" fill="#ff9ad5" />
      <path d="M16 13 L20.5 25 L16 31 L11.5 25 Z" fill="#c23c86" />
      <circle cx="16" cy="10" r="4.2" fill="#ffe9d2" />
      <path d="M14 9.6 H15 V11.6 H14 Z M17 9.6 H18 V11.6 H17 Z" fill="#5c1240" />
      <path d="M11.6 10.5 Q11 4.6 16 3 Q21 4.6 20.4 10.5 Q18.6 7.6 16 7.6 Q13.4 7.6 11.6 10.5 Z" fill="#c23c86" />
    </>
  ),
  raven: (
    <>
      <path d="M1 31 L2 18 Q3 4 14 3 Q22 3 24 10 L22.5 17 L18 19.5 L20 24 L15.5 23 L16 28 L12 26 L11 31 Z" fill="#463a82" />
      <path d="M2 18 Q3 4 14 3 Q19 3 21.5 5.5 Q10 6 7 18 L3.6 23 Z" fill="#8371e0" />
      <path d="M13 3.2 L5 0.6 L7.6 4.4 L1.4 4.8 L5.4 7.8 L0.4 11 L4 12 Q6 5.4 13 3.2 Z" fill="#5d4fb0" />
      <path d="M22 6.5 L31.8 14.6 L25 17 L20.5 17.4 Q24 12 22 6.5 Z" fill="#aab2c8" />
      <path d="M23 13 L31.8 14.6 L25 17 L20.5 17.4 Q22.4 15.4 23 13 Z" fill="#6c748c" />
      <path d="M14.5 9.6 L20 10.2 L17 12.8 Z" fill="#fff" />
      <path d="M8 18 L12 20 L9.5 23.5 M13 17.5 L15.5 19" fill="none" stroke="#8371e0" strokeWidth="1.2" />
    </>
  ),
}
