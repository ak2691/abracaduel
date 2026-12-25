// One eye on a window's top corner. Drawn as the left one; the right is mirrored. They're meant to be cute and a bit silly:
// big shiny pupils, lashes that act along, and a face per class (Elementalist wide-eyed, Summoner a sleepy diva,
// Runesmith a grump with one brow up).
import { memo, useId, type ReactNode } from 'react'
import type { ClassId } from '../classes'
import { ELEMENT_LOOK, FACE, type Look, type Mood } from './faces'

const SHAPE: Record<ClassId, string> = {
  elementalist: 'M50 8C76 8 90 28 90 52S74 92 50 92 10 76 10 52 24 8 50 8Z',
  summoner: 'M4 56C16 28 34 18 52 18S86 30 96 56C84 82 68 90 50 90S16 80 4 56Z',
  enchanter: 'M14 24L30 12H72L88 26V78L74 92H28L12 78Z',
}
/** How much of the drawing's box is used: what has a lot around the eye is drawn smaller, clear of the name. */
const SIZE: Record<ClassId, number> = { elementalist: 1, summoner: 0.88, enchanter: 0.88 }
/** Lashes: where on the eye's rim (degrees, 180 = outer side, 270 = top), length, thickness. */
const LASHES: Record<ClassId, [at: number, long: number, thick: number][]> = {
  elementalist: [[178, 22, 12], [201, 29, 13], [224, 27, 13]],
  summoner: [[186, 30, 12], [206, 40, 13], [226, 40, 13], [246, 32, 12]],
  enchanter: [[180, 26, 17], [200, 31, 18], [220, 30, 17]],
}
const RIM: Record<ClassId, number> = { elementalist: 41, summoner: 41, enchanter: 43 }

/** A tapered lash that curls up. */
function lash(cls: ClassId, [at, long, thick]: [number, number, number]) {
  const a = (at * Math.PI) / 180
  const [dx, dy] = [Math.cos(a), Math.sin(a)]
  const [x, y] = [50 + dx * RIM[cls], 52 + dy * RIM[cls] * (cls === 'summoner' ? 0.82 : 1)]
  const [nx, ny] = [(-dy * thick) / 2, (dx * thick) / 2]
  const [tx, ty] = [x + dx * long, y + dy * long - long * 0.5]
  const bend = long * 0.62
  const p = (...n: number[]) => n.map((v) => v.toFixed(1)).join(' ')
  return `M${p(x + nx, y + ny)}Q${p(x + dx * bend + nx, y + dy * bend + ny)} ${p(tx, ty)}Q${p(x + dx * bend - nx, y + dy * bend - ny + 4)} ${p(x - nx, y - ny)}Z`
}

/** What stands on an Elementalist's eye while they cast that element. */
const CREST: Record<string, (c: { main: string; light: string; dark: string }) => ReactNode> = {
  F: (c) => (
    <>
      <path d="M50 12C22 4 26-22 42-46 45-30 56-32 56-58 82-32 86-6 50 12Z" fill={c.main} stroke={c.dark} />
      <path d="M51 8C38 2 40-12 48-24 52-14 58-16 60-28 70-10 66 4 51 8Z" fill={c.light} />
    </>
  ),
  I: (c) => (
    <>
      <path d="M22 14L8-22 34 6ZM78 14L92-22 66 6ZM34 12L36-34 50-58 64-34 66 12Z" fill={c.main} stroke={c.dark} />
      <path d="M42 6L43-32 50-46V6Z" fill={c.light} />
    </>
  ),
  L: (c) => (
    <>
      <path d="M52-60L22-14H44L30 16 80-24H56L74-60Z" fill={c.main} stroke={c.dark} />
      <path d="M56-52L36-20H52L46-4 66-20H50L64-52Z" fill={c.light} />
    </>
  ),
  E: (c) => (
    <>
      <path d="M10 16L14-10 36-18 46 12ZM90 16L88-14 66-20 54 12Z" fill={c.main} stroke={c.dark} />
      <path d="M28 12L30-30 50-46 74-30V12Z" fill={c.main} stroke={c.dark} />
      <path d="M35-26L50-39 68-28 52-20Z" fill={c.light} />
    </>
  ),
  W: (c) => (
    <>
      <path d="M16 16C2-14 22-52 62-52 84-52 92-30 78-22 74-36 54-34 54-18 54-4 70 0 84 14Z" fill={c.main} stroke={c.dark} />
      <path d="M26 6C20-14 34-40 58-43 44-34 38-18 46 2Z" fill={c.light} />
    </>
  ),
}

