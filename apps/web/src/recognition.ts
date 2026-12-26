// Our own letter classifier (trained by ml/train_letters.py). Hand tracking lives in trackers.ts.
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { cachedModelLoader } from './modelLoader'

const LETTER_MODEL_URL = '/models/letters.json'

export type Hand = 'right' | 'left'

/** One dense layer: out = activation(in · W + b). W is stored row-major [inputs × outputs]. */
export interface Dense {
  w: Float32Array
  b: Float32Array
  inputs: number
  outputs: number
  activation: 'relu' | 'softmax'
}

export interface Recognizer {
  layers: Dense[]
  labels: string[]
  pairs: [number, number][] // point pairs whose distances are extra features
  dims: number // 3 = x/y/z per point; 2 = x/y only (no depth: live-webcam depth differs from the training photos)
  noneMin: number // "none" (no letter) wins only at this probability; below it, the best real letter
}

interface ModelJson {
  labels: string[]
  pairs: [number, number][]
  dims?: number
  noneMin?: number
  layers: { inputs: number; outputs: number; activation: Dense['activation']; w: number[]; b: number[] }[]
}

const DEFAULT_PAIRS: [number, number][] = [
  [4, 8], [4, 12], [4, 16], [4, 20], [8, 12], [8, 16], [8, 20], [12, 16], [12, 20], [16, 20],
  [4, 5], [4, 9], [4, 13], [4, 17],
]

/** A model file's layers as typed arrays. Throws if they don't fit together or don't take `inputs` numbers: a
 *  mismatched model would otherwise run and quietly read everything wrong. */
export function parseLayers(name: string, raw: ModelJson['layers'], labels: string[], inputs: number): Dense[] {
  const layers = raw.map((l) => ({ ...l, w: Float32Array.from(l.w), b: Float32Array.from(l.b) }))
  let size = inputs
  layers.forEach((l, i) => {
    if (l.inputs !== size) throw new Error(`${name} model: layer ${i} takes ${l.inputs} inputs but gets ${size}`)
    if (l.w.length !== l.inputs * l.outputs || l.b.length !== l.outputs) throw new Error(`${name} model: layer ${i} has the wrong number of weights`)
    if (!l.w.every(Number.isFinite) || !l.b.every(Number.isFinite)) throw new Error(`${name} model: layer ${i} has weights that aren't numbers`)
    size = l.outputs
  })
  if (!layers.length || size !== labels.length) throw new Error(`${name} model: ${size} outputs for ${labels.length} labels`)
  return layers
}

function parseRecognizer(name: string, model: ModelJson, defaultNoneMin: number): Recognizer {
  const pairs = model.pairs ?? DEFAULT_PAIRS
  // The inputs are 21 points of 2 or 3 numbers, then the pairs: a file without `dims` is read from their count.
  const dims = model.dims ?? ((model.layers[0]?.inputs ?? 0) - pairs.length) / 21
  if (dims !== 2 && dims !== 3) throw new Error(`${name} model: ${model.layers[0]?.inputs} inputs fit neither 2 nor 3 numbers a point`)
  return { layers: parseLayers(name, model.layers, model.labels, 21 * dims + pairs.length), labels: model.labels, pairs, dims, noneMin: model.noneMin ?? defaultNoneMin }
}

// The model is a tiny 77 → 256 → 64 → 25 network (24 letters + "none"), so we run it in plain TypeScript.
export const loadRecognizer = cachedModelLoader<ModelJson, Recognizer>(LETTER_MODEL_URL, (m) => parseRecognizer('letters', m, 0.5))
/** Lazy-loaded Summoner hand-sign network (ml/train_signs.py --cls summoner). */
export const loadSummonRecognizer = cachedModelLoader<ModelJson, Recognizer>('/models/summon_signs.json', (m) => parseRecognizer('summon_signs', m, 0.65))
/** Lazy-loaded Enchanter hand-sign network (ml/train_signs.py --cls enchanter). */
export const loadEnchanterRecognizer = cachedModelLoader<ModelJson, Recognizer>('/models/enchanter_signs.json', (m) => parseRecognizer('enchanter_signs', m, 0.8))

