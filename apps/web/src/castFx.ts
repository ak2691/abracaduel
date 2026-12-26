// Your own casting, drawn on the camera overlay (camera pixels): your line, the finished drawing pulled into your palm,
// the ring of a readied spell, a super's ki, a landed parry's glow, and what's written on your hand. Everything is a plain
// function of time: nothing is kept per particle, no filters, and never more than 14 particles.
import type { Pt } from './shapes'
import { COMBO, chargeInfo } from './spells'
import { HAND_ICONS, HAND_WORDS, type HandState } from './statusIcons'

type Ctx = CanvasRenderingContext2D
type Spot = { x: number; y: number }

/** How long a finished drawing takes to reach your palm. Shows only: the spell can be thrown from the moment it's ready. */
export const PULL_IN_MS = 300
/** A valid drawing waits this long, whole, for the fight to say it's ready (online: a round trip). */
export const READY_WAIT_MS = 600
/** A failed drawing greys and fades where it was. It never moves: only a spell that worked goes to your hand. */
export const FIZZLE_FADE_MS = 700
const PULL_POINTS = 64
const FLARE_MS = 260
const MERGE_MS = 520

// Where your casting hand is, as fractions of your window as you see it: spells leave from there (effects2d.tsx).
let spot: (Spot & { t: number }) | null = null
export const setHandSpot = (x: number, y: number, t: number) => {
  spot = { x, y, t }
}
/** Null when the hand hasn't been seen lately. Kept off the very edge, so a throw is always on screen. */
export function handSpot(now: number): Spot | null {
  if (!spot || now - spot.t > 700) return null
  const k = (v: number) => Math.max(0.08, Math.min(0.92, v))
  return { x: k(spot.x), y: k(spot.y) }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

function glow(ctx: Ctx, at: Spot, r: number, color: string, alpha: number) {
  const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.length === 7 ? `${color}00` : 'transparent')
  ctx.globalAlpha = alpha
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(at.x, at.y, r, 0, 2 * Math.PI)
  ctx.fill()
}

/** The drawing on its way into the palm, `k` 0..1. The end you drew last goes in first and the rest follows it, like a
 *  thread being reeled in. A combo comes in as two threads, one per element, that twist together at the hand. */
export function drawPullIn(ctx: Ctx, pts: Pt[], colors: string[], k: number, to: Spot, W: number) {
  const n = Math.min(PULL_POINTS, pts.length)
  if (n < 2) return
  const size = 1 - 0.55 * k
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  colors.forEach((color, c) => {
    const twist = colors.length > 1 ? (c ? -0.3 : 0.3) : 0.12
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      const p = pts[Math.round(u * (pts.length - 1))]
      const e = clamp01(k * 1.6 - (1 - u) * 0.6)
      const s = e * e * (3 - 2 * e)
      const dx = to.x - p.x
      const dy = to.y - p.y
      const side = Math.sin(s * Math.PI) * twist
      const x = p.x + dx * s - dy * side
      const y = p.y + dy * s + dx * side
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    }
    ctx.strokeStyle = color
    ctx.globalAlpha = 0.45
    ctx.lineWidth = Math.max(10, 0.024 * W) * size
    ctx.stroke()
    ctx.strokeStyle = colors.length > 1 ? color : '#ffffff'
    ctx.globalAlpha = 1
    ctx.lineWidth = Math.max(4, 0.009 * W) * size
    ctx.stroke()
  })
  ctx.restore()
}

/** The circle of a readied spell. `pull` 0..1: how far the drawing has come in (the ring is there from the start, faint,
 *  so you always know you can throw). `age`: ms since it all arrived. A combo's ring starts as its two halves. */
