// A health bar's shake, and why a fighter can't act. The spells themselves are in effects2d.tsx and classFx2d.tsx.
import { useEffect, useRef, type RefObject } from 'react'
import type { Bolt, CombatView, Fid, Side } from './combat'
import type { HandState } from './statusIcons'

const SHAKE = { light: { px: 3, ms: 160 }, heavy: { px: 7, ms: 340 }, signature: { px: 11, ms: 650 } }

/** Shake the health bar of whoever a spell lands on (Earth shakes up and down).
 *  `local`: bolt times are on this page's clock (online too: online.ts converts them), so a flight counts from its throw. */
export function useShake(bolts: Bolt[], refs: Record<Side, RefObject<HTMLDivElement | null>>, local = true) {
  const done = useRef(new Set<number>())
  useEffect(() => {
    for (const b of bolts) {
      if (done.current.has(b.id)) continue
      if ((b.kind === 'counter' || b.hpMax) && !b.landed) continue // wait to see if it hits (a Glacier can break on the way)
      done.current.add(b.id)
      if (b.iceAt) continue // it ends on a Glacier's ice
      if (b.kind !== 'hit' && b.kind !== 'counter') continue
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) continue // index.css can't reach animate()
      const target = b.from === 'player' ? 'enemy' : 'player'
      const { px, ms } = SHAKE[b.tier]
      const half = refs[target].current
      const el = half?.parentElement?.querySelector(`[data-fid="${b.to}"] .hp-bar`) ?? half?.querySelector('.hp-bar')
      const vert = b.el === 'E'
      const at = (k: number) => (vert ? `translate(0, ${k * px}px)` : `translate(${k * px}px, ${k * px * 0.35}px)`)
      el?.animate(
        [0, -1, 0.8, -0.6, 0.4, -0.2, 0].map((k) => ({ transform: at(k) })),
        { duration: ms, delay: b.landed ? 0 : Math.max(0, b.fly - (local ? performance.now() - b.t : 0)), easing: 'ease-out' },
      )
    }
  }, [bolts, refs, local])
}

/** Why a fighter can't act right now, and for how long (null = free). Your own shows on your hand. */
export function canActState(view: CombatView, side: Fid, whiff = false): { k: HandState; ms: number } | null {
  const locked = view.locked?.[side] ?? 0
  if (locked > 0) return { k: whiff ? 'whiffed' : 'interrupted', ms: locked }
  if (view.silenced[side] > 0) return { k: 'silenced', ms: view.silenced[side] }
  if ((view.staggered?.[side] ?? 0) > 0) return { k: 'staggered', ms: view.staggered[side] }
  if ((view.dry?.[side] ?? 0) > 0) return { k: 'dry', ms: view.dry![side] }
  if (view.fizzled[side] > 0) return { k: 'fizzled', ms: view.fizzled[side] }
  if ((view.recover?.[side] ?? 0) > 0) return { k: 'recover', ms: view.recover[side] }
  return null
}
