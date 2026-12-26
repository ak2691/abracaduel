// Colours of each window's frame, eyes and eyebrows. The drawings are in Eye.tsx.
import type { CSSProperties } from 'react'
import type { ClassId } from '../classes'

export type Mood = 'calm' | 'cast' | 'hurt' | 'dizzy' | 'low' | 'out'

/** A table's own entry for `key`, or nothing. For names another player's page can choose: "valueOf" and "__proto__" find
 *  something in every plain object, and drawing that takes the whole page down. */
export const entry = <T,>(table: Record<string, T>, key: string | undefined): T | undefined =>
  key !== undefined && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined

/** A frame and its eyes take on what's being cast: an element, a familiar or a rune. */
export const CAST_LOOK: Record<string, { main: string; light: string; dark: string }> = {
  F: { main: '#ff6a2a', light: '#ffd24a', dark: '#7a2208' },
  I: { main: '#8fe0ff', light: '#f2fdff', dark: '#1f5a86' },
  L: { main: '#ffd83a', light: '#fffbd0', dark: '#7a5a08' },
  E: { main: '#b07a42', light: '#e8c48a', dark: '#4a2c14' },
  W: { main: '#2f8fe8', light: '#a4e4ff', dark: '#0f3f7a' },
  wolf: { main: '#b9c6de', light: '#f1f6ff', dark: '#3f4a63' },
  dragon: { main: '#ff5f57', light: '#ffc27a', dark: '#6e1518' },
  golem: { main: '#c49a5c', light: '#ecd2a0', dark: '#54391a' },
  fairy: { main: '#ff9ad5', light: '#ffe3f5', dark: '#7d2a60' },
  raven: { main: '#6d55e6', light: '#c5b8ff', dark: '#1d1150' },
  pack: { main: '#ffd166', light: '#fff3c4', dark: '#75510c' },
  blight: { main: '#7be06b', light: '#d9ffcf', dark: '#1f5a1c' },
  ward: { main: '#63d2ff', light: '#dbf6ff', dark: '#155270' },
  time: { main: '#ffd166', light: '#fff3c4', dark: '#75510c' },
  fury: { main: '#ff5f6d', light: '#ffd0c8', dark: '#701823' },
  veil: { main: '#b58cff', light: '#eadcff', dark: '#432478' },
  verdict: { main: '#ff8a3d', light: '#ffdcb0', dark: '#743208' },
}

/** `line`: outlines and lids. `brow`: bright, with an outline, so it shows on any background. */
export const FACE: Record<ClassId, { frame: [string, string]; line: string; brow: string }> = {
  elementalist: { frame: ['#f0dfb4', '#8a6c3c'], line: '#4a3418', brow: '#ffd45e' },
  summoner: { frame: ['#8a72f0', '#33246e'], line: '#1c1040', brow: '#ffb3e6' },
  enchanter: { frame: ['#8d949c', '#434a52'], line: '#22272c', brow: '#e4eaec' }, // stone and teal: never mistaken for a team's green
}

/** `els`: what's being cast (keys of CAST_LOOK), two for a combo. */
export function frameStyle(cls: ClassId, els: string[] = []): CSSProperties {
  const a = entry(CAST_LOOK, els[0])
  const b = entry(CAST_LOOK, els[1])
  const [top, bottom] = a ? [a.main, a.dark] : FACE[cls].frame
  return {
    '--cls': top,
    '--cls-dark': bottom,
    ...(a && b ? { '--frame-fill': `linear-gradient(90deg, ${a.main} 30%, ${b.main} 70%)` } : {}),
  } as CSSProperties
}

/** A menu window's frame colours, for its `style` (Peek.tsx). */
export const windowOf = (cls: ClassId) => ({ '--f1': FACE[cls].frame[0], '--f2': FACE[cls].frame[1] }) as React.CSSProperties
