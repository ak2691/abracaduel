// The 3D arena inside the fight screen. Memoized with refs only: the fight's 25 ms tick never re-renders it; it
// reads the latest snapshot and your ink on its own animation frame.
import { memo, useEffect, useRef, type RefObject } from 'react'
import type { Snapshot } from '../battle'
import type { Fid } from '../combat'
import { Arena3D, type MyInk } from './view'

export const Arena3DView = memo(function Arena3DView({ fightRef, inkRef, team, parryCue }: { fightRef: RefObject<Snapshot>; inkRef: RefObject<MyInk | null>; team: boolean; parryCue: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const headsRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<Arena3D | null>(null)
  const cueRef = useRef(parryCue)
  useEffect(() => {
    cueRef.current = parryCue
    if (viewRef.current) viewRef.current.parryCue = parryCue
  }, [parryCue])
  useEffect(() => {
    const canvas = canvasRef.current!
    const view = new Arena3D(canvas, headsRef.current!, team)
    view.parryCue = cueRef.current
    viewRef.current = view
    if (import.meta.env.DEV) (window as unknown as { zones3d: () => unknown }).zones3d = () => view.zones()
    const fit = () => view.resize(canvas.clientWidth || 1, canvas.clientHeight || 1)
    const ro = new ResizeObserver(fit)
    ro.observe(canvas)
    fit()
    let raf = 0
    const tick = (now: number) => {
      const snap = fightRef.current
      const rd = snap.ready.player
      // Who your readied spell turns you toward: the aim the fight has (team), else the one foe. Heals aim at no one.
      const aim: Fid | null = rd && rd.el !== 'A' ? (snap.aim.player ?? 'enemy') : null
      view.frame(snap, inkRef.current, aim, now)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      view.dispose()
      viewRef.current = null
    }
  }, [fightRef, inkRef, team])
  return (
    <div className="arena3d" aria-hidden="true">
      <canvas ref={canvasRef} />
      <div ref={headsRef} className="a3d-head-layer" />
    </div>
  )
})
