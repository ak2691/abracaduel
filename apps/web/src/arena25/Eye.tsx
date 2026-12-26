// One eye on a window's top corner. Drawn as the left one; the right is mirrored. They're meant to be cute and a bit silly:
// big shiny pupils, eyebrows that do the acting, and a face per class (Elementalist wide-eyed, Summoner a sleepy diva,
// Runesmith a grump with one brow up).
import { memo, useId, type ReactNode } from 'react'
import type { ClassId, EnchanterId } from '../classes'
import { CAST_LOOK, FACE, entry, type Mood } from './faces'

const SHAPE: Record<ClassId, string> = {
  elementalist: 'M50 8C76 8 90 28 90 52S74 92 50 92 10 76 10 52 24 8 50 8Z',
  summoner: 'M4 56C16 28 34 18 52 18S86 30 96 56C84 82 68 90 50 90S16 80 4 56Z',
  enchanter: 'M14 24L30 12H72L88 26V78L74 92H28L12 78Z',
}
/** How much of the drawing's box is used: what has a lot around the eye is drawn smaller, clear of the name. */
const SIZE: Record<ClassId, number> = { elementalist: 1, summoner: 0.88, enchanter: 0.88 }
/** The eyebrow, its inner end (towards the other eye) on the right: plain, a thin arch, an old smith's bushy one. */
const BROW: Record<ClassId, string> = {
  elementalist: 'M2 14C14-10 52-18 92-8 99-2 98 9 91 11 60 0 32 5 12 21 3 24-2 21 2 14Z',
  summoner: 'M8 19C22-3 56-8 90 6 96 11 93 18 87 17 58 6 34 9 15 24 7 27 4 25 8 19Z',
  enchanter: 'M-2 27C-10 15 4 5 14 11 20 1 34 1 40 9 48-1 62-1 66 8 76-1 92 1 94 11 107 11 109 25 98 27 70 20 30 20 8 30 1 33-2 31-2 27Z',
}
/** How a brow moves: angry for a spell, scrunched by a hit, worried when dizzy or nearly out. The right one is cocked. */
const BROW_POSE: Record<Mood, string> = { calm: '', cast: 'translate(0 8) rotate(12 50 6)', hurt: 'translate(0 13) rotate(17 50 6)', dizzy: 'translate(0 -2) rotate(-14 50 6)', low: 'translate(0 3) rotate(-20 50 6)', out: 'translate(0 5) rotate(-7 50 6)' }
const COCKED = 'translate(0 -7) rotate(-9 50 6)'

/** The eyebrows turn into the element being cast, or the familiar being called: [shape, lighter parts]. A Runesmith's
 *  keep their shape; the stone over the eye turns into what the rune is. */