export function drawReadyRing(ctx: Ctx, at: Spot, r: number, color: string, mix: string[] | undefined, pull: number, age: number, W: number) {
  const flare = pull < 1 ? 0 : clamp01(1 - age / FLARE_MS)
  ctx.save()
  if (flare > 0) glow(ctx, at, r * 1.25, color, 0.45 * flare)
  const R = r * (1 + 0.16 * flare)
  const merge = mix?.length === 2 ? (pull < 1 ? 0 : clamp01(age / MERGE_MS)) : 1
  const ring = (stroke: string, a0: number, a1: number, alpha: number) => {
    if (alpha <= 0) return
    ctx.beginPath()
    ctx.arc(at.x, at.y, R, a0, a1)
    ctx.strokeStyle = stroke
    ctx.lineWidth = Math.max(12, 0.018 * W)
    ctx.globalAlpha = 0.3 * alpha
    ctx.stroke()
    ctx.lineWidth = Math.max(5, 0.007 * W)
    ctx.globalAlpha = alpha
    ctx.stroke()
  }
  const shown = 0.35 + 0.65 * pull
  if (merge < 1) {
    const a = (pull + (pull < 1 ? 0 : age / MERGE_MS)) * Math.PI * 1.5
    ring(mix![0], a, a + Math.PI * 0.94, shown * (1 - merge))
    ring(mix![1], a + Math.PI, a + Math.PI * 1.94, shown * (1 - merge))
  }
  ring(color, 0, 2 * Math.PI, merge < 1 ? shown * merge : shown)
  ctx.restore()
}

/** A super's ki, `k` 0..1 through the hold. A few streaks of the spell's colour drawn into the hand, more and faster as
 *  it fills. Full: it all goes calm, and a handful just circle the hand. */
export function drawKi(ctx: Ctx, at: Spot, r: number, color: string, k: number, now: number, W: number) {
  const full = k >= 1
  ctx.save()
  ctx.lineCap = 'round'
  glow(ctx, at, r * (1.5 + 0.5 * k), color, 0.12 + 0.2 * k)
  const n = full ? 8 : 6 + Math.round(8 * k)
  const wide = Math.max(2.5, 0.0045 * W)
  for (let i = 0; i < n; i++) {
    let a = i * 2.399 // the golden angle: even all round, whatever the count
    let d: number
    let len: number
    let alpha: number
    if (full) {
      a = (i / n) * 2 * Math.PI + now / 700
      d = r * 1.4
      len = r * 0.42
      alpha = 0.9
    } else {
      const p = (now / 850 + i * 0.37) % 1
      a += p * 0.7
      d = r * (2.8 - 1.7 * p * p)
      len = r * (0.25 + 0.6 * p)
      alpha = Math.min(1, p * 4) * (0.45 + 0.5 * k)
    }
    // A sliver of light: a bright head, tapering off behind it (outward as it's drawn in, back along the circle at full).
    const hx = at.x + Math.cos(a) * d
    const hy = at.y + Math.sin(a) * d
    const back = full ? a - Math.PI / 2 - 0.2 : a
    const c = Math.cos(back)
    const s = Math.sin(back)
    const sliver = (w: number, l: number) => {
      ctx.beginPath()
      ctx.moveTo(hx - s * w, hy + c * w)
      ctx.lineTo(hx + c * l, hy + s * l)
      ctx.lineTo(hx + s * w, hy - c * w)
      ctx.arc(hx, hy, w, back - Math.PI / 2, back + Math.PI / 2, true)
      ctx.fill()
    }
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    sliver(wide, len)
    ctx.fillStyle = '#ffffff'
    sliver(wide * 0.5, len * 0.55)
  }
  ctx.restore()
}

export const PARRY_GLOW_MS = 380
/** A landed parry: a soft glow of the caught spell's colour in the palm and one thin ring opening out of it.
 *  Kept dim on purpose (never white, never the whole screen): it's seen many times a fight. */
export function drawParryGlow(ctx: Ctx, at: Spot, r: number, color: string, k: number, W: number) {
  const left = (1 - k) * (1 - k)
  ctx.save()
  glow(ctx, at, r * 1.5, color, 0.42 * left)
  ctx.beginPath()
  ctx.arc(at.x, at.y, r * (0.9 + 0.8 * (1 - left)), 0, 2 * Math.PI)
  ctx.strokeStyle = color
  ctx.globalAlpha = 0.65 * left
  ctx.lineWidth = Math.max(3, 0.006 * W)
  ctx.stroke()
  ctx.restore()
}

/** Your line, and a finished one while it waits or fades. */
export function drawStroke(ctx: Ctx, pts: Pt[], color: string, alpha: number, W: number) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.lineWidth = Math.max(10, 0.022 * W)
  ctx.strokeStyle = color
  ctx.globalAlpha = alpha * 0.35
  ctx.stroke()
  ctx.lineWidth = Math.max(4, 0.009 * W)
  ctx.strokeStyle = '#ffffff'
  ctx.globalAlpha = alpha
  ctx.stroke()
  ctx.restore()
}

