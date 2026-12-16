// A familiar's stance number (Dec 15): a soft numeral drawn once on a canvas, white so a material tints it.
import * as THREE from 'three'

const S = 128
const cache = new Map<string, THREE.CanvasTexture>()
export function numberTex(n: string) {
  let t = cache.get(n)
  if (t) return t
  const c = (typeof document === 'undefined' ? new OffscreenCanvas(S, S) : document.createElement('canvas')) as HTMLCanvasElement
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.font = '900 104px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#fff'
  g.fillText(n, S / 2, S / 2 + 6)
  t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  cache.set(n, t)
  return t
}
