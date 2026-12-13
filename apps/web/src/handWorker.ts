// Hand tracking off the main thread (Dec 7). MediaPipe's detect runs synchronously and, with the GPU delegate,
// waits on the GPU; on the main thread that held up the 3D arena's frames. Frames come in as ImageBitmaps.
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

// MediaPipe loads its wasm glue with importScripts, which module workers lack: a synchronous fetch + global eval
// does the same thing (same-origin, self-hosted files only).
// (Module workers still define importScripts, but it throws, so it's always replaced.)
const g = self as unknown as { importScripts?: (...urls: string[]) => void }
{
  g.importScripts = (...urls: string[]) => {
    for (const u of urls) {
      const x = new XMLHttpRequest()
      x.open('GET', u, false)
      x.send()
      ;(0, eval)(x.responseText)
    }
  }
}

type Init = { type: 'init'; wasm: string; model: string; numHands: number; delegate: 'CPU' | 'GPU'; options: Record<string, number> }
type Frame = { type: 'frame'; id: number; bitmap: ImageBitmap | VideoFrame; now: number }

let landmarker: HandLandmarker | null = null

self.onmessage = async (e: MessageEvent<Init | Frame>) => {
  const m = e.data
  if (m.type === 'init') {
    try {
      const fileset = await FilesetResolver.forVisionTasks(m.wasm)
      landmarker = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: m.model, delegate: m.delegate },
        // Ask for the dedicated GPU (MediaPipe reuses this context).
        canvas: (() => {
          if (m.delegate !== 'GPU') return undefined
          const c = new OffscreenCanvas(1, 1)
          return c.getContext('webgl2', { powerPreference: 'high-performance' }) ? c : undefined
        })(),
        runningMode: 'VIDEO',
        numHands: m.numHands,
        ...m.options,
      })
      postMessage({ type: 'ready' })
    } catch (err) {
      postMessage({ type: 'failed', error: String(err) })
    }
    return
  }
  if (!landmarker) {
    m.bitmap.close()
    postMessage({ type: 'result', id: m.id, image: [], world: [], handed: [] })
    return
  }
  const r = landmarker.detectForVideo(m.bitmap, m.now)
  m.bitmap.close()
  const handed = r.landmarks.map((_, i) => {
    const c = r.handedness?.[i]?.[0]
    return { label: c?.categoryName === 'Left' || c?.categoryName === 'Right' ? c.categoryName : null, score: c?.score ?? 0 }
  })
  postMessage({ type: 'result', id: m.id, image: r.landmarks, world: r.worldLandmarks, handed })
}
