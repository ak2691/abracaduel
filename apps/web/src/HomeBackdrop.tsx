// Page background (Dec 24): one of the six arenas you fight in, a little darker, with a few drifting motes in its colour.
// Random until you pick one on Home. Kept mounted across page changes. The fight and Privacy hide it (CSS).
import { useEffect, useRef, useState } from 'react'
import { Motes } from './Motes'
import { ARENAS } from './arena25/arenas'
import { paintTo } from './arena25/paintTo'

const KEY = 'spells-backdrop'
/** Each arena's name and specks: colour, and which way they drift (same order as ARENAS). */
const LOOK: [name: string, mote: string, dx: number, dy: number][] = [
  ['Ember Forge', '#ff8a4a', 0, -1],
  ['Sea Ruins', '#cfe0e4', -0.6, 0.6],
  ['Sky Isles', '#ffe0c8', 1, 0.15],
  ['Moonlit Grove', '#c8f0a0', 0.3, -0.5],
  ['Crystal Cavern', '#9fd8f0', 0.2, -0.7],
  ["Wizard's Tower", '#ffd9a0', 0.3, 0.5],
]
const DIM = 'rgba(11, 10, 20, .4)' // the pages' words and tiles stand in front

/** The arena you picked, or -1. */
function saved() {
  try {
    return ARENAS.findIndex((a) => a.name === localStorage.getItem(KEY))
  } catch {
    return -1 // no storage
  }
}

const place = (W: number, H: number) => ({ hz: H * 0.6, pt: H > W })

export function HomeBackdrop() {
  const [pick, setPick] = useState(() => {
    const k = saved()
    return k >= 0 ? k : Math.floor(Math.random() * ARENAS.length)
  })
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const on = (e: Event) => setPick((e as CustomEvent<number>).detail)
    addEventListener('backdrop-pick', on)
    return () => removeEventListener('backdrop-pick', on)
  }, [])
  useEffect(() => {
    const [, mote, dx, dy] = LOOK[pick]
    const root = document.documentElement.style
    root.setProperty('--mote', mote)
    root.setProperty('--mdx', `${dx * 160}px`)
    root.setProperty('--mdy', `${dy * 160}px`)
    let live = true
    let timer = 0
    let url = ''
    let size = ''
    const paint = async () => {
      const c = ref.current
      if (!c || !(await paintTo(c, pick, place, () => live))) return
      // The same picture behind the Bots page, Match found and the results (--photo in their CSS; each dims it itself).
      c.toBlob(
        (b) => {
          if (!b || !live) return
          const old = url
          url = URL.createObjectURL(b)
          root.setProperty('--photo', `url(${url})`)
          if (old) URL.revokeObjectURL(old)
        },
        'image/jpeg',
        0.9,
      )
      const ctx = c.getContext('2d')!
      ctx.fillStyle = DIM
      ctx.fillRect(0, 0, c.width, c.height)
    }
    // Also fires when a fight ends and the page is back, in case the phone was turned meanwhile.
    const seen = new ResizeObserver(([e]) => {
      const now = `${e.contentRect.width}x${e.contentRect.height}`
      if (now === size || now === '0x0') return
      clearTimeout(timer)
      timer = window.setTimeout(paint, size ? 150 : 0)
      size = now
    })
    if (ref.current) seen.observe(ref.current)
    return () => {
      live = false
      clearTimeout(timer)
      seen.disconnect()
      if (url) setTimeout(() => URL.revokeObjectURL(url), 2000) // the next one has replaced it by then
    }
  }, [pick])
  return (
    <div className="home-backdrop">
      <canvas className="bd-arena" ref={ref} aria-hidden="true" />
      <Motes />
    </div>
  )
}

function Dot({ k, on, onPick }: { k: number; on: boolean; onPick: (k: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    if (ref.current) void paintTo(ref.current, k, (_, H) => ({ hz: H * 0.55, pt: false }), () => live)
    return () => void (live = false)
  }, [k])
  return (
    <button className={on ? 'on' : ''} style={{ '--p': LOOK[k][1] } as React.CSSProperties} aria-label={LOOK[k][0]} aria-pressed={on} onClick={() => onPick(k)}>
      <canvas ref={ref} aria-hidden="true" />
    </button>
  )
}

/** Home's six squares: pick the background; kept in this browser. */
export function BackdropDots() {
  const [pick, setPick] = useState(saved)
  const choose = (k: number) => {
    setPick(k)
    try {
      localStorage.setItem(KEY, ARENAS[k].name)
    } catch {
      /* not saved */
    }
    dispatchEvent(new CustomEvent('backdrop-pick', { detail: k }))
  }
  return (
    <div className="bd-dots" role="group" aria-label="Background">
      {ARENAS.map((a, k) => (
        <Dot key={a.name} k={k} on={k === pick} onPick={choose} />
      ))}
    </div>
  )
}
