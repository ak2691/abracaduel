// Where things stand in the 2.5D arena, and how a spell travels through its depth.

export type Box = { x: number; y: number; w: number; h: number }
export type Layout = { W: number; H: number; portrait: boolean; u: number; you: Box; foe: Box; horizon: number }

/** Your camera is in front and takes most of the screen; the opponent's window stands far away. `u` scales the HUD. */
export function layoutFor(W: number, H: number): Layout {
  const portrait = H > W
  const you = portrait ? { x: W * 0.05, y: H * 0.39, w: W * 0.9, h: H * 0.58 } : { x: W * 0.11, y: H * 0.36, w: W * 0.78, h: H * 0.61 }
  const foe = portrait ? { x: W * 0.275, y: H * 0.115, w: W * 0.45, h: H * 0.175 } : { x: W * 0.395, y: H * 0.1, w: W * 0.21, h: H * 0.19 }
  const u = portrait ? W / 430 : Math.max(0.6, Math.min(W / 1600, H / 900))
  return { W, H, portrait, u, you, foe, horizon: foe.y + foe.h * 0.75 }
}

export type Point = { x: number; y: number }

export const FAR = 5 // how many times farther away the opponent is than your own window
export const MATE = 2.2 // your teammate's window, in front of you on an upright phone (beside you and just as near everywhere else)

/** A straight flight at constant speed through depth, as keyframes. Size is 1 / distance, and the screen position
 *  follows the same rule, so a spell coming at you starts slow and small and then rushes. */
export function flight(from: Point, to: Point, away: boolean, turn: number): Keyframe[] {
  const steps = 24
  const near = away ? from : to
  const far = away ? to : from
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const dist = 1 + (FAR - 1) * (away ? t : 1 - t)
    const scale = 1 / dist
    const p = (scale - 1 / FAR) / (1 - 1 / FAR) // 1 at your window, 0 at theirs
    const x = far.x + (near.x - far.x) * p
    const y = far.y + (near.y - far.y) * p
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn}deg) scale(${scale.toFixed(4)})`, offset: t }
  })
}

/** The same flight for the real fight, between any two distances (1 at your window, FAR at theirs), so a spell parried on
 *  the way turns round from where it was. Keyframes for a box centred on its own spot. What comes at you flies straight at
 *  the middle, where your hand is, so it turns half see-through as it gets big. */
export function depthFlight(from: Point, to: Point, start: number, end: number): Keyframe[] {
  const steps = 25 // the last one only fades it out: the landing takes over from there
  const a = 1 / start
  const b = 1 / end
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const scale = 1 / (start + (end - start) * t)
    const p = Math.abs(b - a) < 1e-6 ? t : (scale - a) / (b - a)
    const x = from.x + (to.x - from.x) * p
    const y = from.y + (to.y - from.y) * p
    const seen = end < start ? 1 - 0.5 * Math.min(1, Math.max(0, (scale - 0.35) / 0.45)) : 1
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(4)})`, opacity: i === 0 ? 0.6 : i === steps ? 0 : seen, offset: t }
  })
}
