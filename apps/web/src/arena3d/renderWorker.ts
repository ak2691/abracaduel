// The 3D arena drawn in a Web Worker (Dec 7). Hand tracking has to run on the page's main thread (in a worker its
// round trip made strokes lag behind the hand), and each read waits on the GPU, which made the arena drop frames.
// Here the arena keeps its own frame rate; the page only sends it the fight state and your ink as they change.
import { Arena3D, type HeadState, type MyInk } from './view'
import type { Snapshot } from '../battle'
import type { MapId } from './arenaMaps'
import type { Look } from './wizardModel'
import type { Fid } from '../combat'

import type { ModelId } from './botModels'

export type ToRender =
  | { type: 'init'; canvas: OffscreenCanvas; team: boolean; ally?: boolean; map?: MapId; looks?: Partial<Record<Fid, Look>>; bot?: ModelId; dpr: number; w: number; h: number; origin: number; stats: boolean; mobile?: boolean }
  | { type: 'resize'; w: number; h: number }
  | { type: 'state'; snap?: Snapshot; ink?: MyInk | null; aim: Fid | null }
  | { type: 'cue'; on: boolean }
  | { type: 'hints'; hints: Partial<Record<Fid, { text: string; color: string }>> }
  | { type: 'dev'; camPx: number; box?: MyInk['box'] }
  | { type: 'zones' }
  | { type: 'dispose' }

export type FromRender =
  | { type: 'heads'; heads: Partial<Record<Fid, HeadState | null>> }
  | { type: 'stats'; fps: number; worst: number; viewShare: number; viewWorst: number; draws: number }
  | { type: 'zones'; zones: unknown }

let view: Arena3D | null = null
let snap: Snapshot | null = null
let ink: MyInk | null = null
let aim: Fid | null = null
let offset = 0 // add to this worker's clock to get the page's (bolt times are the page's performance.now)
let stats = false
let raf = 0
let headsVer = -1
// Stats for the readout, per half second.
let frames = 0
let since = 0
let last = 0
let worst = 0
let viewMs = 0
let viewWorst = 0

const post = (m: FromRender) => postMessage(m)

const loop = (t: number) => {
  raf = requestAnimationFrame(loop)
  if (!view || !snap) return
  const f0 = stats ? performance.now() : 0
  view.frame(snap, ink, aim, t + offset)
  if (view.headsVersion !== headsVer) {
    headsVer = view.headsVersion
    post({ type: 'heads', heads: view.heads })
  }
  if (!stats) return
  const ms = performance.now() - f0
  viewMs += ms
  viewWorst = Math.max(viewWorst, ms)
  if (last) worst = Math.max(worst, t - last)
  last = t
  frames++
  if (!since) since = t
  if (t - since >= 500) {
    const span = t - since
    post({ type: 'stats', fps: (frames * 1000) / span, worst, viewShare: viewMs / span, viewWorst, draws: view.drawCalls() })
    frames = 0
    since = t
    worst = 0
    viewMs = 0
    viewWorst = 0
  }
}

self.onmessage = (e: MessageEvent<ToRender>) => {
  const m = e.data
  switch (m.type) {
    case 'init':
      view = new Arena3D(m.canvas, m.team, m.dpr, { bot: m.bot, ally: m.ally, map: m.map, looks: m.looks, mobile: m.mobile })
      view.resize(m.w, m.h)
      offset = performance.timeOrigin - m.origin
      stats = m.stats
      raf = requestAnimationFrame(loop)
      break
    case 'resize':
      view?.resize(m.w, m.h)
      break
    case 'state':
      if (m.snap) snap = m.snap
      if (m.ink !== undefined) ink = m.ink
      aim = m.aim
      break
    case 'cue':
      if (view) view.parryCue = m.on
      break
    case 'hints':
      if (view) view.hints = m.hints
      break
    case 'dev':
      if (view) {
        view.devCamPx = m.camPx
        view.devBox = m.box
      }
      break
    case 'zones':
      if (view) post({ type: 'zones', zones: view.zones() })
      break
    case 'dispose':
      cancelAnimationFrame(raf)
      view?.dispose()
      view = null
      self.close()
      break
  }
}
