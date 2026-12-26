import assert from 'node:assert/strict'
import test from 'node:test'
import type { WebSocket } from 'ws'
import { TEAM_GAP, makeTeams, type Entry, type Size } from '../matchmaking.ts'

const entry = (name: string, ratings: number[], waited: number, size: Size = '1v1'): Entry => ({
  members: ratings.map((rating, i) => ({ ws: null as unknown as WebSocket, token: name + (i || ''), rating })),
  since: Date.now() - waited,
  guest: false,
  mode: 'casual',
  size,
})
/** The two teams as names, each sorted. */
const names = (teams: [Entry[], Entry[]] | null) => teams && teams.map((t) => t.flatMap((e) => e.members.map((m) => m.token)).sort().join('+'))

test('1v1: nobody to play', () => {
  assert.equal(makeTeams([], '1v1', false), null)
  assert.equal(makeTeams([entry('a', [1500], 0)], '1v1', false), null)
})

test('1v1: the longest wait picks first, and gets the closest rating', () => {
  const line = [entry('a', [1500], 3000), entry('b', [1650], 2000), entry('c', [1480], 1000)]
  assert.deepEqual(names(makeTeams(line, '1v1', false)), ['a', 'c'])
})

test('1v1 Casual: 200 apart at first, 100 more every 5 s, anyone after 20 s', () => {
  const pair = (gap: number, waited: number) => makeTeams([entry('a', [1500], waited), entry('b', [1500 + gap], waited)], '1v1', false)
  assert.ok(pair(200, 0))
  assert.equal(pair(201, 0), null)
  assert.ok(pair(300, 5_100))
  assert.equal(pair(350, 5_100), null)
  assert.ok(pair(3000, 20_100))
})

test("1v1: the gap has to fit both players' windows", () => {
  assert.equal(makeTeams([entry('a', [1500], 30_000), entry('b', [2000], 0)], '1v1', false), null)
})

test('1v1 Ranked: 50 apart at first, and never more than 400', () => {
  const pair = (gap: number, waited: number) => makeTeams([entry('a', [1500], waited), entry('b', [1500 + gap], waited)], '1v1', true)
  assert.ok(pair(50, 0))
  assert.equal(pair(51, 0), null)
  assert.ok(pair(100, 10_100))
  assert.ok(pair(400, 3_600_000))
  assert.equal(pair(401, 3_600_000), null)
})

test('2v2: party against party before anything else, and a party is never split', () => {
  const line = [entry('p', [1500, 1500], 4000, '2v2'), entry('s', [1500], 3000, '2v2'), entry('t', [1500], 2000, '2v2'), entry('q', [1500, 1500], 1000, '2v2')]
  assert.deepEqual(names(makeTeams(line, '2v2', false)), ['p+p1', 'q+q1'])
  assert.deepEqual(names(makeTeams(line.slice(0, 3), '2v2', false)), ['p+p1', 's+t'])
  assert.equal(makeTeams(line.slice(0, 2), '2v2', false), null)
})

test('2v2: four solos split the fairest way', () => {
  const line = [1500, 1600, 1400, 1510].map((r, i) => entry('abcd'[i], [r], 1000, '2v2'))
  assert.deepEqual(names(makeTeams(line, '2v2', false))!.sort(), ['a+d', 'b+c']) // 1500 and 1510 against 1600 and 1400
  assert.equal(makeTeams(line.slice(0, 3), '2v2', false), null)
})

test('2v2 Ranked: solo teammates are never too far apart', () => {
  // The teams are only even as 1000 and 2000 against 1500 and 1500.
  const line = [1000, 2000, 1500, 1500].map((r, i) => entry('abcd'[i], [r], 3_600_000, '2v2'))
  assert.ok(2000 - 1000 > TEAM_GAP)
  assert.equal(makeTeams(line, '2v2', true), null)
  assert.ok(makeTeams(line, '2v2', false))
})
