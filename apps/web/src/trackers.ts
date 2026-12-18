// Hand tracking: MediaPipe Tasks "Hand Landmarker" turns a video frame into 21 hand points.
import { FilesetResolver, HandLandmarker, type Landmark, type NormalizedLandmark } from '@mediapipe/tasks-vision'

export interface HandTracker {
  /** Returns the hand's 21 points for this frame, or null if no hand was found. */
  detect(frame: HTMLVideoElement | HTMLCanvasElement, now: number): Promise<NormalizedLandmark[] | null>
  /** Every hand found this frame (up to the tracker's hand count): screen points, and the same points
   *  in true 3D (meters, around the hand), which don't flatten when a finger points at the camera. */
  detectAll(frame: HTMLVideoElement | HTMLCanvasElement, now: number): Promise<{ image: NormalizedLandmark[][]; world: Landmark[][]; handed: Handed[] }>
}
/** Which hand MediaPipe thinks it is, as it labels it ('Left' / 'Right'), and how sure (0..1). MediaPipe
 *  assumes a mirrored (selfie) image; ours isn't, so its label is the player's other hand (see SpellPage). */
export interface Handed {
  label: 'Left' | 'Right' | null
  score: number
}

// Self-hosted (public/mediapipe) so no third party sees players' IPs. The wasm folder is named by the
// @mediapipe/tasks-vision version: when upgrading the package, copy its wasm/ into a new folder and change it here.
const TASKS_WASM = `${import.meta.env.BASE_URL}mediapipe/0.10.14`
const LITE_HANDS = new URLSearchParams(location.search).has('litehands')
const TASKS_MODEL = `${import.meta.env.BASE_URL}mediapipe/${LITE_HANDS ? 'hand_landmarker-lite.task' : 'hand_landmarker-f16-v1.task'}`

const OPTIONS = {
  // Finding a hand from scratch needs a visible palm, so once we have a hand we want to keep it.
  // Detection stays moderate (avoids "hands" in the background), but the "still a hand?"
  // thresholds are low so tracking holds on through fast moves and rotations.
  minHandDetectionConfidence: 0.3,
  // Nov 25: were 0.15. That low, after a fast blurred move tracking could latch onto a ghost (a copy of
  // the other hand, a smudge) and never look for the real hand again until it moved. A lost hand is
  // found again within a frame or two anyway.
  minHandPresenceConfidence: 0.3,
  minTrackingConfidence: 0.3,
}

type All = Awaited<ReturnType<HandTracker['detectAll']>>
type FromWorker = { type: 'ready' } | { type: 'failed'; error: string } | ({ type: 'result'; id: number } & All)

/** Dec 7 (opt-in, see below): tracking in a Web Worker, so detection never holds up the page or the 3D arena's frames. Resolves
 *  null if the worker can't start (old browser), and the caller falls back to the main thread. */
async function createWorkerTracker(numHands: number): Promise<HandTracker | null> {
  // Dec 7: off by default. The worker keeps the 3D arena at full frame rate, but its round trip added a visible
  // delay between your hand and your stroke, and drawing is the core mechanic. ?workerhands turns it on to compare.
  if (!new URLSearchParams(location.search).has('workerhands')) return null
  const SEND = new URLSearchParams(location.search).get('workerhands') || 'small'
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null
  let worker: Worker
  try {
    worker = new Worker(new URL('./handWorker.ts', import.meta.url), { type: 'module' })
  } catch {
    return null
  }
  const pending = new Map<number, (r: All) => void>()
  const started = new Promise<boolean>((resolve) => {
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data
      if (m.type === 'ready') resolve(true)
      else if (m.type === 'failed') resolve(false)
      else {
        pending.get(m.id)?.({ image: m.image, world: m.world, handed: m.handed })
        pending.delete(m.id)
      }
    }
    worker.onerror = () => resolve(false)
  })
  const abs = (u: string) => new URL(u, location.href).href
  worker.postMessage({ type: 'init', wasm: abs(TASKS_WASM), model: abs(TASKS_MODEL), numHands, delegate: DELEGATE, options: OPTIONS })
  if (!(await started)) {
    worker.terminate()
    return null
  }
  let nextId = 0
  // Default to 320px wide (MediaPipe shrinks to ~224px inside anyway), cutting frame upload cost.
  const SEND_W = TRACK_W || 320
  const detectAll = async (frame: HTMLVideoElement | HTMLCanvasElement, now: number): Promise<All> => {
    // A VideoFrame wraps the camera's current frame without copying it (no wait); older browsers copy to a bitmap.
    // How the frame travels (?workerhands=<mode>), Dec 7 trial: a real webcam's VideoFrame read ~100 ms per frame in
    // the worker on one laptop (fine with a synthetic stream). 'small' (default): a 640-wide RGB copy, made off the
    // main thread by the browser. 'full': the same at full size. 'vf': the raw VideoFrame.
    const bitmap: VideoFrame | ImageBitmap =
      SEND === 'vf' && typeof VideoFrame !== 'undefined' && frame instanceof HTMLVideoElement
        ? new VideoFrame(frame, { timestamp: Math.round(now * 1000) })
        : SEND === 'full'
          ? await createImageBitmap(frame)
          : await createImageBitmap(frame, { resizeWidth: SEND_W, resizeHeight: Math.round((SEND_W * ((frame as HTMLVideoElement).videoHeight || frame.height || 360)) / ((frame as HTMLVideoElement).videoWidth || frame.width || 640)), resizeQuality: 'low' })
    const id = nextId++
    return new Promise<All>((resolve) => {
      pending.set(id, resolve)
      worker.postMessage({ type: 'frame', id, bitmap, now }, [bitmap])
    })
  }
  return { detect: async (frame, now) => (await detectAll(frame, now)).image[0] ?? null, detectAll }
}

