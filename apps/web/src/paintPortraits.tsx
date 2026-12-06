// Bot portraits (Dec 5): oil chiaroscuro SVGs from oilPortraits.ts, baked once into an image so lists of
// portraits scroll smoothly.
import { memo, useLayoutEffect, useState } from 'react'
import { bake, baked } from './raster'
import { oilSvg } from './oilPortraits'

export const PaintPortrait = memo(function PaintPortrait({ id }: { id: string }) {
  const key = `oil|${id}`
  // The same slot can switch bots (the picked card), so the image is looked up every render; the state only
  // triggers a redraw once a fresh bake is done.
  const [, setDone] = useState(0)
  const url = baked(key)
  useLayoutEffect(() => {
    if (url) return
    let live = true
    bake(key, oilSvg(id), 256).then((v) => live && v && setDone((n) => n + 1))
    return () => {
      live = false
    }
  }, [key, url, id])
  // Until the baked image is ready, show the same picture straight from its SVG: never an empty frame.
  return <img className="portrait paint" src={url ?? svgUrl(id)} alt="" aria-hidden="true" />
})

const svgUrls = new Map<string, string>()
const svgUrl = (id: string) => {
  let u = svgUrls.get(id)
  if (!u) svgUrls.set(id, (u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(oilSvg(id))))
  return u
}