const CAST_BROW: Record<string, [string, string]> = {
  F: ['M-2 14C-8 0 4-8 4-22 16-14 18-6 20 0 22-16 34-20 36-38 50-26 50-12 52-4 58-16 68-16 70-34 86-20 84-6 84 0 90-6 94-8 98-18 108-4 104 12 94 14 60 2 30 6 8 22 2 22-1 18-2 14Z', 'M34 0C29-9 38-14 39-24 48-14 46-6 45-1ZM67-1C64-9 72-12 73-21 81-11 79-4 77 1Z'],
  I: ['M-2 18L-4-8 10 4 16-26 30-2 44-40 56-6 74-32 80-2 98-18 104 10 92 14 60 2 30 6 8 22Z', 'M39-4L44-29 50-5ZM69-3L73-22 77-1ZM13 6L16-15 22 4Z'],
  L: ['M-4 20L26-20 34-3 62-34 66-11 106-24 78 14 70 0 44 16 36 4 8 24Z', 'M11 11L26-9 34 5 58-21 63-3 88-13 77 3 69-9 43 7 34-3Z'],
  E: ['M-6 18L-2-10 18-18 28-4 26 8 8 22ZM30 4L32-18 52-26 66-13 62 4ZM68 2L70-18 92-20 106-4 100 14 84 12Z', 'M3-6L17-12 22-5 8 1ZM37-13L52-20 60-12 46-7ZM75-12L91-14 98-5 84-4Z'],
  W: ['M-4 18C-6-6 10-26 30-24 44-22 44-6 34-6 32-10 28-8 30-2 40-2 44-28 64-30 80-30 80-12 70-12 66-14 64-8 68-4 78-4 84-20 100-16 110-10 104 14 94 14 60 4 30 6 8 22-2 24-4 22-4 18Z', 'M6 8C6-8 16-17 28-17 18-10 14-2 14 4ZM48-3C50-16 56-23 66-23 58-16 56-10 56-3Z'],
  wolf: ['M-4 20C-4 4 0-8 6-16L8-52 44-24 58-30 62-18 78-22 80-10 98-6 100 10 94 14C60 2 30 6 8 22Z', 'M14-19L15-38 33-22Z'], // an ear
  dragon: ['M-2 18C-2 2 6-10 16-14 12-30 0-38-14-40 14-54 38-40 42-16L56-34 62-14 78-28 82-8 98-16 100 10 94 14C60 2 30 6 8 22Z', 'M22-16C20-30 13-37 3-41 20-43 33-33 35-16Z'], // a horn and spikes
  golem: ['M-10 22L-8-14 6-30 34-32 44-18 60-30 92-26 106-8 102 16 60 8 30 12 6 26Z', 'M0-12L10-23 30-24 24-12ZM56-13L64-22 88-19 94-9Z'], // two boulders
  fairy: ['M0 18C-20-8-18-42 6-44 26-44 36-26 42-8 46-32 64-48 82-42 100-34 96-8 84 0 94 2 100 6 96 12 60 2 30 6 8 22 2 24 0 22 0 18Z', 'M8-2C-4-18-4-34 8-35 20-34 28-18 32-4ZM50-5C53-24 65-36 77-33 87-27 84-11 70-4Z'], // wings
  raven: ['M-4 20C-18 2-26-16-24-38-10-26-2-18 6-12 0-28 2-44 8-54 18-36 26-22 36-14 36-30 42-42 50-50 54-32 62-16 74-8 88-8 98 0 100 10 96 14 60 2 30 6 8 22 2 24-2 24-4 20Z', 'M0 4C-9-6-14-16-16-26-7-17 2-10 9-2ZM22-10C14-22 10-32 9-41 17-28 24-20 31-11ZM54-9C48-18 46-28 47-38 52-26 58-16 64-9Z'], // feathers
  pack: ['M-2 20L-12-30 14-10 26-46 44-14 62-46 76-12 102-32 98 12 94 14C60 2 30 6 8 22Z', 'M4 6L-1-14 14-2 27-26 42-4 60-26 73-3 90-14 89 4C60-6 28-2 4 6Z'], // the leader's crown
}

