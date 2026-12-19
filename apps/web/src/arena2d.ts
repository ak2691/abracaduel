// The fight's canvas overlay: the opponent's drawing, live on their half. Spells, impacts and statuses are SVG
// (effects2d.tsx, classFx2d.tsx); familiars sit on the power chips (SpellHud.tsx).
import type { OppCast, Snapshot } from './battle'

function drawEnemyDrawing(
  ctx: CanvasRenderingContext2D,
  cast: OppCast | null | undefined,
  fx: number,
  fy: number,
  fw: number,
  fh: number,
) {
  if (!cast || cast.points.length < 2) return
  const aspect = cast.view.aspect || 1
  const boxAspect = fw / Math.max(1, fh)
  let dw = fw
  let dh = fh
  if (cast.view.fit === 'contain') {
    if (boxAspect > aspect) dw = fh * aspect
    else dh = fw / aspect
  } else {
    if (boxAspect > aspect) dh = fw / aspect
    else dw = fh * aspect
  }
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
  ctx.lineWidth = 12
  ctx.strokeStyle = cast.color
  ctx.globalAlpha = 0.28
  ctx.stroke()

  ctx.lineWidth = 5.5
  ctx.globalAlpha = 0.95
  ctx.stroke()

  ctx.lineWidth = 2.2
  ctx.strokeStyle = '#ffffff'
  ctx.globalAlpha = 0.85
  ctx.stroke()

  ctx.restore()
}

/** One animation frame. */
export function drawArena2D(ctx: CanvasRenderingContext2D, w: number, h: number, v: Snapshot) {
  ctx.clearRect(0, 0, w, h)
  // Their blank half: the top on a phone held upright, the right side otherwise.
  if (h > w && w <= 720) drawEnemyDrawing(ctx, v.enemyCast, 24, 68, w - 48, h * 0.5 - 92)
  else drawEnemyDrawing(ctx, v.enemyCast, w * 0.5 + 36, 84, w * 0.5 - 72, h - 120)
}