/** Behind the eye: a crystal of every element, a hood, a carved stone. */
const BACK: Record<ClassId, ReactNode> = {
  elementalist: (
    <>
      <path d="M50 10L28-14 50-52 72-14Z" fill="#fff6dc" stroke="#4a3418" />
      <path d="M50 6L33-14 50-20Z" fill="#8fe0ff" />
      <path d="M50 6L67-14 50-20Z" fill="#ff8a5a" />
      <path d="M50-46L33-14 50-20Z" fill="#ffe27a" />
      <path d="M50-46L67-14 50-20Z" fill="#7ab4ff" />
    </>
  ),
  summoner: (
    <>
      <path d="M-22 98C-26 30-6-18 40-58 34-76 52-84 62-70 100-30 104-10 118 40 122 66 116 84 110 100 92 110 6 112-22 98Z" fill="#6a52cc" stroke="#1c1040" />
      <path d="M42-52C30-28-6-8-12 60-16 34-2-12 42-52Z" fill="#a48ef8" />
      <path d="M-6 94C-8 36 12-2 50-6 88-2 106 36 104 94 80 106 20 106-6 94Z" fill="#170d38" stroke="#ffcf5e" />
      <path d="M50-32A12 12 0 1 0 62-18 10 10 0 0 1 50-32Z" fill="#ffe08a" />
    </>
  ),
  enchanter: (
    <>
      <path d="M-14 30L-10-2 6-10 14 10 6 110-10 102ZM114 30L110 0 94-10 86 10 94 110 110 102Z" fill="#6d747c" stroke="#22272c" />
      <path d="M-4 100L10 88H90L104 100 92 114H8Z" fill="#6d747c" stroke="#22272c" />
    </>
  ),
}

const IRIS: Record<ClassId, ReactNode> = {
  elementalist: (
    <>
      {['#ff6a2a', '#8fe0ff', '#ffd83a', '#b07a42', '#2f8fe8'].map((c, i) => {
        const at = (n: number) => `${(50 + 30 * Math.sin(((n - 0.5) * Math.PI * 2) / 5)).toFixed(1)} ${(52 - 30 * Math.cos(((n - 0.5) * Math.PI * 2) / 5)).toFixed(1)}`
        return <path key={c} d={`M50 52L${at(i)}A30 30 0 0 1 ${at(i + 1)}Z`} fill={c} />
      })}
      <circle cx="50" cy="52" r="17" fill="#20120a" />
    </>
  ),
  summoner: (
    <>
      <circle cx="50" cy="55" r="29" fill="#5fe6ff" />
      <circle cx="50" cy="55" r="17" fill="#140a30" />
    </>
  ),
  enchanter: (
    <>
      <rect x="23" y="26" width="54" height="54" rx="9" fill="#2fb8a8" />
      <path d="M50 32L70 53 50 74 30 53Z" fill="#06302c" />
    </>
  ),
}

/** The Runesmith's brow, a slab with three runes: level on one side, cocked on the other, and it acts along too. */
function Brow({ mood, right }: { mood: Mood; right?: boolean }) {
  const tilt = { calm: right ? -13 : 5, cast: 13, hurt: 12, low: -14, out: 0 }[mood]
  const lift = mood === 'calm' && right ? -9 : 0
  return (
    <g transform={`translate(0 ${lift}) rotate(${tilt} 50 -6)`}>
      <path d="M-14 6L-8-42 14-56 84-58 110-44 114 6 94 20H6Z" fill="#8d949c" stroke="#22272c" />
      <path d="M-2-38L18-50 82-52 103-41 84-36 20-35Z" fill="#c3c9ce" />
      <path d="M8-3V-27L28-15 8-9M50-27V-3M38-20L50-13 62-20M74-27L94-3M94-27L74-3" fill="none" stroke="#0f5a55" strokeWidth="10" />
      <path d="M8-3V-27L28-15 8-9M50-27V-3M38-20L50-13 62-20M74-27L94-3M94-27L74-3" fill="none" stroke="#7ffbe8" strokeWidth="5" />
    </g>
  )
}

