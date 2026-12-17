import { loadFpsSetting, saveFpsSetting, type FpsSetting } from './settings'
// Dev / ?fps: where main-thread time goes during a fight, shown next to the 3D FPS readout. Each bucket keeps
// the total ms and the worst single run since the readout last reset it.
/** ?fps in the address: the full breakdown instead of just the frame rate. */
// Dec 17: also the "Frame counter" setting ('fps' shows the rate only, 'full' the breakdown). Live bindings: a change
// in Settings applies from the next fight.
const URL_FPS = new URLSearchParams(location.search).has('fps')
export let PERF_FULL = URL_FPS || loadFpsSetting() === 'full'
export let PERF_ON = URL_FPS || loadFpsSetting() !== 'off'
export function setFpsSetting(v: FpsSetting) {
  saveFpsSetting(v)
  PERF_FULL = URL_FPS || v === 'full'
  PERF_ON = URL_FPS || v !== 'off'
}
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
