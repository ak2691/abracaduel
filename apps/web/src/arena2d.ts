// The fight's canvas overlay: the opponent's drawing, live on their half. Spells, impacts and statuses are SVG
// (effects2d.tsx, classFx2d.tsx); familiars sit on the power chips (SpellHud.tsx).
import type { OppCast, Snapshot } from './battle'
import type { TeamSnapshot } from './team'

const FIT = 14 // px kept between a drawing and its window's edge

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
  // Their window may have another shape than yours: never cut a drawing off. Shrink and slide it until it all shows.
  let x0 = 1
  let y0 = 1
  let x1 = 0
  let y1 = 0
  for (const p of cast.points) {
    if (p.x < x0) x0 = p.x
    if (p.x > x1) x1 = p.x
    if (p.y < y0) y0 = p.y
    if (p.y > y1) y1 = p.y
  }
  const k = Math.min(1, (fw - 2 * FIT) / Math.max(1, (x1 - x0) * dw), (fh - 2 * FIT) / Math.max(1, (y1 - y0) * dh))
  dw *= k
  dh *= k
  const inside = (o: number, lo: number, hi: number, at: number, size: number) => Math.max(at + FIT - lo, Math.min(at + size - FIT - hi, o))
  const ox = inside(fx + (fw - dw) / 2, x0 * dw, x1 * dw, fx, fw)
  const oy = inside(fy + (fh - dh) / 2, y0 * dh, y1 * dh, fy, fh)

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

/** One animation frame: each other player's drawing inside their own window (`.duel-side[data-fid]`). */
export function drawArena2D(ctx: CanvasRenderingContext2D, w: number, h: number, v: Snapshot, panes: Iterable<HTMLElement>) {
  ctx.clearRect(0, 0, w, h)
  const casts = (v as Partial<TeamSnapshot>).casts
  for (const el of panes) {
    const id = el.dataset.fid!
    const cast = casts?.[id] ?? (id === 'enemy' ? v.enemyCast : null)
    if (!cast || id === 'player') continue
    const pw = el.offsetWidth
    const ph = el.offsetHeight
    const side = Math.min(36, pw * 0.05)
    const top = ph < 300 ? 44 : 72 // clear of their health bar
    drawEnemyDrawing(ctx, cast, el.offsetLeft + side, el.offsetTop + top, pw - side * 2, ph - top - Math.min(30, ph * 0.05))
  }
}
