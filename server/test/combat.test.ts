// The fight's rules (apps/web/src/combat.ts, shared by the browser and the server): one test per bug fixed in the Dec 26
// audit, then random fights that must never break a basic rule.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Combat } from '../../apps/web/src/combat.ts'
import { ENCHANTER_SHAPE, SUMMON_SHAPE, type ClassId } from '../../apps/web/src/classes.ts'
import { COMBO_SHAPE, shapesFor, signsFor } from '../../apps/web/src/spells.ts'

/* eslint-disable @typescript-eslint/no-explicit-any -- reads and sets the fight's private state */
type Spec = [id: string, team: 'player' | 'enemy', cls: ClassId, maxHp?: number]
const T0 = 1000
const make = (...specs: Spec[]) => {
  const c = new Combat({ fighters: specs.map(([id, team, cls, maxHp = 350]) => ({ id, team, cls, maxHp })) } as any) as any
  c.update(T0)
  return c
}
/** Signs, draws for 100 ms and throws. */
const cast = (c: any, id: string, el: string, shape: string, t: number, how?: string) => {
  for (const l of signsFor(el)) c.sign(id, l, t)
  c.drawing(id, t)
  c.drew(id, shape, t + 100)
  return how ? c.handCommand(id, how, t + 100) : c.push(id, t + 100)
}
const run = (c: any, from: number, to: number) => {
  for (let t = from; t <= to; t += 10) c.update(t)
}
/** Deep in Steam's fog: the next attacks miss. */
const fog = (c: any, id: string) => {
  c.fogUntil[id] = T0 + 6000
  c.fogShots[id] = 45
}

test("a weak parry's leak into an Intercept doesn't protect them from the next spell", () => {
  const c = make(['a', 'player', 'summoner'], ['b', 'enemy', 'elementalist'])
  cast(c, 'a', 'golem', 'diamond', T0)
  c.loss.a.P = { n: 2, at: T0 + 700 }
  cast(c, 'b', 'F', 'line', T0 + 700)
  cast(c, 'a', 'pack', 'line', T0 + 750, 'intercept')
  run(c, T0 + 860, T0 + 1080)
  assert.equal(c.parry('a', T0 + 1080), 'reflected')
  assert.equal(c.caught, null)
})

test('a spell whose target goes out turns to their teammate at once, and can be parried', () => {
  const c = make(['a', 'player', 'elementalist'], ['b', 'player', 'elementalist'], ['m', 'enemy', 'elementalist', 5], ['n', 'enemy', 'elementalist'])
  c.aim('a', 'm')
  c.aim('b', 'm')
  cast(c, 'a', 'F', 'flame', T0) // lands at 950
  cast(c, 'b', 'E', 'line', T0 + 300) // takes m out at 720
  run(c, T0 + 410, T0 + 900)
  assert.ok(c.isOut('m'))
  assert.equal(c.parry('n', T0 + 900), 'reflected')
  run(c, T0 + 910, T0 + 1000)
  assert.equal(c.hp.n, 350)
})

test("a Runesmith's throws count in the match stats", () => {
  const c = make(['a', 'player', 'enchanter'], ['b', 'enemy', 'summoner'])
  let t = T0
  for (const [el, shape] of [['fury', 'ember'], ['blight', 'thorn'], ['verdict', 'line']]) {
    cast(c, 'a', el, shape, t)
    run(c, t + 110, t + 600)
    t += 600
  }
  assert.equal(c.stats.a.casts, 3)
  assert.equal(c.stats.a.fastestMs, 100)
  assert.deepEqual(c.stats.a.byElement, { fury: 1, blight: 1, verdict: 1 })
})

