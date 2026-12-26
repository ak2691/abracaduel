// The real server with no database (guests only), played by fake players over real sockets.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { CLOSED_ELSEWHERE, type StateFields } from '../../apps/web/src/protocol.ts'
import { Player, startServer, type Server } from './helpers.ts'

let server: Server
before(async () => {
  server = await startServer()
})
after(() => server?.stop())

const open = (token?: string) => Player.open(server.port, { token })
const queue = (p: Player) => p.send({ t: 'queue', mode: 'casual', size: '1v1' })
const searching = (p: Player) => p.wait('queue', (m) => m.queue.state === 'searching')
const found = (p: Player) => p.wait('queue', (m) => m.queue.state === 'found')
const off = (p: Player) => p.wait('queue', (m) => m.queue.state === 'off')

/** Two players in a room of their own, in its lobby. */
async function room() {
  const a = await open()
  const b = await open()
  a.send({ t: 'create' })
  const { code } = await a.wait('lobby')
  b.send({ t: 'join', code })
  await b.wait('lobby', (m) => m.seats.length === 2)
  return { a, b }
}

test('a socket says hello once: a second one changes nothing', async () => {
  const p = await open()
  const { name } = await p.wait('welcome')
  p.send({ t: 'hello', token: 'another-token-entirely' })
  assert.ok(!(await p.settle()).some((m) => m.t === 'welcome'))
  p.send({ t: 'create' })
  assert.equal((await p.wait('lobby')).seats[0].name, name)
  await p.close()
})

test('a fight: create, join, start; bad strokes; only your own power; a second tab takes the seat', async () => {
  const { a, b } = await room()
  a.send({ t: 'ready' })
  b.send({ t: 'ready' })
  await a.wait('countdown')
  await b.wait('countdown')
  a.send({ t: 'ready' })
  b.send({ t: 'ready' })
  await a.wait('start')
  await b.wait('start')

  // Infinity (1e999 in JSON), nonsense and points from another planet come out as plain numbers.
  a.send({ t: 'sign', el: 'F' })
  await b.wait('opp', (m) => m.ev.kind === 'charge')
  a.send('{"t":"stroke","a":1e999,"pts":[[1e999,-1e999],["x",null],null,[1e30,0.5],[-0.4,1.3]]}')
  const { ev } = await b.wait('opp', (m) => m.ev.kind === 'stroke')
  assert.ok(ev.kind === 'stroke')
  assert.deepEqual(ev.pts, [[10, -10], [0, 0], [0, 0], [10, 0.5], [-0.4, 1.3]])
  a.send({ t: 'cleared' })
  await b.wait('opp', (m) => m.ev.kind === 'cleared')

  // A real line, thrown, costs a some Fire power: a is told, b never is.
  for (let i = 0; i < 12; i++) {
    a.send({ t: 'stroke', a: 1.778, pts: [0, 1, 2].map((k) => [0.3 + (i * 3 + k) * 0.012, 0.7 - (i * 3 + k) * 0.012]) })
    await sleep(40) // drawn at a hand's pace: anything under 0.1 s in all fizzles (MIN_DRAW_MS)
  }
  a.send({ t: 'drew', shape: 'line' })
  a.send({ t: 'push' })
  const spent = await a.wait('state', (m) => !!m.d.power?.player?.F)
  assert.deepEqual(Object.keys(spent.d.power!), ['player'])
  const bSaw: Partial<StateFields>[] = (await b.settle()).flatMap((m) => (m.t === 'state' ? [m.d] : []))
  assert.ok(bSaw.some((d) => d.bolts?.length), 'b saw the spell')
  for (const d of bSaw) assert.ok(!d.power || Object.keys(d.power).join() === 'player')

  // The same player in another tab: the old one is told not to come back, the new one gets the whole state.
  const b2 = await open(b.token)
  assert.deepEqual(await b.closed, { code: CLOSED_ELSEWHERE, reason: 'Opened in another tab' })
  assert.equal((await b2.wait('welcome')).resumed, true)
  const full = (await b2.wait('state')).d
  assert.ok(full.fighters && full.hp)
  assert.deepEqual(full.power, { player: {} })
  await a.close()
  await b2.close()
})

test('a quick match: found, accepted, and nobody else can join its room', async () => {
  const a = await open()
  const b = await open()
  queue(a)
  await searching(a)
  queue(b)
  await found(a)
  await found(b)
  a.send({ t: 'accept' })
  b.send({ t: 'accept' })
  const { code, quick } = await a.wait('lobby')
  assert.equal(quick, true)
  await b.wait('lobby')
  b.send({ t: 'leave' }) // back to a lobby with a free seat
  await a.wait('lobby', (m) => m.seats.length === 1)
  const c = await open()
  c.send({ t: 'join', code })
  assert.equal((await c.wait('error')).msg, 'No room with that code.')
  await Promise.all([a, b, c].map((p) => p.close()))
})

test('a made-up party message is not a way to join one', async () => {
  const a = await open()
  const b = await open()
  a.send({ t: 'party', op: 'create' })
  const code = (await a.wait('party')).party!.code
  b.send({ t: 'party', op: 'x', code })
  assert.ok(!(await b.settle()).some((m) => m.t === 'party'))
  b.send({ t: 'party', op: 'join', code })
  assert.equal((await b.wait('party', (m) => !!m.party)).party!.members.length, 2)
  await a.close()
  await b.close()
})

test('closing a second tab keeps the first one in the queue; closing the first one leaves it', async () => {
  const tab1 = await open()
  await tab1.wait('welcome')
  const tab2 = await open(tab1.token)
  await tab2.wait('welcome')
  tab1.send({ t: 'party', op: 'create' }) // a party of one is told when a tab closes, so the test knows it was noticed
  await tab1.wait('party')
  queue(tab1)
  await searching(tab1)
  await tab1.settle()
  await tab2.close()
  await tab1.wait('party')
  const other = await open()
  queue(other)
  await found(other)
  await found(tab1)
  await tab1.close()
  await searching(other) // the match is off, and they're back in line
  await other.close()
})

test('a match starting takes its players out of the queue, and out of a found match', async () => {
  const { a, b } = await room()
  const c = await open()
  queue(b)
  await searching(b)
  queue(c)
  await found(b)
  await found(c)
  a.send({ t: 'ready' })
  b.send({ t: 'ready' })
  await off(b)
  await b.wait('countdown')
  await searching(c)
  assert.ok(!(await c.settle()).some((m) => m.t === 'queue'))
  await c.close()

  const r = await room()
  const d = await open()
  queue(r.b)
  await searching(r.b)
  r.a.send({ t: 'ready' })
  r.b.send({ t: 'ready' })
  await r.b.wait('countdown')
  queue(d)
  await searching(d)
  assert.ok(!(await d.settle()).some((m) => m.t === 'queue'))
  await Promise.all([a, b, d, r.a, r.b].map((p) => p.close()))
})

test('guest names never run out', async () => {
  const crowded = await startServer({ preload: './sameRandom.ts' })
  try {
    const names = new Set<string>()
    for (let i = 0; i < 3; i++) names.add((await (await Player.open(crowded.port)).wait('welcome')).name)
    assert.equal(names.size, 3)
    for (const n of names) assert.match(n, /^Guest\d{5,11}$/)
  } finally {
    await crowded.stop()
  }
})

test('none of this made the server log an error', () => {
  assert.doesNotMatch(server.log(), /failed|uncaught|unhandled/)
})
