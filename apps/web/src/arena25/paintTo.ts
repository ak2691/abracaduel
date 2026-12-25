// Paints one of the arenas onto a canvas. Fights and menus both use this.
import { ARENAS } from './arenas'
import { paintArena } from './paintArena'

/** `place`: where the horizon is for a canvas this size, and whether it's an upright phone (`vx`: where the floor runs back to). False when the canvas isn't on screen. */
export function paintTo(c: HTMLCanvasElement, arena: number, place: (W: number, H: number) => { hz: number; pt: boolean; vx?: number }) {
  const ctx = c.getContext('2d')
  const W = c.clientWidth
  const H = c.clientHeight
  if (!ctx || !W || !H) return false
  const k = Math.min(1.5, devicePixelRatio)
  c.width = Math.round(W * k)
  c.height = Math.round(H * k)
  ctx.setTransform(k, 0, 0, k, 0, 0)
  paintArena(ARENAS[arena % ARENAS.length], ctx, { W, H, ...place(W, H) })
  return true
}
