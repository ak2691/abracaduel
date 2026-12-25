// The real 1v1 fight in 2.5D: the arena behind it, each window's frame and eyes, and their drawing inside their window.
// Everything here is memoized on plain values, so the page's 25 ms redraw passes it by.
import { memo, useEffect, useRef, useState, type RefObject } from 'react'
import type { ClassId } from '../classes'
import type { Arena } from '../battle'
import { drawCast } from '../arena2d'
import { Eye } from './Eye'
import { frameStyle, type Look, type Mood } from './faces'
import { ARENAS } from './arenas'
import { paintArena } from './paintArena'
import { layoutFor } from './layout'

/** Painted once onto one canvas, so it costs the same as a still picture. */
export const Backdrop25 = memo(function Backdrop25({ arena }: { arena: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    let timer = 0
    const { name, photo } = ARENAS[arena % ARENAS.length]
    const img = photo ? new Image() : undefined
    const paint = () => {
      const c = ref.current
      const ctx = c?.getContext('2d')
      if (!live || !c || !ctx || (img && !img.width)) return
      const W = c.clientWidth
      const H = c.clientHeight
      if (!W || !H) return
      const { portrait, horizon } = layoutFor(W, H)
      const k = Math.min(1.5, devicePixelRatio)
      c.width = Math.round(W * k)
      c.height = Math.round(H * k)
      ctx.setTransform(k, 0, 0, k, 0, 0)
      paintArena(name, ctx, { W, H, hz: horizon, pt: portrait, img })
    }
    const resized = () => {
      clearTimeout(timer)
      timer = window.setTimeout(paint, 120)
    }
    if (img) {
      img.src = `/backdrops/${photo}.jpg`
      img.decode().then(paint, () => {}) // unpacked off to the side, so the page doesn't stall
    } else paint()
    addEventListener('resize', resized)
    return () => {
      live = false
      clearTimeout(timer)
      removeEventListener('resize', resized)
    }
  }, [arena])
  return <canvas className="stage25" ref={ref} aria-hidden="true" />
})

const HURT_MS = 650
const LOW = 0.25
const JOLT = 0.04 // share of health lost at once that counts as a real hit (a burn's ticks don't)

/** The frame round a window and the eyes on it. `hp`: share of health left. `casting`: a spell is ready in the hand.
 *  `el`: what an Elementalist is casting, two letters for a combo (one per eye), or empty.
 *  Goes first inside the window: it also throws the window about when a hit lands. */
export const Frame25 = memo(function Frame25({ cls, foe, hp, casting, look, el = '' }: { cls: ClassId; foe?: boolean; hp: number; casting: boolean; look: Look; el?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const was = useRef(hp)
  const [hurt, setHurt] = useState(0) // counts hits; 0 = not hurt
  useEffect(() => {
    const lost = was.current - hp
    was.current = hp
    if (lost < JOLT || hp <= 0) return // the last hit doesn't throw the window: it stays where it is and greys out
    setHurt((n) => n + 1)
    // Your own window only jolts, so your drawing never swings away from your finger. Theirs is thrown back.
    ref.current?.parentElement?.animate(
      foe
        ? [
            { translate: '0 0', rotate: '0deg', scale: 1, easing: 'cubic-bezier(.1,.8,.3,1)' },
            { translate: '5% -7%', rotate: '5deg', scale: 0.82, offset: 0.18, easing: 'ease-in-out' },
            { translate: '-1% 2%', rotate: '-2deg', scale: 1.03, offset: 0.62, easing: 'ease-in-out' },
            { translate: '0 0', rotate: '0deg', scale: 1 },
          ]
        : [{ translate: '0 0' }, { translate: '-3px 6px' }, { translate: '2px -2px' }, { translate: '0 0' }],
      { duration: foe ? 720 : 260 },
    )
  }, [hp, foe])
  useEffect(() => {
    if (!hurt) return
    const t = setTimeout(() => setHurt(0), HURT_MS)
    return () => clearTimeout(t)
  }, [hurt])
  const mood: Mood = hp <= 0 ? 'out' : hurt ? 'hurt' : casting ? 'cast' : hp <= LOW ? 'low' : 'calm'
  return (
    <div ref={ref} className={`frame25 cls-${cls} mood-${mood}${foe ? ' foe' : ''}`} style={frameStyle(cls, el)} aria-hidden="true">
      <div className="card25-frame" />
      <Eye cls={cls} mood={mood} look={look} el={el[0]} />
      <Eye cls={cls} mood={mood} look={look} el={el[1] ?? el[0]} right />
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
    let blank = true
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const c = ref.current
      const ctx = c?.getContext('2d')
      if (!c || !ctx || !c.clientWidth) return
      const cast = arena.current.liveCasts(performance.now())[id]
      const empty = !cast || cast.points.length < 2
      if (empty && blank) return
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