test("Steam makes every attack miss: gems, a Shield's burst and guard bites too", () => {
  const gems = make(['a', 'player', 'summoner'], ['b', 'enemy', 'elementalist'])
  fog(gems, 'a')
  cast(gems, 'a', 'pack', 'line', T0)
  run(gems, T0 + 110, T0 + 900)
  assert.equal(gems.hp.b, 350)

  const burst = make(['a', 'player', 'enchanter'], ['b', 'enemy', 'elementalist'])
  fog(burst, 'a')
  burst.shield.a = { cap: 10, brk: 24, took: 10, stored: 10, until: T0 + 200, leak: { share: 0 } }
  run(burst, T0 + 110, T0 + 1500)
  assert.equal(burst.hp.b, 350)

  const bite = make(['a', 'player', 'summoner'], ['b', 'enemy', 'elementalist'])
  fog(bite, 'a')
  cast(bite, 'a', 'wolf', 'fangs', T0, 'pull')
  cast(bite, 'b', 'F', 'line', T0 + 900)
  run(bite, T0 + 1010, T0 + 2300)
  assert.equal(bite.hp.b, 350)
})

test('half a parry on a spell that was going to miss lets nothing through', () => {
  const c = make(['a', 'player', 'elementalist'], ['b', 'enemy', 'elementalist'])
  fog(c, 'a')
  c.loss.b.P = { n: 2, at: T0 }
  cast(c, 'a', 'E', 'battlements', T0)
  run(c, T0 + 110, T0 + 850)
  c.parry('b', T0 + 850)
  run(c, T0 + 860, T0 + 2500)
  assert.equal(c.hp.b, 350)
})

test('a spell knocked away takes the drawing with it, and nothing starts one during a stun', () => {
  const c = make(['a', 'player', 'elementalist'], ['b', 'enemy', 'elementalist'])
  c.sign('b', 'F', T0)
  c.drawing('b', T0)
  cast(c, 'a', 'E', 'battlements', T0)
  run(c, T0 + 110, T0 + 1000)
  assert.equal(c.strokeStart.b, null)

  const stunned = make(['a', 'player', 'elementalist'], ['b', 'enemy', 'elementalist'])
  cast(stunned, 'a', 'I', 'cage', T0)
  run(stunned, T0 + 110, T0 + 960)
  assert.ok(stunned.isSilenced('b', T0 + 990))
  stunned.drawing('b', T0 + 990)
  assert.equal(stunned.strokeStart.b, null)
})

test("a fizzle's wait holds for a Runesmith's pull too", () => {
  for (const how of [undefined, 'pull']) {
    const c = make(['a', 'player', 'enchanter'], ['b', 'enemy', 'elementalist'])
    c.sign('a', 'fury', T0)
    c.drew('a', null, T0)
    assert.equal(cast(c, 'a', 'fury', 'ember', T0 + 10, how), 'fizzled', String(how))
  }
})

test('leaving with a Shield up throws nothing afterwards', () => {
  const c = make(['a', 'player', 'enchanter'], ['m', 'player', 'enchanter'], ['b', 'enemy', 'elementalist'])
  c.shield.a = { cap: 10, brk: 24, took: 10, stored: 10, until: T0 + 900, leak: { share: 0 } }
  c.leave('a', T0 + 800)
  run(c, T0 + 810, T0 + 3000)
  assert.equal(c.hp.b, 350)
})

test('a stun ends when whoever stunned them lands a hit, for every class', () => {
  for (const [cls, el, shape] of [['elementalist', 'F', 'line'], ['enchanter', 'fury', 'ember']] as const) {
    const c = make(['a', 'player', cls], ['b', 'enemy', 'elementalist'])
    c.silence('b', 1000, T0, 'a')
    cast(c, 'a', el, shape, T0)
    run(c, T0 + 110, T0 + 430)
    assert.equal(c.isSilenced('b', T0 + 430), false, cls)
  }
})

test('a sent-back light attack is still a light one', () => {
  const c = make(['a', 'player', 'enchanter'], ['b', 'enemy', 'elementalist'])
  cast(c, 'a', 'fury', 'ember', T0)
  run(c, T0 + 110, T0 + 380)
  assert.equal(c.parry('b', T0 + 380), 'reflected')
  assert.equal(c.bolts.at(-1).tier, 'light')
})

test('signs and shapes that every object has, or that aren\'t text, are refused', () => {
  for (const cls of ['elementalist', 'summoner', 'enchanter'] as const) {
    const c = make(['a', 'player', cls], ['b', 'enemy', cls])
    for (const bad of ['constructor', '__proto__', 'toString', '', 5, null, {}, []]) {
      assert.equal(c.sign('a', bad, T0), false, `${cls} ${String(bad)}`)
      assert.equal(c.drew('a', bad, T0), null)
    }
    assert.equal(c.chargeOf('a'), null)
  }
})

