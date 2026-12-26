// The real 1v1 fight in 2.5D: the arena behind it, each window's frame and eyes, and their drawing inside their window.
// Everything here is memoized on plain values, so the page's redraws (about every 80 ms) pass it by.
import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { ClassId } from '../classes'
import type { Arena } from '../battle'
import { drawCast } from '../arena2d'
import { Eye } from './Eye'
import { frameStyle, type Mood } from './faces'
import { paintTo } from './paintTo'
import { useBlink } from './useBlink'
import { layoutFor } from './layout'

/** Painted once onto one canvas, so it costs the same as a still picture. */
export const Backdrop25 = memo(function Backdrop25({ arena }: { arena: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let timer = 0
    let was = ''
    const paint = () => {
      const c = ref.current
      if (!c) return
      const size = `${c.clientWidth}x${c.clientHeight}@${devicePixelRatio}`
      if (size === was) return // the page was resized, not this
      const place = (W: number, H: number) => {
        const { portrait, horizon } = layoutFor(W, H)
        return { hz: horizon, pt: portrait }
      }
      if (paintTo(c, arena, place)) was = size
    }
    const resized = () => {
      clearTimeout(timer)
      timer = window.setTimeout(paint, 120)
    }
    paint()
    addEventListener('resize', resized)
    return () => {
      clearTimeout(timer)
      removeEventListener('resize', resized)
    }
  }, [arena])
  return <canvas className="stage25" ref={ref} aria-hidden="true" />
})

const HURT_MS = 650
const LOW = 0.25

const middle = (e: HTMLElement) => [e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2]
/** Which way to look from `own`: straight at `look`'s window, wherever this screen puts it. With nobody to look at, a softer
 *  look towards the middle of the other side, so eyes at rest face the fight and never give an aim away. */
const gaze = (own: HTMLElement, look: string) => {
  const others = [...(own.parentElement?.querySelectorAll<HTMLElement>(':scope > [data-fid]') ?? [])].filter((e) => e !== own)
  const at = others.filter((e) => (look ? e.dataset.fid === look : e.classList.contains('opp') !== own.classList.contains('opp')))
  if (!at.length) return [0, 0]
  const [x0, y0] = middle(own)
  const spots = at.map(middle)
  const x = spots.reduce((n, p) => n + p[0], 0) / at.length - x0
  const y = spots.reduce((n, p) => n + p[1], 0) / at.length - y0
  const far = Math.hypot(x, y) || 1
  const k = look ? 1 : 0.65
  return [(x / far) * k, (y / far) * k]
}

/** The frame round a window and the eyes on it. `hp`: share of health left. `hit`: the last
 *  real hit as "id:damage". `casting`: a spell is ready in the hand. `dizzy`: they can't act just now.
 *  `look`: whose window the eyes are on, or empty for the other side in general.
 *  `el`: what they're casting (keys of CAST_LOOK, with a space between two for a combo, one per eye), or empty.
 *  Goes first inside the window: it also throws the window about when a hit lands. */
export const Frame25 = memo(function Frame25({ cls, foe, hp, hit, casting, dizzy, look, el = '' }: { cls: ClassId; foe?: boolean; hp: number; hit: string; casting: boolean; dizzy?: boolean; look: string; el?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef(0) // the hit already shown
  useBlink(ref)
  const [hurt, setHurt] = useState(0) // counts hits; 0 = not hurt
  useEffect(() => {
    const [id, damage] = hit.split(':').map(Number)
    if (!hit || id <= last.current) return
    last.current = id
    if (hp <= 0) return // the last hit doesn't throw the window: it stays where it is and greys out
    setHurt((n) => n + 1)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Your own window only jolts, so your drawing never swings away from your finger. Theirs is knocked back and rattles,
    // more for a bigger hit.
    const p = Math.min(1, Math.max(0.25, damage / 60))
    const at = (k: number, back = 0) => ({ translate: `${(k * (3 + 5 * p)).toFixed(1)}% ${(-back * 8 * p).toFixed(1)}%`, rotate: `${(k * (1.5 + 3 * p)).toFixed(1)}deg`, scale: 1 - back * 0.18 * p })
    ref.current?.parentElement?.animate(
      foe
        ? [at(0), { ...at(1, 1), offset: 0.12 }, { ...at(-0.8, 0.7), offset: 0.3 }, { ...at(0.5, 0.35), offset: 0.5 }, { ...at(-0.25), offset: 0.72 }, at(0)]
        : [{ translate: '0 0' }, { translate: '-3px 6px' }, { translate: '2px -2px' }, { translate: '0 0' }],
      { duration: foe ? 340 + 360 * p : 260, easing: 'ease-out' },
    )
  }, [hit, hp, foe])
  useEffect(() => {
    if (!hurt) return
    const t = setTimeout(() => setHurt(0), HURT_MS)
    return () => clearTimeout(t)
  }, [hurt])
  useLayoutEffect(() => {
    const frame = ref.current
    const own = frame?.parentElement
    if (!frame || !own) return
    const aim = () => {
      const [x, y] = gaze(own, look)
      frame.style.setProperty('--look-x', x.toFixed(2))
      frame.style.setProperty('--look-y', y.toFixed(2))
    }
    aim()
    // The phone turned, or the windows moved: look again.
    const moved = new ResizeObserver(aim)
    moved.observe(own)
    if (own.parentElement) moved.observe(own.parentElement)
    return () => moved.disconnect()
  }, [look])
  const els = el ? el.split(' ') : []
  const mood: Mood = hp <= 0 ? 'out' : hurt ? 'hurt' : dizzy ? 'dizzy' : casting ? 'cast' : hp <= LOW ? 'low' : 'calm'
  return (
    <div ref={ref} className={`frame25 cls-${cls} mood-${mood}${foe ? ' foe' : ''}${look ? ' looking' : ''}`} style={frameStyle(cls, els)} aria-hidden="true">
      <div className="card25-frame" />
      <Eye cls={cls} mood={mood} el={els[0]} />
      <Eye cls={cls} mood={mood} el={els[1] ?? els[0]} right />
    </div>
  )
})

/** Greys a window out when its player is down. Above the picture, below the HUD. */
export const Fade25 = memo(function Fade25({ out }: { out: boolean }) {
  return <i className={`fade25${out ? ' out' : ''}`} aria-hidden="true" />
})

/** Their live drawing, on a canvas inside their window so it moves with it. Read from the arena every screen frame. */
export const FoeInk = memo(function FoeInk({ arena, id }: { arena: RefObject<Arena>; id: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let raf = 0
    let blank = false // so the first frame clears whatever was left
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const cast = arena.current.liveCasts(performance.now())[id]
      const empty = !cast || cast.points.length < 2
      if (empty && blank) return // before anything is measured
      const c = ref.current
      const ctx = c?.getContext('2d')
      if (!c || !ctx || !c.clientWidth) return
      const k = Math.min(2, devicePixelRatio)
      const w = Math.round(c.clientWidth * k)
      const h = Math.round(c.clientHeight * k)
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
      }
      ctx.clearRect(0, 0, w, h)
      blank = empty
      if (!empty) drawCast(ctx, cast, w * 0.05, h * 0.06, w * 0.9, h * 0.88, Math.min(1, w / 520))
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [arena, id])
  return <canvas ref={ref} className="foe-ink25" />
})
