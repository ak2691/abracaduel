// Bots (Dec 19): Easy, Medium and Hard for each class. They cast random spells their class has; the only difference
// between levels is how fast they go. No reading you, no parries.
import { SoloArena, type Cast, type Snapshot } from './battle'
import { CLASS_META, ENCHANTER_SHAPE, STANCE_SHAPE, SUMMON_SHAPE, type ClassId, type EnchanterId, type FamiliarId } from './classes'
import { Combat, MAX_HP } from './combat'
import { CLASS_IDS } from './protocol'
import { COMBO_MIX, SIGNATURE, COMBO_SHAPE, MIXABLE } from './spells'
import { hideShrouded } from './teamView'

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]
export const LEVEL_NAME: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
/** castPct: cast times, as a % of the training dummy's (higher = slower). gapMs: rest between casts. */
const PACE: Record<Level, { castPct: number; gapMs: number }> = {
  easy: { castPct: 130, gapMs: 2000 },
  medium: { castPct: 85, gapMs: 1000 },
  hard: { castPct: 65, gapMs: 500 },
}
/** On top of that, so a level is about as hard in every class (higher = slower). */
const CLASS_PACE: Record<ClassId, number> = { elementalist: 1, summoner: 0.85, enchanter: 1.2 }

export interface Bot { cls: ClassId; level: Level }
export const botId = (b: Bot) => `${b.cls}-${b.level}`
export const botName = (b: Bot) => `${LEVEL_NAME[b.level]} ${CLASS_META[b.cls].name}`
export const BOT_IDS = CLASS_IDS.flatMap((cls) => LEVELS.map((level) => botId({ cls, level })))

const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const ELS = Object.keys(SIGNATURE)
const COMBOS = Object.keys(COMBO_SHAPE).filter((c) => COMBO_MIX[c].every((el) => MIXABLE.includes(el)))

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
    this.castPct = PACE[bot.level].castPct * CLASS_PACE[bot.cls]
    this.gapMs = PACE[bot.level].gapMs * CLASS_PACE[bot.cls]
    this.running = true
    this.enemy = null
    this.nextEnemyAt = now + 1200
  }
  stop() {
    this.running = false
    this.enemy = null
    this.combat = new Combat()
  }

  protected pick(now: number): Cast {
    const roll = Math.random()
    if (this.bot.cls === 'summoner') {
      const out = this.combat.view(now).familiars.enemy ?? []
      const call = (Object.keys(SUMMON_SHAPE) as FamiliarId[]).filter((f) => !out.some((x) => x.id === f))
      if (!out.length || (out.length < 2 && roll < 0.5)) {
        const el = any(call)
        return { el, shape: SUMMON_SHAPE[el] }
      }
      if (roll < 0.8) return { el: any(out).id, shape: 'line' } // an order
      if (roll < 0.88) return { el: any(out).id, shape: STANCE_SHAPE }
      return { el: 'pack', shape: 'line', how: roll < 0.96 ? 'push' : 'intercept' }
    }
    if (this.bot.cls === 'enchanter') {
      if ((this.combat.view(now).hex?.player?.bomb ?? 0) > 0 && roll < 0.25) return { el: 'verdict', shape: 'line', how: 'drop' }
      const el = any(Object.keys(ENCHANTER_SHAPE) as EnchanterId[])
      return { el, shape: ENCHANTER_SHAPE[el], how: Math.random() < 0.75 ? 'push' : 'pull' }
    }
    if (roll < 0.1) {
      const el = any(COMBOS)
      return { el, shape: COMBO_SHAPE[el] }
    }
    const el = any(ELS)
    return { el, shape: roll < 0.5 ? 'line' : roll < 0.8 ? 'h' : SIGNATURE[el] }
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
