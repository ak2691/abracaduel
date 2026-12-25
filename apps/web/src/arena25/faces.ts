// Colours of each window's frame, eyes and lashes. The drawings are in Eye.tsx.
import type { CSSProperties } from 'react'
import type { ClassId } from '../classes'

export type Mood = 'calm' | 'cast' | 'hurt' | 'low' | 'out'
export type Look = 'ahead' | 'up' | 'down'

/** An Elementalist's frame and eyes take on what they're casting. */
export const ELEMENT_LOOK: Record<string, { main: string; light: string; dark: string }> = {
  F: { main: '#ff6a2a', light: '#ffd24a', dark: '#7a2208' },
  I: { main: '#8fe0ff', light: '#f2fdff', dark: '#1f5a86' },
  L: { main: '#ffd83a', light: '#fffbd0', dark: '#7a5a08' },
  E: { main: '#b07a42', light: '#e8c48a', dark: '#4a2c14' },
  W: { main: '#2f8fe8', light: '#a4e4ff', dark: '#0f3f7a' },
}

/** `line`: outlines and lids. `lash`: bright, with an outline, so lashes show on any background. */
export const FACE: Record<ClassId, { frame: [string, string]; line: string; lash: string }> = {
  elementalist: { frame: ['#f0dfb4', '#8a6c3c'], line: '#4a3418', lash: '#ffd45e' },
  summoner: { frame: ['#8a72f0', '#33246e'], line: '#1c1040', lash: '#ffb3e6' },
  enchanter: { frame: ['#8d949c', '#434a52'], line: '#22272c', lash: '#7ffbe8' }, // stone and teal: never mistaken for a team's green
}

/** `el`: the elements being cast as letters, two for a combo ('FW'), or empty. */
export function frameStyle(cls: ClassId, el = ''): CSSProperties {
  const a = ELEMENT_LOOK[el[0]]
  const b = ELEMENT_LOOK[el[1]]
  const [top, bottom] = a ? [a.main, a.dark] : FACE[cls].frame
  return {
    '--cls': top,
    '--cls-dark': bottom,
    ...(b ? { '--frame-fill': `linear-gradient(90deg, ${a.main} 30%, ${b.main} 70%)` } : {}),
  } as CSSProperties
}
