// Where things stand in the 2.5D arena, and how a spell travels through its depth.

/** Where the arena is painted from. `horizon`: right behind the opponents, so the floor ends where they stand. `vanish`: the
 *  spot across the screen the floor runs back to. Sideways you look over your own shoulder (duel25.css), so it's behind the
 *  opponents, off to their side; `left`: your seat is the left one. */
export function layoutFor(W: number, H: number, left = true) {
  const portrait = H > W
  return portrait ? { portrait, horizon: H * 0.246, vanish: W / 2 } : { portrait, horizon: H * 0.31, vanish: W * (left ? 0.78 : 0.22) }
}

export type Point = { x: number; y: number }

export const FAR = 3.5 // how many times farther away the opponent is than your own window (5 kept spells over theirs for most of the flight, then they jumped at you)
export const MATE = 2 // your teammate's small window on an upright phone (beside you and just as near everywhere else)

/** A straight flight at constant speed through depth, between any two distances (1 at your window, FAR at theirs), so a spell
 *  parried on the way turns round from where it was. Size is 1 / distance and the position follows the same rule: a spell
 *  coming at you starts slow and small, then rushes. Keyframes for a box centred on its own spot. What comes at you flies
 *  straight at the middle, where your hand is, so it turns half see-through as it gets big. `bend`: how far
 *  sideways it swings halfway, and how much of the way (0..1) it had already gone when this flight began. */
export function depthFlight(from: Point, to: Point, start: number, end: number, bend = { by: 0, done: 0 }): Keyframe[] {
  const steps = 25 // the last one only fades it out: the landing takes over from there
  const a = 1 / start
  const b = 1 / end
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const scale = 1 / (start + (end - start) * t)
    const p = Math.abs(b - a) < 1e-6 ? t : (scale - a) / (b - a)
    const x = from.x + (to.x - from.x) * p + bend.by * Math.sin(Math.PI * (bend.done + (1 - bend.done) * p))
    const y = from.y + (to.y - from.y) * p
    const seen = end < start ? 1 - 0.5 * Math.min(1, Math.max(0, (scale - 0.35) / 0.45)) : 1
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(4)})`, opacity: i === 0 ? 0.6 : i === steps ? 0 : seen, offset: t }
  })
}
