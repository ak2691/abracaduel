// The test page (/arena25.html): a short moving 1v1 in 2.5D. One spell each way, no rules and no spell reading:
// any drawing you finish throws the fireball. ?auto starts it without the camera.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Bolt } from '../combat'
import { spellName } from '../spells'
import { Impact, Projectile } from '../effects2d'
import { browserProblem } from '../camera'
import { Card } from './Card'
import type { Look, Mood } from './faces'
import { AutoFeed, CameraFeed, type AutoFeedApi } from './feeds'
import { flight, layoutFor, type Layout, type Point } from './layout'
import sky from './sky.jpg'

const FIRE = '#ff6a3d'
const ICE = '#8fd8ff'
const FLY_MS = 850
const HIT = 0.2 // share of health each hit takes
const LOW = 0.25
const OUT_MS = 2800

type Side = 'you' | 'foe'
const boltFrom = (side: Side, id: number): Bolt => ({
  id, from: side === 'you' ? 'player' : 'enemy', by: side === 'you' ? 'player' : 'enemy', to: side === 'you' ? 'enemy' : 'player',
  kind: 'hit', fly: FLY_MS, t: 0,
  ...(side === 'you' ? { el: 'F', shape: 'flame', tier: 'signature' as const, name: spellName('F', 'flame'), color: FIRE } : { el: 'I', shape: 'h', tier: 'heavy' as const, name: spellName('I', 'h'), color: ICE }),
})
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** The arena is painted once onto one canvas, so it costs the same as a still picture. */
const Arena = memo(function Arena({ l }: { l: Layout }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    const img = new Image()
    img.onload = () => {
      const c = ref.current
      const ctx = c?.getContext('2d')
      if (!live || !c || !ctx) return
      const { W, H, portrait, horizon: hz } = l
      const k = Math.min(1.5, devicePixelRatio)
      c.width = Math.round(W * k)
      c.height = Math.round(H * k)
      ctx.setTransform(k, 0, 0, k, 0, 0)
      const s = Math.max(W / img.width, (hz * 1.15) / img.height)
      ctx.drawImage(img, (W - img.width * s) / 2, hz - img.height * s * 0.95, img.width * s, img.height * s)
      ctx.fillStyle = 'rgba(12, 8, 16, 0.35)'
      ctx.fillRect(0, 0, W, hz)
      const floor = ctx.createLinearGradient(0, hz, 0, H)
      floor.addColorStop(0, '#4b2322')
      floor.addColorStop(0.35, '#241a26')
      floor.addColorStop(1, '#15131d')
      ctx.fillStyle = floor
      ctx.fillRect(0, hz, W, H - hz)
      ctx.strokeStyle = 'rgba(224, 138, 98, 0.26)'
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
      // Pillars: nearer ones are bigger, which is most of what sells the distance.
      for (const [px, near] of portrait ? [[0.17, 0.16], [0.05, 0.34]] : [[0.3, 0.2], [0.205, 0.42], [0.055, 0.86]])
        for (const x of [px * W, (1 - px) * W]) {
          const w = W * (portrait ? 0.13 : 0.085) * near + 5
          const bottom = hz + (H - hz) * near * 0.72
          const top = bottom - H * (portrait ? 0.5 : 0.95) * near - 24
          const inner = x < W / 2 ? x + w * 0.28 : x - w * 0.5
          ctx.fillStyle = '#2b2029'
          ctx.fillRect(x - w / 2, top, w, bottom - top)
          ctx.fillStyle = '#8e4634'
          ctx.fillRect(inner, top, w * 0.22, bottom - top)
          ctx.fillStyle = '#3d2c35'
          ctx.fillRect(x - w * 0.66, bottom - w * 0.24, w * 1.32, w * 0.24)
          ctx.fillRect(x - w * 0.66, top, w * 1.32, w * 0.24)
        }
    }
    img.src = sky
    return () => {
      live = false
    }
  }, [l])
  return <canvas className="arena25-floor" ref={ref} />
})

/** One spell crossing the arena. It moves on the graphics card only (transform), like the game's other spells. */
const Flying = memo(function Flying({ side, bolt, from, to, size }: { side: Side; bolt: Bolt; from: Point; to: Point; size: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const turn = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
    const a = ref.current!.animate(flight(from, to, side === 'you', turn), { duration: FLY_MS, fill: 'both' })
    return () => a.cancel()
  }, [from, to, side])
  return (
    <div className="flying25" ref={ref} style={{ '--size': `${size}px`, color: bolt.color } as CSSProperties}>
      <Projectile b={bolt} />
    </div>
  )
})

