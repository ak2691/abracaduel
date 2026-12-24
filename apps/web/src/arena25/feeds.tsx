// What each window shows: a stand-in person who draws by themselves, or your real camera with your real drawing.
import { memo, useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { samplePath } from '../shapePaths'
import { BadFrameGuard, LandmarkSmoother } from '../smoothing'
import { getTracker } from '../trackers'
import { openCamera } from '../camera'
import drawYou from './draw-you.png'
import fistYou from './fist-you.png'
import drawFoe from './draw-foe.png'
import fistFoe from './fist-foe.png'

type P = { x: number; y: number }

function strokeInk(ctx: CanvasRenderingContext2D, pts: P[], color: string, width: number) {
  if (pts.length < 2) return
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2)
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y)
  ctx.lineCap = ctx.lineJoin = 'round'
  // A wide faint line under a bright one reads as a glow, and costs far less than a blur.
  for (const [w, a, c] of [[3.4, 0.28, color], [1.5, 1, color], [0.5, 0.8, '#fff']] as const) {
    ctx.lineWidth = width * w
    ctx.globalAlpha = a
    ctx.strokeStyle = c
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

const Person = memo(function Person({ foe }: { foe?: boolean }) {
  const [skin, top, hair, wall, wall2] = foe ? ['#d9a583', '#5b3a3a', '#6b4326', '#4c4660', '#262233'] : ['#c08a68', '#2f5560', '#33231c', '#6b6872', '#34323d']
  return (
    <svg className="feed-person" viewBox="-150 55 700 245" preserveAspectRatio="xMidYMax slice" style={{ background: `linear-gradient(135deg, ${wall}, ${wall2})` }}>
      <path d="M92 300C94 236 130 216 172 208H228C270 216 306 236 308 300Z" fill={top} />
      <path d="M180 170h40v40q-20 20-40 0Z" fill={skin} />
      <path d="M180 188q20 14 40 0v14q-20 20-40 0Z" fill="#0003" />
      <ellipse cx="200" cy="137" rx="37" ry="47" fill={skin} />
      <path d="M160 140C152 82 178 76 202 78c30 0 46 20 39 62-4-24-14-34-36-34-24 0-38 8-45 34Z" fill={hair} />
    </svg>
  )
})

export type AutoFeedApi = { draw(ms: number): Promise<void>; throwIt(): void; rest(): void }

/** A stand-in player: the finger draws `shape`, then closes into a fist to throw. */
export const AutoFeed = memo(function AutoFeed({ ref, foe, shape, color }: { ref: Ref<AutoFeedApi>; foe?: boolean; shape: string; color: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const finger = useRef<HTMLImageElement>(null)
  const fist = useRef<HTMLImageElement>(null)
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  useImperativeHandle(ref, () => {
    const show = (drawing: boolean) => {
      finger.current!.style.opacity = drawing ? '1' : '0'
      fist.current!.style.opacity = drawing ? '0' : '1'
    }
    const clear = () => {
      const c = canvas.current!
      c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    }
    return {
      draw: (ms) =>
        new Promise((done) => {
          const c = canvas.current!
          const k = Math.min(2, devicePixelRatio)
          const W = (c.width = Math.round(c.clientWidth * k))
          const H = (c.height = Math.round(c.clientHeight * k))
          const ctx = c.getContext('2d')!
          const size = Math.min(H * 0.5, W * 0.5)
          const pts = samplePath(shape, 120).map((p) => ({ x: W * 0.5 - size * 0.4 + p.x * size, y: H * 0.18 + p.y * size }))
          const t0 = performance.now()
          show(true)
          cancelAnimationFrame(raf.current)
          const step = (now: number) => {
            const n = Math.max(1, Math.round(Math.min(1, (now - t0) / ms) * pts.length))
            ctx.clearRect(0, 0, W, H)
            strokeInk(ctx, pts.slice(0, n), color, size * 0.024)
            const tip = pts[n - 1]
            finger.current!.style.transform = `translate(${tip.x / k}px, ${tip.y / k}px) translate(-27%, 0)`
            if (n < pts.length) raf.current = requestAnimationFrame(step)
            else done()
          }
          raf.current = requestAnimationFrame(step)
        }),
      throwIt: () => {
        clear()
        show(false)
      },
      rest: () => {
        cancelAnimationFrame(raf.current)
        clear()
        show(false)
      },
    }
  }, [shape, color])
  return (
    <>
      <Person foe={foe} />
      <canvas className="feed-ink" ref={canvas} />
      <img className="feed-finger" ref={finger} src={foe ? drawFoe : drawYou} alt="" />
      <img className="feed-fist" ref={fist} src={foe ? fistFoe : fistYou} alt="" />
    </>
  )
})

const MIN_LEN = 2 // palms: shorter than this is only the hand settling
const PEN_UP_MS = 110 // the finger has to stay folded this long before the drawing ends (rides out a misread)

/** One finger up and the rest folded. */
function pointing(h: NormalizedLandmark[], W: number, H: number) {
  const d = (a: number) => Math.hypot((h[a].x - h[0].x) * W, (h[a].y - h[0].y) * H)
  return d(8) > 1.35 * d(5) && [[12, 9], [16, 13], [20, 17]].every(([tip, knuckle]) => d(tip) < 1.35 * d(knuckle))
}

/** Your real camera. The ink is drawn on the camera itself, straight from each camera frame, so the arena can't hold it back.
 *  Nothing leaves the device. `onCast` gets where your hand is, as a share of the window. */
export const CameraFeed = memo(function CameraFeed({ color, onCast, onFrame, onError }: { color: string; onCast: (at: P) => void; onFrame: () => void; onError: (message: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    const start = async () => {
      const [tracker, cam] = await Promise.all([getTracker(2), openCamera()])
      stream = cam.stream
      if (stopped) return stream.getTracks().forEach((t) => t.stop())
      const video = videoRef.current!
      const canvas = canvasRef.current!
      video.srcObject = stream
      await video.play()
      const ctx = canvas.getContext('2d')!
      const smoother = new LandmarkSmoother()
      const guard = new BadFrameGuard()
      let pts: P[] = []
      let len = 0
      let palm = 1
      let lastPoint = 0
      let fadeFrom = 0
      let faded: P[] = []
      let busy = false
      const frame = async () => {
        if (stopped) return
        video.requestVideoFrameCallback(frame)
        if (busy) return
        busy = true
        try {
          const W = video.videoWidth
          const H = video.videoHeight
          const now = performance.now()
          const found = (await tracker.detectAll(video, now)).image
          if (stopped) return
          // Draw at the size it's shown, in camera coordinates (same crop as the video's object-fit).
          const k = Math.min(1, (Math.max(canvas.clientWidth / W, canvas.clientHeight / H) || 1) * devicePixelRatio)
          if (canvas.width !== Math.round(W * k) || canvas.height !== Math.round(H * k)) {
            canvas.width = Math.round(W * k)
            canvas.height = Math.round(H * k)
          }
          ctx.setTransform(k, 0, 0, k, 0, 0)
          const raw = found.find((h) => pointing(h, W, H)) ?? found[0]
          if (!raw) smoother.reset()
          const hand = raw && guard.ok(raw, now) ? smoother.smooth(raw, now) : null
          if (hand && pointing(hand, W, H)) {
            const p = { x: hand[8].x * W, y: hand[8].y * H }
            palm = Math.hypot((hand[0].x - hand[9].x) * W, (hand[0].y - hand[9].y) * H) || 1
            const last = pts[pts.length - 1]
            if (last) len += Math.hypot(p.x - last.x, p.y - last.y)
            pts.push(p)
            lastPoint = now
          } else if (pts.length && now - lastPoint > PEN_UP_MS) {
            if (len / palm >= MIN_LEN) {
              const end = pts[pts.length - 1]
              // The window shows the middle of a mirrored camera picture.
              const cover = Math.max(video.clientWidth / W, video.clientHeight / H)
              const sx = 0.5 - ((end.x - W / 2) * cover) / video.clientWidth
              const sy = 0.5 + ((end.y - H / 2) * cover) / video.clientHeight
              onCast({ x: Math.max(0.05, Math.min(0.95, sx)), y: Math.max(0.05, Math.min(0.95, sy)) })
            }
            faded = pts
            fadeFrom = now
            pts = []
            len = 0
          }
          ctx.clearRect(0, 0, W, H)
          const f = 1 - (now - fadeFrom) / 220
          if (faded.length && f > 0) {
            canvas.style.opacity = String(pts.length ? 1 : f)
            if (!pts.length) strokeInk(ctx, faded, color, W * 0.006)
          } else {
            faded = []
            canvas.style.opacity = '1'
          }
          strokeInk(ctx, pts, color, W * 0.006)
          onFrame()
        } finally {
          busy = false
        }
      }
      video.requestVideoFrameCallback(frame)
    }
    start().catch((e: unknown) => !stopped && onError(e instanceof DOMException && e.name === 'NotAllowedError' ? 'The camera was blocked. Allow it for this page and try again.' : "The camera or hand tracking didn't start."))
    return () => {
      stopped = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [color, onCast, onFrame, onError])
  return (
    <>
      <video className="feed-video" ref={videoRef} playsInline muted />
      <canvas className="feed-camera-ink" ref={canvasRef} />
    </>
  )
})
