// Dec 16: the tutorial's guide, a floating shadow head (like the wizards' faces) trailing sparks that flies to what it's
// explaining. No card behind its words: just outlined text and two small buttons that follow it, so the fight stays in
// view. Drawn in CSS, not three.js: the arena renders in a worker, and most of what it points at is page UI.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** Where the wisp floats. 'side': out of the way on the right while you sign and draw. */
export type Spot = 'wizard' | 'ring' | 'foe' | 'hp-me' | 'hp-foe' | 'power' | 'side'

const HUD: Partial<Record<Spot, string>> = {
  'hp-me': '.duel-side:not(.opp) .side-hud .hp-bar',
  'hp-foe': '.duel-side.opp .side-hud .hp-bar',
  power: '.power-dock',
}
// Arena spots, as fractions of the 3D view. 'side' sits right of the foe, above the camera frame. Nothing sits low:
// the rings under the wizards make words hard to read there (only the power chips are talked about from below).
const ARENA: Partial<Record<Spot, [number, number]>> = { wizard: [0.2, 0.42], ring: [0.14, 0.5], foe: [0.64, 0.2], side: [0.9, 0.2] }
const PHONE = 520

function viewBox(): DOMRect {
  return [...document.querySelectorAll('canvas')].reduce<DOMRect | null>((best, c) => {
    const r = c.getBoundingClientRect()
    return !best || r.width * r.height > best.width * best.height ? r : best
  }, null) ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
}

function place(at: Spot): { x: number; y: number } {
  const W = window.innerWidth
  const H = window.innerHeight
  const view = viewBox()
  const hud = HUD[at] ? document.querySelector(HUD[at]!) : null
  if (hud) {
    const r = hud.getBoundingClientRect()
    const below = r.top < H / 2 // just under a bar at the top, just above the chips at the bottom
    return { x: Math.min(W - 40, Math.max(40, r.left + r.width / 2)), y: below ? r.bottom + 38 : r.top - 38 }
  }
  // Phones: everything in the arena is talked about from the top right, under the health bars, so the fight stays clear.
  if (W < PHONE) return { x: W - 28, y: view.top + Math.max(66, view.height * 0.08) }
  // Phones sideways: the camera fills the bottom right, so 'side' is the open sky on the left, under your bar.
  if (H <= 500 && at === 'side') return { x: 28, y: Math.max(view.top + 68, 68) }
  // ...and over your wizard's head, so the words end above the spell chips.
  if (H <= 500 && at === 'wizard') return { x: view.left + 0.2 * view.width, y: view.top + 0.22 * view.height }
  const [fx, fy] = ARENA[at] ?? ARENA.wizard!
  return { x: view.left + fx * view.width, y: view.top + fy * view.height }
}

const SWALLOW_MS = 180 // the words shrink into the wisp
const FLY_MS = 700 // matches the .wisp-layer transition
const SPIT_MS = 340 // the next words grow out of it

/** The wisp, its words and its buttons. A new `stepKey`: it swallows the words, flies to `at`, then spits out the new ones. */
export function Wisp({ at, color, children, foot, stepKey }: { at: Spot; color: string; children: ReactNode; foot: ReactNode; stepKey: string }) {
  const [pos, setPos] = useState(() => place(at))
  const [phase, setPhase] = useState<'shown' | 'gone' | 'spit'>('spit')
  const shown = useRef<{ key: string; words: ReactNode }>({ key: stepKey, words: null })
  const atRef = useRef(at)
  atRef.current = at
  const busy = phase !== 'shown'
  // While swallowing, the old words stay on screen; otherwise the live ones (a miss line can change mid-step).
  const swallowing = shown.current.key !== stepKey
  if (!swallowing) shown.current.words = (
    <>
      {children}
      <div className="wb-foot">{foot}</div>
    </>
  )
  useLayoutEffect(() => {
    if (shown.current.key === stepKey) return
    setPhase('gone')
    const timers: ReturnType<typeof setTimeout>[] = []
    timers.push(setTimeout(() => {
      const p = place(atRef.current)
      const far = Math.abs(p.x - pos.x) + Math.abs(p.y - pos.y) > 4
      setPos(p)
      shown.current.key = stepKey
      timers.push(setTimeout(() => {
        setPhase('spit')
        timers.push(setTimeout(() => setPhase('shown'), SPIT_MS))
      }, far ? FLY_MS : 60))
    }, SWALLOW_MS))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey])
  useLayoutEffect(() => {
    if (phase !== 'spit') return
    const t = setTimeout(() => setPhase('shown'), SPIT_MS)
    return () => clearTimeout(t)
  }, [phase])
  useLayoutEffect(() => {
    if (busy) return
    // The HUD can move (resizes, a phone turning): look again now and then, cheaply.
    const t = setInterval(() => {
      const p = place(atRef.current)
      setPos((o) => (Math.abs(o.x - p.x) + Math.abs(o.y - p.y) > 2 ? p : o))
    }, 500)
    return () => clearInterval(t)
  }, [busy])
  const W = window.innerWidth
  const align = pos.x > W * 0.62 ? 'r' : pos.x < W * 0.38 ? 'l' : 'c' // the words hang toward the middle
  const up = pos.y > window.innerHeight * 0.6 // near the bottom, they sit above it
  return (
    <div className={`wisp-layer ${align} ${up ? 'up' : ''} ${phase === 'shown' ? '' : phase}`} style={{ '--x': `${pos.x}px`, '--y': `${pos.y}px`, '--el': color } as React.CSSProperties}>
      <div className="wisp" aria-hidden="true">
        <i className="wisp-glow" />
        <i className="wisp-head">
          <i className="wisp-eye" />
          <i className="wisp-eye" />
        </i>
        <i className="wisp-spark" />
        <i className="wisp-spark" />
        <i className="wisp-spark" />
        <i className="wisp-spark" />
      </div>
      <div className="wisp-words" role="status">
        {shown.current.words}
      </div>
    </div>
  )
}
