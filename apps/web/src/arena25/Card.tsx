// A player's window as a character: class-coloured frame with an eye on each top corner, name and health between them.
import type { CSSProperties, ReactNode, Ref } from 'react'
import type { ClassId } from '../classes'
import { Eye } from './Eye'
import { frameStyle, type Look, type Mood } from './faces'
import type { Box } from './layout'

type Props = { box: Box; u: number; cls: ClassId; foe?: boolean; name: string; hp: number; mood: Mood; look: Look; ref?: Ref<HTMLDivElement>; children: ReactNode }

/** `ref` is the part that gets knocked about; the idle sway is on its parent, so the two never fight. */
export function Card({ box, u, cls, foe, name, hp, mood, look, ref, children }: Props) {
  const eye = Math.max(28 * u, Math.min(box.w * 0.15, 60 * u))
  const vars = { left: box.x, top: box.y, width: box.w, height: box.h, '--eye': `${eye}px`, ...frameStyle(cls) } as CSSProperties
  return (
    <div className={`card25 ${foe ? 'foe' : 'you'} mood-${mood}`} style={vars}>
      <div className="card25-body" ref={ref}>
        <div className="card25-frame" />
        <div className="card25-view">
          {children}
          {(mood === 'hurt' || mood === 'low') && (
            <svg className="card25-cracks" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d="M100 14L88 24L91 36L80 42M88 24L78 17L74 0M0 74L9 66L15 73L21 100M9 66L6 54L0 50" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
        </div>
        <Eye cls={cls} mood={mood} look={look} />
        <Eye cls={cls} mood={mood} look={look} right />
        <div className="card25-top">
          <span>{name}</span>
          <div className="card25-hp">
            <i style={{ transform: `translateX(${(hp - 1) * 100}%)` }} />
          </div>
        </div>
      </div>
    </div>
  )
}
