// Dec 8: two-GPU laptops often run the browser on the built-in graphics chip, which made hand tracking slow and
// the arena drop frames. A page can't switch it on Windows (the browser picks one chip for every tab when it
// starts), so we tell the player once, on the home page and before their first fight. The chip's name is read
// here only: never sent or stored. Only the "seen" flags go in localStorage.

export const GPU_TIP_TEXT =
  "Your browser is using your computer's built-in graphics. If it has a graphics card, set your browser to High performance in your system's graphics settings, then restart it for smoother play."

let cached: boolean | null = null

/** True when the page runs on a built-in (integrated) GPU on a desktop or laptop. Phones, tablets and Macs never
 *  (one chip, or the browser can switch by itself). */
export function onBuiltInGpu(): boolean {
  if (cached !== null) return cached
  cached = false
  if (new URLSearchParams(location.search).has('gputip')) return (cached = true) // to check the notice's look
  const ua = navigator.userAgent
  if (/Android|iPhone|iPad|Mobile|Macintosh|Mac OS/i.test(ua)) return false
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    const name = info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    // Discrete cards first (Intel Arc A and B series are cards too).
    if (/NVIDIA|GeForce|Quadro|RTX|Radeon RX|Radeon Pro|Arc\(TM\) [AB]\d|Arc [AB]\d/i.test(name)) return false
    cached = /Intel|UHD|Iris|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d+ Graphics/i.test(name)
  } catch {
    cached = false
  }
  return cached
}

let weakCached: boolean | null = null
/** True on phones/tablets or weak integrated GPUs (including older Intel Macs) where 3D should skip MSAA,
 *  high DPR and dynamic point lights so MediaPipe hand tracking keeps GPU headroom. */
export function isWeakGpu(): boolean {
  if (weakCached !== null) return weakCached
  const q = new URLSearchParams(location.search)
  if (q.has('lowgpu')) return (weakCached = true)
  if (q.has('highgpu')) return (weakCached = false)
  if (window.matchMedia('(pointer: coarse)').matches) return (weakCached = true)
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    const name = info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    if (/NVIDIA|GeForce|Quadro|RTX|Radeon RX|Radeon Pro|Apple M\d|Arc\(TM\) [AB]\d|Arc [AB]\d/i.test(name)) return (weakCached = false)
    weakCached = /Intel|UHD|Iris|HD Graphics|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d+ Graphics/i.test(name)
  } catch {
    weakCached = false
  }
  return weakCached
}

const seen = (k: string) => {
  try {
    return localStorage.getItem(k) === '1'
  } catch {
    return false
  }
}
const mark = (k: string) => {
  try {
    localStorage.setItem(k, '1')
  } catch {
    /* not saved: it shows again next time */
  }
}

export const HOME_KEY = 'gpuTipHome'
export const FIGHT_KEY = 'gpuTipFight'
export const shouldShowGpuTip = (k: string) => !seen(k) && onBuiltInGpu()
export const dismissGpuTip = (k: string) => mark(k)
