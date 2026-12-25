// Paints one of the arenas onto a canvas, once its sky photo (if it has one) is unpacked. Fights and menus both use this.
import { ARENAS } from './arenas'
import { paintArena } from './paintArena'

const photos = new Map<string, Promise<HTMLImageElement | undefined>>()

/** Unpacked off to the side, so the page doesn't stall. A photo that won't load leaves a plain sky, and is tried again next time. */
function photoOf(name: string) {
  let p = photos.get(name)
  if (!p) {
    const img = new Image()
    img.src = `/backdrops/${name}.jpg`
    p = img.decode().then(
      () => img,
      () => void photos.delete(name),
    )
    photos.set(name, p)
  }
  return p
}

/** `place`: where the horizon is for a canvas this size, and whether it's an upright phone. `live`: false once it's not wanted. */
export async function paintTo(c: HTMLCanvasElement, arena: number, place: (W: number, H: number) => { hz: number; pt: boolean }, live: () => boolean = () => true) {
  const { name, photo } = ARENAS[arena % ARENAS.length]
  const img = photo ? await photoOf(photo) : undefined
  const ctx = c.getContext('2d')
  const W = c.clientWidth
  const H = c.clientHeight
  if (!live() || !ctx || !W || !H) return false
  const k = Math.min(1.5, devicePixelRatio)
  c.width = Math.round(W * k)
  c.height = Math.round(H * k)
  ctx.setTransform(k, 0, 0, k, 0, 0)
  paintArena(name, ctx, { W, H, img, ...place(W, H) })
  return true
}
