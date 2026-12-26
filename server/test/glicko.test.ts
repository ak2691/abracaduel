import assert from 'node:assert/strict'
import test from 'node:test'
import { NEW_PLAYER, rate } from '../glicko.ts'

test('two new players: the known Glicko-2 result, and the loser mirrors the winner', () => {
  const won = rate(NEW_PLAYER, NEW_PLAYER, 1)
  const lost = rate(NEW_PLAYER, NEW_PLAYER, 0)
  assert.ok(Math.abs(won.rating - 1662.31) < 0.05, String(won.rating))
  assert.ok(Math.abs(won.rd - 290.32) < 0.05, String(won.rd))
  assert.ok(Math.abs(won.rating + lost.rating - 3000) < 1e-6)
})

test('an upset moves a rating more than an expected win, and a settled player moves less than a new one', () => {
  const me = { rating: 1500, rd: 80, vol: 0.06 }
  const strong = { rating: 1800, rd: 80, vol: 0.06 }
  const weak = { rating: 1200, rd: 80, vol: 0.06 }
  const upset = rate(me, strong, 1).rating - 1500
  const expected = rate(me, weak, 1).rating - 1500
  assert.ok(upset > expected && expected > 0)
  assert.ok(rate({ ...me, rd: 350 }, strong, 1).rating - 1500 > upset)
})

test('certainty never drops under the floor, and the numbers stay finite over a long run', () => {
  let p = NEW_PLAYER
  for (let i = 0; i < 500; i++) p = rate(p, { rating: 1500, rd: 50, vol: 0.06 }, i % 2 ? 1 : 0)
  assert.ok(p.rd >= 45 && Number.isFinite(p.rating) && Number.isFinite(p.vol))
})
