// The 3D arena inside the fight screen. Memoized with refs only: the fight's 25 ms tick never re-renders it.
// It draws on the page. A Web Worker version (renderWorker.ts) exists behind ?worker3d; see canUseWorker.
import { memo, useEffect, useRef, type RefObject } from 'react'
import type { Snapshot } from '../battle'
import type { Fid } from '../combat'
import type { ModelId } from './botModels'
import type { MapId } from './arenaMaps'
import type { Look } from './wizardModel'
import { Arena3D, type HeadState, type MyInk } from './view'
import type { FromRender, ToRender } from './renderWorker'
import { PERF_ON as SHOW_FPS, PERF_FULL, perf, resetPerf } from '../perfStats'
import { getFrameCap } from '../settings'
import { isWeakGpu } from '../gpu'

type Dev = { __camPx?: number; __box?: MyInk['box']; zones3d?: () => unknown }
const dev = () => window as unknown as Dev
const canUseWorker = () =>
  // Dec 7: opt-in only (?worker3d). Tried as the default: drawing felt much worse and fps didn't improve (the
  // GPU is shared with hand tracking either way), so the arena draws on the page.
  typeof Worker !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype && new URLSearchParams(location.search).has('worker3d')

/** Who your readied spell turns you toward: who the page says it would go to (team fights), else the one foe.
 *  With no teammate, heals aim at no one. */
const aimOf = (snap: Snapshot, to: Fid | null | undefined): Fid | null => {
  const rd = snap.ready.player
  if (!rd) return null
  if (rd.el === 'A') return to && to !== 'player' ? to : null
  return to ?? snap.aim.player ?? 'enemy'
}

type R3 = { fps: number; worst: number; viewShare: number; viewWorst: number; draws: number }

/** kickRef: the page calls it right after updating your ink or the fight, so the worker gets them at once
 *  instead of on the page's next frame (which a tracker wait can hold up). bot: the tower bot (or training dummy) you're facing.
 *  ally: you have a teammate. aimRef: who your readied spell would go to. map: else a random one. asleep: something covers it, so stop drawing. looks: what others wear (keep the same object for the whole fight). */
