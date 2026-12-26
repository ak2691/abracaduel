/** Bakes heavy SVG art (noise textures, blurs) into PNG images once, so the browser never re-runs those filters
 *  while the art moves, scales or scrolls. Cached for the session by a key per look. Encoding goes through
 *  toBlob (off the main thread) rather than toDataURL, so a first bake never stalls a running fight. */

const done = new Map<string, string>()
const waiting = new Map<string, Promise<string>>()

export const baked = (key: string) => done.get(key)

/** Draws `svg` (markup with a viewBox) onto a `px`-wide canvas, with an optional baked-in glow. '' if it failed. */
export function bake(key: string, svg: string, px: number, glow?: { color: string; blur: number }): Promise<string> {
  const hit = done.get(key)
  if (hit) return Promise.resolve(hit)
  const busy = waiting.get(key)
  if (busy) return busy
  const p = new Promise<string>((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        c.width = c.height = px
        const ctx = c.getContext('2d')
        if (!ctx) return resolve('')
        if (glow) {
          ctx.shadowColor = glow.color
          ctx.shadowBlur = glow.blur
        }
        ctx.drawImage(img, 0, 0, px, px)
        c.toBlob((blob) => {
          const url = blob ? URL.createObjectURL(blob) : ''
          if (url) done.set(key, url)
          resolve(url)
        }, 'image/png')
      } catch {
        resolve('')
      }
    }
    img.onerror = () => resolve('')
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))
  })
    .catch(() => '')
    .finally(() => waiting.delete(key)) // failed or not, so the next call can try again
  waiting.set(key, p)
  return p
}
