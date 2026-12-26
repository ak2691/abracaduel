// Drawing and sign recognition with the real model files: the browser's own code, run here because it needs no browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ENCHANTER_CHARGES, SUMMON_CHARGES } from '../../apps/web/src/classes.ts'
import { resetHandedness, splitHands } from '../../apps/web/src/handInput.ts'
import { classify, loadEnchanterRecognizer, loadRecognizer, loadSummonRecognizer, parseLayers } from '../../apps/web/src/recognition.ts'
import { resample } from '../../apps/web/src/shapeGeometry.ts'
import { SHAPE_PATHS } from '../../apps/web/src/shapePaths.ts'
import { loadEnchanterShapeModel, loadShapeModel, loadSummonShapeModel, readStroke, type Pt } from '../../apps/web/src/shapes.ts'
import { COMBO_CHARGES, ELEMENTS, isValidSpell, shapesFor } from '../../apps/web/src/spells.ts'

// The models are served as files; here they're read from the disk. (This process only: every test file has its own.)
globalThis.fetch = (async (url: string) => new Response(readFileSync(new URL(`../../apps/web/public${url}`, import.meta.url)))) as typeof fetch
const signs = { letters: await loadRecognizer(), familiars: await loadSummonRecognizer(), runes: await loadEnchanterRecognizer() }
const shapes = { elementalist: await loadShapeModel(), summoner: await loadSummonShapeModel(), enchanter: await loadEnchanterShapeModel() }

/** A guide drawing's path (M, L, C, A, Z) as points. */
function points(d: string): Pt[] {
  const t = d.match(/[MLCAZ]|-?[\d.]+/g)!
  const out: Pt[] = []
  let i = 0
  let cmd = ''
  let [x, y, sx, sy] = [0, 0, 0, 0]
  const n = () => Number(t[i++])
  const to = (px: number, py: number) => out.push({ x: (x = px), y: (y = py) })
  while (i < t.length) {
    if (/[MLCAZ]/.test(t[i])) cmd = t[i++]
    if (cmd === 'Z') to(sx, sy)
    else if (cmd === 'M') {
      to(n(), n())
      ;[sx, sy, cmd] = [x, y, 'L']
    } else if (cmd === 'L') to(n(), n())
    else if (cmd === 'C') {
      const [x0, y0] = [x, y]
      const [ax, ay, bx, by, ex, ey] = [n(), n(), n(), n(), n(), n()]
      for (let k = 1; k <= 24; k++) {
        const u = k / 24
        const v = 1 - u
        to(v ** 3 * x0 + 3 * v * v * u * ax + 3 * v * u * u * bx + u ** 3 * ex, v ** 3 * y0 + 3 * v * v * u * ay + 3 * v * u * u * by + u ** 3 * ey)
      }
    } else if (cmd === 'A') {
      let [rx, ry] = [n(), n()]
      n() // turn: always 0 here
      const [big, sweep, ex, ey] = [n(), n(), n(), n()]
      const [dx, dy] = [(x - ex) / 2, (y - ey) / 2]
      const grow = Math.sqrt(Math.max(1, (dx / rx) ** 2 + (dy / ry) ** 2))
      ;[rx, ry] = [rx * grow, ry * grow]
      const far = rx * rx * dy * dy + ry * ry * dx * dx
      const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - far) / far)) * (big === sweep ? -1 : 1)
      const [px, py] = [(q * rx * dy) / ry, (-q * ry * dx) / rx]
      const [cx, cy] = [px + (x + ex) / 2, py + (y + ey) / 2]
      const from = Math.atan2((dy - py) / ry, (dx - px) / rx)
      let turn = Math.atan2((-dy - py) / ry, (-dx - px) / rx) - from
      if (sweep && turn < 0) turn += 2 * Math.PI
      if (!sweep && turn > 0) turn -= 2 * Math.PI
      for (let k = 1; k <= 48; k++) to(cx + rx * Math.cos(from + (turn * k) / 48), cy + ry * Math.sin(from + (turn * k) / 48))
    }
  }
  return out
}
/** Drawn at the camera: mirrored, and about this many pixels. */
const drawn = (shape: string, n: number): Pt[] => resample(points(SHAPE_PATHS[shape]), n).map((p) => ({ x: -p.x * 10, y: p.y * 10 }))

