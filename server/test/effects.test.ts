// The spell effects' rules that a picture can't show: timing counted from the throw, and names that must never crash the page.
// Drawn to text with react-dom/server. They're .tsx, so esbuild (apps/web's own) bundles them first, as the sims do.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const WEB = fileURLToPath(new URL('../../apps/web/', import.meta.url))
const req = createRequire(WEB + 'package.json')
const outfile = WEB + 'node_modules/.cache/effects-test.cjs'
req('esbuild').buildSync({
  stdin: {
    resolveDir: WEB + 'src',
    contents: `export { createElement as h } from 'react'
export { renderToStaticMarkup as draw } from 'react-dom/server'
export { Eye } from './arena25/Eye'
export { frameStyle } from './arena25/faces'
export { BoltLayer, Impacts, ParryRings, allLooks } from './effects2d'`,
  },
  bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', logLevel: 'error', outfile,
})
const { h, draw, Eye, frameStyle, BoltLayer, Impacts, ParryRings, allLooks } = req(outfile)

const bolt = (o: object = {}) => ({ id: 3, from: 'enemy', by: 'enemy', to: 'player', name: 'X', color: '#f00', kind: 'hit', el: 'E', shape: 'h', tier: 'heavy', fly: 900, t: 0, parryable: true, parryMs: 200, ...o })
/** The first animation-delay in `html`, in ms. */
const delays = (html: string) => /animation-delay:([^;"]*)/.exec(html)![1].split(', ').map(parseFloat)

test('a parry ring and an earthquake drawn late start as late as they are', (t) => {
  t.mock.method(performance, 'now', () => 10_000)
  for (const late of [0, 75, 250]) {
    const ring = draw(h(ParryRings, { side: 'player', bolts: [bolt({ t: 10_000 - late })], windowMs: 100 }))
    assert.deepEqual(delays(ring), [0 - late, 700 - late]) // it closes, and lights up for the last 200 ms
    const quake = draw(h(BoltLayer, { bolts: [bolt({ t: 10_000 - late, shape: 'battlements', tier: 'signature' })], deep: true }))
    assert.deepEqual(delays(quake), [0 - late, 900 - late])
  }
})

test('a charge the class does not have leaves the eye plain', () => {
  const eye = (cls: string, el?: string) => draw(h(Eye, { cls, mood: 'cast', el }))
  for (const cls of ['elementalist', 'summoner', 'enchanter'])
    for (const el of ['nope', 'valueOf', 'constructor', '__proto__', cls === 'enchanter' ? 'wolf' : 'fury']) assert.equal(eye(cls, el), eye(cls), `${cls} ${el}`)
  for (const [cls, el] of [['elementalist', 'F'], ['summoner', 'wolf'], ['enchanter', 'fury']]) assert.notEqual(eye(cls, el), eye(cls), `${cls} ${el}`)
  assert.deepEqual(frameStyle('summoner', ['valueOf', 'F']), frameStyle('summoner'))
})

test('a spell with an unknown element still draws', () => {
  for (const el of ['nope', 'valueOf', '__proto__']) {
    draw(h(BoltLayer, { bolts: [bolt({ el })], deep: true }))
    draw(h(Impacts, { side: 'player', bolts: [bolt({ el })] }))
  }
})

test('every look that can be thrown is prepared once, and nothing switched off is', () => {
  const looks = allLooks()
  assert.ok(looks.length > 30)
  assert.equal(looks.filter((b: { el: string }) => b.el === 'A' || b.el === 'U').length, 0)
})
