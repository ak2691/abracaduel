// Bot sim (Dec 21): how often scripted players beat each bot, to set the levels' speeds (bots.ts).
// Run: npm run sim:bots -- [bot class: elementalist|summoner|enchanter|all] [fights per cell, default 60]
// PACE='150,2200;60,300' tries other speeds (castPct,gapMs) instead of the levels.
// LEVEL=hard runs one level. MOVES=1 lists what each bot cast. Run cells side by side to save time.
//
// It's the real BotArena. The players are class-sim's: their SKILLS, and each class's hand-written starting plans in turn.
// Limits: they don't learn a bot's habits, and they can't be surprised or get tired. Playtests decide.
import { BotArena, LEVELS, type Bot, type Level } from '../src/bots'
import type { ClassId } from '../src/classes'
import { CLASS_IDS } from '../src/protocol'
import { SKILLS, STARTS, player, step } from './class-sim'

// The same fights every run.
let seed = 12345
Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647

const [who = 'all', count = '60'] = process.argv.slice(2)
const N = Number(count)
const paces = process.env.PACE?.split(';').map((p) => p.split(',').map(Number))

/* eslint-disable @typescript-eslint/no-explicit-any -- reads the fight's private state, like class-sim */
function fight(bot: Bot, pace: number[] | null, cls: ClassId, skill: string, i: number, moves: Record<string, number>) {
  const arena: any = new BotArena()
  let now = 1000
  arena.start(now, bot, cls)
  if (pace) [arena.castPct, arena.gapMs] = pace
  const c = arena.combat
  const me = player('player', 'enemy', { cls, w: STARTS[cls][i % STARTS[cls].length], k: SKILLS[skill] })
  me.next = now + 1000
  let last: any = null
  while (!c.winner && now < 300000) {
    now += 33
    arena.update(now)
    if (last && !arena.enemy) {
      const out = c.fizzledUntil.enemy > now ? 'FIZZLED' : now < last.ends ? 'STOPPED' : `${last.el}:${last.shape}${last.how && last.how !== 'push' ? `:${last.how}` : ''}`
      moves[out] = (moves[out] ?? 0) + 1
    }
    last = arena.enemy
    step(c, me, now, false)
  }
  return { won: c.winner === 'player' ? 1 : c.winner ? 0 : 0.5, s: (now - 1000) / 1000 }
}

for (const cls of who === 'all' ? CLASS_IDS : [who as ClassId]) {
  const rows: [string, Level, number[] | null][] = paces ? paces.map((p) => [p.join(','), 'easy', p]) : LEVELS.filter((l) => !process.env.LEVEL || l === process.env.LEVEL).map((l) => [l, l, null])
  for (const [name, level, pace] of rows) {
    const moves: Record<string, number> = {}
    let line = `${cls.padEnd(12)} ${name.padEnd(9)}`
    for (const skill of Object.keys(SKILLS)) {
      const by: number[] = []
      let s = 0
      for (const mine of CLASS_IDS) {
        let won = 0
        for (let i = 0; i < N; i++) {
          const r = fight({ cls, level }, pace, mine, skill, i, moves)
          won += r.won
          s += r.s
        }
        by.push(Math.round((won / N) * 100))
      }
      line += ` | ${skill} ${String(Math.round(by.reduce((a, b) => a + b) / by.length)).padStart(3)}% (${by.join('/')}) ${Math.round(s / N / CLASS_IDS.length)}s`
    }
    console.log(line)
    if (process.env.MOVES) {
      const all = Object.values(moves).reduce((a, b) => a + b, 0)
      console.log('   ' + Object.entries(moves).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m} ${((n / all) * 100).toFixed(1)}%`).join(', '))
    }
  }
}
