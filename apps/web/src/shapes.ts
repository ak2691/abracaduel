// Spell-shape network (trained by ml/train_shapes.py).
// A straight line is caught by a rule first; everything else goes to the network, plus exact geometric rules in shapeGeometry.ts.
import { parseLayers, runLayer, type Dense } from './recognition'
import { cachedModelLoader } from './modelLoader'
import { BEATS, COMBO_MIX, COUNTER, COUNTERS_ON, STRICT_SHAPES, isValidSpell, shapesFor } from './spells'
import {
  DOOM_CURVE,
  TIP_SHARP,
  bladeCurve,
  boltCorners,
  bounds,
  cloudBumps,
  fullH,
  isLine,
  nullSign,
  pathLength,
  plasmaPetals,
  puffHumps,
  resample,
  scytheTip,
  scytheTipOk,
  spikeCount,
  spiralPoints,
  stormShape,
  sunTips,
  wrap,
  type Pt,
} from './shapeGeometry'

export { pathLength, spiralPoints, type Pt }

export interface ShapeMatch {
  name: string // a shape, or 'none'
  score: number // network probability (1 for the line rule)
}
export interface ShapeModel {
  labels: string[]
  layers: Dense[]
}

const RES = 128
const GRID = 20
const OGRID = 8
const TURN_N = 64
const CORNER_K = 4
const SQRT1_2 = Math.SQRT1_2
const TIP_H = 0.12
const N_FEATURES = GRID * GRID + 4 * OGRID * OGRID + 6 // what shapeFeatures() makes

interface RawShapeModel {
  labels: string[]
  layers: (Omit<Dense, 'w' | 'b'> & { w: number[]; b: number[] })[]
}
const parseShapeModel = (name: string) => (m: RawShapeModel): ShapeModel => ({ labels: m.labels, layers: parseLayers(name, m.layers, m.labels, N_FEATURES) })

export const loadShapeModel = cachedModelLoader<RawShapeModel, ShapeModel>('/models/shapes.json', parseShapeModel('shapes'))
export const loadSummonShapeModel = cachedModelLoader<RawShapeModel, ShapeModel>('/models/summon_shapes.json', parseShapeModel('summon_shapes'))
export const loadEnchanterShapeModel = cachedModelLoader<RawShapeModel, ShapeModel>('/models/enchanter_shapes.json', parseShapeModel('enchanter_shapes'))

function splatMax(buf: Float32Array, offset: number, G: number, x: number, y: number, val: number) {
  const u = Math.min(G - 1.0001, Math.max(0, (x + 0.5) * (G - 2) + 0.5))
  const v = Math.min(G - 1.0001, Math.max(0, (y + 0.5) * (G - 2) + 0.5))
  const ix = Math.floor(u)
  const iy = Math.floor(v)
  const fx = u - ix
  const fy = v - iy
  const w00 = val * (1 - fx) * (1 - fy)
  const w01 = val * fx * (1 - fy)
  const w10 = val * (1 - fx) * fy
  const w11 = val * fx * fy
  const i00 = offset + iy * G + ix
  const i10 = i00 + G
  if (w00 > buf[i00]) buf[i00] = w00
  if (w01 > buf[i00 + 1]) buf[i00 + 1] = w01
  if (w10 > buf[i10]) buf[i10] = w10
  if (w11 > buf[i10 + 1]) buf[i10 + 1] = w11
}

