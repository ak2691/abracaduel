// A player's window as a character: class-coloured frame with an eye on each top corner, name and health between them.
import { memo, useId, type CSSProperties, type ReactNode, type Ref } from 'react'
import { CLASS_META, type ClassId } from '../classes'
import type { Box } from './layout'

export type Mood = 'calm' | 'cast' | 'hurt' | 'low' | 'out'
export type Look = 'ahead' | 'up' | 'down'

const DARK: Record<ClassId, string> = { elementalist: '#8a3a1c', summoner: '#463a94', enchanter: '#3d5a5c' }
const SHAPE: Record<ClassId, string> = {
  elementalist: 'M50 8C76 8 90 28 90 52S74 92 50 92 10 76 10 52 24 8 50 8Z',
  summoner: 'M6 58C18 22 60 8 95 22 94 66 72 90 44 88 24 87 10 76 6 58Z',
  enchanter: 'M14 20L30 10H72L88 22V76L74 90H28L12 78Z',
}
const PUPIL: Record<ClassId, ReactNode> = {
  elementalist: <circle cx="50" cy="52" r="13" fill="#2a0d04" />,
  summoner: <ellipse cx="50" cy="52" rx="6" ry="21" fill="#120c24" />,
  enchanter: <path d="M50 36L64 52L50 68L36 52Z" fill="#0f2010" />,
}
/** What sits on top of the eye: a flame, a pointed ear, a stone brow. */
const TOP: Record<ClassId, ReactNode> = {
  elementalist: <path className="eye-flame" d="M50 10C26 2 30 -22 44 -44 46 -28 56 -30 56 -52 78 -30 84 -8 50 10Z" fill="#ff6a3d" stroke="#3b1408" strokeWidth="4" />,
  summoner: <path d="M10 44C-12 8 -14 -26 -4 -56 16 -40 44 -20 58 14Z" fill="#9a86ff" stroke="#1d1640" strokeWidth="4" />,
  enchanter: <path d="M8 22L20 -8H84L94 22Z" fill="#7b8478" stroke="#1c2a1c" strokeWidth="4" />,
}

export const Eye = memo(function Eye({ cls, mood, look, right }: { cls: ClassId; mood: Mood; look: Look; right?: boolean }) {
  const clip = useId()
  const dark = DARK[cls]
  const open = mood === 'calm' || mood === 'cast'
  return (
    <svg className={`eye ${right ? 'right' : 'left'}`} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <path d={SHAPE[cls]} />
        </clipPath>
      </defs>
      {TOP[cls]}
      <path d={SHAPE[cls]} fill={mood === 'out' ? '#4a4654' : '#fff8e8'} stroke={dark} strokeWidth="9" />
      <g clipPath={`url(#${clip})`}>
        {(open || mood === 'low') && (
          <g className={`eye-ball look-${mood === 'low' ? 'down' : look}`}>
            <circle cx="50" cy="52" r="25" fill={CLASS_META[cls].color} />
            {PUPIL[cls]}
            <circle cx="42" cy="42" r="6" fill="#fff" />
          </g>
        )}
        {mood === 'cast' && <path d="M-10 -10H110V34L-10 4Z" fill={dark} />}
        {mood === 'low' && <path d="M-10 -10H110V44L-10 58Z" fill={dark} />}
        {mood === 'calm' && <rect className="eye-lid" x="0" y="0" width="100" height="100" fill={dark} />}
      </g>
      {mood === 'hurt' && <path d="M24 26L72 52L24 78" fill="none" stroke="#1a1020" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />}
      {mood === 'out' && <path d="M28 28L72 74M72 28L28 74" fill="none" stroke="#d8d4e2" strokeWidth="12" strokeLinecap="round" />}
      {mood === 'low' && <path d="M88 74C98 88 100 98 90 100 80 100 80 88 88 74Z" fill="#8fd8ff" />}
    </svg>
  )
})

type Props = { box: Box; u: number; cls: ClassId; foe?: boolean; name: string; hp: number; mood: Mood; look: Look; ref?: Ref<HTMLDivElement>; children: ReactNode }

/** `ref` is the part that gets knocked about; the idle sway is on its parent, so the two never fight. */
export function Card({ box, u, cls, foe, name, hp, mood, look, ref, children }: Props) {
  const eye = Math.max(28 * u, Math.min(box.w * 0.15, 60 * u))
  const vars = { left: box.x, top: box.y, width: box.w, height: box.h, '--eye': `${eye}px`, '--cls': CLASS_META[cls].color, '--cls-dark': DARK[cls] } as CSSProperties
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
