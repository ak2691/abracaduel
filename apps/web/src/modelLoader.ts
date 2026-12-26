/** Lazy cached JSON model loader: retries automatically if a fetch fails. */
export function cachedModelLoader<Raw, Out>(url: string, parse: (raw: Raw) => Out): () => Promise<Out> {
  let promise: Promise<Out> | null = null
  return () => {
    if (!promise) {
      promise = fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`${url}: ${r.status}`)
          return r.json() as Promise<Raw>
        })
        .then(parse)
        .catch((err) => {
          promise = null
          throw err
        })
    }
    return promise
  }
}
