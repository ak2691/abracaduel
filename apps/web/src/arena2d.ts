// The fight's canvas overlay: the opponent's drawing, live on their half. Spells, impacts and statuses are SVG
// (effects2d.tsx, classFx2d.tsx); familiars sit on the power chips (SpellHud.tsx).
import type { OppCast } from './battle'

export function drawCast(
  ctx: CanvasRenderingContext2D,
  cast: OppCast | null | undefined,
  fx: number,
  fy: number,
  fw: number,
  fh: number,
  thick = 1, // line width, thinner in a small window
) {
  if (!cast || cast.points.length < 2) return
  // Their whole view, shown whole. The size and place depend only on the two windows, never on the drawing, so the
  // line never zooms or slides while it grows (Dec 22: it used to shrink to fit).
  const aspect = cast.view.aspect || 1
  const dw = Math.min(fw, fh * aspect)
  const dh = dw / aspect
  const ox = fx + (fw - dw) / 2
  const oy = fy + (fh - dh) / 2

  ctx.save()
  ctx.beginPath()
  ctx.rect(fx, fy, fw, fh)
  ctx.clip()

  ctx.beginPath()
  for (let i = 0; i < cast.points.length; i++) {
    const px = ox + cast.points[i].x * dw
    const py = oy + cast.points[i].y * dh
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Soft outer glow + crisp colored stroke + bright core
  ctx.lineWidth = 12 * thick
  ctx.strokeStyle = cast.color
  ctx.globalAlpha = 0.28
  ctx.stroke()

  ctx.lineWidth = 5.5 * thick
  ctx.globalAlpha = 0.95
  ctx.stroke()

  ctx.lineWidth = 2.2 * thick
  ctx.strokeStyle = '#ffffff'
  ctx.globalAlpha = 0.85
  ctx.stroke()

  ctx.restore()
}

/** One animation frame: each other player's drawing inside their own window (`.duel-side[data-fid]`). */
export function drawArena2D(ctx: CanvasRenderingContext2D, w: number, h: number, casts: Record<string, OppCast | null>, panes: Iterable<HTMLElement>) {
  ctx.clearRect(0, 0, w, h)
  for (const el of panes) {
    const id = el.dataset.fid!
    const cast = casts[id]
    if (!cast || id === 'player') continue
    const pw = el.offsetWidth
    const ph = el.offsetHeight
    const side = Math.min(36, pw * 0.05)
    const top = ph < 300 ? 44 : 72 // clear of their health bar
    drawCast(ctx, cast, el.offsetLeft + side, el.offsetTop + top, pw - side * 2, ph - top - Math.min(30, ph * 0.05))
  }
}