/** Frames actually drawn a second: the arena's (every screen refresh) and the drawing's (every camera frame). */
const Speed = memo(function Speed({ inked }: { inked: { current: number } }) {
  const [text, setText] = useState({ world: 0, slow: 0, ink: 0 })
  useEffect(() => {
    let raf = 0
    let n = 0
    let slow = 0
    let last = performance.now()
    let since = last
    const tick = (now: number) => {
      n++
      slow = Math.max(slow, now - last)
      last = now
      if (now - since >= 1000) {
        const s = (now - since) / 1000
        setText({ world: Math.round(n / s), slow: Math.round(slow), ink: Math.round(inked.current / s) })
        n = slow = inked.current = 0
        since = now
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inked])
  return (
    <div className="speed25">
      <span>Arena {text.world} fps</span>
      <span>Slowest frame {text.slow} ms</span>
      {text.ink > 0 && <span>Drawing {text.ink} fps</span>}
    </div>
  )
})

function useLayoutBox() {
  const [l, setL] = useState(() => layoutFor(innerWidth, innerHeight))
  useEffect(() => {
    const on = () => setL(layoutFor(innerWidth, innerHeight))
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  return l
}

type Shot = { side: Side; bolt: Bolt; from: Point; to: Point; size: number }

function Fight({ camera, onError }: { camera: boolean; onError: (m: string) => void }) {
  const l = useLayoutBox()
  const [hp, setHp] = useState({ you: 1, foe: 1 })
  const [mood, setMood] = useState<Record<Side, Mood>>({ you: 'calm', foe: 'calm' })
  const [shots, setShots] = useState<Shot[]>([])
  const [landed, setLanded] = useState<Partial<Record<Side, Bolt>>>({})
  const bodies = { you: useRef<HTMLDivElement>(null), foe: useRef<HTMLDivElement>(null) }
  const youFeed = useRef<AutoFeedApi>(null)
  const foeFeed = useRef<AutoFeedApi>(null)
  const inked = useRef(0)

  // The fight's own numbers live here, not in state, so the loops below always read the latest.
  const game = useRef({ hp: { you: 1, foe: 1 }, over: false, nextId: 1, l, live: true, moodId: { you: 0, foe: 0 }, hurtUntil: { you: 0, foe: 0 } })
  useEffect(() => {
    game.current.l = l
  }, [l])

  const feel = useCallback((side: Side, m: Mood, ms: number) => {
    const g = game.current
    if (m === 'cast' && performance.now() < g.hurtUntil[side]) return // squeezed shut wins over casting
    if (m === 'hurt') g.hurtUntil[side] = performance.now() + ms
    const id = ++g.moodId[side]
    setMood((x) => ({ ...x, [side]: m }))
    setTimeout(() => {
      if (g.live && g.moodId[side] === id) setMood((x) => ({ ...x, [side]: g.hp[side] <= LOW ? 'low' : 'calm' }))
    }, ms)
  }, [])

  const refs = useRef(bodies)
  const knock = useCallback((side: Side) => {
    const u = game.current.l.u
    // Your own window only jolts, so your drawing never swings away from your finger. Theirs is thrown back.
    const frames =
      side === 'you'
        ? [{ transform: 'none' }, { transform: `translate(${-3 * u}px, ${7 * u}px)` }, { transform: `translate(${2 * u}px, ${-2 * u}px)` }, { transform: 'none' }]
        : [
            { transform: 'none', easing: 'cubic-bezier(.1,.8,.3,1)' },
            { transform: 'translate(5%, -7%) rotate(5deg) scale(.82)', offset: 0.18, easing: 'ease-in-out' },
            { transform: 'translate(-1%, 2%) rotate(-2deg) scale(1.03)', offset: 0.62, easing: 'ease-in-out' },
            { transform: 'none' },
          ]
    refs.current[side].current?.animate(frames, { duration: side === 'you' ? 260 : 720 })
  }, [])

  const land = useCallback(
    (shot: Shot) => {
      const g = game.current
      if (!g.live) return
      setShots((s) => s.filter((x) => x !== shot))
      if (g.over) return
      const at: Side = shot.side === 'you' ? 'foe' : 'you'
      g.hp[at] = Math.max(0, +(g.hp[at] - HIT).toFixed(3))
      setHp({ ...g.hp })
      setLanded((x) => ({ ...x, [at]: shot.bolt }))
      if (g.hp[at] > 0) {
        knock(at)
        return feel(at, 'hurt', 650)
      }
      // The last hit doesn't throw the window back: it stays where it was and greys out.
      g.over = true
      g.moodId[at]++
      setMood((x) => ({ ...x, [at]: 'out' }))
      setTimeout(() => {
        if (!g.live) return
        g.hp = { you: 1, foe: 1 }
        g.over = false
        setHp(g.hp)
        setLanded({})
        setMood({ you: 'calm', foe: 'calm' })
      }, OUT_MS)
    },
    [feel, knock],
  )

  const cast = useCallback(
    (side: Side, hand: Point) => {
      const g = game.current
      if (!g.live || g.over) return
      const { you, foe, W, H, portrait } = g.l
      const from = side === 'you' ? { x: you.x + you.w * hand.x, y: you.y + you.h * hand.y } : { x: foe.x + foe.w * hand.x, y: foe.y + foe.h * hand.y }
      // Theirs arrives at the edge of your window, below your name row and clear of the middle where you draw.
      const to = side === 'you' ? { x: foe.x + foe.w * 0.5, y: foe.y + foe.h * 0.55 } : { x: you.x + you.w * 0.97, y: you.y + you.h * (portrait ? 0.24 : 0.42) }
      const size = portrait ? W * (side === 'you' ? 0.5 : 0.38) : H * (side === 'you' ? 0.4 : 0.38)
      const shot: Shot = { side, bolt: boltFrom(side, g.nextId++), from, to, size }
      setShots((s) => [...s, shot])
      feel(side, 'cast', 420)
      setTimeout(() => land(shot), FLY_MS)
    },
    [feel, land],
  )

  // The stand-ins: draw, close the fist, throw, rest. A knocked-out player waits for the next round.
  const loop = useCallback(
    async (side: Side, feed: { current: AutoFeedApi | null }, first: number, rest: number, alive: () => boolean) => {
      await wait(first)
      while (alive()) {
        if (game.current.over) {
          feed.current?.rest()
          await wait(200)
          continue
        }
        await feed.current?.draw(1250)
        await wait(160)
        if (!alive()) return
        feed.current?.throwIt()
        cast(side, { x: 0.8, y: 0.62 })
        await wait(rest)
      }
    },
    [cast],
  )
  useEffect(() => {
    const g = game.current
    g.live = true
    let on = true
    const alive = () => on
    void loop('foe', foeFeed, 1900, 1900, alive)
    if (!camera) void loop('you', youFeed, 700, 1500, alive)
    return () => {
      on = false
      g.live = false
    }
  }, [camera, loop])

  const onCast = useCallback((at: Point) => cast('you', at), [cast])
  const onFrame = useCallback(() => void inked.current++, [])
  const coming = shots.some((s) => s.side === 'foe')
  const going = shots.some((s) => s.side === 'you')
  const youLook: Look = coming || going ? 'up' : 'ahead'
  const foeLook: Look = coming || going ? 'down' : 'ahead'
  const youView = useMemo(
    () => (camera ? <CameraFeed color={FIRE} onCast={onCast} onFrame={onFrame} onError={onError} /> : <AutoFeed ref={youFeed} shape="flame" color={FIRE} />),
    [camera, onCast, onFrame, onError],
  )
  const foeView = useMemo(() => <AutoFeed ref={foeFeed} foe shape="h" color={ICE} />, [])

  return (
    <div className="arena25 fx2d">
      <Arena l={l} />
      <Card box={l.foe} u={l.u} cls="elementalist" foe name="Opponent" hp={hp.foe} mood={mood.foe} look={foeLook} ref={bodies.foe}>
        {foeView}
        {landed.foe && <Impact key={landed.foe.id} b={landed.foe} landed />}
      </Card>
      <Card box={l.you} u={l.u} cls="elementalist" name="You" hp={hp.you} mood={mood.you} look={youLook} ref={bodies.you}>
        {youView}
        {landed.you && <Impact key={landed.you.id} b={landed.you} landed />}
      </Card>
      {shots.map((s) => (
        <Flying key={s.bolt.id} side={s.side} bolt={s.bolt} from={s.from} to={s.to} size={s.size} />
      ))}
      <Speed inked={inked} />
    </div>
  )
}

/** Draws both spells and both landings once, too faint to see, so the first real ones don't have to (same idea as PreBake). */
const Warm = memo(function Warm() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    // The landings use the baked textures, so wait for those before drawing them.
    let t = 0
    const go = () => {
      const ready = document.documentElement.classList.contains('tx')
      if (ready) setOn(true)
      t = window.setTimeout(ready ? () => setOn(false) : go, ready ? 1500 : 50)
    }
    go()
    return () => clearTimeout(t)
  }, [])
  if (!on) return null
  const bolts = (['you', 'foe'] as const).map((s) => boltFrom(s, 0))
  return (
    <div className="warm25 fx2d" aria-hidden="true">
      {bolts.map((b) => (
        <div key={b.el}>
          <div className="flying25" style={{ '--size': '100px' } as CSSProperties}>
            <Projectile b={b} />
          </div>
          <Impact b={b} landed />
        </div>
      ))}
    </div>
  )
})

export function Page() {
  const [mode, setMode] = useState<'pick' | 'camera' | 'watch'>(new URLSearchParams(location.search).has('auto') ? 'watch' : 'pick')
  const [problem, setProblem] = useState<string | null>(null)
  const fail = useCallback((m: string) => {
    setProblem(m)
    setMode('pick')
  }, [])
  return (
    <>
      <Warm />
      {mode === 'pick' ? (
        <div className="pick25">
          <h1>2.5D fight test</h1>
          {problem && <p>{problem}</p>}
          <button onClick={() => { const p = browserProblem(); if (p) setProblem(p); else setMode('camera') }}>Play with camera</button>
          <button className="second" onClick={() => setMode('watch')}>Just watch</button>
        </div>
      ) : (
        <Fight camera={mode === 'camera'} onError={fail} />
      )}
    </>
  )
}