/** Which way the lashes swing: perked up for a spell, flung out by a hit, drooping when it goes badly. */
const SWING: Record<Mood, string> = { calm: '', cast: 'rotate(10 50 52)', hurt: 'rotate(5 50 52)', low: 'rotate(-34 50 52)', out: 'rotate(-48 50 52)' }

export const Eye = memo(function Eye({ cls, mood, look, el, right }: { cls: ClassId; mood: Mood; look: Look; el?: string; right?: boolean }) {
  const clip = useId()
  const tint = el ? ELEMENT_LOOK[el] : undefined
  const out = mood === 'out'
  const line = tint?.dark ?? FACE[cls].line
  const lid = cls === 'summoner' ? '#8a5fd0' : line // hers is eyeshadow
  const size = SIZE[cls]
  return (
    <svg className={`eye ${right ? 'right' : 'left'}`} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <path d={SHAPE[cls]} />
        </clipPath>
      </defs>
      <g transform={`translate(50 52) scale(${size}) translate(-50 -52)`} strokeLinejoin="round" strokeLinecap="round">
        <g className="eye-back" strokeWidth="5">
          {tint ? <g key={el} className="eye-crest">{CREST[el!](tint)}</g> : BACK[cls]}
        </g>
        <path d={SHAPE[cls]} fill={out ? '#4a4654' : '#fffaf0'} stroke={line} strokeWidth="8" />
        <g clipPath={`url(#${clip})`}>
          {!out && mood !== 'hurt' && (
            <g className={`eye-ball look-${mood === 'low' ? 'down' : look}`}>
              {/* A little cross-eyed, and the Elementalist's eyes don't quite match. */}
              <g transform={`translate(4 2)${cls === 'elementalist' && right ? ' translate(50 52) scale(.8) translate(-50 -52)' : ''}`}>
                {tint ? (
                  <>
                    <circle cx="50" cy="52" r="30" fill={tint.main} />
                    <circle cx="50" cy="52" r="23" fill={tint.light} opacity="0.55" />
                    <circle cx="50" cy="52" r="17" fill="#1c1208" />
                  </>
                ) : (
                  IRIS[cls]
                )}
                {mood === 'cast' ? (
                  <path d="M42 26L46 38 58 42 46 46 42 58 38 46 26 42 38 38Z" fill="#fff" />
                ) : (
                  <>
                    <circle cx="41" cy="42" r="9" fill="#fff" />
                    <circle cx="60" cy="63" r="4.5" fill="#fff" />
                  </>
                )}
              </g>
            </g>
          )}
          {cls === 'summoner' && mood === 'calm' && <path d={`M-10-10H110V${right ? 46 : 40}Q50 ${right ? 34 : 26}-10 ${right ? 46 : 40}Z`} fill={lid} />}
          {mood === 'cast' && cls !== 'enchanter' && <path d="M-10-10H110V34L-10 4Z" fill={lid} />}
          {mood === 'low' && <path d="M-10-10H110V28L-10 50Z" fill={lid} />}
          {mood === 'calm' && <rect className="eye-lid" x="0" y="0" width="100" height="100" fill={lid} />}
        </g>
        {cls === 'enchanter' && (
          <g className="eye-back" strokeWidth="5">
            <Brow mood={mood} right={right} />
          </g>
        )}
        <g className={`eye-lashes${mood === 'calm' ? ' blinks' : ''}`}>
          <g transform={SWING[mood] || undefined} fill={out ? '#8d8899' : tint?.main ?? FACE[cls].lash} stroke={out ? '#35323e' : line} strokeWidth="4">
            {LASHES[cls].map((l) => (
              <path key={l[0]} d={lash(cls, l)} />
            ))}
          </g>
        </g>
        {mood === 'hurt' && <path d="M26 30L72 54L26 78" fill="none" stroke="#1a1020" strokeWidth="13" />}
        {out && <path d="M30 32L70 74M70 32L30 74" fill="none" stroke="#d8d4e2" strokeWidth="12" />}
        {mood === 'low' && <path d="M82 46C94 63 97 78 84 80 70 80 70 63 82 46Z" fill="#8fd8ff" stroke="#2a6a9a" strokeWidth="3" />}
      </g>
    </svg>
  )
})