// ---- Random fights. The same ones every run.
let seed = 7920
const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const pick = <T>(a: readonly T[]) => a[Math.floor(R() * a.length)]

function noNaN(o: unknown, path: string, seen = new Set<unknown>()) {
  if (typeof o === 'number') assert.ok(!Number.isNaN(o), `NaN at ${path}`)
  if (!o || typeof o !== 'object' || seen.has(o)) return
  seen.add(o)
  for (const [k, v] of Object.entries(o)) noNaN(v, `${path}.${k}`, seen)
}

function check(c: any, now: number) {
  noNaN([c.hp, c.loss, c.chill, c.shield, c.ticking, c.flying, c.pack, c.sigils, c.dust, c.stats, c.view(now)], '')
  assert.equal(c.caught, null)
  assert.ok(c.flying.length < 100 && c.bolts.length < 400 && c.ticking.length < 400, 'something piles up')
  for (const id of c.ids) {
    assert.ok(Number.isInteger(c.hp[id]) && c.hp[id] >= 0 && c.hp[id] <= c.maxHp[id], `HP ${c.hp[id]}`)
    for (const el in c.loss[id]) {
      const p = c.powerOf(id, el, now)
      assert.ok(p >= 0 && p <= 1.2501, `power of ${el}: ${p}`)
    }
    assert.ok(c.pack[id].length <= 2 && c.sigils[id].length <= 4)
    if (c.isOut(id)) assert.ok(!c.pack[id].length && !c.sigils[id].length && !c.charge[id] && !c.ready[id] && !c.shield[id] && c.strokeStart[id] === null, 'out, but still holds something')
    if (c.isSilenced(id, now)) assert.ok(!c.charge[id] && !c.ready[id] && c.strokeStart[id] === null, 'stunned, but casting')
  }
}

test('random fights never break a basic rule', () => {
  let ended = 0
  for (let n = 0; n < 60; n++) {
    const [mine, theirs] = pick([[1, 1], [2, 2], [1, 2]])
    const c = make(...Array.from({ length: mine + theirs }, (_, i): Spec => ['abcd'[i], i < mine ? 'player' : 'enemy', pick(['elementalist', 'summoner', 'enchanter']), pick([50, 350])]))
    const next: Record<string, { at: number; shape: string; how: string } | null> = {}
    for (let now = T0; now < T0 + 60_000 && !c.winner; now += pick([8, 25, 25, 33, 50])) {
      for (const id of c.ids) {
        if (R() < 0.01) c.aim(id, pick(c.ids))
        if (R() < 0.02) c.parry(id, now)
        if (R() < 0.0001) c.leave(id, now)
        const q = next[id]
        if (q && now >= q.at) {
          next[id] = null
          c.drew(id, q.shape, now)
          if (q.how !== 'push') c.handCommand(id, q.how, now)
          c.push(id, now, R() * 2000, R() < 0.3, R() < 0.3)
        }
        if (q || R() > 0.12) continue
        const cls = c.classOf(id) as ClassId
        const el = pick(cls === 'elementalist' ? ['F', 'I', 'W', 'E', 'L', ...Object.keys(COMBO_SHAPE)] : cls === 'summoner' ? [...Object.keys(SUMMON_SHAPE), 'pack'] : Object.keys(ENCHANTER_SHAPE))
        for (const l of signsFor(el)) c.sign(id, l, now)
        c.drawing(id, now)
        const shape = cls === 'elementalist' ? pick(shapesFor(el)) : cls === 'enchanter' ? ENCHANTER_SHAPE[el as keyof typeof ENCHANTER_SHAPE] : el === 'pack' || c.familiar(id, el) ? 'line' : SUMMON_SHAPE[el as keyof typeof SUMMON_SHAPE]
        next[id] = { at: now + 100 + R() * 500, shape, how: pick(['push', 'push', 'pull', 'drop', 'up', 'rally', 'intercept']) }
      }
      c.update(now)
      check(c, now)
    }
    if (c.winner) ended++
  }
  assert.ok(ended > 40, `only ${ended} of 60 fights finished`)
})
