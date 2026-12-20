// Slow drifting specks that keep a still page alive. Their colour and drift come from the picked background
// (--mote, --mdx, --mdy, set by HomeBackdrop). Moved by CSS alone, so they cost React nothing.
import { memo, useMemo } from 'react'

export const Motes = memo(function Motes({ n = 22 }: { n?: number }) {
  const specks = useMemo(
    () =>
      Array.from({ length: n }, () => {
        const sz = 2 + Math.random() * 3
        return {
          left: `${Math.random() * 100}%`, top: `${8 + Math.random() * 88}%`, width: sz, height: sz,
          '--t': `${7 + Math.random() * 8}s`, '--d': `${-Math.random() * 12}s`,
          '--rx': `${(Math.random() - 0.5) * 60}px`, '--ry': `${(Math.random() - 0.5) * 40}px`,
        } as React.CSSProperties
      }),
    [n],
  )
  return (
    <div className="motes" aria-hidden="true">
      {specks.map((s, i) => <i key={i} className="mote" style={s} />)}
    </div>
  )
})
