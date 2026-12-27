// Page background: one of five photos (owner's pick, Dec 26: the drawn arenas looked AI-made on the pages), dimmed, with a
// few drifting motes in its colour. Random until you pick one on Home. Kept mounted across page changes. The fight, which
// has its own drawn arenas, and Privacy hide it (CSS).
import { useEffect, useState } from 'react'
import { Motes } from './Motes'

const KEY = 'spells-backdrop'
/** `mote`, `dx`, `dy`: the specks' colour and which way they drift. `dim`: how dark the photo is (bright ones need more).
 *  `at`: which part an upright phone shows. */
const PHOTOS: { file: string; name: string; mote: string; dx: number; dy: number; dim: number; at?: string }[] = [
  { file: 'fire', name: 'Fire', mote: '#ff8a4a', dx: 0, dy: -1, dim: 0.35 },
  { file: 'earth', name: 'Earth', mote: '#e0b07a', dx: 1, dy: 0.15, dim: 0.6 },
  { file: 'water', name: 'Water', mote: '#bfe2ff', dx: -0.6, dy: 0.6, dim: 0.52, at: '78% 50%' },
  { file: 'lightning', name: 'Lightning', mote: '#e9e2ff', dx: 0.2, dy: 0.9, dim: 0.42 },
  { file: 'ice', name: 'Ice', mote: '#dff4ff', dx: 0.3, dy: 1, dim: 0.58 },
]

/** The photo you picked, or -1. */
function saved() {
  try {
    return PHOTOS.findIndex((p) => p.file === localStorage.getItem(KEY))
  } catch {
    return -1 // no storage
  }
}

export function HomeBackdrop() {
  const [pick, setPick] = useState(() => {
    const k = saved()
    return k >= 0 ? k : Math.floor(Math.random() * PHOTOS.length)
  })
  useEffect(() => {
    const on = (e: Event) => setPick((e as CustomEvent<number>).detail)
    addEventListener('backdrop-pick', on)
    return () => removeEventListener('backdrop-pick', on)
  }, [])
  const { file, mote, dx, dy, dim, at } = PHOTOS[pick]
  // The same photo is behind the Bots page, Match found and the results (--photo in their CSS; each dims it itself).
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--photo', `url(/backdrops/${file}.webp)`)
    root.setProperty('--mote', mote)
    root.setProperty('--mdx', `${dx * 160}px`)
    root.setProperty('--mdy', `${dy * 160}px`)
  }, [file, mote, dx, dy])
  const shade = `rgba(11, 10, 20, ${dim})`
  return (
    <div className="home-backdrop">
      <div className="bd-photo" aria-hidden="true" style={{ backgroundImage: `linear-gradient(${shade}, ${shade}), url(/backdrops/${file}.webp)`, backgroundPosition: at }} />
      <Motes />
    </div>
  )
}

/** Home's five squares: pick the background; kept in this browser. */
export function BackdropDots() {
  const [pick, setPick] = useState(saved)
  const choose = (k: number) => {
    setPick(k)
    try {
      localStorage.setItem(KEY, PHOTOS[k].file)
    } catch {
      /* not saved */
    }
    dispatchEvent(new CustomEvent('backdrop-pick', { detail: k }))
  }
  return (
    <div className="bd-dots" role="group" aria-label="Background">
      {PHOTOS.map((p, k) => (
        <button key={p.file} className={k === pick ? 'on' : ''} style={{ backgroundImage: `url(/backdrops/${p.file}-small.webp)`, '--p': p.mote } as React.CSSProperties} aria-label={p.name} aria-pressed={k === pick} onClick={() => choose(k)} />
      ))}
    </div>
  )
}
