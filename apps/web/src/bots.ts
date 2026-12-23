// Bots (Dec 21): Easy, Medium, Hard and Insane for each class. They cast random spells their class can cast right now;
// the only difference between levels is how fast they go. No reading you, no parries. Speeds are set with
// `npm run sim:bots` (AI Difficulty.md).
import { SoloArena, type Cast, type Snapshot } from './battle'
import { CLASS_META, ENCH, ENCHANTER_SHAPE, SUMMON_SHAPE, type ClassId, type EnchanterId, type FamiliarId, type FamiliarView } from './classes'
import { castSteps, Combat, MAX_HP, POWER_STEP } from './combat'
import { CLASS_IDS } from './protocol'
import { COMBO_MIX, SIGNATURE, COMBO_SHAPE, MIXABLE } from './spells'
import { hideShrouded } from './teamView'

export const LEVELS = ['easy', 'medium', 'hard', 'insane'] as const
export type Level = (typeof LEVELS)[number]
export const LEVEL_NAME: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', insane: 'Insane' }
/** castPct: cast times, as a % of the training dummy's (higher = slower). gapMs: rest between casts. Set per class, so
 *  a level is about as hard whichever class you fight: Insane is about the old ladder's 9th bot. */
const PACE: Record<ClassId, Record<Level, { castPct: number; gapMs: number }>> = {
  elementalist: {
    easy: { castPct: 135, gapMs: 2100 },
    medium: { castPct: 102, gapMs: 1250 },
    hard: { castPct: 73, gapMs: 660 },
    insane: { castPct: 56, gapMs: 420 },
  },
  summoner: {
    easy: { castPct: 150, gapMs: 2400 },
    medium: { castPct: 102, gapMs: 1350 },
    hard: { castPct: 72, gapMs: 700 },
    insane: { castPct: 48, gapMs: 340 },
  },
  enchanter: {
    easy: { castPct: 150, gapMs: 2400 },
    medium: { castPct: 112, gapMs: 1550 },
    hard: { castPct: 88, gapMs: 1050 },
    insane: { castPct: 68, gapMs: 600 },
  },
}

export interface Bot { cls: ClassId; level: Level }
export const botId = (b: Bot) => `${b.cls}-${b.level}`
export const botName = (b: Bot) => `${LEVEL_NAME[b.level]} ${CLASS_META[b.cls].name}`
export const BOT_IDS = CLASS_IDS.flatMap((cls) => LEVELS.map((level) => botId({ cls, level })))

/** Power a spell needs (one quarter), and what the Summoner waits for before a call: a familiar called tired stays weak,
 *  and then going faster hardly makes the bot any harder. */
const CAST_POWER = 0.25
const CALL_POWER = 0.8

const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const ELS = Object.keys(SIGNATURE)
const COMBOS = Object.keys(COMBO_SHAPE).filter((c) => COMBO_MIX[c].every((el) => MIXABLE.includes(el)))

/** An order that will do something: the familiar isn't about to leave, and a Dragon has some breath to use. */
const orderWorks = (f: FamiliarView) => f.life > 0.1 && (f.id !== 'dragon' || f.b || f.breath > 0.3)

export class BotArena extends SoloArena {
  private bot: Bot = { cls: 'elementalist', level: 'easy' }
  private running = false

  start(now: number, bot: Bot, cls: ClassId) {
    this.bot = bot
    this.combat = new Combat({
      fighters: [
        { id: 'player', team: 'player', maxHp: MAX_HP, cls },
        { id: 'enemy', team: 'enemy', maxHp: MAX_HP, cls: bot.cls },
      ],
    })
    ;({ castPct: this.castPct, gapMs: this.gapMs } = PACE[bot.cls][bot.level])
    this.running = true
    this.enemy = null
    this.nextEnemyAt = now + 1200
  }
  stop() {
    this.running = false
    this.enemy = null
    this.combat = new Combat()
  }

  /** Whether it has the power (0..1) for a spell that uses these. */
  private has(els: readonly string[], need: number, now: number) {
    return els.every((el) => this.combat.powerOf('enemy', el, now) >= need)
  }

  /** Null = it hasn't the power for anything, so it waits. */
  protected pick(now: number): Cast | null {
    const roll = Math.random()
    if (this.bot.cls === 'summoner') {
      const out = this.combat.view(now).familiars.enemy ?? []
      const call = (Object.keys(SUMMON_SHAPE) as FamiliarId[]).filter((f) => !out.some((x) => x.id === f) && this.has([f], CALL_POWER, now))
      const ready = out.filter(orderWorks)
      if (call.length && (!out.length || (out.length < 2 && (roll < 0.5 || !ready.length)))) {
        const el = any(call)
        return { el, shape: SUMMON_SHAPE[el], how: Math.random() < 0.6 ? 'push' : 'pull' } // its first or second mode
      }
      if (!ready.length) return null // its familiars go on attacking by themselves
      const pack = roll > 0.8 && this.has(['pack'], CAST_POWER, now)
      if (pack && roll > 0.95) return { el: 'pack', shape: 'line', how: 'intercept' }
      if (pack && ready.length === 2) return { el: 'pack', shape: 'line', how: 'push' } // Rally
      return { el: any(ready).id, shape: 'line' } // an order
    }
    if (this.bot.cls === 'enchanter') {
      const view = this.combat.view(now)
      const runes = view.sigils?.enemy.length ?? 0
      const tempered = !!view.fortified?.enemy
      const full = runes >= (tempered ? ENCH.SIGIL_MAX_FORTIFY : ENCH.SIGIL_MAX)
      // Spark: Shatter the whole chain or Chip its oldest or newest rune. Always once the chain is full, sometimes before.
      if ((full || (runes >= 2 && roll < 0.35)) && this.has(['verdict'], CAST_POWER, now)) return { el: 'verdict', shape: 'line', how: Math.random() < 0.8 ? 'push' : Math.random() < 0.5 ? 'drop' : 'up' }
      const pool = (Object.keys(ENCHANTER_SHAPE) as EnchanterId[]).filter((el) => el !== 'verdict' && this.has([el], CAST_POWER, now))
      if (!pool.length) return null
      const el = any(pool)
      // Pull: Temper the chain or fuse into it. Neither does anything without runes out (and Temper only once).
      const pull = runes > 0 && !(el === 'ward' && tempered) && (Math.random() < 0.3 || (full && el !== 'ward'))
      return { el, shape: ENCHANTER_SHAPE[el], how: pull ? 'pull' : 'push' }
    }
    const combos = COMBOS.filter((c) => this.has(COMBO_MIX[c], CAST_POWER, now))
    if (roll < 0.1 && combos.length) {
      const el = any(combos)
      return { el, shape: COMBO_SHAPE[el] }
    }
    const els = ELS.filter((el) => this.has([el], CAST_POWER, now))
    if (!els.length) return null
    const el = any(els)
    // A signature costs more (Dec 22): without the power for it, a heavy.
    return { el, shape: roll < 0.5 ? 'line' : roll < 0.8 || !this.has([el], castSteps(el, SIGNATURE[el]) * POWER_STEP, now) ? 'h' : SIGNATURE[el] }
  }

  update(now: number): Snapshot {
    if (this.running) {
      this.combat.update(now)
      if (!this.combat.winner) this.castNext(now)
      if (this.combat.winner) {
        this.running = false
        this.enemy = null
      }
    }
    return { ...hideShrouded(this.combat.view(now)), enemyCast: this.enemyView(now), running: this.running }
  }
}