/** Behind the eye: a hood, a carved stone. The Elementalist needs nothing there. */
const BACK: Record<ClassId, ReactNode> = {
  elementalist: null,
  summoner: (
    <>
      <path d="M-22 98C-26 30-6-18 40-58 34-76 52-84 62-70 100-30 104-10 118 40 122 66 116 84 110 100 92 110 6 112-22 98Z" fill="#6a52cc" stroke="#1c1040" />
      <path d="M42-52C30-28-6-8-12 60-16 34-2-12 42-52Z" fill="#a48ef8" />
      <path d="M-6 94C-8 36 12-2 50-6 88-2 106 36 104 94 80 106 20 106-6 94Z" fill="#170d38" stroke="#ffcf5e" />
      <path d="M50-42A11 11 0 1 0 61-29 9 9 0 0 1 50-42Z" fill="#ffe08a" />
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

/** What stands on the Runesmith's stone while casting: a picture of what the rune is, never its symbol. */
const CRESTS: Record<EnchanterId, (c: { main: string; light: string; dark: string }) => ReactNode> = {
  // Thorn: a twisted bramble with straight, pale-tipped spikes. Keep them narrow, or they read as leaves.
  blight: (c) => (
    <>
      <path d="M-6 -9L-18 -48 10 -19ZM14 -27L12 -76 34 -33ZM37 -23L56 -88 59 -21ZM65 -36L92 -74 83 -28ZM90 -18L114 -46 106 -10Z" fill={c.main} stroke={c.dark} strokeWidth="6" strokeLinejoin="miter" strokeMiterlimit="8" />
      <path d="M-13 -33L-18 -48 -7 -36ZM13 -57L12 -76 21 -59ZM48 -62L56 -88 57 -61ZM81 -59L92 -74 88 -56ZM104 -35L114 -46 111 -32Z" fill="#f4ffe0" />
      <path d="M114 6C102-34 78-42 62-20S34 14 18-6-2-26-14-12" fill="none" stroke={c.dark} strokeWidth="23" />
      <path d="M114 6C102-34 78-42 62-20S34 14 18-6-2-26-14-12" fill="none" stroke="#3f9a45" strokeWidth="12" />
      <path d="M-14 6C-2-34 22-42 38-20S66 14 82-6 102-26 114-12" fill="none" stroke={c.dark} strokeWidth="23" />
      <path d="M-14 6C-2-34 22-42 38-20S66 14 82-6 102-26 114-12" fill="none" stroke={c.main} strokeWidth="12" />
    </>
  ),
  // Protect: a shield.
  ward: (c) => (
    <>
      <path d="M50-80C66-68 88-64 106-64 110-26 92 4 50 24 8 4-10-26-6-64 12-64 34-68 50-80Z" fill={c.main} stroke={c.dark} strokeWidth="6" />
      <path d="M50-64V8C18-8 6-28 8-50 24-51 38-55 50-64Z" fill={c.light} />
      <circle cx="50" cy="-28" r="13" fill="#fff" stroke={c.dark} />
    </>
  ),
  // Heart: it heals, so a whole heart, with bright veins running up from its point.
  time: (c) => (
    <>
      <path d="M50 22C8-4-12-24-8-50-2-80 38-82 50-54 62-82 102-80 108-50 112-24 92-4 50 22Z" fill={c.main} stroke={c.dark} strokeWidth="6" />
      <path d="M6-44C6-58 18-66 28-60" fill="none" stroke="#fff" strokeWidth="9" />
      <path d="M50 12V-26M50-2C36-10 26-18 22-32M50-2C64-10 78-20 84-42M50-16C58-24 62-34 62-46" fill="none" stroke={c.light} strokeWidth="7" />
    </>
  ),
  // Ember: a heap of hot coals, still burning.
  fury: (c) => (
    <>
      <path d="M12-24C2-46 20-52 18-72 36-62 38-48 36-40 42-56 52-62 50-84 70-68 70-50 66-40 74-46 78-52 76-64 94-50 98-36 88-22Z" fill={c.main} stroke={c.dark} />
      <path d="M36-24C30-40 46-44 50-60 62-46 66-36 60-24Z" fill={c.light} />
      <path d="M-14 10L-10-14 10-26 32-16 34 10ZM68 10L70-16 92-26 112-12 114 10ZM24 10L28-18 50-32 74-18 78 10Z" fill="#33201f" stroke="#160b0b" />
      <path d="M-2 2L8-12 20-6M40 2L48-18 62-10 58 2M82 2L90-14 102-6" fill="none" stroke={c.light} strokeWidth="7" />
    </>
  ),
  // Echo: it strikes twice, so a crystal and its fading copies.
  veil: (c) => (
    <>
      <path d="M-14 4L-17-28-3-50 11-28 8 4ZM92 4L89-28 103-50 117-28 114 4Z" fill={c.main} stroke={c.dark} opacity="0.5" />
      <path d="M2 6L-2-38 18-64 38-38 34 6ZM66 6L62-38 82-64 102-38 98 6Z" fill={c.main} stroke={c.dark} opacity="0.8" />
      <path d="M28 10L20-46 50-84 80-46 72 10Z" fill={c.main} stroke={c.dark} strokeWidth="6" />
      <path d="M50-76L27-46 34 4H46Z" fill={c.light} />
    </>
  ),
  // Spark: a burst that sets the other runes off.
  verdict: (c) => (
    <>
      <path d="M50-86L59-52 86-72 77-42 116-40 84-22 106 4 70-4 50 20 30-4-6 4 16-22-16-40 23-42 14-72 41-52Z" fill={c.main} stroke={c.dark} strokeWidth="6" />
      <path d="M50-62L56-38 80-32 58-24 50-2 42-24 20-32 44-38Z" fill="#fff6d8" />
      <path d="M2-72l6 8M98-72l-6 8" stroke={c.light} strokeWidth="8" />
    </>
  ),
}

/** The stone over the Runesmith's eye, carved with three of the real runes: Thorn, Protect and Ember. While casting,
 *  only its ledge is left, and what the rune is stands on it. */
const RUNES = 'M4-5V-37M4-28L19-20 4-13M50-5V-37M36-33L50-20 64-33M95-37L79-21 95-5'
const slab = (rune?: string, crest?: ReactNode) =>
  crest ? (
    <>
      <path d="M-14 6L-12-10 2-18H98L112-10 114 6 94 18H6Z" fill="#8d949c" stroke="#22272c" />
      <g key={rune} className="eye-crest">
        {crest}
      </g>
    </>
  ) : (
    <>
      <path d="M-14 6L-10-46 12-60 86-62 112-48 114 6 94 18H6Z" fill="#8d949c" stroke="#22272c" />
      <path d="M-4-43L16-54 84-56 105-45 86-42 18-41Z" fill="#c3c9ce" />
      <path d={RUNES} fill="none" stroke="#0f5a55" strokeWidth="10" />
      <path d={RUNES} fill="none" stroke="#7ffbe8" strokeWidth="5" />
    </>
  )

export const Eye = memo(function Eye({ cls, mood, el, right }: { cls: ClassId; mood: Mood; el?: string; right?: boolean }) {
  const clip = useId()
  // A charge this class doesn't have (a modified client can send any name) leaves the eye plain.
  const crest = cls === 'enchanter' ? entry(CRESTS, el) : undefined
  const brow = cls === 'enchanter' ? undefined : entry(CAST_BROW, el)
  const tint = crest || brow ? entry(CAST_LOOK, el) : undefined
  const out = mood === 'out'
  const line = tint?.dark ?? FACE[cls].line
  const lid = cls === 'summoner' ? '#8a5fd0' : line // hers is eyeshadow
  const shut = tint?.main ?? { elementalist: '#e9a765', summoner: lid, enchanter: '#8d949c' }[cls] // a blink: light enough to read as a closed eye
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
          {BACK[cls]}
        </g>
        <path d={SHAPE[cls]} fill={out ? '#4a4654' : '#fffaf0'} stroke={line} strokeWidth="8" />
        <g clipPath={`url(#${clip})`}>
          {!out && mood !== 'hurt' && mood !== 'dizzy' && (
            <g className="eye-ball">
              {/* A little cross-eyed, and the Elementalist's eyes don't quite match. */}
              <g transform={`translate(4 2)${cls === 'elementalist' && right ? ' translate(50 52) scale(.8) translate(-50 -52)' : ''}`}>
                {tint && cls === 'enchanter' ? (
                  <>
                    <rect x="23" y="26" width="54" height="54" rx="9" fill={tint.main} />
                    <path d="M50 32L70 53 50 74 30 53Z" fill={tint.dark} />
                  </>
                ) : tint ? (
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
          {!out && mood !== 'hurt' && mood !== 'dizzy' && (
            <g className="eye-lid">
              <rect width="100" height="100" fill={shut} />
              <path d="M16 58Q50 84 84 58" fill="none" stroke={line} strokeWidth="8" />
            </g>
          )}
        </g>
        {cls === 'enchanter' && (
          <g className="eye-back" strokeWidth="5">
            <g transform="translate(0 -7)">{slab(el, !out && tint && crest?.(tint))}</g>
          </g>
        )}
        <g className="eye-brow">
          <g transform={mood === 'calm' && right ? COCKED : BROW_POSE[mood] || undefined} strokeWidth="5">
            {tint && brow && !out ? (
              <g key={el} className="eye-crest">
                <path d={brow[0]} fill={tint.main} stroke={line} />
                <path d={brow[1]} fill={tint.light} />
              </g>
            ) : (
              <path d={BROW[cls]} fill={out ? '#8d8899' : FACE[cls].brow} stroke={out ? '#35323e' : line} />
            )}
          </g>
        </g>
        {mood === 'hurt' && <path d="M26 30L72 54L26 78" fill="none" stroke="#1a1020" strokeWidth="13" />}
        {mood === 'dizzy' && (
          <g className="eye-spin">
            <path d="M50 55c4-5 11 0 9 8-4 9-19 8-21-4C36 43 51 33 65 39 80 47 80 69 66 78 50 87 29 78 25 61" fill="none" stroke="#1a1020" strokeWidth="8" />
          </g>
        )}
        {out && <path d="M30 32L70 74M70 32L30 74" fill="none" stroke="#d8d4e2" strokeWidth="12" />}
        {mood === 'low' && <path d="M82 46C94 63 97 78 84 80 70 80 70 63 82 46Z" fill="#8fd8ff" stroke="#2a6a9a" strokeWidth="3" />}
      </g>
    </svg>
  )
})
