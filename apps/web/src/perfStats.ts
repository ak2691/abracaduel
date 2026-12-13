// Dev / ?fps: where main-thread time goes during a fight, shown next to the 3D FPS readout. Each bucket keeps
// the total ms and the worst single run since the readout last reset it.
/** ?fps in the address: the full breakdown instead of just the frame rate. */
export const PERF_FULL = new URLSearchParams(location.search).has('fps')
export const PERF_ON = import.meta.env.DEV || new URLSearchParams(location.search).has('fps')
type Bucket = { ms: number; worst: number; n: number }
export const perf: Record<'track' | 'hands' | 'page' | 'view' | 'lag' | 'skip', Bucket> = {
  lag: { ms: 0, worst: 0, n: 0 },
  skip: { ms: 0, worst: 0, n: 0 }, // camera frames dropped because the last read wasn't back yet // camera frame arriving -> your stroke updated
  track: { ms: 0, worst: 0, n: 0 },
  hands: { ms: 0, worst: 0, n: 0 },
  page: { ms: 0, worst: 0, n: 0 },
  view: { ms: 0, worst: 0, n: 0 },
}
export const addPerf = (k: keyof typeof perf, ms: number) => {
  const b = perf[k]
  b.ms += ms
  b.n++
  if (ms > b.worst) b.worst = ms
}
export const resetPerf = () => {
  for (const b of Object.values(perf)) {
    b.ms = 0
    b.worst = 0
    b.n = 0
  }
}