export function shapeFeatures(points: Pt[]): Float32Array {
  const p = resample(points, RES)
  const [x0, x1, y0, y1] = bounds(p)
  const s = Math.max(x1 - x0, y1 - y0, 1e-6)
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
  const q = p.map((v) => ({ x: (v.x - cx) / s, y: (v.y - cy) / s }))
  const oBase = GRID * GRID
  const oStride = OGRID * OGRID
  const sBase = oBase + 4 * oStride
  const f = new Float32Array(N_FEATURES)
  for (let i = 0; i < RES; i++) splatMax(f, 0, GRID, q[i].x, q[i].y, 1)
  for (let i = 0; i < RES - 1; i++) {
    const dx = q[i + 1].x - q[i].x
    const dy = q[i + 1].y - q[i].y
    const len = Math.hypot(dx, dy)
    if (len <= 1e-9) continue
    const mx = 0.5 * (q[i].x + q[i + 1].x)
    const my = 0.5 * (q[i].y + q[i + 1].y)
    const ux = dx / len
    const uy = dy / len
    const d1 = (ux + uy) * SQRT1_2
    const d3 = (ux - uy) * SQRT1_2
    splatMax(f, oBase, OGRID, mx, my, (ux * ux) ** 2)
    splatMax(f, oBase + oStride, OGRID, mx, my, (d1 * d1) ** 2)
    splatMax(f, oBase + 2 * oStride, OGRID, mx, my, (uy * uy) ** 2)
    splatMax(f, oBase + 3 * oStride, OGRID, mx, my, (d3 * d3) ** 2)
  }
  const t = resample(p, TURN_N)
  const sm = t.map((_, i) => {
    const a = t[Math.max(0, i - 1)]
    const b = t[Math.min(TURN_N - 1, i + 1)]
    return { x: (a.x + t[i].x + b.x) / 3, y: (a.y + t[i].y + b.y) / 3 }
  })
  const ang: number[] = []
  for (let i = 0; i < TURN_N - 1; i++) ang.push(Math.atan2(sm[i + 1].y - sm[i].y, sm[i + 1].x - sm[i].x))
  let abs = 0
  for (let i = 1; i < ang.length; i++) abs += Math.abs(wrap(ang[i] - ang[i - 1]))
  const bend = new Array(TURN_N).fill(0)
  for (let i = CORNER_K; i < TURN_N - CORNER_K; i++) {
    const a1 = Math.atan2(sm[i].y - sm[i - CORNER_K].y, sm[i].x - sm[i - CORNER_K].x)
    const a2 = Math.atan2(sm[i + CORNER_K].y - sm[i].y, sm[i + CORNER_K].x - sm[i].x)
    bend[i] = Math.abs(wrap(a2 - a1))
  }
  let corners = 0
  let last = -99
  for (let i = 1; i < TURN_N - 1; i++)
    if (bend[i] > Math.PI / 4 && bend[i] >= bend[i - 1] && bend[i] >= bend[i + 1] && i - last >= 3) {
      corners++
      last = i
    }
  let up = 0, down = 0, mode = 0
  const yStart = sm[0].y / s
  let ext = yStart
  for (const v of sm) {
    const y = v.y / s
    if (mode === 0) {
      if (y > yStart + TIP_H) [mode, ext] = [1, y]
      else if (y < yStart - TIP_H) [mode, ext] = [-1, y]
    } else if (mode === 1) {
      if (y > ext) ext = y
      else if (ext - y > TIP_H) [down, mode, ext] = [down + 1, -1, y]
    } else {
      if (y < ext) ext = y
      else if (y - ext > TIP_H) [up, mode, ext] = [up + 1, 1, y]
    }
  }
  const TWO_PI = 2 * Math.PI
  f[sBase] = abs / TWO_PI / 6
  f[sBase + 1] = (x1 - x0) / s
  f[sBase + 2] = (y1 - y0) / s
  f[sBase + 3] = corners / 10
  f[sBase + 4] = up / 10
  f[sBase + 5] = down / 10
  return f
}

/** Shared rule table so recognizeShape() and matchAmong() stay in sync. */
const SHAPE_RULE_CHECK: Record<string, (pts: Pt[]) => boolean> = {
  h: fullH,
  flame: (p) => spikeCount(p) === 4,
  sun: (p) => sunTips(p) === 8,
  plasma: (p) => plasmaPetals(p) === 3,
  cloud: stormShape,
  scythe: (p) => bladeCurve(p) >= DOOM_CURVE && scytheTipOk(scytheTip(p)),
  circle: nullSign,
}

export function passesRules(name: string, points: Pt[]) {
  return SHAPE_RULE_CHECK[name]?.(points) ?? true
}

