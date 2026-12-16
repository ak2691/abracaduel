// Dec 16: your teammate's card in 2v2 (brought back from the 2D fight view of Nov 28). A small live view of what
// they're drawing, in their spell's colour, with the spell's name once it's ready. The frame flashes red when
// they're hit. Desktop: under their health bar. Phone: a small box at the bottom left, clear of the foes.
import { useRef } from 'react'
import type { OppCast } from './battle'

const HIT_FLASH_MS = 450

/** `hitId`: the newest damage number on them (a new one means a hit, even on Training's endless health). */
export function TeamInk({ cast, hp, hitId, now }: { cast: OppCast | null; hp: number; hitId: number; now: number }) {
  const last = useRef({ hp, hitId, hitAt: -1e9 })
  if (hp < last.current.hp || hitId !== last.current.hitId) last.current.hitAt = now
  last.current.hp = hp
  last.current.hitId = hitId
  const hit = now - last.current.hitAt < HIT_FLASH_MS
  const a = cast?.view.aspect ?? 16 / 9
  const w = Math.round(a * 100)
  const pts = cast?.points ?? []
  const label = cast ? (cast.phase === 'ready' && cast.name ? cast.name : cast.el !== '?' ? cast.el : '') : ''
  return (
    <div className={`team-ink ${hit ? 'hit' : ''} ${cast ? 'on' : ''}`} style={{ '--c': cast?.color ?? '#8c8aa0' } as React.CSSProperties} aria-hidden>
      <svg viewBox={`0 0 ${w} 100`} preserveAspectRatio={cast?.view.fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}>
        {pts.length > 1 && (
          <polyline points={pts.map((p) => `${(p.x * w).toFixed(1)},${(p.y * 100).toFixed(1)}`).join(' ')} fill="none" stroke="var(--c)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
      {label && <b>{label}</b>}
    </div>
  )
}
