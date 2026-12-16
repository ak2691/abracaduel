/** A sliding-window counter: at most `max` hits per `ms` for each key (a socket, an address, an account). */
export function limiter(max: number, ms: number) {
  const objHits = new WeakMap<object, number[]>()
  const strHits = new Map<string, number[]>()
  return (key: object | string) => {
    const now = Date.now()
    const isObj = typeof key === 'object' && key !== null
    const prev = isObj ? objHits.get(key) : strHits.get(key as string)
    const h = prev ? prev.filter((t) => now - t < ms) : []
    if (h.length >= max) {
      if (isObj) objHits.set(key, h)
      else strHits.set(key as string, h)
      return false
    }
    h.push(now)
    if (isObj) {
      objHits.set(key, h)
    } else {
      if (strHits.size > 50_000) strHits.clear()
      strHits.set(key as string, h)
    }
    return true
  }
}
