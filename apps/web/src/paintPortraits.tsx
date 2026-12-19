// Bot portraits: each bot's face (public/bots/<id>.webp).
import { memo } from 'react'

export const PaintPortrait = memo(function PaintPortrait({ id }: { id: string }) {
  return <img className="portrait paint" src={`/bots/${id}.webp`} alt="" aria-hidden="true" draggable={false} />
})