export const Arena3DView = memo(function Arena3DView({ fightRef, inkRef, kickRef, aimRef, team, ally, map, looks, bot, parryCue, hints, asleep }: { fightRef: RefObject<Snapshot>; inkRef: RefObject<MyInk | null>; kickRef?: RefObject<(() => void) | null>; aimRef?: RefObject<Fid | null>; team: boolean; ally?: boolean; map?: MapId; looks?: Partial<Record<Fid, Look>>; bot?: ModelId; parryCue: boolean; asleep?: boolean; hints?: Partial<Record<Fid, { text: string; color: string }>> }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const headsRef = useRef<HTMLDivElement>(null)
  const fpsRef = useRef<HTMLDivElement>(null)
  const cueRef = useRef(parryCue)
  const setCue = useRef<(on: boolean) => void>(() => {})
  useEffect(() => {
    cueRef.current = parryCue
    setCue.current(parryCue)
  }, [parryCue])
  const asleepRef = useRef(false)
  useEffect(() => void (asleepRef.current = !!asleep), [asleep])
  const hintsRef = useRef(hints)
  const setHints = useRef<(h: typeof hints) => void>(() => {})
  useEffect(() => {
    hintsRef.current = hints
    setHints.current(hints)
  }, [hints])

  useEffect(() => {
    const host = hostRef.current!
    // A fresh canvas each mount: a canvas can be handed to a worker only once.
    const canvas = document.createElement('canvas')
    host.prepend(canvas)

    // Above-head icons: plain HTML over the canvas, touched only when they change.
    const headEls = new Map<Fid, HTMLDivElement>()
    const headKey = new Map<Fid, string>()
    const applyHeads = (heads: Partial<Record<Fid, HeadState | null>>) => {
      for (const [id, h] of Object.entries(heads) as [Fid, HeadState | null][]) {
        let el = headEls.get(id)
        if (!el) {
          el = document.createElement('div')
          el.className = 'a3d-heads'
          headsRef.current!.appendChild(el)
          headEls.set(id, el)
        }
        const key = h ? `${h.x},${h.y}` : ''
        if (key !== headKey.get(id)) {
          headKey.set(id, key)
          el.style.transform = h ? `translate(${h.x}px, ${h.y}px) translate(-50%, -100%)` : 'translate(-9999px, 0)'
        }
        const html = h?.html ?? ''
        if (html !== el.dataset.html) {
          el.dataset.html = html
          el.innerHTML = html
        }
      }
    }

    // Readout, just above the camera: the frame rate (dev). With ?fps, also the 3D numbers and what the hands cost.
    let frames = 0
    let since = 0
    let last = 0
    let pageWorst = 0
    let r3: R3 = { fps: 0, worst: 0, viewShare: 0, viewWorst: 0, draws: 0 }
    let viewMs = 0 // page-thread 3D only
    let viewWorst = 0
    let inWorker = false
    const readout = (now: number) => {
      const fps = fpsRef.current
      if (!fps) return
      if (last) pageWorst = Math.max(pageWorst, now - last)
      last = now
      frames++
      if (!since) since = now
      if (now - since < 500) return
      const span = now - since
      const pageFps = (frames * 1000) / span
      if (!inWorker) r3 = { fps: pageFps, worst: pageWorst, viewShare: viewMs / span, viewWorst, draws: r3.draws }
      const row = (name: string, k: keyof typeof perf) => `\n${name} ${((perf[k].ms / span) * 100).toFixed(0)}%  worst ${perf[k].worst.toFixed(1)} ms`
      // Sits on the camera box's top edge, wherever that is at this screen size.
      const cam = host.parentElement?.querySelector('.duel-side.you > .camera')?.getBoundingClientRect()
      const box = host.getBoundingClientRect()
      if (cam) {
        const beside = !!host.parentElement?.querySelector(':scope > .coach') // the tutorial's card is above the camera
        fps.style.right = `${box.right - (beside ? cam.left - 6 : cam.right)}px`
        fps.style.bottom = `${box.bottom - cam.top + (beside ? -18 : 4)}px`
      }
      fps.textContent = !PERF_FULL
        ? `${Math.round(r3.fps)} fps`
        : `3D ${Math.round(r3.fps)} fps  slowest ${Math.round(r3.worst)} ms` +
        `\n3D work ${(r3.viewShare * 100).toFixed(0)}%  worst ${r3.viewWorst.toFixed(1)} ms  draws ${r3.draws}` +
        (inWorker ? `\npage ${Math.round(pageFps)} fps  slowest ${Math.round(pageWorst)} ms` : '\n(3D on the page thread)') +
        row('page tick', 'page') +
        row('hands', 'hands') +
        row('  tracker', 'track') +
        `\nhand reads ${Math.round((perf.hands.n * 1000) / span)}/s` +
        `\nhand delay ${perf.lag.n ? (perf.lag.ms / perf.lag.n).toFixed(0) : '-'} ms  worst ${perf.lag.worst.toFixed(0)} ms  skipped ${Math.round((perf.skip.n * 1000) / span)}/s`
      resetPerf()
      frames = 0
      since = now
      pageWorst = 0
      viewMs = 0
      viewWorst = 0
    }

    const size = () => ({ w: host.clientWidth || 1, h: host.clientHeight || 1 })
    let raf = 0

    if (canUseWorker()) {
      inWorker = true
      const w = new Worker(new URL('./renderWorker.ts', import.meta.url), { type: 'module' })
      const send = (m: ToRender, transfer: Transferable[] = []) => w.postMessage(m, transfer)
      const off = canvas.transferControlToOffscreen()
      const lowGpu = isWeakGpu()
      send({ type: 'init', canvas: off, team, ally, map, looks, bot, dpr: devicePixelRatio, ...size(), origin: performance.timeOrigin, stats: SHOW_FPS, lowGpu }, [off])
      send({ type: 'cue', on: cueRef.current })
      setCue.current = (on) => send({ type: 'cue', on })
      send({ type: 'hints', hints: hintsRef.current ?? {} })
      setHints.current = (h) => send({ type: 'hints', hints: h ?? {} })
      let zonesWait: ((z: unknown) => void) | null = null
      w.onmessage = (e: MessageEvent<FromRender>) => {
        const m = e.data
        if (m.type === 'heads') applyHeads(m.heads)
        else if (m.type === 'stats') r3 = m
        else if (m.type === 'zones') zonesWait?.(m.zones)
      }
      if (import.meta.env.DEV)
        dev().zones3d = () => {
          send({ type: 'dev', camPx: dev().__camPx ?? 0, box: dev().__box })
          send({ type: 'zones' })
          return new Promise((r) => (zonesWait = r))
        }
      const ro = new ResizeObserver(() => send({ type: 'resize', ...size() }))
      ro.observe(host)
      // Send only what changed: the fight (each tick) and your ink (each camera frame).
      let sentSnap: Snapshot | null = null
      let sentInk: MyInk | null = null
      const flush = () => {
        const snap = fightRef.current
        const ink = inkRef.current
        if (snap === sentSnap && ink === sentInk) return
        send({ type: 'state', snap: snap !== sentSnap ? snap : undefined, ink: ink !== sentInk ? ink : undefined, aim: aimOf(snap, aimRef?.current) })
        sentSnap = snap
        sentInk = ink
      }
      if (kickRef) kickRef.current = flush
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick)
        readout(now)
        flush()
      }
      raf = requestAnimationFrame(tick)
      return () => {
        cancelAnimationFrame(raf)
        ro.disconnect()
        send({ type: 'dispose' })
        if (kickRef) kickRef.current = null
        setCue.current = () => {}
        canvas.remove()
        headEls.forEach((el) => el.remove())
      }
    }

    // On the page thread.
    const lowGpu = isWeakGpu()
    const v = new Arena3D(canvas, team, devicePixelRatio, { bot, ally, map, looks, lowGpu })
    v.parryCue = cueRef.current
    setCue.current = (on) => {
      v.parryCue = on
    }
    v.hints = hintsRef.current ?? {}
    setHints.current = (h) => {
      v.hints = h ?? {}
    }
    if (import.meta.env.DEV) dev().zones3d = () => v.zones()
    const fit = () => v.resize(size().w, size().h)
    const ro = new ResizeObserver(fit)
    ro.observe(host)
    fit()
    let lastHeadsVer = -1
    let drawnAt = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (asleepRef.current) return
      // The 30 fps setting: draw every other 60 Hz frame (a few ms of slack for uneven frame times).
      if (getFrameCap() === 30) {
        if (now - drawnAt < 1000 / 30 - 4) return
        drawnAt = now
      }
      if (SHOW_FPS) readout(now)
      if (import.meta.env.DEV) {
        v.devCamPx = dev().__camPx ?? 0
        v.devBox = dev().__box
      }
      const snap = fightRef.current
      if (SHOW_FPS) {
        const f0 = performance.now()
        v.frame(snap, inkRef.current, aimOf(snap, aimRef?.current), now)
        const ms = performance.now() - f0
        viewMs += ms
        viewWorst = Math.max(viewWorst, ms)
        r3.draws = v.drawCalls()
      } else {
        v.frame(snap, inkRef.current, aimOf(snap, aimRef?.current), now)
      }
      if (v.headsVersion !== lastHeadsVer) {
        lastHeadsVer = v.headsVersion
        applyHeads(v.heads)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      v.dispose()
      setCue.current = () => {}
      canvas.remove()
      headEls.forEach((el) => el.remove())
    }
  }, [fightRef, inkRef, kickRef, aimRef, team, ally, map, looks, bot])

  return (
    <div ref={hostRef} className="arena3d" aria-hidden="true">
      <div ref={headsRef} className="a3d-head-layer" />
      {SHOW_FPS && <div ref={fpsRef} className="a3d-fps" />}
    </div>
  )
})