export function runLayer(layer: Dense, input: Float32Array): Float32Array {
  const inputs = layer.inputs
  const outputs = layer.outputs
  const w = layer.w
  const out = new Float32Array(outputs)
  out.set(layer.b)
  // Row-major traversal keeps W accesses sequential in cache and skips zeroed ReLU inputs.
  for (let i = 0; i < inputs; i++) {
    const xi = input[i]
    if (xi === 0) continue
    const row = i * outputs
    for (let o = 0; o < outputs; o++) out[o] += xi * w[row + o]
  }
  if (layer.activation === 'relu') {
    for (let o = 0; o < outputs; o++) if (out[o] < 0) out[o] = 0
  } else {
    let max = -Infinity
    for (let o = 0; o < outputs; o++) if (out[o] > max) max = out[o]
    let total = 0
    for (let o = 0; o < outputs; o++) {
      const e = Math.exp(out[o] - max)
      out[o] = e
      total += e
    }
    const inv = 1 / total
    for (let o = 0; o < outputs; o++) out[o] *= inv
  }
  return out
}

export interface Prediction {
  letter: string // most likely letter; '' when the model is sure it's no letter ("none")
  confidence: number // its probability
  prob: (letter: string) => number // probability of any letter (0 if the model doesn't know it)
  top: (n: number) => { letter: string; prob: number }[] // the n most likely letters
}

/**
 * Hand points in true proportions, as if the frame were square pixels. MediaPipe's x and y are
 * fractions of the frame's width and height (and z is on the width's scale), so the same hand looks
 * different on a landscape laptop and an upright phone. Scaling x and z by width / height fixes
 * that; the letter model is trained on points converted the same way (ml/train_letters.py).
 */
export function trueShape<T extends { x: number; y: number; z?: number }>(lm: T[], width: number, height: number): T[] {
  if (!width || !height) return lm
  const k = width / height
  return lm.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * k, ...(p.z !== undefined ? { z: p.z * k } : {}) }))
}

export function classify(rec: Recognizer, landmarks: NormalizedLandmark[], hand: Hand): Prediction {
  // Same normalization as training: wrist at the origin, scaled so wrist → middle knuckle = 1.
  // The model was trained on mirrored copies too, so both hands work; for left-handed
  // players we still mirror to the side most of the training data came from.
  const w = landmarks[0]
  const flip = hand === 'left' ? -1 : 1
  const scale = Math.hypot(landmarks[9].x - w.x, landmarks[9].y - w.y) || 1
  const d = rec.dims
  let x = new Float32Array(21 * d + rec.pairs.length)
  landmarks.forEach((p, i) => {
    x[i * d] = (flip * (p.x - w.x)) / scale
    x[i * d + 1] = (p.y - w.y) / scale
    if (d === 3) x[i * d + 2] = (p.z - w.z) / scale
  })
  // Extra features: distances between fingertips, and from the thumb tip to each knuckle.
  rec.pairs.forEach(([a, b], k) => {
    const dz = d === 3 ? x[a * 3 + 2] - x[b * 3 + 2] : 0
    x[21 * d + k] = Math.hypot(x[a * d] - x[b * d], x[a * d + 1] - x[b * d + 1], dz)
  })
  for (const layer of rec.layers) x = runLayer(layer, x)

  // "none" = a hand that isn't a letter (open 5, relaxed, between letters). It wins only when sure;
  // otherwise the best real letter is reported with its (then lower) probability.
  const none = rec.labels.indexOf('none')
  let best = none === 0 ? 1 : 0
  for (let i = 0; i < x.length; i++) if (i !== none && x[i] > x[best]) best = i
  if (none >= 0 && x[none] >= rec.noneMin) best = none
  const probs = x
  return {
    letter: best === none ? '' : rec.labels[best],
    confidence: probs[best],
    prob: (letter) => {
      const i = rec.labels.indexOf(letter)
      return i < 0 ? 0 : probs[i]
    },
    top: (n) =>
      Array.from(probs, (prob, i) => ({ letter: rec.labels[i], prob }))
        .sort((a, b) => b.prob - a.prob)
        .slice(0, n),
  }
}
