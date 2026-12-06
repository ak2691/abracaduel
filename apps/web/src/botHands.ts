// How each bot casts, not what (plans/bot-casting-personality.md, Dec 5): its rhythm between casts and its hand
// (how its drawing looks and moves on screen). Dec 6: all wobble/overshoot toned down to what a real careful or
// hurried hand does; the old values looked deliberately bad. Rhythms keep about the same average gap as before, so a bot's
// difficulty doesn't change; only its feel does.
import type { Pt01 } from './battle'

/** What the fight tells a hand: which side Tamsin is on (0 green, 1 violet), and whether the bot is rattled
 *  (Pip panicking, Rook getting sloppy: a messier line). */
export type HandCtx = { side: number; mess: boolean }

type Persona = {
  /** Multiplier on the normal gap before its next cast (average about 1). */
  rhythm: (c: HandCtx) => number
  /** Reshapes its drawing once, when the cast starts. */
  hand: (pts: Pt01[], c: HandCtx) => Pt01[]
  /** Time share of the drawing (0..1) to share of the line shown (0..1). */
  pace: (u: number, c: HandCtx) => number
}

const around = (j: number) => 1 + (Math.random() * 2 - 1) * j
const clamp01 = (u: number) => Math.max(0, Math.min(1, u))

/** A slow, low-frequency drift: an unsteady hand (rate: how quickly it wanders). */
function drift(pts: Pt01[], amp: number, rate: number) {
  let dx = 0, dy = 0, vx = 0, vy = 0
  return pts.map((p) => {
    vx = 0.85 * vx + (Math.random() - 0.5) * amp * rate
    vy = 0.85 * vy + (Math.random() - 0.5) * amp * rate
    dx = Math.max(-amp, Math.min(amp, dx + vx))
    dy = Math.max(-amp, Math.min(amp, dy + vy))
    return { x: p.x + dx, y: p.y + dy }
  })
}
/** Steadies a hand: averages out the small wobble every drawing has, keeping corners sharp. */
function steady(pts: Pt01[], n = 3) {
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p
    const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)]
    const turn = Math.abs(Math.atan2(b.y - p.y, b.x - p.x) - Math.atan2(p.y - a.y, p.x - a.x))
    if (turn > 0.5 && turn < 2 * Math.PI - 0.5) return p
    const near = pts.slice(Math.max(0, i - n), Math.min(pts.length, i + n + 1))
    return { x: near.reduce((t, q) => t + q.x, 0) / near.length, y: near.reduce((t, q) => t + q.y, 0) / near.length }
  })
}
/** Rounds every corner (Chaikin), for a soft, flowing hand. */
function round(pts: Pt01[], times = 2) {
  let out = pts
  for (let k = 0; k < times; k++) {
    const next: Pt01[] = [out[0]]
    for (let i = 0; i < out.length - 1; i++) {
      const a = out[i], b = out[i + 1]
      next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y }, { x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y })
    }
    next.push(out[out.length - 1])
    out = next
  }
  return out
}
/** Overshoots sharp corners: the line runs past the corner, then comes back (a rushed hand). */
function overshoot(pts: Pt01[], by: number) {
  const out: Pt01[] = []
  pts.forEach((p, i) => {
    out.push(p)
    const a = pts[i - 3], b = pts[i + 3]
    if (!a || !b) return
    const ux = p.x - a.x, uy = p.y - a.y, wx = b.x - p.x, wy = b.y - p.y
    const lu = Math.hypot(ux, uy), lw = Math.hypot(wx, wy)
    if (!lu || !lw || (ux * wx + uy * wy) / (lu * lw) > 0.2) return // not a sharp turn
    const s = by * (0.6 + Math.random() * 0.8)
    out.push({ x: p.x + (ux / lu) * s, y: p.y + (uy / lu) * s }, p)
  })
  return out
}
/** A showy curl after the last point (Rook signs his work). */
function flourish(pts: Pt01[]) {
  const end = pts[pts.length - 1], prev = pts[Math.max(0, pts.length - 4)]
  const a0 = Math.atan2(end.y - prev.y, end.x - prev.x)
  const curl = Array.from({ length: 14 }, (_, i) => {
    const t = (i + 1) / 14, a = a0 + t * Math.PI * 1.1, r = 0.025 * (1 - t * 0.5)
    return { x: end.x + Math.cos(a0) * 0.015 + Math.cos(a - Math.PI / 2) * r, y: end.y + Math.sin(a0) * 0.015 + Math.sin(a - Math.PI / 2) * r }
  })
  return [...pts, ...curl]
}
/** Very steady, straight strokes (Dec 6: the grid snap looked like a staircase, removed). */
const rigid = (pts: Pt01[]) => steady(pts, 6)
/** Draws in steps: quick runs with a stop between them (n stops). */
const stepped = (u: number, n: number, depth: number) => clamp01(u - (Math.sin(2 * Math.PI * u * n) / (2 * Math.PI * n)) * depth)
const smooth = (u: number) => u * u * (3 - 2 * u)

