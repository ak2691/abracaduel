// The tutorial's guide: a floating shadow head trailing sparks, on the opponent's half. No card behind its words: just
// outlined text and two small buttons. What it's talking about on the HUD is outlined (App.css, data-point).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

export type Spot = 'hp-me' | 'hp-foe' | 'power'

const SWALLOW_MS = 180 // the words shrink into the wisp (the .wisp-words transition), then the next ones grow out of it

/** `quiet`: faded, so you watch the fight behind it. A new `stepKey`: it swallows the old words, then spits out the new ones. */
export function Wisp({ at, color, children, foot, stepKey, quiet }: { quiet?: boolean; at?: Spot; color: string; children: ReactNode; foot: ReactNode; stepKey: string }) {
  const [gone, setGone] = useState(false)
  const shown = useRef<{ key: string; words: ReactNode }>({ key: stepKey, words: null })
  // While swallowing, the old words stay on screen; otherwise the live ones (a miss line can change mid-step).
  if (shown.current.key === stepKey) shown.current.words = (
    <>
      {children}
      <div className="wb-foot">{foot}</div>
    </>
  )
  useLayoutEffect(() => {
    if (shown.current.key === stepKey) return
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
  return (
    <div className={`wisp-layer ${gone ? 'gone' : 'spit'} ${quiet ? 'quiet' : ''}`} style={{ '--el': color } as React.CSSProperties}>
      <div className="wisp" aria-hidden="true">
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
      <div className="wisp-words" role="status">
        {shown.current.words}
      </div>
    </div>
  )
}
