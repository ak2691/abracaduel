// The real 1v1 fight in 2.5D: the arena behind it, each window's frame and eyes, and their drawing inside their window.
// Everything here is memoized on plain values, so the page's 25 ms redraw passes it by.
import { memo, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { CLASS_META, type ClassId } from '../classes'
import type { Arena } from '../battle'
import { drawCast } from '../arena2d'
import { Eye, type Look, type Mood } from './Card'
import { ARENAS } from './arenas'
import { layoutFor } from './layout'

/** Painted once onto one canvas, so it costs the same as a still picture. */
export const Backdrop25 = memo(function Backdrop25({ arena }: { arena: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    const a = ARENAS[arena % ARENAS.length]
    const img = new Image()
    const paint = () => {
      const c = ref.current
      const ctx = c?.getContext('2d')
      if (!live || !c || !ctx || !img.width) return
      const W = c.clientWidth
      const H = c.clientHeight
      if (!W || !H) return
      const { portrait, horizon: hz } = layoutFor(W, H)
      const k = Math.min(1.5, devicePixelRatio)
      c.width = Math.round(W * k)
      c.height = Math.round(H * k)
      ctx.setTransform(k, 0, 0, k, 0, 0)
      const s = Math.max(W / img.width, hz / (img.height * a.at))
      ctx.drawImage(img, (W - img.width * s) / 2, hz - img.height * s * a.at, img.width * s, img.height * s)
      ctx.fillStyle = `rgba(12, 10, 20, ${a.dim})`
      ctx.fillRect(0, 0, W, hz)
      const floor = ctx.createLinearGradient(0, hz, 0, H)
      a.floor.forEach((color, i) => floor.addColorStop([0, 0.35, 1][i], color))
      ctx.fillStyle = floor
      ctx.fillRect(0, hz, W, H - hz)
      ctx.strokeStyle = a.line
      ctx.globalAlpha = 0.24
      ctx.beginPath()
      for (let i = -14; i <= 14; i++) {
        ctx.moveTo(W / 2 + i * W * 0.022, hz)
        ctx.lineTo(W / 2 + i * W * 0.2, H)
      }
      for (let i = 0; i < 11; i++) {
        const y = hz + (H - hz) * (i / 10) ** 2.3
        ctx.moveTo(0, y)
        ctx.lineTo(W, y)
      }
      ctx.stroke()
      ctx.globalAlpha = 1
      // Pillars: nearer ones are bigger, which is most of what sells the distance.
      const [dark, lit, cap] = a.stone
      for (const [px, near] of portrait ? [[0.05, 0.3]] : [[0.23, 0.22], [0.15, 0.44], [0.035, 0.86]])
        for (const x of [px * W, (1 - px) * W]) {
          const w = W * (portrait ? 0.13 : 0.085) * near + 5
          const bottom = hz + (H - hz) * near * 0.72
          const top = bottom - H * (portrait ? 0.5 : 0.95) * near - 24
          ctx.fillStyle = dark
          ctx.fillRect(x - w / 2, top, w, bottom - top)
          ctx.fillStyle = lit
          ctx.fillRect(x < W / 2 ? x + w * 0.28 : x - w * 0.5, top, w * 0.22, bottom - top)
          ctx.fillStyle = cap
          ctx.fillRect(x - w * 0.66, bottom - w * 0.24, w * 1.32, w * 0.24)
          ctx.fillRect(x - w * 0.66, top, w * 1.32, w * 0.24)
        }
    }
    img.onload = paint
    img.src = `/backdrops/${a.name}.jpg`
    addEventListener('resize', paint)
    return () => {
      live = false
      removeEventListener('resize', paint)
    }
  }, [arena])
  return <canvas className="stage25" ref={ref} aria-hidden="true" />
})

const HURT_MS = 650
const LOW = 0.25
const JOLT = 0.04 // share of health lost at once that counts as a real hit (a burn's ticks don't)

/** The frame round a window and the eyes on it. `hp`: share of health left. `casting`: a spell is ready in the hand.
 *  Goes first inside the window: it also throws the window about when a hit lands. */
export const Frame25 = memo(function Frame25({ cls, foe, hp, casting, look }: { cls: ClassId; foe?: boolean; hp: number; casting: boolean; look: Look }) {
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
    <div ref={ref} className={`frame25 cls-${cls} mood-${mood}${foe ? ' foe' : ''}`} style={{ '--cls': cls === 'enchanter' ? '#5fc4bd' : CLASS_META[cls].color } as CSSProperties} aria-hidden="true">
      <div className="card25-frame" />
      <Eye cls={cls} mood={mood} look={look} />
      <Eye cls={cls} mood={mood} look={look} right />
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
