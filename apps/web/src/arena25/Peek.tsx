// The fight's characters on the menus: put <Peek> first inside a box with the class `win25` and the box becomes that class's
// window, with its frame and an eye on each top corner. Same eyes as in a fight (Eye.tsx).
import { memo, useRef } from 'react'
import type { ClassId } from '../classes'
import { Eye } from './Eye'
import type { Mood } from './faces'
import { useBlink } from './useBlink'
import './menus25.css'

/** `asleep`: eyes shut (a mode that isn't open yet). */
export const Peek = memo(function Peek({ cls, mood = 'calm', asleep }: { cls: ClassId; mood?: Mood; asleep?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useBlink(ref, !asleep)
  return (
    <span ref={ref} className={`frame25 peek25 mood-${mood}${asleep ? ' asleep' : ''}`} aria-hidden="true">
      <Eye cls={cls} mood={mood} look="ahead" />
      <Eye cls={cls} mood={mood} look="ahead" right />
    </span>
  )
})
