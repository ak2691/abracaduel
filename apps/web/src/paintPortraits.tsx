// Bot portraits (Dec 12): each bot's face from its own 3D model (arena3d/botModels.ts), rendered once into
// public/bots/<id>.webp. After changing a model, remake them with __faces() on the dev page bots3d.html.
import { memo } from 'react'

export const PaintPortrait = memo(function PaintPortrait({ id }: { id: string }) {
  return <img className="portrait paint" src={`/bots/${id}.webp`} alt="" aria-hidden="true" draggable={false} />
})