const PERSONAS: Record<string, Persona> = {
  // Old Bram: slow and steady like a metronome; now and then he nods off (a long pause). Big, wobbly strokes
  // at an even pace.
  pebble: {
    rhythm: () => (Math.random() < 0.08 ? 2.2 : 0.9 * around(0.04)),
    hand: (p) => drift(p, 0.012, 0.25),
    pace: (u) => u,
  },
  // Pip: bursts of casts, then a stall. Fast, messy strokes that overshoot the corners; rushes the start and
  // slows at the end. Panicking: even messier.
  ember: {
    rhythm: () => (Math.random() < 0.65 ? 0.5 * around(0.15) : 1.85 * around(0.15)),
    hand: (p, c) => drift(overshoot(p, c.mess ? 0.035 : 0.02), c.mess ? 0.008 : 0.005, 0.6),
    pace: (u) => 1 - (1 - u) ** 1.8,
  },
  // Miss Hollis: even, measured casts. Neat, precise lines, with a small stop at each corner.
  frost: {
    rhythm: () => around(0.06),
    hand: (p) => steady(p),
    pace: (u) => stepped(u, 4, 0.8),
  },
  // Brother Alden: calm and unhurried. Smooth, rounded strokes that ease in and out.
  cleric: {
    rhythm: () => around(0.12),
    hand: (p) => round(steady(p), 3),
    pace: smooth,
  },
  // Morwen: teasing, starting and stopping. Graceful, slightly curved lines drawn in uneven runs.
  hexer: {
    rhythm: () => (Math.random() < 0.3 ? 0.55 : 1.2) * around(0.1),
    hand: (p) => drift(round(p, 1), 0.006, 0.4),
    pace: (u) => clamp01(u - Math.sin(2 * Math.PI * u * 2.5) * 0.07),
  },
  // Master Ito: long pauses, then a cast exactly when it's due. Slow, calm, perfect lines.
  tide: {
    rhythm: () => (Math.random() < 0.3 ? 1.8 : 0.66) * around(0.03),
    hand: (p) => steady(p, 5),
    pace: smooth,
  },
  // Nyx: silent gaps, then sudden bursts. Sharp, jittery lines that appear almost at once.
  zealot: {
    rhythm: () => (Math.random() < 0.5 ? 0.5 : 1.5) * around(0.1),
    hand: (p) => drift(p, 0.004, 1),
    pace: (u) => u ** 0.45,
  },
  // Proctor Vell: strict, regular beats. Square, rigid strokes in hard steps.
  warden: {
    rhythm: () => around(0.03),
    hand: rigid,
    pace: (u) => stepped(u, 5, 1),
  },
  // Rook: showy and uneven. Fast lines with a flourish at the end; sloppy when he's losing.
  adept: {
    rhythm: () => around(0.3),
    hand: (p, c) => flourish(c.mess ? drift(overshoot(p, 0.025), 0.007, 0.6) : drift(p, 0.004, 0.6)),
    pace: (u) => u ** 0.7,
  },
  // Gideon: very still, then instant. Short, sharp, minimal lines: nothing shows for a moment, then it's done.
  magus: {
    rhythm: () => around(0.1),
    hand: (p) => steady(p, 4),
    pace: (u) => (u < 0.3 ? 0 : clamp01(((u - 0.3) / 0.7) ** 0.55)),
  },
  // Tamsin: two sides. Green: flowing and rounded, calm beats. Violet: sharp and quick, in bursts.
  archmage: {
    rhythm: (c) => (c.side ? (Math.random() < 0.5 ? 0.6 : 1.4) : around(0.08)),
    hand: (p, c) => (c.side ? drift(overshoot(p, 0.015), 0.004, 1) : round(steady(p), 2)),
    pace: (u, c) => (c.side ? u ** 0.6 : smooth(u)),
  },
  // Lady Glass: cold and exact. Clean, glassy lines, drawn smoothly with a hesitation near the start.
  lich: {
    rhythm: () => around(0.08),
    hand: (p) => steady(p, 4),
    pace: (u) => clamp01(smooth(u) - Math.max(0, 0.08 - Math.abs(u - 0.15)) * 1.5),
  },
  // The Archwizard: calm and flawless. Perfect lines, unhurried, even.
  ascendant: {
    rhythm: () => around(0.05),
    hand: (p) => round(steady(p, 5), 1),
    pace: smooth,
  },
}

export const personaOf = (id: string): Persona | undefined => PERSONAS[id]
