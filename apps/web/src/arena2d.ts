// Another player's drawing, on a canvas (arena25/Stage.tsx puts one inside each window).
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
