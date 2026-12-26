// Hand tracking: MediaPipe Tasks "Hand Landmarker" turns a video frame into 21 hand points.
import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'

export interface HandTracker {
  /** Every hand found this frame (up to the tracker's hand count): its 21 screen points, and which hand it is. */
  detectAll(frame: HTMLVideoElement | HTMLCanvasElement, now: number): Promise<{ image: NormalizedLandmark[][]; handed: Handed[] }>
  close(): void // use dropTracker, which also forgets it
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
const TASKS_MODEL = `${import.meta.env.BASE_URL}mediapipe/hand_landmarker-f16-v1.task`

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

/** A canvas whose WebGL context already asks for the dedicated GPU (Dec 8): MediaPipe reuses the context it
 *  finds, so tracking runs on the faster chip on two-GPU laptops, for this page only. Browsers may ignore it. */
function gpuCanvas(): HTMLCanvasElement | OffscreenCanvas | undefined {
  const c: HTMLCanvasElement | OffscreenCanvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
  const gl = c.getContext('webgl2', { powerPreference: 'high-performance' })
  return gl ? c : undefined
}

async function createNewTracker(numHands: number): Promise<HandTracker> {
  const fileset = await FilesetResolver.forVisionTasks(TASKS_WASM)
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      canvas: delegate === 'GPU' ? gpuCanvas() : undefined,
      baseOptions: { modelAssetPath: TASKS_MODEL, delegate },
      runningMode: 'VIDEO',
      numHands,
      ...OPTIONS,
    })
  // No usable graphics chip (old or blocked drivers): slower tracking beats none.
  const landmarker = await create('GPU').catch(() => create('CPU'))
  return {
    detectAll: async (frame, now) => {
      const r = landmarker.detectForVideo(frame, now)
      const handed = r.landmarks.map((_, i): Handed => {
        const c = r.handedness?.[i]?.[0]
        return { label: c?.categoryName === 'Left' || c?.categoryName === 'Right' ? c.categoryName : null, score: c?.score ?? 0 }
      })
      return { image: r.landmarks, handed }
    },
    close: () => landmarker.close(),
  }
}

const cache = new Map<number, { made: Promise<HandTracker>; tracker?: HandTracker }>()
/** One hand, or two (sign with one, draw with the other). Made once and kept; a failed load is forgotten, so the
 *  next call tries again. */
export function getTracker(numHands: 1 | 2 = 1): Promise<HandTracker> {
  const hit = cache.get(numHands)
  if (hit) return hit.made
  const entry: { made: Promise<HandTracker>; tracker?: HandTracker } = {
    made: createNewTracker(numHands).then(
      (t) => (entry.tracker = t),
      (err) => {
        cache.delete(numHands)
        throw err
      },
    ),
  }
  cache.set(numHands, entry)
  return entry.made
}
/** Closes a tracker that has started failing (a lost graphics context, say) and forgets it, so the next getTracker
 *  makes a new one. Don't use the old one after this. Dropping the same one twice is harmless. */
export function dropTracker(tracker: HandTracker) {
  for (const [n, entry] of cache) if (entry.tracker === tracker) cache.delete(n)
  try {
    tracker.close()
  } catch {
    /* already broken */
  }
}