// ---- Written on the hand. The canvas is mirrored on screen, so each of these flips itself back. `font`: the title font.

const ICON_PATHS: Partial<Record<HandState, Path2D>> = {}
const handIcon = (k: HandState) => (ICON_PATHS[k] ??= new Path2D(HAND_ICONS[k]))

/** You can't act: a ring round the palm (`at`) drains as the timer, from `peak` ms, with the cause's symbol in the middle
 *  and its name (or `why`) under it. */
export function drawCantAct(ctx: Ctx, at: Spot, state: { k: HandState; ms: number }, peak: number, why: string | null, font: string, W: number) {
  const r = 0.065 * W
  ctx.save()
  ctx.translate(at.x, at.y)
  ctx.scale(-1, 1)
  ctx.fillStyle = 'rgba(20, 16, 40, 0.72)'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, 2 * Math.PI)
  ctx.fill()
  ctx.lineWidth = Math.max(4, 0.012 * W)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  ctx.stroke()
  const f = Math.min(1, state.ms / peak)
  ctx.strokeStyle = state.k === 'recover' ? '#6be38a' : '#ff6b6b'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + f * 2 * Math.PI)
  ctx.stroke()
  const k = (r * 1.15) / 24
  ctx.scale(k, k)
  ctx.translate(-12, -12)
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff'
  ctx.stroke(handIcon(state.k))
  ctx.restore()
  const word = why || HAND_WORDS[state.k]
  if (!word) return
  ctx.save()
  ctx.translate(at.x, at.y + r + 0.03 * W)
  ctx.scale(-1, 1)
  ctx.font = `${Math.round(0.032 * W)}px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = Math.max(3, 0.007 * W)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#000'
  ctx.strokeText(word, 0, 0)
  ctx.fillStyle = '#fff'
  ctx.fillText(word, 0, 0)
  ctx.restore()
}

/** Building a combo: "Combo" (then the combo's name) and two letter pips, above the hand (`top`: its highest point). */
export function drawComboPips(ctx: Ctx, x: number, top: number, charge: string, mix: string[], font: string, W: number) {
  const word = charge === COMBO ? 'Combo' : chargeInfo(charge).name
  const fs = Math.round(Math.max(15, 0.03 * W))
  const pr = fs * 0.62
  ctx.save()
  ctx.font = `${fs}px ${font}`
  const tw = ctx.measureText(word).width
  const gap = fs * 0.35
  const total = tw + gap + pr * 4 + gap * 0.6
  ctx.translate(x, Math.max(fs, top - fs * 1.1))
  ctx.scale(-1, 1)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(3, 0.006 * W)
  ctx.strokeStyle = '#000'
  ctx.strokeText(word, -total / 2, 0)
  ctx.fillStyle = charge === COMBO ? '#fff' : chargeInfo(charge).color
  ctx.fillText(word, -total / 2, 0)
  ctx.textAlign = 'center'
  ctx.font = `${Math.round(pr * 1.15)}px ${font}`
  ctx.lineWidth = 2
  for (let i = 0; i < 2; i++) {
    const px = -total / 2 + tw + gap + pr + i * (pr * 2 + gap * 0.6)
    const e = mix[i]
    ctx.beginPath()
    ctx.arc(px, 0, pr, 0, 2 * Math.PI)
    if (e) {
      ctx.fillStyle = chargeInfo(e).color
      ctx.fill()
      ctx.strokeStyle = '#000'
      ctx.stroke()
      ctx.fillStyle = '#0d0b19'
      ctx.fillText(e, px, pr * 0.08)
    } else {
      ctx.setLineDash([4, 3])
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'
      ctx.stroke()
      ctx.setLineDash([])
    }
  }
  ctx.restore()
}

/** A parry just landed: "Parried" and the like over the palm, where you're looking. */
export function drawParryText(ctx: Ctx, at: Spot, text: string, font: string, outline: number, W: number) {
  ctx.save()
  ctx.translate(at.x, at.y)
  ctx.scale(-1, 1)
  ctx.font = `${Math.round(0.045 * W)}px ${font}`
  ctx.lineJoin = 'round'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = outline
  ctx.strokeStyle = '#000000'
  ctx.strokeText(text, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}