// Every spell with its drawing. Not Intercept's: that's Rally's line, then Pull.
const CASTS = [
  ...[...Object.keys(ELEMENTS), ...Object.keys(COMBO_CHARGES)].map((el) => ['elementalist', el] as const),
  ...Object.keys(SUMMON_CHARGES).map((el) => ['summoner', el] as const),
  ...Object.keys(ENCHANTER_CHARGES).map((el) => ['enchanter', el] as const),
].flatMap(([cls, el]) => shapesFor(el).filter((s) => s && isValidSpell(el, s) && !(el === 'pack' && s === 'aegis')).map((shape) => ({ cls, el, shape })))

test('every drawing in the guide reads as itself, with any of its signs', () => {
  assert.ok(CASTS.length > 20)
  const wrong = CASTS.filter(({ cls, el, shape }) => readStroke(shapes[cls], drawn(shape, 120), el).shape !== shape)
  assert.deepEqual(wrong.map((w) => `${w.el} ${w.shape}`), [])
})

test('an H drawn fast reads the same: the camera may catch no point on its crossbar', () => {
  for (let n = 9; n <= 30; n++) assert.equal(readStroke(shapes.elementalist, drawn('h', n), 'F').shape, 'h', `${n} points`)
})

test('broken strokes are no drawing, and never throw', () => {
  const bad: Pt[][] = [[], [{ x: 1, y: 1 }], Array(50).fill({ x: 5, y: 5 }), [{ x: 0, y: 0 }, { x: NaN, y: 1 }, { x: 2, y: 2 }], [{ x: 0, y: 0 }, { x: Infinity, y: 1 }, { x: 2, y: 2 }]]
  for (const [cls, el] of [['elementalist', 'F'], ['summoner', 'wolf'], ['enchanter', 'blight']] as const)
    for (const pts of bad) assert.equal(readStroke(shapes[cls], pts, el).shape, null)
})

test('sign models read a hand without throwing, and a broken one is no sign', () => {
  const hand = (v: number) => Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + (i % 4) * 0.02, y: 0.7 - i * 0.015, z: v, visibility: 0 }))
  for (const [name, model] of Object.entries(signs))
    for (const side of ['left', 'right'] as const) {
      const p = classify(model, hand(-0.02), side)
      assert.ok(p.confidence >= 0 && p.confidence <= 1, name)
      const flat = hand(0).map(() => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }))
      assert.ok(Number.isFinite(classify(model, flat, side).confidence), `${name}: every point in one spot`)
    }
})

test("a model file that doesn't fit is refused when it loads", () => {
  const layer = { inputs: 2, outputs: 1, w: [1, 2], b: [0], act: 'linear' } as unknown as Parameters<typeof parseLayers>[1][number]
  assert.equal(parseLayers('ok', [layer], ['A'], 2).length, 1)
  assert.throws(() => parseLayers('inputs', [layer], ['A'], 3))
  assert.throws(() => parseLayers('labels', [layer], ['A', 'B'], 2))
  assert.throws(() => parseLayers('weights', [{ ...layer, w: [1] }], ['A'], 2))
})

test('hands crossed while the camera starts are sorted out after a reset', () => {
  const hand = (x: number) => Array.from({ length: 21 }, (_, i) => ({ x: x + (i % 4) * 0.01, y: 0.7 - i * 0.015, z: 0, visibility: 0 }))
  const [left, right] = [{ label: 'Left' as const, score: 0.95 }, { label: 'Right' as const, score: 0.95 }]
  const none = { sign: null, draw: null }
  const uncrossed = () => splitHands([hand(0.2), hand(0.7)], [left, right], 'left', none).draw![0].x
  const before = uncrossed()
  resetHandedness()
  for (let i = 0; i < 40; i++) splitHands([hand(0.2), hand(0.7)], [right, left], 'left', none)
  resetHandedness()
  for (let i = 0; i < 40; i++) uncrossed()
  assert.equal(uncrossed(), before)
})