/** `near` + `why`: the network read this shape but a rule rejected it (wrong count, half-drawn H...). */
export function recognizeShape(model: ShapeModel, points: Pt[]): ShapeMatch & { top: { name: string; prob: number }[]; near?: string; why?: string } {
  // Broken points (NaN, Infinity, fewer than two) are no drawing: they'd slip past the rules below.
  if (points.length < 2 || !Number.isFinite(pathLength(points))) return { name: 'none', score: 1, top: [{ name: 'none', prob: 1 }] }
  if (isLine(points)) return { name: 'line', score: 1, top: [{ name: 'line', prob: 1 }] }
  let x = shapeFeatures(points)
  for (const l of model.layers) x = runLayer(l, x)
  let top = Array.from(x, (prob, i) => ({ name: model.labels[i], prob })).sort((a, b) => b.prob - a.prob)
  if (nullSign(points)) {
    top = [{ name: 'circle', prob: 1 }, ...top.filter((t) => t.name !== 'circle')]
    return { name: 'circle', score: 1, top }
  }
  top = top.map((t) => (t.name === 'circle' ? { ...t, prob: 0 } : t)).sort((a, b) => b.prob - a.prob)
  const circleIdx = model.labels.indexOf('circle')
  if (circleIdx >= 0 && x[circleIdx] > 0.5) return { name: 'none', score: top[0].prob, top, near: 'circle', why: 'needs a diagonal line through it' }

  const flame = top.find((t) => t.name === 'flame')?.prob ?? 0
  if (top[0].name === 'flame' || flame >= 0.3) {
    const n = spikeCount(points)
    if (n === 4) return { name: 'flame', score: flame, top }
    if (top[0].name === 'flame') return { name: 'none', score: top[0].prob, top, near: 'flame', why: `needs 4 spikes, drew ${n}` }
  }
  const sun = top.find((t) => t.name === 'sun')?.prob ?? 0
  if (top[0].name === 'sun' || sun >= 0.3) {
    const n = sunTips(points)
    if (n === 8) return { name: 'sun', score: Math.max(0.7, sun), top }
    if (top[0].name === 'sun') return { name: 'none', score: top[0].prob, top, near: 'sun', why: `needs 8 points, drew ${n}` }
  }
  const plasma = top.find((t) => t.name === 'plasma')?.prob ?? 0
  if (top[0].name === 'plasma' || plasma >= 0.3) {
    const n = plasmaPetals(points)
    if (n === 3) return { name: 'plasma', score: Math.max(0.7, plasma), top }
    if (top[0].name === 'plasma') return { name: 'none', score: top[0].prob, top, near: 'plasma', why: `needs 3 petals, drew ${n}` }
  }
  const real = top.filter((t) => t.name !== 'none')
  if (real[0]?.name === 'cloud' || top[0].name === 'cloud') {
    if (stormShape(points)) {
      const none = top.find((t) => t.name === 'none')?.prob ?? 0
      const p = Math.min(1, Math.max(0.9, real[0].prob, none + 0.01))
      const boosted = top.map((t) => (t.name === 'cloud' ? { ...t, prob: p } : t)).sort((a, b) => b.prob - a.prob)
      return { name: 'cloud', score: p, top: boosted }
    }
    if (top[0].name === 'cloud') {
      const bumps = cloudBumps(points)
      const why = bumps !== 4 ? `needs 4 bumps, drew ${bumps}` : `needs a 3-line bolt, drew ${boltCorners(points) + 1}`
      return { name: 'none', score: top[0].prob, top, near: 'cloud', why }
    }
  }
  // Steam (Dec 21): the network is unsure about uneven sizes, so 8 humps settle it.
  const puff = top.find((t) => t.name === 'puff')?.prob ?? 0
  if (real[0]?.name === 'puff' && puff < 0.9 && puff >= PUFF_MIN && puffHumps(points) === 8)
    return { name: 'puff', score: 0.9, top: top.map((t) => (t.name === 'puff' ? { ...t, prob: 0.9 } : t)).sort((a, b) => b.prob - a.prob) }
  if (top[0].name === 'h' && !fullH(points)) return { name: 'none', score: top[0].prob, top, near: 'h', why: 'both posts need to run full height' }
  const scythe = top.find((t) => t.name === 'scythe')?.prob ?? 0
  if (real[0]?.name === 'scythe' && (top[0].name === 'scythe' || scythe >= 0.3)) {
    const curved = bladeCurve(points) >= DOOM_CURVE
    const tip = scytheTip(points)
    if (curved && scytheTipOk(tip)) {
      const none = top.find((t) => t.name === 'none')?.prob ?? 0
      const p = Math.min(1, Math.max(0.9, scythe, none + 0.01))
      return { name: 'scythe', score: p, top: top.map((t) => (t.name === 'scythe' ? { ...t, prob: p } : t)).sort((a, b) => b.prob - a.prob) }
    }
    if (top[0].name === 'scythe') return { name: 'none', score: top[0].prob, top, near: 'scythe', why: !curved ? 'the blade needs to curve' : !tip ? 'needs the handle, blade and grip' : tip.sharp < TIP_SHARP ? 'the blade needs a pointed tip' : 'the blade needs to droop to its tip' }
  }
  return { name: top[0].name, score: top[0].prob, top }
}

const PUFF_MIN = 0.1 // Steam: below this it doesn't look like a puff at all
const MATCH_SCORE = 0.7
const SIGNATURE_SCORE = 0.9
const CIRCLE_SCORE = 0.5

/** Which spell shape a finished stroke is, with `el` charged (null = not a spell shape). */
export function readStroke(model: ShapeModel, pts: Pt[], el: string | null) {
  const m = recognizeShape(model, pts)
  const need = m.name === COUNTER ? CIRCLE_SCORE : STRICT_SHAPES.has(m.name) ? SIGNATURE_SCORE : MATCH_SCORE
  let shape = m.score >= need && m.name !== 'none' ? m.name : null
  if (el && el !== 'C' && !(el in COMBO_MIX) && (!shape || !isValidSpell(el, shape)) && m.name !== 'line') {
    const cands = [...shapesFor(el), ...(COUNTERS_ON && (el in BEATS || el === 'A' || el === 'U') ? [COUNTER] : [])]
    shape = matchAmong(m, pts, cands, (n) => (n === COUNTER ? 0.3 : STRICT_SHAPES.has(n) ? Infinity : n === 'h' ? 0.4 : n === 'blade' ? 0.65 : 0.5))
  }
  return { shape, m }
}

export function matchAmong(m: { top: { name: string; prob: number }[] }, points: Pt[], candidates: string[], minFor: (name: string) => number) {
  const none = m.top.find((t) => t.name === 'none')?.prob ?? 0
  const best = m.top.filter((t) => candidates.includes(t.name)).sort((a, b) => b.prob - a.prob)[0]
  // Written so that NaN fails: every comparison with it is false.
  if (!best || !(best.prob > none && best.prob >= minFor(best.name)) || !passesRules(best.name, points)) return null
  return best.name
}
