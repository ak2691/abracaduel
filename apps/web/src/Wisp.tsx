// The tutorial's guide: a floating shadow head trailing sparks. Its words show in one of two places (lesson25.css):
// 'board': inside the dummy's window, which comes forward and covers the fight while you read, then goes back;
// 'line': a short line beside the dummy, for steps where you have to see the dummy itself.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './arena25/lesson25.css'

export type Spot = 'hp-me' | 'hp-foe' | 'power' | 'pack'
export type Place = 'board' | 'line'

const SWALLOW_MS = 180 // the words shrink into the wisp (the .lesson-words transition), then the next ones grow out of it
const MOVE_MS = 260 // the dummy's window coming forward or going back
const MIN_SCALE = 60 // %: long lines shrink to fit, never below this

const dummyWindow = () => document.querySelector<HTMLElement>('.duel [data-fid="enemy"]')

/** Moves the dummy's window to where `place` puts it. The new size is set at once and only a transform is animated. */
function moveWindow(place: Place | null) {
  const el = dummyWindow()
  const root = document.documentElement
  if ((root.dataset.lesson ?? null) === place) return
  const a = el?.getBoundingClientRect()
  if (place) root.dataset.lesson = place
  else delete root.dataset.lesson
  if (!el || !a || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const p = el.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 }
  const w = el.offsetWidth
  const h = el.offsetHeight
  if (!w || !h || !a.width) return
  const dx = a.left + a.width / 2 - (p.left + el.offsetLeft + w / 2)
  const dy = a.top + a.height / 2 - (p.top + el.offsetTop + h / 2)
  el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${a.width / w}, ${a.height / h})` }, { transform: 'none' }], { duration: MOVE_MS, easing: 'cubic-bezier(.2, .8, .3, 1)' })
}

/** A new `stepKey`: it swallows the old words, then spits out the new ones. `textKey` changes whenever the words do, so
 *  they're measured again only then (the page redraws on every fight tick). `place` null: nothing to say. */
export function Wisp({ place, at, color, children, foot, stepKey, textKey }: { place: Place | null; at?: Spot; color: string; children: ReactNode; foot: ReactNode; stepKey: string; textKey: string }) {
  const [gone, setGone] = useState(false)
  const shown = useRef<{ key: string; words: ReactNode }>({ key: stepKey, words: null })
  // While swallowing, the old words stay on screen; otherwise the live ones (a miss line can change mid-step).
  if (shown.current.key === stepKey) shown.current.words = children
  useLayoutEffect(() => {
    if (shown.current.key === stepKey) return setGone(false) // also when you step back before the words were swallowed
    setGone(true)
    const t = setTimeout(() => {
      shown.current.key = stepKey
      setGone(false)
    }, SWALLOW_MS)
    return () => clearTimeout(t)
  }, [stepKey])
  useLayoutEffect(() => {
    if (!at) return
    document.documentElement.dataset.point = at
    return () => void delete document.documentElement.dataset.point
  }, [at])

  useLayoutEffect(() => moveWindow(place), [place])
  useLayoutEffect(() => () => void delete document.documentElement.dataset.lesson, [])

  // Long lines get smaller until they fit.
  const words = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const el = words.current
      const box = el?.parentElement
      if (!el || !box) return
      for (let k = 100; k >= MIN_SCALE; k -= 5) {
        el.style.setProperty('--k', String(k / 100))
        if (el.offsetHeight <= box.clientHeight) return
      }
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [place, textKey, gone])

  if (!place) return null
  const lesson = (
    <div className={`lesson ${place} ${gone ? 'gone' : 'spit'}`} style={{ '--el': color } as React.CSSProperties}>
      <div className="lesson-wisp" aria-hidden="true">
        <div className="wisp">
          <i className="wisp-glow" />
          <i className="wisp-head">
            <i className="wisp-eye" />
            <i className="wisp-eye" />
          </i>
          <i className="wisp-spark" />
          <i className="wisp-spark" />
          <i className="wisp-spark" />
          <i className="wisp-spark" />
        </div>
      </div>
      <div className="lesson-box">
        <div className="lesson-words" role="status" ref={words}>
          {shown.current.words}
        </div>
      </div>
      {foot && <div className="wb-foot">{foot}</div>}
    </div>
  )
  const el = place === 'board' ? dummyWindow() : null
  return el ? createPortal(lesson, el) : lesson
}
