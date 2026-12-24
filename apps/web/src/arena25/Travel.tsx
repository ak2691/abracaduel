// 2.5D: a called familiar or a planted rune leaves the caster's hand and travels to its place beside the window.
import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { FamiliarFace } from '../classFx2d'
import { handSpot } from '../castFx'
import { ENCHANTER_CHARGES, ENCHANTER_SHAPE, type EnchanterId, type FamiliarId } from '../classes'
import { SHAPE_PATHS } from '../shapePaths'

const TRAVEL_MS = 720
const BIG = 0.36 // the travelling art is drawn large and shown at this size once it stands in its place

/** How each one moves on top of the straight line. `u`: 0 at the hand, 1 in its place. Returns the lift (in its own
 *  sizes, up is negative) and the tilt in degrees; both are 0 at the end. */
type Gait = (u: number) => [lift: number, tilt: number]
const GAIT: Record<FamiliarId, Gait> = {
  wolf: (u) => [-0.55 * Math.abs(Math.sin(u * 3 * Math.PI)), 9 * Math.sin(u * 6 * Math.PI)], // three bounds
  dragon: (u) => [-0.9 * Math.sin(u * Math.PI), -16 * Math.sin(u * 2 * Math.PI)], // one wide sweep
  golem: (u) => [-0.22 * Math.abs(Math.sin(u * 4 * Math.PI)), 5 * Math.sin(u * 4 * Math.PI)], // heavy steps
  fairy: (u) => [-0.4 * Math.sin(u * 5 * Math.PI) * (1 - u * 0.5), 12 * Math.sin(u * 5 * Math.PI)], // a flutter
  raven: (u) => [-1.1 * Math.sin(u * Math.PI) * (1 - u), 22 * Math.sin(u * Math.PI)], // up, then a dive
}

const RUNE_GAIT: Gait = (u) => [-0.7 * Math.sin(u * Math.PI), -14 * Math.sin(u * Math.PI)] // tossed over in one arc

/** Flies `el`, which rests exactly over `place`, there from the hand. `place` bounces as it lands. Null: nothing to measure. */
function fly(el: HTMLElement, place: Element, mine: boolean, gait: Gait, land: () => void): Animation | null {
  const side = place.closest('.duel-side')?.getBoundingClientRect()
  if (!side) return null
  const box = place.getBoundingClientRect()
  // Yours leaves your palm. Theirs starts at the middle of their window, where they draw.
  const palm = (mine && handSpot(performance.now())) || { x: 0.5, y: 0.55 }
  const dx = side.left + side.width * palm.x - (box.left + box.width / 2)
  const dy = side.top + side.height * palm.y - (box.top + box.height / 2)
  const size = el.offsetWidth
  const steps = 24
  const frames = Array.from({ length: steps + 1 }, (_, i) => {
    const u = i / steps
    const left = 1 - u * u * (3 - 2 * u) // of the way still to go
    const [lift, tilt] = gait(u)
    const grow = Math.min(1, u / 0.25) // out of the hand
    const scale = (0.25 + 0.6 * grow) * (1 - u) + BIG * u
    return { transform: `translate(${(dx * left).toFixed(1)}px, ${(dy * left + lift * size * scale).toFixed(1)}px) rotate(${(tilt * (1 - u)).toFixed(1)}deg) scale(${scale.toFixed(3)})`, opacity: i ? 1 : 0, offset: u }
  })
  const go = el.animate(frames, { duration: TRAVEL_MS, fill: 'both' })
  go.onfinish = () => {
    land()
    place.animate([{ scale: 0.8 }, { scale: 1.16, offset: 0.45 }, { scale: 1 }], { duration: 220, easing: 'ease-out' })
  }
  return go
}

/** Sits inside the familiar's own chip, so it always ends exactly there, even if the pack shifts on the way. */
export const Travel = memo(function Travel({ id, mine, onDone }: { id: FamiliarId; mine: boolean; onDone: () => void }) {
  const ref = useRef<HTMLSpanElement>(null)
  const done = useRef(onDone)
  useLayoutEffect(() => {
    done.current = onDone
  })
  useLayoutEffect(() => {
    const el = ref.current
    const chip = el?.parentElement
    const go = el && chip ? fly(el, chip, mine, GAIT[id], () => done.current()) : null
    if (!go) return done.current()
    return () => go.cancel()
  }, [id, mine])
  return (
    <span ref={ref} className="travel25" aria-hidden="true">
      <i />
      <FamiliarFace id={id} />
    </span>
  )
})

/** A rune on its way to the chain. It hangs off the chain, not its crystal: a crystal is redrawn when one ahead of it
 *  breaks, which would start the trip again. `at`: which crystal it's going to (a new one, or the one it's fused into). */
export const RuneTravel = memo(function RuneTravel({ id, at, mine, onDone }: { id: EnchanterId; at: number; mine: boolean; onDone: () => void }) {
  const ref = useRef<HTMLSpanElement>(null)
  const done = useRef(onDone)
  useLayoutEffect(() => {
    done.current = onDone
  })
  useLayoutEffect(() => {
    const el = ref.current
    const chain = el?.parentElement
    const node = chain?.querySelectorAll<HTMLElement>('.sigil-node')[at]
    if (!el || !chain || !node) return done.current()
    const c = chain.getBoundingClientRect()
    const n = node.getBoundingClientRect()
    // Measured from the chain's end, where new runes go: that spot holds still when one at the front breaks on the way.
    el.style.right = `${c.right - n.left - n.width / 2}px`
    el.style.bottom = `${c.bottom - n.top - n.height / 2}px`
    const go = fly(el, node, mine, RUNE_GAIT, () => done.current())
    if (!go) return done.current()
    return () => go.cancel()
  }, [at, mine])
  return (
    <span ref={ref} className="travel25 rune" style={{ '--el': ENCHANTER_CHARGES[id].color } as CSSProperties} aria-hidden="true">
      <i />
      <svg viewBox="-4 -4 48 48">
        <path d={SHAPE_PATHS[ENCHANTER_SHAPE[id]]} className="edge" />
        <path d={SHAPE_PATHS[ENCHANTER_SHAPE[id]]} className="core" />
      </svg>
    </span>
  )
})