// Dec 7 trial: CPU model and a smaller frame copy, to cut frame dips. Measured per frame (2 hands, page blocked):
// GPU 1280px 12.7 ms, GPU 480px 13.5 ms, CPU 1280px 31.7 ms, CPU 480px 25.8 ms. Neither helped, so the default
// stays GPU on the full frame. ?cpuhands and ?track=<px wide> remain for testing.
const Q = new URLSearchParams(location.search)
const DELEGATE: 'CPU' | 'GPU' = Q.has('cpuhands') ? 'CPU' : 'GPU'
const TRACK_W = Q.has('track') ? Number(Q.get('track')) || 0 : 320

let small: OffscreenCanvas | HTMLCanvasElement | null = null
let smallCtx: CanvasRenderingContext2D | null = null
/** The frame shrunk to TRACK_W wide (same shape), or the frame itself if it's already that small. */
function shrink(frame: HTMLVideoElement | HTMLCanvasElement): HTMLVideoElement | HTMLCanvasElement | OffscreenCanvas {
  const fw = frame instanceof HTMLVideoElement ? frame.videoWidth : frame.width
  const fh = frame instanceof HTMLVideoElement ? frame.videoHeight : frame.height
  if (!TRACK_W || !fw || fw <= TRACK_W) return frame
  const w = TRACK_W
  const h = Math.round((fh * TRACK_W) / fw)
  if (!small) {
    small = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas')
    smallCtx = small.getContext('2d', { willReadFrequently: DELEGATE === 'CPU' }) as CanvasRenderingContext2D
  }
  if (small.width !== w || small.height !== h) {
    small.width = w
    small.height = h
  }
  smallCtx!.drawImage(frame, 0, 0, w, h)
  return small
}

/** A canvas whose WebGL context already asks for the dedicated GPU (Dec 8): MediaPipe reuses the context it
 *  finds, so tracking runs on the faster chip on two-GPU laptops, for this page only. Browsers may ignore it. */
function gpuCanvas(): HTMLCanvasElement | OffscreenCanvas | undefined {
  if (DELEGATE !== 'GPU') return undefined
  const c: HTMLCanvasElement | OffscreenCanvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
  const gl = c.getContext('webgl2', { powerPreference: 'high-performance' })
  return gl ? c : undefined
}

async function createNewTracker(numHands: number): Promise<HandTracker> {
  const off = await createWorkerTracker(numHands).catch(() => null)
  if (off) return off
  const fileset = await FilesetResolver.forVisionTasks(TASKS_WASM)
  const landmarker = await HandLandmarker.createFromOptions(fileset, {
    canvas: gpuCanvas(),
    baseOptions: { modelAssetPath: TASKS_MODEL, delegate: DELEGATE },
    runningMode: 'VIDEO',
    numHands,
    ...OPTIONS,
  })
  return {
    detect: async (frame, now) => landmarker.detectForVideo(shrink(frame), now).landmarks[0] ?? null,
    detectAll: async (frame, now) => {
      const r = landmarker.detectForVideo(shrink(frame), now)
      const handed = r.landmarks.map((_, i): Handed => {
        const c = r.handedness?.[i]?.[0]
        return { label: c?.categoryName === 'Left' || c?.categoryName === 'Right' ? c.categoryName : null, score: c?.score ?? 0 }
      })
      return { image: r.landmarks, world: r.worldLandmarks, handed }
    },
  }
}

const cache: Record<number, Promise<HandTracker>> = {}
/** One hand (letter practice, one-hand casting) or two (sign with one, draw with the other). */
export const getTracker = (numHands: 1 | 2 = 1) => (cache[numHands] ??= createNewTracker(numHands))
