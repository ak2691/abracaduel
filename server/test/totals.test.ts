// Totals over several matches, with a stand-in for the database that answers like pg: bigint columns as strings.
import assert from 'node:assert/strict'
import test from 'node:test'
import { db } from '../db.ts'
import { addMatchToTotals, totalsOf } from '../totals.ts'

const BIGINT_MAX = 9223372036854775807n
let row: Record<string, unknown> | undefined

const query = async (sql: string, params: unknown[] = []) => {
  if (sql.startsWith('INSERT INTO player_totals (user_id)')) row ??= { user_id: params[0], cast_ms_total: '0' }
  else if (sql.startsWith('INSERT INTO player_totals')) {
    const cols = sql.match(/\(([^)]*)\)/)![1].split(', ')
    const next = Object.fromEntries(cols.map((c, i) => [c, params[i]]))
    for (const c of ['by_element', 'by_spell']) next[c] = JSON.parse(String(next[c]))
    const ms = BigInt(String(next.cast_ms_total))
    if (ms > BIGINT_MAX) throw new Error('bigint out of range')
    row = { ...next, cast_ms_total: String(ms) }
  } else if (sql.startsWith('SELECT * FROM player_totals')) return { rows: row ? [{ ...row }] : [] }
  return { rows: [] }
}
Object.assign(db, { query, connect: async () => ({ query, release: () => {} }) })

test('a player with no matches has empty totals', async () => {
  const t = await totalsOf('1')
  assert.equal(t.casts, 0)
  assert.equal(t.cast_ms_total, 0)
})

test('matches add up, casting time included', async () => {
  for (let i = 0; i < 12; i++) await addMatchToTotals('1', 'casual', i !== 5, 'knockout', { casts: 10, castMsTotal: 15_000, fastestMs: 900 - i, drawings: 8, byElement: { F: 2 } })
  const t = await totalsOf('1')
  assert.equal(t.cast_ms_total, 180_000)
  assert.equal(t.casts, 120)
  assert.equal(t.casual_wins, 11)
  assert.equal(t.casual_losses, 1)
  assert.equal(t.streak, 6)
  assert.equal(t.best_streak, 6)
  assert.equal(t.fastest_ms, 889)
  assert.deepEqual(t.by_element, { F: 24 })
})
