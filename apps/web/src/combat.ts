// Combat rules shared by practice mode (in the browser) and online matches (on the server).
// No DOM, no timers: the caller passes `now` (ms). Design: Overview.md; numbers below.
import { COMBO, COMBOS_ON, COMBO_CHARGES, COMBO_MIX, COUNTER, COUNTERS_ON, ELEMENTS, FORMS, MIXABLE, PUNCHES, QUICK, beats, chargeInfo, comboOf, elementOn, isMixCounter, isValidSpell, mixBeats, mixCounter, spellName } from './spells'

import type { HandCmd } from './protocol'
import {
  ALONE_FADE, BITE, BLAST, BREATH_CURVE, BREATH_MS, CADENCE_MS, CALL_COST, DUST_DMG, DUST_HEAL, DUST_MAX, DUST_MS, ENCH, ENCHANTER_CHARGES, FADE, GEM_DMG, HIT_LOSS, INTERCEPT_MS, LINK, INTERCEPT_CAP, INTERCEPT_MULT, LIFE_DOT, LIFE_DRAIN, LIFE_HIT, LIFE_ORDER, LIFE_RALLY, PACK, PACK_FIRST_MS, PACK_MAX, PECK, PECK_DRAIN, PECK_HEAL_MULT, PECK_TICKS, RECHARGE_SHOW_MS,
  STANCE, STANCE_NAME, STONE_BLOCK, STONE_THROW, STRIKE_FIRST_MS, STRIKE_MS, SUMMON_CHARGES, SUMMON_SHAPE, SWOOP_FLY_MS, SWOOP_LOCK_MS, isEnchanterCharge, isFamiliar, isSigilId, type ClassId, type FamiliarId, type SigilId, type Stance,
} from './classes'
import {
  TORN, AEGIS_BREAK, AEGIS_BURST, AEGIS_HP, AEGIS_MS, AEGIS_RETURN, ARC_FLY, BLESS, BURN, castSteps, CHILL, CHILL_HEAVY_MS, CHILL_MS, COMBO_HIT, COUNTER_CHIP, COUNTER_CUTOFF, COUNTER_DRAIN, COUNTER_SILENCE_MS, DOOM_DMG, DOOM_LIFT, DOOM_MS, EXECUTE, FIZZLE_LOCK_MS, FLY_MS, GLACIER_DMG, GLACIER_HP, GLACIER_MS, GRAVE, GROUNDED_MS, HEAL, ICE_CURVE, ICE_FROM, ICE_MIN_FLY, ICE_TO, INTERRUPT_LOCK_MS, LAG_CAP_MS, LOB_FLY, MAGMA, MAX_HP, METEOR_BURN, MIN_DRAW_MS, PARRY_HINT_MS, PARRY_MISS_MS, PARRY_POWER, PARRY_WINDOW_MS, PECK_TICK_MS, PLASMA, POWER_DECAY_MS, POWER_FLOOR, POWER_MAX_STEPS, POWER_STEP, PRISON_CHILL, PRISON_SILENCE_MS, PUNCH, PUNCH_STATIC, READY_LIFE_MS, REFLECT_POWER, REFLECT_SPEED, REGEN, SCORCH_BONUS, SHROUD_MIN_MS, SHROUD_MS, SIG_HIT, SNAP_FLY, SNAP_WEAR, SOAK, STATIC_PULSES, STEAM_HIT, STEAM_MS, STEAM_SOAK, STORM, STUN_MIN_MS, SUNFIRE, THERMAL, THUNDERBOLT_STATIC, TICK_MS, TIDAL_HEAL, TWILIGHT_EXPOSE, TWILIGHT_GUARD, TWILIGHT_MS, WHIFF_MS,
  canLob, canSnap, flyMs, iceBurn, lobDmg, lobK, newStats, other, parryMs,
  type Bolt, type CastResult, type ChainPayload, type CombatView, type Familiar, type FamiliarHit, type Fid, type FighterSpec, type FighterStats, type Float, type Mark, type Note, type Side, type Sigil, type Static, type Ticking,
} from './combatTypes'

export * from './combatTypes'
export { isValidSpell }

const bump = (r: Record<string, number>, k: string) => (r[k] = (r[k] ?? 0) + 1)

// Bolts, notes and floats share one count that never restarts: the spell art, hit shakes and sounds remember the ids they've
// shown, so a new fight starting over at 0 had its first spells skipped as already shown (Dec 12, the tutorial).
let nextId = 0

const FAMILIARS = Object.keys(SUMMON_SHAPE) as FamiliarId[] // in the order of the power bar
/** The angry Golem's throw, before its power counts. */
const angryThrow = (anger: number) => Math.min(STANCE.rampartMax, STANCE.rampartThrow + anger * STANCE.rampartAnger)
const angryShare = (anger: number) => Math.round((100 * (angryThrow(anger) - STANCE.rampartThrow)) / (STANCE.rampartMax - STANCE.rampartThrow)) / 100
const weakest = (pack: Familiar[]) => pack.reduce((a, b) => (b.life < a.life ? b : a))

export class Combat {
  /** Per-fighter match stats (online results). */
  stats: Record<Fid, FighterStats> = {}
  /** The spell that knocked out the last fighter (the result's "finished with"). */
  finisher: string | null = null
  private lastSpellOn: Record<Fid, string> = {} // the last spell that landed on each fighter
  hp: Record<Fid, number> = {}
  private fighters: FighterSpec[]
  private ids: Fid[]
  private team: Record<Fid, Side> = {}
  private maxHp: Record<Fid, number> = {}
  private silencedUntil: Record<Fid, number> = {}
  private stunBy: Record<Fid, Fid | null> = {} // who stunned them (their next hit ends it)
  private fizzledUntil: Record<Fid, number> = {}
  private dryUntil: Record<Fid, number> = {} // a fizzle from throwing without enough power
  private caught: Fid | null = null // whose pack intercepted the spell landing now: its effects don't reach them
  private lockedUntil: Record<Fid, number> = {} // interrupted or whiffed: no signing, drawing or throwing
  private parryLockUntil: Record<Fid, number> = {} // after a parry (landed or missed): no throws until then. Not a fizzle.
  // active = last drawing/charging activity (idle fade); since = when charged
  private charge: Record<Fid, { el: string; since: number; active: number; mix?: string[] } | null> = {}
  private ready: Record<Fid, { el: string; shape: string; at: number; out?: FamiliarId } | null> = {} // out: the familiar you picked to make room for this call
  private loss: Record<Fid, Record<string, { n: number; at: number }>> = {}
  private strokeStart: Record<Fid, number | null> = {} // when the current stroke began
  notes: Note[] = []
  private static: Record<Fid, Static | null> = {}
  private chill: Record<Fid, { pct: number; until: number } | null> = {}
  private knocked: Record<Fid, number> = {}
  private dealt: Record<Fid, number> = {}
  private shield: Record<Fid, { cap: number; brk: number; took: number; stored: number; until: number; leak?: { share: number } } | null> = {} // Aegis (see AEGIS_HP)
  private landBurst: number | null = null // the Aegis burst landing right now: its damage
  private doomAt: Record<Fid, number> = {}
  private doomBy: Record<Fid, Fid> = {}
  private shroudUntil: Record<Fid, number> = {}
  private shroudHp: Record<Fid, number> = {} // HP when they went hidden (what the other side keeps seeing)
  private guardUntil: Record<Fid, number> = {}
  private exposedUntil: Record<Fid, number> = {}
  private soakedUntil: Record<Fid, number> = {}
  private groundedUntil: Record<Fid, number> = {} // power recovery stopped until then (see lossOf)
  private blessedUntil: Record<Fid, number> = {}
  // Dec 3: the power of the spell that left each bonus (Twilight's guard/expose, Soaked, Blessed): the % scales, the time doesn't.
  private fxPower: Record<string, number> = {}
  private fxp = (k: string, side: Fid) => this.fxPower[`${k}:${side}`] ?? 1
  private landEl: string | null = null // the element of the spell landing right now (Soaked checks for Lightning)
  private fogUntil: Record<Fid, number> = {}
  private fogShots: Record<Fid, number> = {}
  private noHealUntil: Record<Fid, number> = {}
  private aimAt: Record<Fid, Fid | null> = {} // who each fighter aims at (null = default target)
  private lastHitBy: Record<Fid, Fid | null> = {} // the last enemy that hit them (default target)
  private ticking: Ticking[] = []
  private flying: { caster: Fid; target: Fid; el: string; shape: string; landAt: number; bolt: Bolt; power?: number; castPower?: number; reflects?: number; miss?: boolean; weak?: boolean; burst?: number; fam?: FamiliarHit; chain?: ChainPayload; ice?: { id: number; fly: number; parryable?: boolean } }[] = [] // ice: the Glacier it will hit, and its flight without it
  private staggeredUntil: Record<Fid, number> = {} // a missed parry: no parrying again until then
  private lag: Record<Fid, number> = {} // online: each player's round trip, capped (see LAG_CAP_MS)
  private lastParryable: Record<Fid, { at: number }> = {} // the last parryable spell that landed on each side (a late parry)
  private pendingWeak = false // the counterspell / interrupt landing right now was cast under COUNTER_CUTOFF power
  private pendingMiss = false // the spell landing right now was thrown from Steam's fog: it misses
  private landBoost = 1 // extra damage of the super landing right now (lobDmg)
  private landScale = 1 // the power of the spell landing right now (a reflected one hits softer)
  private landCastPower = 1 // just the cast-power part of landScale (Lightning's static cutoff)
  private doomScale: Record<Fid, number> = {} // a Doom's power when it landed
  private pack: Record<Fid, Familiar[]> = {}
  private interceptUntil: Record<Fid, number> = {} // by who is protected
  private interceptBy: Record<Fid, Fid> = {} // ...and whose pack does it
  private sigils: Record<Fid, Sigil[]> = {}
  private fortified: Record<Fid, boolean> = {}
  private landChain: ChainPayload | null = null
  private blightUntil: Record<Fid, number> = {} // Enchanter Blight: healing cut (ENCH.BLIGHT_HEAL) & familiar fade
  private lastCastEl: Record<Fid, string | null> = {} // the last charge each fighter cast
  ageless = false // lessons and the tutorial: familiars lose no life (time, orders, hits); only a third call replaces one
  private packTick = 0 // when the packs were last advanced
  private dust: Record<Fid, { n: number; power: number; until: number; by: Fid } | null> = {} // power: each dust's strength, added up
  private pecked: Record<Fid, { left: number; next: number; power: number; mult: number } | null> = {}
  private landFam: FamiliarHit | null = null // the familiar's attack landing right now
  private by: Fid | null = null // who caused the damage being dealt right now
  floats: Float[] = []
  private marks: Mark[] = []
  bolts: Bolt[] = []
  winner: Side | null = null

  /** 1v1: `dummy`: the enemy can't be hurt (training dummy, infinite health). `trainee`: nor can you.
   *  Team modes: pass `fighters` (each with its own team and max HP). */
  constructor(opts: { dummy?: boolean; trainee?: boolean; cls?: ClassId; fighters?: FighterSpec[] } = {}) {
    this.fighters = opts.fighters ?? [
      { id: 'player', team: 'player', maxHp: opts.trainee ? Infinity : MAX_HP, ...(opts.cls ? { cls: opts.cls } : {}) },
      { id: 'enemy', team: 'enemy', maxHp: opts.dummy ? Infinity : MAX_HP },
    ]
    this.ids = this.fighters.map((f) => f.id)
    for (const f of this.fighters) {
      this.team[f.id] = f.team
      this.maxHp[f.id] = f.maxHp
      this.hp[f.id] = f.maxHp
      this.silencedUntil[f.id] = 0
      this.stunBy[f.id] = null
      this.fizzledUntil[f.id] = 0
      this.dryUntil[f.id] = 0
      this.parryLockUntil[f.id] = 0
      this.lockedUntil[f.id] = 0
      this.charge[f.id] = null
      this.ready[f.id] = null
      this.strokeStart[f.id] = null
      this.static[f.id] = null
      this.chill[f.id] = null
      this.knocked[f.id] = 0
      this.dealt[f.id] = 0
      this.stats[f.id] = newStats()
      this.shield[f.id] = null
      this.doomAt[f.id] = 0
      this.shroudUntil[f.id] = 0
      this.guardUntil[f.id] = 0
      this.exposedUntil[f.id] = 0
      this.soakedUntil[f.id] = 0
      this.groundedUntil[f.id] = 0
      this.blessedUntil[f.id] = 0
      this.fogUntil[f.id] = 0
      this.fogShots[f.id] = 0
      this.noHealUntil[f.id] = 0
      this.aimAt[f.id] = null
      this.lastHitBy[f.id] = null
      this.staggeredUntil[f.id] = 0
      this.loss[f.id] = {}
      this.pack[f.id] = []
      this.interceptUntil[f.id] = 0
      this.interceptBy[f.id] = f.id
      this.sigils[f.id] = []
      this.fortified[f.id] = false
      this.blightUntil[f.id] = 0
      this.lastCastEl[f.id] = null
      this.dust[f.id] = null
      this.pecked[f.id] = null
    }
  }

  /** Power lost on `side`'s element right now, in POWER_STEP units (it recovers over time). */
  private lossOf(side: Fid, el: string, now: number) {
    const w = this.loss[side][el]
    if (w && this.familiar(side, el)) return w.n // no recovery while the familiar is out
    if (w && w.n < 0) return w.n // overcharged (Fairy Recharge): it keeps until it's called or drained
    return w ? Math.max(0, w.n - Math.max(0, now - Math.max(w.at, this.groundedUntil[side] ?? 0)) / POWER_DECAY_MS) : 0
  }
  private classOf(id: Fid): ClassId {
    return this.fighters.find((f) => f.id === id)?.cls ?? 'elementalist'
  }
  /** Everything `id` can charge (what a drain on all its power hits). */
  private chargesOf(id: Fid) {
    const c = this.classOf(id)
    return Object.keys(c === 'summoner' ? SUMMON_CHARGES : c === 'enchanter' ? ENCHANTER_CHARGES : ELEMENTS)
  }
  private familiar(side: Fid, el: string) {
    return this.pack[side].find((f) => f.id === el)
  }
  /** Writes down every loss as it stands now, so a change to Grounded only affects what comes after. */
  private rebaseLoss(side: Fid, now: number) {
    for (const e of Object.keys(this.loss[side])) this.loss[side][e] = { n: this.lossOf(side, e, now), at: now }
  }
  /** Grounded for `ms` (already scaled): only if that's longer than what's left. */
  private ground(side: Fid, ms: number, color: string, now: number) {
    if (this.caught === side) return
    if (now + ms <= (this.groundedUntil[side] ?? 0)) return
    this.rebaseLoss(side, now)
    this.groundedUntil[side] = now + ms
    this.float(side, 'Grounded', color, now)
  }
  /** Lowers `side`'s power on each of `els` by `steps` POWER_STEPs (down to the floor). */
  private drain(side: Fid, els: string[], steps: number, now: number) {
    if (this.caught === side) return
    for (const e of els) this.loss[side][e] = { n: Math.min(POWER_MAX_STEPS, this.lossOf(side, e, now) + steps), at: now }
  }
  /** When each weakened element is back to full power (for the server: unlike the power, these hold still between casts). */
  powerEnds(now: number): Record<Fid, Record<string, number>> {
    const out: Record<Fid, Record<string, number>> = {}
    for (const s of this.ids) {
      const ground = this.groundedUntil[s] ?? 0
      const rec: Record<string, number> = {}
      const loss = this.loss[s]
      for (const e in loss) {
        const w = loss[e]
        const t = (w.at > ground ? w.at : ground) + w.n * POWER_DECAY_MS
        if (t > now) rec[e] = t
      }
      out[s] = rec
    }
    return out
  }
  /** True if `side` has at least `steps` pips available on every element in `els`. */
  private hasPower(side: Fid, els: string[], steps: number, now: number) {
    const need = steps * POWER_STEP - 1e-6
    return els.every((e) => this.powerOf(side, e, now) >= need)
  }
  /** The power `side`'s next spell of `el` would have (1 = fresh). */
  powerOf(side: Fid, el: string, now: number) {
    return Math.max(POWER_FLOOR, 1 - POWER_STEP * this.lossOf(side, el, now))
  }
  /** Dec 21, the tutorial: plants a Fury sigil on `by` so Shatter/Chip steps have a target to fire. */
  lessonBomb(_target: Fid, by: Fid, now: number) {
    if (this.sigils[by]?.length) return
    this.sigils[by].push({ id: 'fury', hp: ENCH.SIGIL_HP, hpMax: ENCH.SIGIL_HP, power: 1, fuses: [] })
    this.float(by, 'Ember Rune', ENCHANTER_CHARGES.fury.color, now)
  }
  /** Dec 16, the tutorial: full power on every element and full life on every familiar again. */
  refill(side: Fid) {
    this.refillPower(side)
    for (const f of this.pack[side]) f.life = 1
  }
  /** Full power on everything `side` has. */
  refillPower(side: Fid) {
    this.loss[side] = {}
  }
  /** Dec 16, the tutorial: keeps `target` poisoned by `by`. */
  lessonPoison(target: Fid, by: Fid, now: number) {
    if (this.blightUntil[target] > now) return
    this.blightUntil[target] = now + ENCH.BLIGHT_MS
    this.ticking.push({ side: target, by, amount: -2, color: ENCHANTER_CHARGES.blight.color, left: ENCH.BLIGHT_TICKS, next: now + TICK_MS })
    this.float(target, 'Blighted!', ENCHANTER_CHARGES.blight.color, now)
  }
  /** Currently readied spell for `side`, or null. */
  readyOf(side: Fid): { el: string; shape: string } | null {
    const r = this.ready[side]
    return r ? { el: r.el, shape: r.shape } : null
  }

  /** Out of the fight (no HP left). Out fighters can't act or be targeted. */
  isOut(id: Fid) {
    return this.hp[id] <= 0
  }
  teamOf(id: Fid): Side {
    return this.team[id]
  }
  private foes(id: Fid) {
    return this.ids.filter((x) => this.team[x] !== this.team[id] && !this.isOut(x))
  }
  private friends(id: Fid) {
    return this.ids.filter((x) => this.team[x] === this.team[id] && !this.isOut(x))
  }
  /** Who `id`'s spell goes to. A set aim (still valid) wins; else heals and buffs go to the most hurt
   *  ally (you on a tie), attacks to whoever last hit you, else the enemy with the least HP. */
  targetOf(id: Fid, el: string, shape: string): Fid | null {
    const a = this.aimAt[id]
    // Shroud (Nov 27): on a teammate you aim at, else on yourself.
    if (shape === 'veil') return a && a !== id && this.team[a] === this.team[id] && !this.isOut(a) ? a : id
    if (el === 'A' && shape !== COUNTER && shape !== AEGIS_BURST) { // the Aegis burst flies at a foe
      if (a && this.team[a] === this.team[id] && !this.isOut(a)) return a
      const share = (x: Fid) => (this.maxHp[x] === Infinity ? 1 : this.hp[x] / this.maxHp[x])
      return this.friends(id).sort((p, q) => share(p) - share(q) || (p === id ? -1 : q === id ? 1 : 0))[0] ?? id
    }
    const foes = this.foes(id)
    if (a && foes.includes(a)) return a
    const last = this.lastHitBy[id]
    if (last && foes.includes(last)) return last
    return foes.sort((p, q) => this.hp[p] - this.hp[q])[0] ?? null
  }
  /** Online: `id`'s measured round trip (the server sets it; capped at LAG_CAP_MS). */
  setLag(id: Fid, ms: number) {
    this.lag[id] = Math.max(0, Math.min(LAG_CAP_MS, Math.round(ms) || 0))
  }
  /** Set who `id` aims at (null = their default target). */
  aim(id: Fid, target: Fid | null) {
    this.aimAt[id] = target
  }

  private bolt(by: Fid, to: Fid, name: string, color: string, kind: Bolt['kind'], now: number, el = '', shape = '') {
    const p = PUNCHES.indexOf(shape)
    const tier: Bolt['tier'] = p === 0 || shape === QUICK ? 'light' : p === 1 || shape === COUNTER || el === 'A' || !shape ? 'heavy' : 'signature'
    const b: Bolt = { id: nextId++, from: this.team[by], by, to, name, color, kind, el, shape, tier, fly: flyMs(shape, tier, el), t: now }
    this.bolts.push(b)
    return b
  }

  private note(side: Fid, name: string, detail: string, color: string, ok: boolean, now: number, sup?: number) {
    this.notes.push({ id: nextId++, side, name, detail, color, ok, t: now, ...(sup !== undefined ? { lob: sup } : {}) })
  }

  private float(side: Fid, text: string, color: string, now: number) {
    this.floats.push({ id: nextId++, side, text, color, t: now })
  }

  private mark(kind: Mark['kind'], on: Fid, by: Fid, now: number) {
    this.marks.push({ id: nextId++, kind, on, by, t: now })
  }

  /** Change HP; returns the damage actually dealt (for Water's mend). */
  private changeHp(side: Fid, delta: number, color: string, now: number): number {
    if (this.winner || delta === 0 || this.isOut(side)) return 0
    if (delta > 0 && this.noHealUntil[side] > now) {
      this.float(side, 'No healing', COMBO_CHARGES.grave.color, now)
      return 0
    }
    if (delta > 0 && this.blightUntil[side] > now) delta = Math.max(1, Math.round(delta * ENCH.BLIGHT_HEAL))
    if (delta > 0 && this.pecked[side]?.left) delta = Math.max(1, Math.round(delta * PECK_HEAL_MULT))
    this.float(side, delta < 0 ? `${delta}` : `+${delta}`, color, now)
    const by = this.by ?? this.foes(side)[0] ?? null
    if (delta < 0 && by) {
      this.dealt[by] += -delta
      if (this.team[by] !== this.team[side]) this.lastHitBy[side] = by
    }
    if (this.maxHp[side] === Infinity) return -delta // the dummy takes no damage
    const before = this.hp[side]
    this.hp[side] = Math.max(0, Math.min(this.maxHp[side], before + delta))
    const moved = this.hp[side] - before
    if (moved < 0) {
      if (this.stats[side]) this.stats[side].taken -= moved
      if (by && this.stats[by] && this.team[by] !== this.team[side]) this.stats[by].dealt -= moved
    } else if (moved > 0 && this.stats[side]) this.stats[side].healed += moved
    if (this.hp[side] <= 0) this.knockOut(side, now)
    return before - this.hp[side]
  }

  /** `side` is out: everything they had going stops. A team with nobody left loses. */
  private knockOut(side: Fid, now: number) {
    this.pack[side] = []
    this.interceptUntil[side] = 0
    this.sigils[side] = []
    this.fortified[side] = false
    this.blightUntil[side] = 0
    this.pecked[side] = null
    this.charge[side] = null
    this.ready[side] = null
    this.strokeStart[side] = null
    this.ticking = this.ticking.filter((t) => t.side !== side)
    if (this.ids.length > 2) this.float(side, 'Out!', '#999', now)
    const t = this.team[side]
    if (this.ids.every((x) => this.team[x] !== t || this.isOut(x))) {
      this.winner = other(t)
      this.finisher = this.lastSpellOn[side] ?? null
    }
  }

  /** A direct hit on `target`: Ice's chill mark adds its bonus and is used up. */
  private hit(target: Fid, amount: number, color: string, now: number): number {
    amount = Math.round(amount * this.landScale * this.landBoost)
    const c = this.chill[target]
    if (c && c.until > now && amount > 0) {
      amount = Math.round(amount * (1 + c.pct))
      this.chill[target] = null
    }
    if (amount > 0 && this.landEl === 'L' && this.soakedUntil[target] > now) {
      amount = Math.round(amount * (1 + SOAK.bonus * this.fxp('soak', target)))
      this.soakedUntil[target] = 0
      this.float(target, 'Conducted!', ELEMENTS.L.color, now)
    }
    if (amount > 0 && this.landEl === 'E' && this.ticking.some((t) => t.side === target && t.left > 0 && t.amount < 0)) {
      amount = Math.round(amount * (1 + SCORCH_BONUS))
      this.float(target, 'Scorched!', ELEMENTS.F.color, now)
    }
    const by = this.landEl ? this.by : null
    if (amount > 0 && by && this.blessedUntil[by] > now) {
      amount = Math.round(amount * (1 + BLESS.bonus * this.fxp('bless', by)))
      this.blessedUntil[by] = 0
    }
    if (amount > 0 && this.exposedUntil[target] > now) amount = Math.round(amount * (1 + TWILIGHT_EXPOSE * this.fxp('expose', target)))
    if (amount > 0 && this.guardUntil[target] > now) amount = Math.round(amount * (1 - TWILIGHT_GUARD * this.fxp('guard', target)))
    // Fairy dust: gems, ordered familiar hits, and big familiar hits set it off (not passive auto-bites/pecks).
    const dust = this.dust[target]
    let mend = 0
    if (amount > 0 && by && dust && dust.by === by && dust.until > now && (!this.landFam || this.landFam.popsDust)) {
      amount += Math.round(dust.power * DUST_DMG)
      mend = Math.round(dust.power * DUST_HEAL)
      this.dust[target] = null
      this.mark('dust', target, by, now)
    }
    const incoming = amount
    // Pack Intercept: the pack takes the hit's damage as life instead of the wizard's HP, and blocks all effects.
    const cover = this.interceptBy[target] // who sent the pack: the target, or a teammate
    if (amount > 0 && this.interceptUntil[target] > now && this.pack[cover].length && !this.isOut(cover)) {
      this.interceptUntil[target] = 0
      this.caught = target
      const took = Math.min(Math.round(amount * INTERCEPT_CAP.share), INTERCEPT_CAP.v)
      for (const f of [...this.pack[cover]]) this.spend(cover, f, took * LIFE_HIT * INTERCEPT_MULT * (HIT_LOSS[f.id] ?? 1) * this.guarded(cover, f), now)
      this.mark('guard', target, by ?? target, now)
      this.float(target, 'Intercepted!', SUMMON_CHARGES.pack.color, now)
      amount -= took
      if (by && by !== target) this.guardBite(cover, by, now)
      if (amount <= 0) return 0
    }
    // The Golem's stone takes part of it, once.
    const golem = this.familiar(target, 'golem')
    // Golem Rampart: blocks part of every hit, paying life for each point, and gets angrier (its next throw hits harder).
    if (amount > 0 && golem && golem.stance === 'b') {
      const block = Math.min(amount, Math.round(STANCE.rampartBlock * golem.power), STANCE.rampartCost ? Math.floor(golem.life / STANCE.rampartCost) : Infinity)
      if (block > 0) {
        amount -= block
        this.float(target, `Rampart -${block}`, SUMMON_CHARGES.golem.color, now)
        this.mark('stone', target, by ?? target, now)
        golem.anger += block // before it pays: a Golem that dies here takes its anger with it
        if (STANCE.rampartCost) this.spend(target, golem, block * STANCE.rampartCost, now)
      }
    }
    if (amount > 0 && golem?.stone && golem.stance === 'a') {
      amount = Math.max(0, amount - golem.stone)
      golem.stone = 0
      golem.nextAt = now + CADENCE_MS.golem
      this.float(target, 'Stone broke', SUMMON_CHARGES.golem.color, now)
      this.mark('stone', target, by ?? target, now)
    }
    amount = this.aegisTakes(target, amount, now)
    const dealt = Math.max(0, this.changeHp(target, -amount, color, now))
    if (dealt > 0) {
      for (const f of [...this.pack[target]]) this.spend(target, f, dealt * LIFE_HIT * this.hitLoss(f) * this.guarded(target, f), now)
      // Enchanter Sigils: unblocked direct hits damage the front (oldest) Sigil (at most 1 Sigil shattered per hit).
      if (this.sigils[target]?.length) {
        const front = this.sigils[target][0]
        if (dealt >= front.hp) {
          this.sigils[target].shift()
          this.float(target, `${ENCHANTER_CHARGES[front.id].name} shattered!`, ENCHANTER_CHARGES[front.id].color, now)
        } else {
          front.hp -= dealt
        }
        if (!this.sigils[target].length) this.fortified[target] = false
      }
    }
    if (incoming > 0 && by && by !== target) this.guardBite(target, by, now)
    if (mend && by) this.changeHp(by, mend, SUMMON_CHARGES.fairy.color, now)
    return dealt
  }

  // ---- The Summoner's pack (plans/classes.md) ------------------------------------------------

  /** Takes life off a familiar; at 0 it leaves, and its letter's power starts coming back. */
  /** The other familiar out, when links are on. */
  private mate(side: Fid, f: Familiar) {
    return LINK.on ? this.pack[side].find((o) => o !== f) : undefined
  }
  /** How much of the life a hit on you costs this familiar. A Guarding Wolf loses none: being hit is its job. */
  private hitLoss(f: Familiar) {
    return (HIT_LOSS[f.id] ?? 1) * (f.id === 'wolf' && f.stance === 'b' ? STANCE.guardLoss : 1)
  }
  /** Links: how much of the usual life loss to hits on you, and to time, this familiar takes. */
  private guarded(side: Fid, f: Familiar) {
    return this.mate(side, f)?.id === 'golem' ? LINK.golem : 1
  }
  private spend(side: Fid, f: Familiar, life: number, now: number) {
    if (this.ageless) return // lessons and the tutorial: nothing uses a familiar up (its chip stays at 100)
    f.life -= life
    if (f.life > 0 || !this.pack[side].includes(f)) return
    this.dismiss(side, f, now)
    this.float(side, `${SUMMON_CHARGES[f.id].name} gone`, SUMMON_CHARGES[f.id].color, now)
  }
  private dismiss(side: Fid, f: Familiar, now: number) {
    this.pack[side] = this.pack[side].filter((x) => x !== f)
    this.loss[side][f.id] = { n: this.loss[side][f.id]?.n ?? 0, at: now }
  }

  /** The familiar that leaves when `side` throws the call it has readied: the one it picked, else the one with the least
   *  life. Null when there's room. */
  private leaving(side: Fid): Familiar | null {
    const r = this.ready[side]
    const pack = this.pack[side]
    if (!r || !isFamiliar(r.el) || r.shape !== SUMMON_SHAPE[r.el] || pack.length < PACK_MAX || this.familiar(side, r.el)) return null
    return pack.find((f) => f.id === r.out) ?? weakest(pack)
  }
  /** Why `side` can't cast this right now (an order with nobody out, a call for one already out), or null. */
  private summonBlock(side: Fid, el: string, shape: string) {
    if (el === PACK) return shape === 'line' || this.pack[side].length ? null : 'Call a familiar first'
    if (!isFamiliar(el)) return null
    const out = !!this.familiar(side, el)
    const name = SUMMON_CHARGES[el].name
    if (shape === SUMMON_SHAPE[el]) return out && !this.ageless ? `${name} is already out` : null // lessons: calling it again swaps its mode
    return out ? null : `Call ${name} first`
  }

  /** A Summoner's throw: calls a familiar, or gives it an order (line). Returns its power. */
  private command(side: Fid, el: FamiliarId, now: number, call: boolean, stance: Stance, leaves: Familiar | null) {
    const color = SUMMON_CHARGES[el].color
    let f = this.familiar(side, el)
    if (f && call) {
      this.dismiss(side, f, now) // lessons only (summonBlock)
      this.loss[side][el] = { n: Math.min(0, this.lossOf(side, el, now)), at: now } // ...and always at full power: a mode swap isn't a tired familiar
      f = undefined
    }
    if (!f) {
      const power = this.powerOf(side, el, now)
      const spent = Math.min(POWER_MAX_STEPS, Math.max(0, this.lossOf(side, el, now)) + CALL_COST) // a call uses up any overcharge
      const pack = this.pack[side]
      if (pack.length >= PACK_MAX) this.dismiss(side, leaves ?? weakest(pack), now)
      this.loss[side][el] = { n: spent, at: now }
      this.pack[side].push({ id: el, life: power, power, nextAt: now + PACK_FIRST_MS, strikeAt: now + STRIKE_FIRST_MS, step: 0, stone: 0, anger: 0, breath: now, target: this.targetOf(side, el, 'line'), stance })
      if (stance === 'b') this.float(side, STANCE_NAME[el][1], color, now)
      this.bolt(side, side, SUMMON_CHARGES[el].name, color, 'heal', now, el).power = power
      return power
    }
    const power = f.power
    this.act(side, f, true, now)
    this.spend(side, f, LIFE_ORDER, now)
    return power
  }

  /** A familiar does its job: on its own cadence, or because it was ordered to. */
  private act(side: Fid, f: Familiar, ordered: boolean, now: number, scale = 1) {
    const power = f.power * scale // scale: Pack's power, for a Rally
    f.nextAt = now + CADENCE_MS[f.id]
    const mate = this.mate(side, f)
    if (mate?.id === 'dragon') mate.breath = Math.max(now - BREATH_MS, mate.breath - LINK.dragon)
    if (mate?.id === 'raven') mate.strikeAt -= LINK.raven
    // An order (or a Rally) sends it at whoever you aim at, and it stays on them. If they're out, it picks another.
    if (ordered || !f.target || this.isOut(f.target)) f.target = this.targetOf(side, f.id, 'line')
    if (f.id === 'fairy' && f.stance === 'b') {
      f.nextAt = now + STANCE.rechargeMs
      // Fairy Recharge: every resting familiar gets power back, even past full. Never her own, nor one that's out.
      if (this.groundedUntil[side] > now) return // Grounded: no power comes back at all
      const gain: Partial<Record<string, number>> = {}
      for (const id of FAMILIARS) {
        if (this.familiar(side, id)) continue
        const was = this.lossOf(side, id, now)
        const n = Math.max(-STANCE.over, was - STANCE.recharge * power)
        this.loss[side][id] = { n, at: now }
        if (was - n > 0.05) gain[id] = was - n // one that's already full shows nothing
      }
      if (Object.keys(gain).length) this.marks.push({ id: nextId++, kind: 'recharge', on: side, by: side, t: now, gain })
      return
    }
    if (f.id === 'golem' && f.stance === 'b' && !ordered) return // Rampart blocks as hits come (hit())
    if (f.id === 'golem' && !(ordered && (f.stone || f.stance === 'b'))) {
      f.stone = Math.max(1, Math.round(STONE_BLOCK * power))
      this.float(side, 'Stone up', SUMMON_CHARGES.golem.color, now)
      return
    }
    const target = f.target
    if (!target) return
    const fly = (name: string, dmg: number, tier: Bolt['tier'], extra: Partial<FamiliarHit> = {}, flyOverride?: number) => {
      const b = this.bolt(side, target, name, SUMMON_CHARGES[f.id].color, 'hit', now, f.id)
      b.tier = tier
      b.fly = flyOverride ?? FLY_MS[tier]
      b.power = power
      b.parryable = !extra.dust && !extra.swoop
      if (b.parryable) b.parryMs = parryMs(b)
      const burst = dmg ? Math.max(1, Math.round(dmg * power)) : 0
      const miss = this.fogMiss(side, burst, now)
      this.launch({ caster: side, target, el: f.id, shape: 'familiar', landAt: now + b.fly, bolt: b, burst, miss, fam: { f, power, ...extra } })
    }
    const pops = ordered || (LINK.pops && mate?.id === 'fairy')
    if (f.id === 'wolf') fly('Bite', f.stance === 'b' ? STANCE.guardOrder : BITE[f.step], 'light', { popsDust: pops })
    else if (f.id === 'dragon' && f.stance === 'b') {
      f.nextAt = now + STANCE.sprayMs
      fly('Spray', ordered ? STANCE.sprayOrderDmg : STANCE.sprayDmg, 'light', { popsDust: pops, burn: ordered ? STANCE.sprayOrderBurn : STANCE.sprayBurn })
    } else if (f.id === 'dragon') {
      fly('Dragon blast', BLAST * Math.min(1, (now - f.breath) / BREATH_MS) ** BREATH_CURVE, 'signature', { popsDust: true })
      f.breath = now
    } else if (f.id === 'golem') {
      fly('Stone', f.stance === 'b' ? angryThrow(f.anger) : STONE_THROW, 'heavy', { popsDust: true })
      f.stone = 0
      f.anger = 0
    } else if (f.id === 'fairy') fly('Fairy dust', 0, 'light', { dust: ordered ? STANCE.fairyOrderDust : 1 })
    else if (ordered && now >= f.strikeAt) {
      f.strikeAt = now + STRIKE_MS // hit or miss
      if (f.stance === 'a') fly('Swoop', 0, 'light', { swoop: true }, SWOOP_FLY_MS)
      else fly('Drain swoop', STANCE.drainDmg, 'light', { drainSwoop: true })
    } else fly('Peck', PECK, 'light', { popsDust: pops })
  }

  /** Wolf Guard: a direct hit aimed at its Summoner triggers a quick counter-bite (0.8 s CD) and hooks pair links. */
  private guardBite(side: Fid, by: Fid, now: number) {
    const w = this.familiar(side, 'wolf')
    if (!w || w.stance !== 'b' || now < w.nextAt || this.isSilenced(side, now) || this.team[by] === this.team[side]) return
    w.nextAt = now + STANCE.guardMs
    const mate = this.mate(side, w)
    if (mate?.id === 'raven' && now >= (w.guardRavenAt ?? 0)) {
      mate.strikeAt -= LINK.raven
      w.guardRavenAt = now + STANCE.guardRavenMs
    }
    const popsDust = LINK.pops && mate?.id === 'fairy'
    const b = this.bolt(side, by, 'Guard bite', SUMMON_CHARGES.wolf.color, 'hit', now, 'wolf')
    b.tier = 'light'
    b.fly = FLY_MS.light
    b.power = w.power
    b.parryable = true
    b.parryMs = parryMs(b)
    this.launch({ caster: side, target: by, el: 'wolf', shape: 'familiar', landAt: now + b.fly, bolt: b, burst: Math.max(1, Math.round(STANCE.guardBite * w.power)), fam: { f: w, power: w.power, popsDust } })
  }

  /** A familiar's attack lands (no `landFam` once a parry has sent it back: just the damage). */
  private landFamiliar(caster: Fid, target: Fid, color: string, now: number, bolt: Bolt) {
    const fam = this.landFam
    if (fam?.swoop) {
      if (this.strokeStart[target] !== null || this.ready[target]) {
        this.mark('cancel', target, caster, now)
        this.lock(target, SWOOP_LOCK_MS, now)
        this.float(target, 'Cancelled!', color, now)
        this.note(target, 'Cancelled!', `locked ${SWOOP_LOCK_MS / 1000} s`, color, false, now)
        this.hurt(target, Math.round(STANCE.cancelDmg * fam.power), color, now) // not a hit: it doesn't use up a chill or an Intercept
      } else {
        bolt.kind = 'missed'
        this.float(caster, 'Raven missed', '#999', now)
      }
      return
    }
    if (fam?.dust) {
      const d = this.dust[target]
      const had = d && d.by === caster && d.until > now ? d : { n: 0, power: 0 }
      const n = Math.min(DUST_MAX, had.n + fam.dust)
      this.dust[target] = { n, power: had.power + (n - had.n) * fam.power, until: now + DUST_MS, by: caster }
      return
    }
    const dealt = this.hit(target, this.landBurst ?? 0, color, now)
    if (!fam) return
    if (fam.burn && !this.caught && !this.isOut(target)) this.burn(target, Math.round(fam.burn * fam.power), 4, color, now)
    if (fam.drainSwoop && !this.caught && !this.isOut(target)) {
      this.drain(target, [...this.chargesOf(target), PARRY_POWER], STANCE.drainSteps * fam.power, now)
      this.mark('drain', target, caster, now)
      return // no peck drain on top
    }
    if (dealt <= 0) return
    if (fam.f.id === 'wolf' && fam.f.stance === 'a') fam.f.step = Math.min(BITE.length - 1, fam.f.step + 1)
    if (fam.f.id === 'raven' && !this.caught && !this.isOut(target)) {
      this.pecked[target] = { left: PECK_TICKS, next: now + PECK_TICK_MS, power: fam.power, mult: fam.f.stance === 'b' ? STANCE.drainMult : 1 }
      this.float(target, 'Power draining', color, now)
      this.mark('drain', target, caster, now)
    }
  }

  /** The packs live, breathe and take their turns. */
  private packs(now: number) {
    const dt = this.packTick ? Math.max(0, now - this.packTick) : 0
    this.packTick = now
    for (const s of this.ids) {
      const p = this.pecked[s]
      while (p && p.left > 0 && now >= p.next) {
        // On top of what power recovers in that second, so the drain really takes PECK_DRAIN.
        this.drain(s, [...this.chargesOf(s), PARRY_POWER], ((PECK_DRAIN.pips * p.mult) / PECK_TICKS + PECK_TICK_MS / POWER_DECAY_MS) * p.power, now)
        p.left--
        p.next += PECK_TICK_MS
      }
      if (p && !p.left) this.pecked[s] = null
      if (!this.pack[s].length || this.winner) continue
      const stunned = this.isSilenced(s, now)
      for (const f of [...this.pack[s]]) {
        if (stunned) {
          f.breath += dt
          f.strikeAt += dt
          f.nextAt += dt
        } else if (this.mate(s, f)?.id === 'wolf') {
          f.breath -= dt * LINK.wolf
          f.nextAt -= dt * LINK.wolf
        }
        const cursed = this.blightUntil[s] > now || this.exposedUntil[s] > now || this.doomAt[s] > now
        if (!this.ageless) this.spend(s, f, (dt / 1000) * LIFE_DRAIN * (FADE[f.id] ?? 1) * (cursed ? ENCH.CURSE_PACK_FADE : 1) * (this.mate(s, f)?.id === 'fairy' ? LINK.fairy : 1) * (this.pack[s].length === 1 ? ALONE_FADE : 1), now)
      }
      if (stunned) continue
      for (const f of this.pack[s]) {
        if (f.id === 'dragon' && f.stance === 'b') {
          if (now >= f.nextAt) this.act(s, f, false, now)
        } else if (f.id === 'dragon') {
          if (now - f.breath >= BREATH_MS) this.act(s, f, false, now)
        } else if (!f.stone && now >= f.nextAt && !(f.id === 'wolf' && f.stance === 'b')) {
          this.act(s, f, false, now) // a Guarding Wolf waits to bite back instead (guardBite)
        }
      }
    }
  }

  /** Damage on `side` meets its Aegis first (direct hits, and since Dec 6 burns, curses and every other tick
   *  too). Returns what gets through: 0 when the Aegis stored it, or when it broke on it. */
  private aegisTakes(side: Fid, amount: number, now: number) {
    const room = this.armor(side, now)
    const sh = this.shield[side]
    if (!sh || room <= 0 || amount <= 0 || this.noHealUntil[side] > now) return amount
    if (amount >= room) {
      // Too much: it breaks. This hit is spent on it, and nothing comes back.
      this.shield[side] = null
      const nm = sh.leak ? 'Facet' : 'Aegis' // Dec 21: the Runesmith's shield is Facet
      const col = sh.leak ? ENCHANTER_CHARGES.ward.color : ELEMENTS.A.color
      this.float(side, `${nm} broke`, col, now)
      this.note(side, `${nm} broke`, `took ${sh.brk}`, col, false, now)
      return sh.leak ? Math.round((amount - room) * sh.leak.share) : 0 // Facet: a full-power one stops the whole hit, a weaker one lets some through
    }
    sh.took += amount
    sh.stored = Math.min(sh.cap, sh.took)
    this.float(side, `Stored ${amount}`, ELEMENTS.A.color, now)
    return 0
  }
  /** Damage that isn't a hit (burn and curse ticks, Storm pulses and zaps): through the Aegis, then off HP. */
  private hurt(side: Fid, amount: number, color: string, now: number) {
    const dealt = Math.max(0, this.changeHp(side, -this.aegisTakes(side, amount, now), color, now))
    if (dealt > 0) for (const f of [...this.pack[side]]) this.spend(side, f, dealt * LIFE_DOT * this.hitLoss(f) * this.guarded(side, f), now)
    return dealt
  }

  /** Any curse on `side` right now: burning, chilled, static, Doomed, Exposed, fogged or no-heal (Execute doubles). */
  cursed(side: Fid, now: number) {
    const c = this.chill[side]
    return (
      this.ticking.some((t) => t.side === side && t.left > 0 && t.amount < 0) ||
      (!!c && c.until > now) ||
      this.staticAt(side, now) !== null ||
      this.doomAt[side] > now ||
      this.exposedUntil[side] > now ||
      this.soakedUntil[side] > now ||
      (this.groundedUntil[side] ?? 0) > now ||
      (this.fogUntil[side] > now && this.fogShots[side] > 0) ||
      this.noHealUntil[side] > now
    )
  }

  /** What an Execute does to `side`: double on a cursed target. */
  private executeDmg(side: Fid, now: number) {
    return this.cursed(side, now) ? EXECUTE.cursed : EXECUTE.base
  }
  /** How much more damage `side`'s Aegis can take before it breaks (0 = none). */
  private armor(side: Fid, now: number) {
    const sh = this.shield[side]
    return sh && sh.until > now ? Math.max(0, sh.brk - sh.took) : 0
  }

  /** Chill doesn't stack: one at a time. A stronger (or equal) chill replaces it and restarts the clock;
   *  a weaker one changes nothing. */
  private chillOn(side: Fid, pct: number, now: number, ms = CHILL_MS) {
    if (this.caught === side) return
    pct *= this.landScale
    const c = this.chill[side]
    if (c && c.until > now && c.pct > pct) return
    this.chill[side] = { pct, until: now + ms }
  }

  /** An effect's length, shrunk by the landing spell's power, never below `min`. */
  private dur(ms: number, min = 0) {
    return Math.max(min, Math.round(ms * Math.min(1, this.landScale))) // a charged spell never lasts longer
  }

  /** Interrupted or whiffed: no signing, drawing or throwing. */
  isLocked(side: Fid, now: number) {
    return this.lockedUntil[side] > now
  }
  private lock(side: Fid, ms: number, now: number) {
    this.lockedUntil[side] = Math.max(this.lockedUntil[side], now + ms)
    this.charge[side] = null
    this.ready[side] = null
    this.strokeStart[side] = null
  }

  isSilenced(side: Fid, now: number) {
    return this.silencedUntil[side] > now
  }

  /** Where a side is in a static pattern right now. */
  staticAt(side: Fid, now: number): 'on' | 'gap' | null {
    const s = this.static[side]
    if (!s) return null
    const t = now - s.start
    const period = s.on + s.off
    if (t < 0 || t >= s.count * period - s.off) return null
    return t % period < s.on ? 'on' : 'gap'
  }

  private silence(side: Fid, ms: number, now: number, by: Fid | null = null) {
    if (by && this.stats[by] && by !== side) this.stats[by].silences++
    this.silencedUntil[side] = Math.max(this.silencedUntil[side], now + ms)
    this.stunBy[side] = by
    this.charge[side] = null
    this.ready[side] = null
    this.strokeStart[side] = null
  }

  /** A fizzle: no throws for a moment, and the charge is lost (sign again, any element). */
  private fizzle(side: Fid, now: number) {
    if (this.stats[side]) this.stats[side].fizzles++
    this.fizzledUntil[side] = now + FIZZLE_LOCK_MS
    this.charge[side] = null
  }

  /** Threw without the power for it: it fizzles, and the hand says Out of power. */
  private outOfPower(side: Fid, now: number) {
    this.fizzle(side, now)
    this.dryUntil[side] = this.fizzledUntil[side]
    this.ready[side] = null
    this.strokeStart[side] = null
  }

  // ---- Inputs: what a fighter's browser recognized -------------------------------------------

  /** A held letter was recognized as an element. Returns true if it (newly) charged. */
  sign(side: Fid, el: string, now: number): boolean {
    const cls = this.classOf(side)
    if (this.winner || this.isOut(side) || !(cls === 'summoner' ? el in SUMMON_CHARGES : cls === 'enchanter' ? isEnchanterCharge(el) : elementOn(el) || (el === COMBO && COMBOS_ON)) || this.isSilenced(side, now) || this.isLocked(side, now) || this.ready[side]) return false
    const c = this.charge[side]
    // Mixing a combo: element letters go into the mix instead of replacing the charge.
    if (c?.el === COMBO && MIXABLE.includes(el)) {
      c.active = now
      if (c.mix!.includes(el) || c.mix!.length >= 2) return false
      // Dec 22: a pair with no combo isn't taken, so nobody gets stuck on it: the first element stays and a real partner still
      // goes in. (Combo counterspells use any pair, while they're on.)
      if (!COUNTERS_ON && c.mix!.length === 1 && !comboOf([c.mix![0], el])) return false
      c.mix!.push(el)
      // The second element locks the mix into its combo charge (no combo: it stays C, for a combo counterspell).
      if (c.mix!.length === 2) this.charge[side] = { el: comboOf(c.mix!) ?? COMBO, since: now, active: now, mix: c.mix }
      return true
    }
    // Still holding a letter of a locked combo's mix (e.g. E after C, U, E), or C again: the combo stays.
    if (c?.el === el || c?.mix?.includes(el) || (el === COMBO && c?.mix?.length === 2)) {
      c.active = now
      return false
    }
    this.charge[side] = el === COMBO ? { el, since: now, active: now, mix: [] } : { el, since: now, active: now }
    return true
  }

  /** An open hand held while charged (nothing drawn or readied): drop the charge. Returns true if it did. */
  uncharge(side: Fid): boolean {
    if (!this.charge[side] || this.ready[side] || this.strokeStart[side] !== null) return false
    this.charge[side] = null
    return true
  }

  /** Drop whatever `side` has going (charge, combo mix, drawing, readied spell), with no penalty. For a
   *  training dummy whose attacks were switched off mid-cast. */
  clearCast(side: Fid) {
    this.charge[side] = null
    this.ready[side] = null
    this.strokeStart[side] = null
  }

  /** The charged element (or combo) right now. */
  /** Everyone in the fight (the server's ids), without building a whole view. */
  get roster(): readonly FighterSpec[] {
    return this.fighters
  }
  /** Shroud is up on this side (its charge and drawing stay hidden). */
  shrouded(side: Fid, now: number) {
    return this.shroudUntil[side] > now
  }

  chargeOf(side: Fid) {
    return this.charge[side]?.el ?? null
  }

  /** A stroke is being drawn: keeps the charge alive. Drawing while a spell is readied abandons it
   *  (a fizzle). Returns true if a readied spell was dropped. */
  drawing(side: Fid, now: number): boolean {
    if (this.isOut(side) || this.isLocked(side, now)) return false
    const c = this.charge[side]
    if (c) c.active = now
    // A combo still being mixed (fewer than 2 elements) ignores drawing: the hand passing through a
    // pointing shape between two letters (W to L) must not drop it. Open your hand to drop it.
    if (c?.el === COMBO && c.mix!.length < 2) return false
    this.strokeStart[side] ??= now
    const r = this.ready[side]
    if (!r) return false
    // A readied spell is a commitment: drawing again abandons it, and that fizzles (lockout, charge lost).
    this.ready[side] = null
    this.note(side, 'Fizzle', `${spellName(r.el, r.shape)} abandoned (redraw)`, '#888', false, now)
    this.fizzle(side, now)
    return true
  }

  /** A finished stroke, as recognized (null = not a spell shape; the browser says why). A spell
   *  that fits the charge is readied; anything else fizzles. Returns the readied spell, or null. */
  drew(side: Fid, shape: string | null, now: number): { el: string; shape: string } | null {
    if (this.winner || this.isOut(side) || this.isSilenced(side, now)) return null
    if (this.isLocked(side, now)) {
      this.strokeStart[side] = null
      return null
    }
    const c = this.charge[side]
    if (c) c.active = now
    const start = this.strokeStart[side]
    this.strokeStart[side] = null
    if (shape && (start === null || now - start < MIN_DRAW_MS)) {
      this.note(side, 'Fizzle', 'Drawn too fast', '#888', false, now)
      this.fizzle(side, now)
      return null
    }
    // C + two elements + a circle: a combo counterspell (its two elements must beat the combo's two).
    if (COUNTERS_ON && shape === COUNTER && c?.mix?.length === 2) {
      const el = mixCounter(c.mix)
      this.ready[side] = { el, shape, at: now }
      this.stats[side].drawings++
      return { el, shape }
    }
    if (c?.el === PACK && shape !== 'line') shape = null // a line opens it; its other 'shapes' are hand moves (packCommand)
    const block = shape && c && isValidSpell(c.el, shape) ? this.summonBlock(side, c.el, shape) : null
    if (block) {
      this.note(side, 'Fizzle', block, '#888', false, now)
      this.fizzle(side, now)
      return null
    }
    if (shape && shape !== QUICK && c && isValidSpell(c.el, shape)) {
      this.ready[side] = { el: c.el, shape, at: now }
      this.stats[side].drawings++
      return { el: c.el, shape }
    }
    if (shape && !c) this.note(side, 'Fizzle', 'No element charged', '#888', false, now)
    else if (shape && c?.el === COMBO) this.note(side, 'Fizzle', 'Not a combo', '#888', false, now)
    else if (shape && c) this.note(side, 'Fizzle', `${chargeInfo(c.el).name} can't use ${FORMS[shape] ?? shape}`, '#888', false, now)
    this.fizzle(side, now)
    return null
  }

  /** Releases `side`'s Aegis: a burst of what it stored flies at the opponent like a heavy (parryable). */
  private release(side: Fid, now: number): CastResult | null {
    const sh = this.shield[side]
    if (!sh || sh.stored < 1 || this.isSilenced(side, now)) return null
    const target = this.targetOf(side, 'A', AEGIS_BURST)
    if (!target) return null
    const burst = Math.round(sh.stored * AEGIS_RETURN)
    this.shield[side] = null
    const color = ELEMENTS.A.color
    this.note(side, 'Aegis released', `${burst} back`, color, true, now)
    const bolt = this.bolt(side, target, 'Aegis burst', color, 'hit', now, 'A', AEGIS_BURST)
    bolt.parryable = true
    this.launch({ caster: side, target, el: 'A', shape: AEGIS_BURST, landAt: now + bolt.fly, bolt, burst })
    return 'ok'
  }

  /** When `side`'s current stroke started (null = not drawing). The AI reads this the way you see a drawing begin. */
  strokeSince(side: Fid): number | null {
    return this.strokeStart[side] ?? null
  }

  /** A stroke too short to count ended (the next stroke starts its own clock). */
  strokeCancelled(side: Fid) {
    this.strokeStart[side] = null
  }

  /** A class's own hand move on whatever it has readied. */
  handCommand(side: Fid, cmd: HandCmd, now: number): CastResult | null {
    if (cmd === 'rally' || cmd === 'intercept') return this.packCommand(side, cmd, now)
    const r = this.ready[side]
    if (cmd === 'up' && r?.el === 'verdict') return this.enchanterCommand(side, 'lift', now)
    if (cmd === 'up' || cmd === 'down') {
      // Pick who makes room for a call: up is the left one on your power bar, down the right one.
      if (r && this.leaving(side)) r.out = FAMILIARS.filter((id) => this.familiar(side, id))[cmd === 'up' ? 0 : 1]
      return null
    }
    if (!r || !isFamiliar(r.el)) return this.enchanterCommand(side, cmd, now)
    // A pulled call brings the familiar out in its second mode. Orders are push only: a pull leaves them readied.
    return cmd === 'pull' && r.shape === SUMMON_SHAPE[r.el] ? this.push(side, now, 0, false, false, 'b') : null
  }
  /** Pack: sign, draw a line, open the hand, then one hand move picks the command. It uses the readied line up, so
   *  bringing the hand back afterwards does nothing. */
  packCommand(side: Fid, cmd: 'rally' | 'intercept', now: number): CastResult | null {
    if (this.winner || this.isOut(side) || this.ready[side]?.el !== PACK) return null
    const shape = cmd === 'rally' ? 'line' : 'aegis'
    return this.cast(side, PACK, shape, now)
  }

  /** Enchanter (Dec 21: Sigil Chains).
   *  - Sigils (fury/blight/time/veil): Push = Plant (Wide), Pull = Fuse into the newest Sigil (Tall). Both attack (runeAttack).
   *  - Ward: Push = Aegis shield (scaled by power), Pull = Fortify (doubles Sigil HP + opens 4th slot).
   *  - Verdict (fast line): Push = Shatter whole chain, Drop = Chip the oldest Sigil, Lift = Chip the newest. No Pull. */
  enchanterCommand(side: Fid, dir: 'push' | 'pull' | 'drop' | 'lift', now: number): CastResult | null {
    if (this.winner || this.isOut(side)) return null
    if (this.parryLockUntil[side] > now || this.isLocked(side, now) || this.isSilenced(side, now)) return null
    const r = this.ready[side]
    if (!r || !isEnchanterCharge(r.el)) return null
    const el = r.el
    const shape = r.shape
    const target = this.targetOf(side, el, shape === 'veil' ? 'line' : shape)
    if (!target) return null
    const chip = dir === 'drop' || dir === 'lift'
    if (el === 'verdict' ? dir === 'pull' : chip) return null
    if (this.staticFizzle(side, now)) return 'static'
    const color = ENCHANTER_CHARGES[el].color
    const cost = chip ? ENCH.CHIP_COST : 1
    if (!this.hasPower(side, [el], cost, now)) {
      this.outOfPower(side, now)
      this.update(now)
      return 'fizzled'
    }
    const castPower = this.powerOf(side, el, now)
    this.loss[side][el] = { n: Math.min(POWER_MAX_STEPS, this.lossOf(side, el, now) + cost), at: now }
    this.charge[side] = null
    this.ready[side] = null
    this.lastCastEl[side] = el
    this.liftDoom(side, castPower, now)

    const board = this.sigils[side]

    // 4 Sigil charges: Push = Plant (Wide), Pull = Fuse into the newest Sigil (Tall).
    if (isSigilId(el)) {
      if (dir === 'pull' && board.length) {
        const host = [...board].reverse().find((s) => s.fuses.length < ENCH.FUSE_MAX)
        if (host) {
          const fused = { id: el, power: castPower }
          host.fuses.push(fused)
          const addHp = Math.max(1, Math.round(ENCH.FUSE_HP * castPower))
          host.hp += addHp
          host.hpMax += addHp
          this.float(side, `Fused ${ENCHANTER_CHARGES[el].name}!`, color, now)
          this.note(side, `Fused ${ENCHANTER_CHARGES[el].name}`, `+${addHp} HP to your ${ENCHANTER_CHARGES[host.id].name} rune`, color, true, now)
          this.runeAttack(side, target, el, shape, castPower, fused, now)
          this.update(now)
          return 'ok'
        }
      }
      const cap = this.fortified[side] ? ENCH.SIGIL_MAX_FORTIFY : ENCH.SIGIL_MAX
      if (board.length >= cap) board.shift()
      const hp = Math.max(1, Math.round(ENCH.SIGIL_HP * Math.max(0.5, castPower)))
      const planted: Sigil = { id: el, hp, hpMax: hp, power: castPower, fuses: [] }
      board.push(planted)
      this.runeAttack(side, target, el, shape, castPower, planted, now)
      this.float(side, `${ENCHANTER_CHARGES[el].name} Rune`, color, now)
      this.note(side, `${ENCHANTER_CHARGES[el].name} Rune`, `${board.length}/${cap} in chain`, color, true, now)
      this.update(now)
      return 'ok'
    }

    // Ward: Push = Aegis (scaled by Ward power, no cooldown), Pull = Fortify (2x Sigil HP + 4th slot).
    if (el === 'ward') {
      if (dir === 'push') {
        const brk = Math.max(1, Math.round(ENCH.AEGIS_BREAK * castPower))
        const cap = Math.max(1, Math.round(ENCH.AEGIS_MAX * castPower))
        this.shield[side] = { cap, brk, took: 0, stored: 0, until: now + ENCH.AEGIS_MS, leak: { share: Math.max(0, 1 - castPower) } }
        this.float(side, 'Facet!', color, now)
        this.note(side, 'Facet', `Blocks up to ${brk}`, color, true, now)
      } else {
        this.fortified[side] = true
        const maxHp = ENCH.SIGIL_HP * 4
        for (const s of board) {
          s.hpMax = Math.min(maxHp, s.hpMax * ENCH.FORTIFY_MULT)
          s.hp = Math.min(s.hpMax, s.hp * ENCH.FORTIFY_MULT)
        }
        this.float(side, 'Tempered!', color, now)
        this.note(side, 'Temper', '2× rune HP, 4th slot open', color, true, now)
      }
      this.update(now)
      return 'ok'
    }

    // Verdict (fast line): Push = Shatter the whole chain, Drop = Chip the oldest rune, Lift = Chip the newest.
    // The bonus is always for the runes out right now (Dec 22, owner), so it drops with each Chip.
    const links = Math.max(1, board.length)
    const temper = this.fortified[side] ? ENCH.TEMPER_AMP : 1
    const fired: Sigil[] = !chip ? board.splice(0) : board.length ? [dir === 'lift' ? board.pop()! : board.shift()!] : []
    if (!board.length) this.fortified[side] = false
    if (!fired.length) {
      const bolt = this.bolt(side, target, 'Spark', color, 'hit', now, 'verdict', shape)
      bolt.tier = 'light'
      bolt.fly = FLY_MS.light
      bolt.parryable = true
      bolt.power = castPower
      bolt.parryMs = parryMs(bolt)
      const poke = ENCH.SPARK_DMG // its power weakens it as it lands
      this.launch({ caster: side, target, el: 'verdict', shape, landAt: now + bolt.fly, bolt, castPower, burst: poke, miss: this.fogMiss(side, Math.round(poke * castPower), now) })
      this.note(side, 'Spark', 'Empty board', color, true, now)
      this.update(now)
      return 'ok'
    }

    const payload: ChainPayload = { fury: 0, blight: 0, siphon: 0, veil: 0, count: fired.length }
    const addRune = (id: SigilId, p: number) => {
      if (id === 'fury') payload.fury += p
      else if (id === 'blight') payload.blight += p
      else if (id === 'time') payload.siphon += p
      else payload.veil += p
    }
    for (const s of fired) {
      addRune(s.id, s.power)
      for (const f of s.fuses) addRune(f.id, f.power * ENCH.FUSE_SET_OFF)
    }
    const base = payload.fury * ENCH.FURY_DMG + payload.blight * ENCH.BLIGHT_DMG + payload.siphon * ENCH.SIPHON_DMG + payload.veil * ENCH.VEIL_DMG
    const chainMult = ENCH.CHAIN_MULT[Math.min(links, ENCH.CHAIN_MULT.length) - 1]
    const veilMult = payload.veil > 0 ? 1 + ENCH.VEIL_AMP * Math.min(1.5, payload.veil) : 1
    const dmg = Math.min(ENCH.SHATTER_MAX, Math.max(1, Math.round(base * chainMult * veilMult * temper))) // its power weakens it as it lands
    const name = chip ? 'Chip' : fired.length > 1 ? `Shatter ×${fired.length}` : 'Shatter'
    const boltColor = fired.length === 1 ? ENCHANTER_CHARGES[fired[0].id].color : color
    const bolt = this.bolt(side, target, name, boltColor, 'hit', now, 'verdict', shape)
    bolt.tier = chip ? 'light' : 'heavy'
    bolt.runes = fired.map((s) => ENCHANTER_CHARGES[s.id].color)
    bolt.fuses = fired.flatMap((s) => s.fuses.map((f) => ENCHANTER_CHARGES[f.id].color))
    bolt.fly = FLY_MS[bolt.tier]
    bolt.parryable = true
    bolt.power = castPower
    bolt.parryMs = parryMs(bolt)
    this.launch({ caster: side, target, el: 'verdict', shape, landAt: now + bolt.fly, bolt, castPower, burst: dmg, chain: payload, miss: this.fogMiss(side, Math.round(dmg * castPower), now) })
    this.float(side, name, boltColor, now)
    this.note(side, dir === 'lift' ? 'Chip (newest)' : name, `${Math.round(dmg * castPower)} dmg`, boltColor, true, now)
    this.update(now)
    return 'ok'
  }

  /** A rune just planted or fused attacks with the whole chain (Dec 22). The newest rune's effect is at full strength and
   *  each one further back at half of the one after it. Echo sends a second, weaker hit of the same attack behind it. */
  private runeAttack(side: Fid, target: Fid, el: SigilId, shape: string, castPower: number, fresh: { power: number }, now: number) {
    const board = this.sigils[side]
    const fx: Record<SigilId, number> = { fury: 0, blight: 0, time: 0, veil: 0 }
    board.forEach((s, i) => {
      const k = ENCH.FADE ** (board.length - 1 - i)
      // The rune just cast is already weakened along with the whole attack (castPower), so it counts in full here.
      for (const r of [s, ...s.fuses]) fx[r.id] += k * (r === fresh ? 1 : r.power)
    })
    const { color, name } = ENCHANTER_CHARGES[el]
    const burst = Math.round((ENCH.PLANT_CHIP + ENCH.PLANT_EMBER * fx.fury) * (this.fortified[side] ? ENCH.TEMPER_AMP : 1))
    const chain: ChainPayload = { fury: fx.fury, blight: fx.blight, siphon: fx.time, veil: 0, count: 1, attack: true }
    const last = board[board.length - 1]
    const trail = [...board.slice(0, -1).reverse().map((s) => s.id), ...(last.id === el ? [] : [last.id])].slice(0, 3).map((id) => ENCHANTER_CHARGES[id].color)
    const send = (power: number, late: number) => {
      const b = this.bolt(side, target, `${name} spark`, color, 'hit', now, el, shape)
      b.tier = 'light'
      b.fly = FLY_MS.light + late
      b.parryable = true
      b.power = power
      b.parryMs = parryMs(b)
      if (!late && trail.length) b.trail = trail
      this.launch({ caster: side, target, el, shape, landAt: now + b.fly, bolt: b, castPower: power, burst, chain, miss: this.fogMiss(side, Math.round(burst * power), now) })
    }
    send(castPower, 0)
    const again = castPower * ENCH.PLANT_ECHO * Math.min(1.5, fx.veil)
    if (burst * again >= 2) send(again, ENCH.PLANT_ECHO_MS) // weaker than that, it isn't worth a parry or a look
  }

  /** A push toward the camera: throws the readied spell. Returns null if there was nothing to throw.
   *  (The quick interrupt, a push with no drawing, was removed Nov 30.) */
  push(side: Fid, now: number, heldMs = 0, snap = false, arc = false, stance: Stance = 'a'): CastResult | null {
    if (this.winner || this.isOut(side)) return null
    if (this.parryLockUntil[side] > now || this.isLocked(side, now)) return null // recovering from a parry, or locked out
    if (this.fizzledUntil[side] > now) {
      this.charge[side] = null // any throw uses up your charge, even one that can't go yet
      return 'fizzled'
    }
    const r = this.ready[side]
    let el: string, shape: string
    if (r?.el === PACK) return this.packCommand(side, 'rally', now)
    if (r && isEnchanterCharge(r.el)) return this.enchanterCommand(side, 'push', now)
    if (r) [el, shape] = [r.el, r.shape]
    else return this.release(side, now) // nothing readied: releases an Aegis, if one holds anything
    const k = canLob(el, shape) ? lobK(heldMs) : 0
    const isSnap = !k && snap && canSnap(el, shape)
    const isArc = !k && !isSnap && arc && canLob(el, shape)
    return this.cast(side, el, shape, now, k, isSnap, isArc, stance)
  }

  /** Their charge, drawing and readied spell are gone, and they start over (Earthquake, Plasma, a big Thorn Shatter). */
  private knockOff(target: Fid) {
    this.charge[target] = null
    this.ready[target] = null
    this.knocked[target]++
  }

  /** Lightning static: a throw while it's on fizzles. The spell and the charge are lost. Every class's throws check this. */
  private staticFizzle(caster: Fid, now: number) {
    const st = this.static[caster]
    if (this.staticAt(caster, now) !== 'on') return false
    this.bolt(caster, caster, 'Fizzled', ELEMENTS.L.color, 'fizzle', now, 'L')
    this.note(caster, 'Fizzled (static)', 'Wait for the gap', ELEMENTS.L.color, false, now)
    if (st?.zap) {
      this.by = st.by ?? null
      this.hurt(caster, st.zap, COMBO_CHARGES.storm.color, now)
      this.by = null
    }
    this.ready[caster] = null
    this.charge[caster] = null // any throw uses up your charge
    return true
  }
  /** Steam: true if an attack of `dmg` thrown now misses. The miss uses up that much of the fog. */
  private fogMiss(side: Fid, dmg: number, now: number) {
    if (dmg <= 0 || this.fogUntil[side] <= now || this.fogShots[side] <= 0) return false
    this.fogShots[side] = Math.max(0, this.fogShots[side] - dmg)
    return true
  }

  /** `caster` throws a spell (or a counterspell). */
  private cast(caster: Fid, el: string, shape: string, now: number, k = 0, snap = false, arc = false, stance: Stance = 'a'): CastResult {
    if (this.winner || !isValidSpell(el, shape)) return 'invalid'
    if (this.isSilenced(caster, now)) return 'silenced'
    if (el !== PACK) this.lastCastEl[caster] = el
    if (this.fizzledUntil[caster] > now || this.parryLockUntil[caster] > now || this.isLocked(caster, now)) return 'fizzled'
    if (this.staticFizzle(caster, now)) return 'static'
    const target = this.targetOf(caster, el, shape)
    if (!target) return 'invalid' // nobody left to hit
    const color = chargeInfo(el).color
    const block = this.summonBlock(caster, el, shape) // the familiar left after you drew its order
    if (block) {
      this.charge[caster] = null
      this.ready[caster] = null
      this.note(caster, 'Fizzle', block, '#888', false, now)
      return 'invalid'
    }
    // Dec 18: 4-pip cost gate. Summoner can call a familiar at any >= 0.5 pip (scales life); all other casts need full cost.
    const isCnt = shape === COUNTER || shape === QUICK
    const costEls = isFamiliar(el)
      ? this.familiar(caster, el)
        ? []
        : [el]
      : el === PACK
        ? [PACK]
        : isCnt
          ? isMixCounter(el)
            ? [el[1], el[2]]
            : el in ELEMENTS
              ? [el]
              : []
          : el in COMBO_MIX
            ? COMBO_MIX[el]
            : el in ELEMENTS
              ? [el]
              : []
    const costSteps = isFamiliar(el) ? 0.5 : el === PACK ? 1 : isCnt ? 0.5 : castSteps(el, shape) + (snap ? SNAP_WEAR : 0)
    if (costEls.length && !this.hasPower(caster, costEls, costSteps, now)) {
      this.outOfPower(caster, now)
      this.update(now)
      return 'fizzled'
    }
    const st = this.stats[caster]
    const since = this.charge[caster]?.since
    if (st) {
      st.casts++
      bump(st.byElement, el)
      bump(st.bySpell, spellName(el, shape))
      if (since !== undefined) {
        st.castMsTotal += now - since
        st.fastestMs = Math.min(st.fastestMs ?? Infinity, now - since)
      }
    }
    const leaves = this.leaving(caster)
    this.charge[caster] = null // throwing uses up your charge
    this.ready[caster] = null
    this.note(caster, spellName(el, shape), isFamiliar(el) && stance === 'b' ? STANCE_NAME[el][1] : el in SUMMON_CHARGES ? '' : FORMS[shape] ?? '', color, true, now, canLob(el, shape) ? k : undefined)
    if (isFamiliar(el)) {
      this.liftDoom(caster, this.command(caster, el, now, shape === SUMMON_SHAPE[el], stance, leaves), now)
      this.update(now)
      return 'ok'
    }
    if (el === PACK) {
      const castPower = this.powerOf(caster, PACK, now)
      if (shape === 'line') {
        this.loss[caster][PACK] = { n: Math.min(POWER_MAX_STEPS, this.lossOf(caster, PACK, now) + 1), at: now }
        for (const f of [...this.pack[caster]]) {
          this.act(caster, f, true, now, castPower)
          this.spend(caster, f, LIFE_RALLY, now)
        }
        // Empty-slot placeholder gems fly in for a light poke (5 dmg each, at most 10 on an empty board).
        const empty = Math.max(0, PACK_MAX - this.pack[caster].length)
        for (let i = 0; i < empty; i++) {
          const b = this.bolt(caster, target, 'Gem', color, 'hit', now, PACK, 'gem')
          b.tier = 'light'
          b.fly = FLY_MS.light + i * 70
          b.parryable = true
          b.power = castPower
          b.parryMs = parryMs(b)
          this.launch({ caster, target, el: PACK, shape: 'gem', landAt: now + b.fly, bolt: b, burst: Math.max(1, Math.round(GEM_DMG * castPower)) })
        }
        this.float(caster, 'Rally!', color, now)
        this.liftDoom(caster, castPower, now)
        this.update(now)
        return 'ok'
      }
      this.loss[caster][PACK] = { n: Math.min(POWER_MAX_STEPS, this.lossOf(caster, PACK, now) + 1), at: now }
      // Dec 22: in team fights the pack can cover a teammate instead. It covers one person at a time.
      const mate = this.aimAt[caster]
      const safe = mate && this.team[mate] === this.team[caster] && !this.isOut(mate) ? mate : caster
      const until = now + Math.round(INTERCEPT_MS * castPower)
      for (const s of this.ids) if (s !== safe && this.interceptBy[s] === caster) this.interceptUntil[s] = 0
      if (until >= this.interceptUntil[safe]) {
        this.interceptUntil[safe] = until // two Summoners on one person: the longer one counts
        this.interceptBy[safe] = caster
      }
      this.float(safe, 'Intercept!', color, now)
      this.liftDoom(caster, castPower, now)
      this.update(now)
      return 'ok'
    }
    const self = (el === 'A' && shape !== COUNTER) || shape === 'veil' // spells on yourself (Angelic, and Shroud); a Angelic counterspell flies
    const kind = shape === COUNTER || shape === QUICK ? 'counter' : self ? 'heal' : 'hit'
    const bolt = this.bolt(caster, target, spellName(el, shape), color, kind, now, el, shape)
    // Heals take effect at once; everything else flies across and acts when it lands.
    if (el === 'glacier') bolt.fly = GLACIER_MS // it creeps across
    if (k) {
      bolt.charged = true
      bolt.lobK = k
      bolt.fly = Math.round(bolt.fly * (1 + (LOB_FLY - 1) * k))
    } else if (snap) {
      bolt.fly = Math.round(bolt.fly * SNAP_FLY)
      this.float(caster, 'Fast!', color, now)
    } else if (arc) {
      bolt.arc = true
      bolt.fly = Math.round(bolt.fly * ARC_FLY)
      this.float(caster, 'Slow!', color, now)
    }
    const landAt = self ? now : now + bolt.fly
    if (kind === 'hit' && el !== 'glacier') bolt.parryable = true // Glacier: you break its ice instead
    // Steam: an attack thrown from the fog misses, and uses up what it would have hit for.
    const miss = kind === 'hit' && this.fogUntil[caster] > now && this.fogShots[caster] > 0
    // Power: the spell is weakened by its element's power (a combo: the average of its two), then lowers it.
    let castPower = 1
    if (kind !== 'counter') {
      const els = el in COMBO_MIX ? COMBO_MIX[el] : el in ELEMENTS ? [el] : []
      if (els.length) castPower = els.reduce((t, e) => t + this.powerOf(caster, e, now), 0) / els.length
      // Capped at the floor: 30% is the bottom, and recovery starts right away (no hidden loss under it).
      const step = castSteps(el, shape) + (snap ? SNAP_WEAR : 0)
      for (const e of els) this.loss[caster][e] = { n: Math.min(POWER_MAX_STEPS, this.lossOf(caster, e, now) + step), at: now }
      if (castPower < 1) bolt.power = castPower
    }
    if (el === 'glacier') bolt.hp = bolt.hpMax = Math.max(1, Math.round(GLACIER_HP * castPower)) // weaker: thinner ice
    if (miss) {
      this.fogShots[caster] = Math.max(0, this.fogShots[caster] - Math.round(this.directDamage(el, shape, target, now) * castPower * lobDmg(k)))
    }
    // Counterspells and interrupts (Nov 26) lower their element's power too (Dec 3: a counterspell 15%, like a light,
    // to encourage countering; a combo counterspell 15% from both of its elements), but their stun and lock times never shrink. Instead
    // they need COUNTER_CUTOFF power, judged before this cast: below it they land and do nothing. Watch their
    // power chips: drain the element that beats yours and they can't stop you for a few seconds.
    let counterPower = 1
    if (kind === 'counter') {
      const els = isMixCounter(el) ? [el[1], el[2]] : el in ELEMENTS ? [el] : []
      if (els.length) counterPower = els.reduce((t, e) => t + this.powerOf(caster, e, now), 0) / els.length
      const step = 0.5 // Dec 3: was 1 (30%)
      for (const e of els) this.loss[caster][e] = { n: Math.min(POWER_MAX_STEPS, this.lossOf(caster, e, now) + step), at: now }
    }
    const weak = kind === 'counter' && counterPower < COUNTER_CUTOFF
    // Doom (Nov 25): only a spell at DOOM_LIFT power or more lifts it (a combo: its average power). Spamming one
    // weak element can't save you. A counterspell is judged by its element's power before the cast, like any spell.
    const liftPower = kind === 'counter' ? counterPower : castPower
    this.liftDoom(caster, liftPower, now)
    if (bolt.parryable) bolt.parryMs = parryMs(bolt)
    this.launch({ caster, target, el, shape, landAt, bolt, miss, castPower, weak })
    this.update(now)
    return 'ok'
  }

  private liftDoom(side: Fid, power: number, now: number) {
    if (!this.doomAt[side]) return
    if (power >= DOOM_LIFT) {
      this.doomAt[side] = 0
      this.float(side, 'Doom lifted', ELEMENTS.U.color, now)
    } else this.float(side, 'Too weak to lift Doom', ELEMENTS.U.color, now)
  }

  /** A missed parry within PARRY_HINT_MS of a spell: "Too early, " or "Too late, " ('' if not close). */
  private parryOff(side: Fid, now: number): string { // `now`: the moment judged (rewound for lag)
    const next = this.flying.filter((x) => x.target === side && x.caster !== side && x.bolt.parryable).sort((a, b) => a.landAt - b.landAt)[0]
    const early = next ? next.landAt - now - parryMs(next.bolt) : Infinity
    const last = this.lastParryable[side]
    const late = last ? now - last.at : Infinity
    if (early <= late && early <= PARRY_HINT_MS) return 'Too early, '
    if (late <= PARRY_HINT_MS) return 'Too late, '
    return ''
  }

  /** A two-hand push: parry the spell about to hit `side`. Returns what happened (null = match over). */
  parry(side: Fid, now: number): 'reflected' | 'ended' | 'missed' | null {
    if (this.winner || this.isOut(side)) return null
    if (this.staggeredUntil[side] > now) return null // still staggered from a missed parry: no spamming
    this.update(now) // anything already due lands first
    const at = now - (this.lag[side] ?? 0) // judged when they pushed (online lag, capped)
    // Committing to a parry gives up your own cast: the readied spell and the charge are gone, hit or miss.
    if (this.ready[side] || this.charge[side]) {
      const r = this.ready[side]
      if (r) this.note(side, 'Spell dropped', `${spellName(r.el, r.shape)} lost to the parry`, '#888', false, now)
      this.ready[side] = null
      this.charge[side] = null
      this.strokeStart[side] = null
    }
    // Every parryable spell flying at `side` that's inside its window right now (Nov 26: two foes' spells
    if (!this.hasPower(side, [PARRY_POWER], 1, now)) {
      this.outOfPower(side, now)
      return null
    }
    // arriving together are both parried by one push). One outside its window just lands as usual.
    const caught = this.flying
      .filter((x) => x.target === side && x.caster !== side && x.bolt.parryable && x.landAt >= at && x.landAt - at <= parryMs(x.bolt))
      .sort((a, b) => a.landAt - b.landAt)
    if (!caught.length) {
      this.parryLockUntil[side] = Math.max(this.parryLockUntil[side], now + PARRY_MISS_MS)
      this.staggeredUntil[side] = now + PARRY_MISS_MS
      // A miss lowers your parry's power too (Nov 25): every push counts, so spamming it costs you.
      this.loss[side][PARRY_POWER] = { n: Math.min(POWER_MAX_STEPS, this.lossOf(side, PARRY_POWER, now) + 1), at: now }
      this.float(side, 'Parry missed', '#999', now)
      this.note(side, 'Parry missed', `${this.parryOff(side, at)}staggered ${PARRY_MISS_MS / 1000} s`, '#999', false, now)
      this.stats[side].parryMisses++
      return 'missed'
    }
    // Parry power (Nov 25): each landed parry lowers your parry's power like casting lowers an element's, so the next
    // reflect goes back weaker (same step, floor and recovery as element power). Each push takes 30%.
    const parryPower = this.powerOf(side, PARRY_POWER, now)
    this.loss[side][PARRY_POWER] = { n: Math.min(POWER_MAX_STEPS, this.lossOf(side, PARRY_POWER, now) + 1), at: now }
    let result: 'reflected' | 'ended' = 'ended'
    // Parrying a Summoner shakes off their Fairy dust, and a parried Wolf starts its bites over.
    const dust = this.dust[side]
    if (dust && caught.some((x) => x.caster === dust.by)) this.dust[side] = null
    for (const x of caught) if (x.fam) x.fam.f.step = 0
    // Dec 3: one push caught more than one spell: a single callout instead of stacked "Parried!"s.
    const multi = caught.length > 1
    if (multi) this.float(side, caught.length === 2 ? 'Double parry!' : `${caught.length}× parry!`, '#ffffff', now)
    for (const f of caught) {
      this.flying = this.flying.filter((x) => x !== f)
      f.bolt.kind = 'missed'
      f.bolt.parried = true
      // A weak parry lets the rest through: at 70% parry power, 30% of the spell still hits you.
      if (parryPower < 1) this.leak(f, side, 1 - parryPower, now)
      if (this.winner) return null // what got through ended it
      else if (isEnchanterCharge(f.el)) this.shakeCurse(side, now)
      const reflects = f.reflects ?? 0
      if (reflects >= REFLECT_POWER.length) {
        // The last parry of a chain: the spell is destroyed (nothing goes back).
        this.float(side, 'Destroyed!', '#ffffff', now)
        this.note(side, 'Destroyed!', `${f.bolt.name} broke apart`, '#ffffff', true, now)
        continue
      }
      const power = REFLECT_POWER[reflects] * parryPower
      const back = this.bolt(side, f.caster, f.bolt.name, f.bolt.color, 'hit', now, f.el, f.shape)
      back.parryable = true
      back.reflected = true
      back.power = power
      back.fly = Math.round(back.fly / REFLECT_SPEED)
      back.parryMs = PARRY_WINDOW_MS
      this.launch({ caster: side, target: f.caster, el: f.el, shape: f.shape, landAt: now + back.fly, bolt: back, power, castPower: f.castPower, reflects: reflects + 1, burst: f.burst })
      if (!multi) this.float(side, 'Parried!', '#ffffff', now)
      this.note(side, 'Parried!', `${f.bolt.name} sent back at ${Math.round(power * 100)}%${parryPower < 1 ? `, ${Math.round((1 - parryPower) * 100)}% got through` : ''}`, '#ffffff', true, now)
      result = 'reflected'
    }
    this.stats[side].parries++
    return result
  }

  /** A clean parry of an Enchanter spell clears Blight or Expose. */
  private shakeCurse(side: Fid, now: number) {
    if (this.exposedUntil[side] > now) {
      this.exposedUntil[side] = 0
      this.float(side, 'Expose shaken off', '#ffffff', now)
    } else if (this.blightUntil[side] > now) {
      this.blightUntil[side] = 0
      this.float(side, 'Blight shaken off', '#ffffff', now)
    }
  }

  /** Part of a parried spell gets through a weak parry: only its direct damage, at `share` of its power, lands
   *  on `side` now. No effects (burn, chill, silence, knock-off, curses...): the parry still won the exchange. */
  private leak(f: { caster: Fid; el: string; shape: string; bolt: Bolt; power?: number; castPower?: number; burst?: number }, side: Fid, share: number, now: number) {
    const dmg = f.burst ?? this.directDamage(f.el, f.shape, side, now)
    if (dmg <= 0) return
    const b = this.bolt(f.caster, side, f.bolt.name, f.bolt.color, 'hit', now, f.el, f.shape)
    b.fly = 0
    b.power = share
    b.landed = true
    this.landScale = (f.power ?? 1) * (f.castPower ?? 1) * share * lobDmg(f.bolt.lobK)
    this.by = f.caster
    this.hit(side, dmg, chargeInfo(f.el).color, now)
    this.by = null
    this.landScale = 1
  }

  /** A spell's direct hit on `target` (before scaling), without its effects. Kept in step with land(). */
  private directDamage(el: string, shape: string, target: Fid, now: number): number {
    if (el === 'U') return shape === 'blade' ? this.executeDmg(target, now) : 0
    if (el in COMBO_CHARGES) return COMBO_HIT[el] ?? 0
    const p = PUNCHES.indexOf(shape)
    if (p === 0 || p === 1) return PUNCH[el]?.[p] ?? 0
    return SIG_HIT[shape] ?? 0
  }

  /** A spell is on its way. If the one it's aimed at has a Glacier coming at its thrower, it ends on the ice instead. */
  private launch(f: (typeof this.flying)[number]) {
    this.flying.push(f)
    if (f.bolt.kind !== 'hit' || f.el === 'glacier' || f.miss) return // two Glaciers grind past each other
    const ice = this.flying.filter((x) => x.bolt.hp && x.caster === f.target && x.target === f.caster).sort((a, b) => a.landAt - b.landAt)[0]
    if (!ice) return
    const { t, fly } = f.bolt
    // How far from the thrower the ice is once the spell has flown `ms`; they meet where both are as far.
    const gap = (ms: number) => 1 - ICE_FROM - (ICE_TO - ICE_FROM) * Math.min(1, (t + ms - ice.bolt.t) / ice.bolt.fly) ** ICE_CURVE
    let lo = 0
    let hi = fly
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2
      if (mid / fly < gap(mid)) lo = mid
      else hi = mid
    }
    const ms = Math.round(Math.max(Math.min(ICE_MIN_FLY, fly), hi))
    if (t + ms >= ice.landAt) return // the ice is on them first
    f.ice = { id: ice.bolt.id, fly, parryable: f.bolt.parryable }
    f.bolt.fly = ms
    f.bolt.iceAt = Math.round(gap(ms) * 1000) / 1000
    f.bolt.parryable = false // it won't reach them
    f.landAt = t + ms
  }

  /** That Glacier is gone: spells that were going to hit it fly on. */
  private freeIce(id: number) {
    for (const f of this.flying) {
      if (f.ice?.id !== id) continue
      f.bolt.fly = f.ice.fly
      f.bolt.parryable = f.ice.parryable
      f.bolt.iceAt = undefined
      f.landAt = f.bolt.t + f.ice.fly
      f.ice = undefined
    }
  }

  /** A spell ends on a Glacier's ice: it takes the damage they would have. The rest of the spell is lost. */
  private hitIce(f: (typeof this.flying)[number]) {
    f.bolt.landed = true
    const g = this.flying.find((x) => x.bolt.id === f.ice!.id)
    if (!g) return
    const now = f.landAt
    const dmg = (f.burst ?? this.directDamage(f.el, f.shape, f.target, now) + iceBurn(f.el, f.shape)) * (f.power ?? 1) * (f.castPower ?? 1) * lobDmg(f.bolt.lobK)
    if (dmg <= 0) return this.float(f.caster, 'Blocked by ice', chargeInfo(g.el).color, now) // Fairy dust, the Raven's strike
    const color = chargeInfo(f.el).color
    g.bolt.hp = Math.max(0, g.bolt.hp! - Math.max(1, Math.round(dmg)))
    if (g.bolt.hp > 0) return
    this.flying = this.flying.filter((x) => x !== g)
    g.bolt.kind = 'missed'
    g.bolt.broken = true
    this.freeIce(g.bolt.id)
    this.float(f.caster, 'Glacier broken!', color, now)
    this.note(f.caster, 'Glacier broken!', '', color, true, now)
  }

  /** A thrown spell arrives: damage and effects happen now, in time with its impact animation. */
  private land(caster: Fid, target: Fid, el: string, shape: string, now: number, bolt: Bolt) {
    bolt.landed = true
    this.lastSpellOn[target] = bolt.name
    // Team modes: its target went out while it flew. It goes on to one of their teammates, if any.
    if (this.isOut(target)) {
      const next = this.ids.find((x) => this.team[x] === this.team[target] && !this.isOut(x))
      if (!next) {
        bolt.kind = 'missed'
        return
      }
      target = next
      bolt.to = next
    }
    const color = chargeInfo(el).color

    if (isEnchanterCharge(el)) {
      const ch = this.landChain
      const dmg = this.landBurst ?? 0
      if (this.pendingMiss) {
        bolt.kind = 'missed'
        this.float(target, 'Missed (steam)', COMBO_CHARGES.steam.color, now)
        return
      }
      const dealt = this.hit(target, dmg, color, now)
      if (!ch || this.caught || this.isOut(target)) return
      if (ch.attack) {
        if (ch.blight > 0) {
          this.blightUntil[target] = Math.max(this.blightUntil[target], now + Math.round(ENCH.PLANT_THORN_MS * Math.min(1, ch.blight * this.landScale)))
          this.burn(target, ENCH.PLANT_THORN * ch.blight, ENCH.BLIGHT_TICKS, ENCHANTER_CHARGES.blight.color, now)
        }
        const heal = dealt > 0 ? Math.round(ENCH.PLANT_VEIN * ch.siphon * this.landScale) : 0
        if (heal > 0) this.changeHp(caster, heal, ENCHANTER_CHARGES.time.color, now)
        return
      }
      if (ch.fury > 0 && dealt > 0 && this.pack[target]?.length) {
        for (const f of [...this.pack[target]]) this.spend(target, f, dealt * LIFE_HIT * ENCH.FURY_PACK * Math.min(1.5, ch.fury), now)
      }
      if (ch.blight > 0) {
        this.blightUntil[target] = now + ENCH.BLIGHT_MS
        // Dec 22: a big Shatter with Thorn in it knocks away the spell they're preparing instead of poisoning them. It needs
        // no minimum power: building the chain is the limit (plans/runesmith-pass.md, 9).
        if (ch.count < ENCH.THORN_KNOCK) this.burn(target, Math.round(ENCH.BLIGHT_POISON * Math.min(1.5, ch.blight)), ENCH.BLIGHT_TICKS, ENCHANTER_CHARGES.blight.color, now)
        else if (this.charge[target] || this.ready[target]) {
          this.knockOff(target)
          this.note(target, TORN, 'Thorn Shatter: sign again', ENCHANTER_CHARGES.blight.color, false, now)
        }
        this.float(target, 'Blighted!', ENCHANTER_CHARGES.blight.color, now)
      }
      if (ch.siphon > 0 && dealt > 0) {
        const heal = Math.max(1, Math.round(dealt * ENCH.SIPHON_PCT * Math.min(1.5, ch.siphon)))
        this.changeHp(caster, heal, ENCHANTER_CHARGES.time.color, now)
      }
      if (ch.veil > 0) {
        this.drain(target, [...this.chargesOf(target), PARRY_POWER], ENCH.VEIL_DRAIN * Math.min(1.5, ch.veil), now)
        this.float(target, 'Drained!', ENCHANTER_CHARGES.veil.color, now)
      }
      return
    }


    if (shape === COUNTER || shape === QUICK) {
      // Lands if the target is (still) charged with the element ours beats, however fresh the charge.
      // Dec 4: only an Unholy counterspell stops healing (a Heal charge, or an hourglass still ticking).
      // A combo (mixing or locked) needs a combo counterspell whose two elements beat both of its own.
      const c = this.charge[target]
      const mixed = isMixCounter(el)
      const weak = this.pendingWeak // too weak (under COUNTER_CUTOFF): it lands and does nothing
      const healing = !weak && shape === COUNTER && !mixed && el === 'U' && (c?.el === 'A' || this.ticking.some((t) => t.side === target && t.amount > 0))
      const caught = !weak && (mixed ? !!c?.mix && mixBeats(el, c.mix) : !!c && !c.mix && beats(el, c.el))
      // Fire + Ice also shatters any Advancing Glacier the target has on its way.
      let shattered = false
      // Dec 3: an Unholy counterspell shatters an Aegis: what it stored hits its holder.
      const sh = this.shield[target]
      if (!weak && shape === COUNTER && el === 'U' && sh && sh.until > now) {
        this.shield[target] = null
        shattered = true
        this.float(target, 'Aegis shattered!', color, now)
        this.note(target, 'Aegis shattered!', `took ${sh.stored}`, color, false, now)
        if (sh.stored > 0) this.hit(target, sh.stored, color, now)
      }
      if (!weak && (mixed ? mixBeats(el, COMBO_MIX.glacier) : el === 'F' && shape === COUNTER)) { // Nov 30: a plain Fire counterspell melts it too
        const gs = this.flying.filter((f) => f.caster === target && f.el === 'glacier')
        for (const g of gs) {
          g.bolt.kind = 'missed'
          g.bolt.parried = true
        }
        if (gs.length) {
          shattered = true
          this.flying = this.flying.filter((f) => !gs.includes(f))
          for (const g of gs) this.freeIce(g.bolt.id)
          this.float(target, 'Glacier shattered!', color, now)
          this.note(target, 'Glacier shattered!', mixed ? 'Fire + Ice' : 'Fire', color, false, now)
        }
      }
      if (caught || healing) {
        // A readied Execute caught by a counterspell (not a quick interrupt) backfires on its caster.
        if (shape === COUNTER && this.ready[target]?.shape === 'blade') {
          const back = Math.round(this.executeDmg(target, now) / 2)
          this.hit(target, back, ELEMENTS.U.color, now)
          this.note(target, 'Execute backfired!', `took ${back}`, ELEMENTS.U.color, false, now)
        }
        this.ticking = this.ticking.filter((t) => !(t.side === target && t.amount > 0))
        if (shape === COUNTER) {
          // Dec 3: it hits their element, so it drains it (a combo: both of its elements).
          const drained = c ? (c.mix ?? (c.el in COMBO_MIX ? COMBO_MIX[c.el] : c.el in ELEMENTS ? [c.el] : [])) : []
          this.drain(target, drained, COUNTER_DRAIN, now)
          this.silence(target, COUNTER_SILENCE_MS, now, caster)
          this.float(target, 'Countered!', color, now)
          this.note(target, 'Countered!', 'stunned until their next hit', color, false, now)
        } else {
          // Interrupt: their spell fizzles and they're locked out for a moment.
          this.lock(target, INTERRUPT_LOCK_MS, now)
          this.note(target, 'Interrupted!', `spell fizzled, locked ${INTERRUPT_LOCK_MS / 1000} s`, color, false, now)
        }
      } else if (!shattered) {
        bolt.kind = 'missed'
        if (shape === QUICK) {
          // A missed interrupt leaves you open.
          this.lock(caster, WHIFF_MS, now)
          this.note(caster, 'Whiffed!', weak ? `too weak to interrupt, locked ${WHIFF_MS / 1000} s` : `interrupt missed, locked ${WHIFF_MS / 1000} s`, '#999', false, now)
        } else {
          this.float(caster, weak ? 'Too weak to counter' : 'Counter missed', '#999', now)
          // Still a hit (COUNTER_CHIP). Like any hit from whoever stunned them, it ends that stun.
          if (this.stunBy[target] === caster && this.silencedUntil[target] > now) {
            this.silencedUntil[target] = now
            this.stunBy[target] = null
          }
          this.hit(target, COUNTER_CHIP, color, now)
        }
      }
      return
    }

    if (this.pendingMiss) {
      bolt.kind = 'missed'
      this.float(target, 'Missed (steam)', COMBO_CHARGES.steam.color, now)
      return
    }

    // A spell from whoever stunned them lands: the stun ends (before this spell's own effects, so a
    // second Prison stuns again).
    if (this.stunBy[target] === caster && this.silencedUntil[target] > now) {
      this.silencedUntil[target] = now
      this.stunBy[target] = null
    }

    if (isFamiliar(el)) {
      this.landFamiliar(caster, target, color, now, bolt)
      return
    }
    if (shape === AEGIS_BURST || shape === 'gem') {
      this.hit(target, this.landBurst ?? 0, color, now)
      return
    }
    if (el === 'A') {
      // Grave (Nov 25): no healing or armor from anything while it lasts; other Angelic spells still work.
      const graved = this.noHealUntil[target] > now
      // On yourself, or (team modes) on a teammate.
      // Low power (landScale) weakens heals too.
      if (shape === 'star') {
        // Cleanse (Nov 25): only at full Angelic power (100%), so spamming heals can't keep you clean.
        // It clears every debuff: burns, chill, static, Doom, Exposed, fog and Grave. Against Grave it clears
        // the Grave but heals nothing (the heal lands while it's still on).
        const cleanse = this.landCastPower >= 1
        if (graved) this.float(target, cleanse ? 'Grave cleared' : 'No healing', COMBO_CHARGES.grave.color, now)
        else {
          this.changeHp(target, Math.round(HEAL * this.landScale), color, now)
          this.blessedUntil[target] = now + BLESS.ms
          this.fxPower[`bless:${target}`] = this.landCastPower
          this.float(target, 'Blessed', color, now)
        }
        if (cleanse) {
        this.ticking = this.ticking.filter((t) => !(t.side === target && t.amount < 0))
        this.chill[target] = null
        this.static[target] = null
        this.doomAt[target] = 0
        this.exposedUntil[target] = 0
        this.soakedUntil[target] = 0
        if ((this.groundedUntil[target] ?? 0) > now) {
          this.rebaseLoss(target, now)
          this.groundedUntil[target] = 0
        }
        this.fogUntil[target] = 0
        this.fogShots[target] = 0
        this.noHealUntil[target] = 0
        }
      }
      else if (shape === 'hourglass') this.ticking.push({ side: target, by: caster, amount: Math.round(REGEN.amount * this.landScale), left: REGEN.ticks, next: now, color })
      else if (shape === 'aegis') {
        // One at a time: a new Aegis only takes once the old one is gone (released, shattered or faded).
        // Under Grave it still goes up, but stores nothing while the Grave lasts.
        if (this.shield[target] && this.shield[target]!.until > now) this.float(target, 'Aegis still up', color, now)
        else {
          this.shield[target] = { cap: Math.round(AEGIS_HP * Math.min(1, this.landScale)), brk: Math.round(AEGIS_BREAK * Math.min(1, this.landScale)), took: 0, stored: 0, until: now + AEGIS_MS }
          this.float(target, 'Aegis', color, now)
        }
      }
      return
    }

    if (shape === 'veil') {
      if (!(this.shroudUntil[target] > now)) this.shroudHp[target] = this.hp[target]
      this.shroudUntil[target] = now + this.dur(SHROUD_MS, SHROUD_MIN_MS)
      this.float(target, 'Shrouded', color, now)
      return
    }

    if (el === 'U') {
      if (shape === 'scythe') {
        this.doomAt[target] = now + DOOM_MS
        this.doomBy[target] = caster
        this.doomScale[target] = this.landScale * this.landBoost
        this.float(target, 'Doomed!', color, now)
        this.note(target, 'Doomed!', `throw a spell within ${DOOM_MS / 1000} s`, color, false, now)
      } else if (shape === 'blade') {
        this.hit(target, this.executeDmg(target, now), color, now)
      }
      return
    }

    if (el in COMBO_CHARGES) {
      this.combo(caster, target, el, color, now)
      return
    }

    const p = PUNCHES.indexOf(shape)
    if (p === 0 || p === 1) {
      // An attack (light or heavy): element damage, plus the element's on-hit effect.
      const dealt = this.hit(target, PUNCH[el][p], color, now)
      if (el === 'F') this.burn(target, BURN[p], 3, color, now)
      if (el === 'W') {
        this.changeHp(caster, Math.floor(dealt / 2), color, now)
        if (!this.caught) {
          this.soakedUntil[target] = now + SOAK.ms
          this.fxPower[`soak:${target}`] = this.landCastPower
        }
      }
      if (el === 'I') this.chillOn(target, CHILL[p], now, p ? CHILL_HEAVY_MS : CHILL_MS)
      if (el === 'E') this.ground(target, this.dur(p ? GROUNDED_MS.heavy : GROUNDED_MS.light), color, now)
      // Static doesn't chain: a hit while it's still running does damage but doesn't restart it.
      if (el === 'L' && !this.caught && !this.staticAt(target, now)) this.static[target] = { start: now, ...PUNCH_STATIC, count: STATIC_PULSES[p] }
      return
    }

    // Signatures.
    switch (shape) {
      case 'flame': // Meteor: the biggest total damage
        this.hit(target, SIG_HIT.flame, color, now)
        this.burn(target, METEOR_BURN, 5, color, now)
        break
      case 'cage': // Frozen Prison: a short silence on any element
        this.hit(target, SIG_HIT.cage, color, now)
        if (this.caught) break
        this.silence(target, this.dur(PRISON_SILENCE_MS, STUN_MIN_MS), now, caster)
        this.chillOn(target, PRISON_CHILL, now, CHILL_HEAVY_MS) // and chilled
        this.float(target, 'Frozen!', color, now)
        break
      case 'zigzag7': // Thunderbolt: a long, tight static rhythm
        this.hit(target, SIG_HIT.zigzag7, color, now)
        if (!this.caught && !this.staticAt(target, now)) this.static[target] = { start: now, ...THUNDERBOLT_STATIC }
        break
      case 'battlements': // Earthquake: huge hit; knocks their charge off
        this.hit(target, SIG_HIT.battlements, color, now)
        this.ground(target, this.dur(GROUNDED_MS.quake), color, now)
        if (this.caught) break
        this.knockOff(target)
        this.note(target, 'Knocked down!', 'Earthquake: re-sign your element', color, false, now)
        this.float(target, 'Knocked down!', color, now)
        break
      case 'spiral': { // Tidal Wave: big hit, big heal
          const stored = this.shield[target]?.took ?? 0
          this.hit(target, SIG_HIT.spiral, color, now)
          this.changeHp(caster, Math.round(TIDAL_HEAL * this.landScale), color, now)
          // It also washes away their buffs: Blessed, Regenerating, Guarded, Shrouded
          // (Dec 5). Aegis stores the hit first; if any of it reached the Aegis, the Aegis is washed away too.
          if (!this.caught) {
            const sh = this.shield[target]
            const wetAegis = !!sh && sh.took > stored
            const hadDust = !!(this.dust[target] && this.dust[target]!.until > now)
            const had = wetAegis || hadDust || this.blessedUntil[target] > now || this.guardUntil[target] > now || this.shroudUntil[target] > now || this.ticking.some((t) => t.side === target && t.amount > 0)
            this.blessedUntil[target] = 0
            this.guardUntil[target] = 0
            this.shroudUntil[target] = 0
            if (wetAegis) this.shield[target] = null
            if (hadDust) this.dust[target] = null
            this.ticking = this.ticking.filter((t) => !(t.side === target && t.amount > 0))
            if (had) this.float(target, 'Washed away!', color, now)
          }
          break
        }
    }
  }

  /** A combo lands (plans/combos.md). */
  private combo(caster: Fid, target: Fid, el: string, color: string, now: number) {
    switch (el) {
      case 'magma': // a big hit and a long burn
        this.hit(target, MAGMA[0], color, now)
        this.burn(target, MAGMA[1], 10, color, now)
        break
      case 'storm': // 5 s of damaging static; a throw in a pulse fizzles and gets zapped
        this.hit(target, STORM.hit, color, now)
        if (this.caught) break
        this.static[target] = { start: now, on: 350, off: 600, count: STORM.count, dmg: Math.round(STORM.pulse * this.landScale * this.landBoost), zap: Math.round(STORM.zap * this.landScale * this.landBoost), hits: 0, by: caster }
        this.float(target, 'Storm!', color, now)
        break
      case 'glacier': // it took GLACIER_MS to get here
        this.hit(target, GLACIER_DMG, color, now)
        break
      case 'twilight': // you take less, they take more
        // Dec 3: full length at any power; the guard and expose % scale instead.
        this.guardUntil[caster] = now + TWILIGHT_MS
        this.exposedUntil[target] = now + TWILIGHT_MS
        this.fxPower[`guard:${caster}`] = this.landCastPower
        this.fxPower[`expose:${target}`] = this.landCastPower
        this.float(target, 'Exposed!', color, now)
        this.float(caster, 'Guarded', color, now)
        break
      case 'steam': // fog: their attacks miss until the misses add up to STEAM_SOAK
        this.hit(target, STEAM_HIT, color, now)
        if (this.caught) break
        this.fogUntil[target] = now + STEAM_MS // Dec 3: fixed time; the soak amount scales
        this.fogShots[target] = Math.round(STEAM_SOAK * this.landScale)
        this.float(target, 'Fogged!', color, now)
        break
      case 'thermal': {
        // Hot and cold at once: a hit, then a burn and a chill.
        this.hit(target, THERMAL.hit, color, now)
        this.burn(target, THERMAL.burn, 4, color, now)
        this.chillOn(target, THERMAL.chill, now, THERMAL.chillMs)
        break
      }
      case 'plasma': { // knocks their charge off and takes PLASMA.drop off all their elements' power
        this.hit(target, PLASMA.hit, color, now)
        if (this.caught) break
        this.burn(target, PLASMA.burn, 4, color, now)
        this.knockOff(target)
        const pct = Math.round(PLASMA.drop * this.landCastPower * 100) // a weaker Plasma takes less (whole %)
        this.drain(target, [...this.chargesOf(target), PARRY_POWER], pct / 100 / POWER_STEP, now)
        this.note(target, 'Overloaded!', `Plasma: your elements and parry lose ${pct}% power`, color, false, now)
        this.float(target, 'Overloaded!', color, now)
        break
      }
      case 'sunfire': // a long burn that heals you
        this.hit(target, SUNFIRE[0], color, now)
        this.burn(target, SUNFIRE[1], 12, color, now, true)
        break
      case 'grave': // no healing for a while
        this.hit(target, GRAVE.hit, color, now)
        if (this.caught) break
        this.noHealUntil[target] = now + this.dur(GRAVE.ms)
        this.float(target, 'No healing!', color, now)
        break
    }
  }

  /** Split `total` damage over `ticks` ticks (every TICK_MS, starting on the next tick). */
  private burn(target: Fid, total: number, ticks: number, color: string, now: number, leech = false) {
    if (this.caught === target) return
    total = Math.round(total * this.landScale * this.landBoost)
    // Whole numbers that add up exactly (e.g. 4 over 3 ticks = 2, 1, 1).
    for (let k = 0; k < ticks; k++) {
      const amount = Math.floor(total / ticks) + (k < total % ticks ? 1 : 0)
      this.ticking.push({ side: target, by: this.by ?? target, amount: -amount, left: 1, next: now + TICK_MS * (k + 1), color, leech })
    }
  }

  /** `side` gives up: the other side wins. */
  forfeit(side: Fid) {
    if (!this.winner) this.winner = other(this.team[side])
  }

  /** Team modes: `id` left the match for good. They're out; their team fights on (and loses if nobody's left). */
  leave(id: Fid, now: number) {
    if (this.winner || this.isOut(id) || !(id in this.hp)) return
    this.hp[id] = 0
    this.knockOut(id, now)
  }

  /** Pause support: push every running timer `ms` into the future. */
  shift(ms: number) {
    for (const s of this.ids) {
      if (this.silencedUntil[s]) this.silencedUntil[s] += ms
      this.fizzledUntil[s] += ms
      this.dryUntil[s] += ms
      this.parryLockUntil[s] += ms
      this.lockedUntil[s] += ms
      this.staggeredUntil[s] += ms
      const c = this.charge[s]
      if (c) {
        c.since += ms
        c.active += ms
      }
      const r = this.ready[s]
      if (r) r.at += ms
      for (const w of Object.values(this.loss[s])) w.at += ms
      const ss = this.strokeStart[s]
      if (ss !== null) this.strokeStart[s] = ss + ms
      const st = this.static[s]
      if (st) st.start += ms
      const ch = this.chill[s]
      if (ch) ch.until += ms
      const sh = this.shield[s]
      if (sh) sh.until += ms
      if (this.doomAt[s]) this.doomAt[s] += ms
      for (const f of this.pack[s]) {
        f.breath += ms
        f.strikeAt += ms
        f.nextAt += ms
      }
      if (this.interceptUntil[s]) this.interceptUntil[s] += ms
      const dust = this.dust[s]
      if (dust) dust.until += ms
      const pk = this.pecked[s]
      if (pk) pk.next += ms
      if (this.shroudUntil[s]) this.shroudUntil[s] += ms
      for (const t of [this.guardUntil, this.exposedUntil, this.soakedUntil, this.groundedUntil, this.blessedUntil, this.fogUntil, this.noHealUntil, this.blightUntil]) if (t[s]) t[s] += ms
    }
    if (this.packTick) this.packTick += ms
    for (const t of this.ticking) t.next += ms
    for (const f of this.flying) f.landAt += ms
  }

  /** Advance damage/heal over time. */
  update(now: number) {
    this.packs(now)
    for (const s of this.ids) {
      const r = this.ready[s]
      if (r && now - r.at > READY_LIFE_MS) {
        this.ready[s] = null
        this.note(s, 'Fizzle', `${spellName(r.el, r.shape)} faded (no push)`, '#888', false, now)
        this.fizzle(s, now)
      }
      if (this.doomAt[s] && now >= this.doomAt[s] && !this.winner) {
        this.doomAt[s] = 0
        this.note(s, 'Doom!', 'no spell thrown in time', ELEMENTS.U.color, false, now)
        this.by = this.doomBy[s] ?? null
        this.landScale = this.doomScale[s] ?? 1
        this.hit(s, DOOM_DMG, ELEMENTS.U.color, now)
        this.landScale = 1
        this.by = null
      }
      // Its time is up: it fires by itself (Dec 5). Empty, or stunned at that moment: it just fades.
      if (this.shield[s] && this.shield[s]!.until <= now && !this.winner) {
        if (!this.release(s, now)) this.shield[s] = null
      }
      // Storm: each pulse hurts as it starts.
      const st = this.static[s]
      if (st?.dmg && now >= st.start) {
        const due = Math.min(st.count, Math.floor((now - st.start) / (st.on + st.off)) + 1)
        while ((st.hits ?? 0) < due && !this.winner) {
          st.hits = (st.hits ?? 0) + 1
          this.by = st.by ?? null
          this.hurt(s, st.dmg, COMBO_CHARGES.storm.color, now)
          this.by = null
        }
      }
    }
    // Spells land in arrival order (a fast punch can beat a slow signature thrown earlier);
    // a finished match drops whatever is still in the air.
    // Online: a parryable spell lands its target's lag later on the server (see LAG_CAP_MS).
    if (this.flying.length > 1) this.flying.sort((x, y) => x.landAt - y.landAt)
    const due = (f: (typeof this.flying)[number]) => f.landAt + (f.bolt.parryable ? this.lag[f.target] ?? 0 : 0) <= now
    while (!this.winner && this.flying.length) {
      const i = this.flying.findIndex(due)
      if (i < 0) break
      const f = this.flying.splice(i, 1)[0]
      if (f.ice) {
        this.hitIce(f)
        this.flying.sort((x, y) => x.landAt - y.landAt)
        continue
      }
      if (f.bolt.parryable) this.lastParryable[f.target] = { at: f.landAt }
      this.landScale = (f.power ?? 1) * (f.castPower ?? 1)
      if (f.bolt.hpMax) {
        this.landScale *= f.bolt.hp! / f.bolt.hpMax // less ice, less of a hit
        this.freeIce(f.bolt.id)
      }
      this.landBoost = lobDmg(f.bolt.lobK)
      this.landCastPower = f.castPower ?? 1
      this.by = f.caster
      this.pendingMiss = !!f.miss
      this.pendingWeak = !!f.weak
      this.landEl = f.el
      this.landBurst = f.burst ?? null
      this.landFam = f.fam ?? null
      this.landChain = f.chain ?? null
      this.land(f.caster, f.target, f.el, f.shape, f.landAt, f.bolt)
      this.caught = null
      this.landBurst = null
      this.landFam = null
      this.landChain = null
      this.pendingMiss = false
      this.pendingWeak = false
      this.by = null
      this.landEl = null
      this.landScale = 1
      this.landBoost = 1
      this.landCastPower = 1
    }
    if (this.winner && this.flying.length) this.flying = []
    for (const t of this.ticking) {
      while (t.left > 0 && now >= t.next && !this.winner) {
        this.by = t.by
        const amt = Math.round(t.amount)
        const dealt = amt < 0 ? this.hurt(t.side, -amt, t.color, now) : this.changeHp(t.side, amt, t.color, now)
        this.by = null
        if (t.leech && dealt > 0) this.changeHp(t.by, dealt, t.color, now)
        t.left--
        t.next += TICK_MS
      }
    }
    if (this.ticking.length) this.ticking = this.ticking.filter((t) => t.left > 0 && !this.winner)
    if (this.floats.length) this.floats = this.floats.filter((f) => now - f.t < 1200)
    if (this.marks.length) this.marks = this.marks.filter((m) => now - m.t < (m.kind === 'recharge' ? RECHARGE_SHOW_MS : 600))
    if (this.notes.length) this.notes = this.notes.filter((n) => now - n.t < 2000)
    if (this.bolts.length) this.bolts = this.bolts.filter((b) => now - b.t < b.fly + 2000) // its flight (5 s for a Glacier), then the impact
  }

  view(now: number, skipPower = false): CombatView {
    const chill = (s: Fid) => {
      const c = this.chill[s]
      return c && c.until > now ? Math.round(c.pct * 100) : 0
    }
    const tick = (s: Fid, sign: number) => {
      for (let i = 0; i < this.ticking.length; i++) {
        const t = this.ticking[i]
        if (t.side === s && t.left > 0 && Math.sign(t.amount) === sign) return true
      }
      return false
    }
    const per = <T,>(fn: (s: Fid) => T): Record<Fid, T> => {
      const out: Record<Fid, T> = {}
      for (let i = 0; i < this.ids.length; i++) {
        const s = this.ids[i]
        out[s] = fn(s)
      }
      return out
    }
    return {
      fighters: this.fighters.map((f) => ({ ...f })),
      aim: { ...this.aimAt },
      hp: { ...this.hp },
      maxHp: { ...this.maxHp },
      silenced: per((s) => Math.max(0, this.silencedUntil[s] - now)),
      static: per((s) => this.staticAt(s, now)),
      chill: per(chill),
      chillMs: per((s) => (chill(s) ? Math.max(0, this.chill[s]!.until - now) : 0)),
      burning: per((s) => tick(s, -1)),
      regen: per((s) => tick(s, 1)),
      knocked: { ...this.knocked },
      charge: per((s) => this.charge[s]?.el ?? null),
      mix: per((s) => [...(this.charge[s]?.mix ?? [])]),
      ready: per((s) => {
        const r = this.ready[s]
        return r && { el: r.el, shape: r.shape }
      }),
      fizzled: per((s) => Math.max(0, this.fizzledUntil[s] - now)),
      dry: per((s) => Math.max(0, this.dryUntil[s] - now)),
      staggered: per((s) => Math.max(0, (this.staggeredUntil[s] ?? 0) - now)),
      locked: per((s) => Math.max(0, this.lockedUntil[s] - now)),
      recover: per((s) => Math.max(0, (this.parryLockUntil[s] ?? 0) - now)),
      shield: per((s) => Math.round(this.armor(s, now))),
      aegisStored: per((s) => (this.shield[s] && this.shield[s]!.until > now ? this.shield[s]!.stored : 0)),
      aegisMs: per((s) => (this.shield[s] ? Math.max(0, this.shield[s]!.until - now) : 0)),
      doom: per((s) => (this.doomAt[s] ? Math.max(0, this.doomAt[s] - now) : 0)),
      shroud: per((s) => Math.max(0, this.shroudUntil[s] - now)),
      shroudHp: per((s) => this.shroudHp[s] ?? 0),
      guard: per((s) => Math.max(0, this.guardUntil[s] - now)),
      exposed: per((s) => Math.max(0, this.exposedUntil[s] - now)),
      soaked: per((s) => Math.max(0, this.soakedUntil[s] - now)),
      boost: per((s) => {
        const b: Record<string, number> = {}
        const pct = (k: string, base: number) => Math.round(base * this.fxp(k, s) * 100)
        if (this.exposedUntil[s] > now) b.exposed = pct('expose', TWILIGHT_EXPOSE)
        if (this.guardUntil[s] > now) b.guard = pct('guard', TWILIGHT_GUARD)
        if (this.blessedUntil[s] > now) b.blessed = pct('bless', BLESS.bonus)
        if (this.soakedUntil[s] > now) b.soaked = pct('soak', SOAK.bonus)
        return b
      }),
      grounded: per((s) => Math.max(0, (this.groundedUntil[s] ?? 0) - now)),
      blessed: per((s) => Math.max(0, this.blessedUntil[s] - now)),
      fog: per((s) => (this.fogShots[s] > 0 ? Math.max(0, this.fogUntil[s] - now) : 0)),
      fogShots: per((s) => (this.fogUntil[s] > now ? this.fogShots[s] : 0)),
      noHeal: per((s) => Math.max(0, this.noHealUntil[s] - now)),
      ...(this.ids.some((s) => this.classOf(s) === 'enchanter') && {
        hex: per((s) => ({
          bomb: 0,
          bombDmg: 0,
          blight: Math.max(0, this.blightUntil[s] - now),
          jinxed: false,
          siphon: 0,
          rage: 0,
          doom: 0,
          purge: 0,
        })),
        sigils: per((s) => this.sigils[s].map((g) => ({ id: g.id, hp: g.hp, hpMax: g.hpMax, fuses: g.fuses.map((x) => x.id) }))),
        fortified: { ...this.fortified },
      }),
      power: skipPower
        ? {}
        : per((s) => {
            const p: Record<string, number> = {}
            for (const e in this.loss[s]) {
              const v = Math.floor(this.powerOf(s, e, now) * 100)
              if (v < 100) p[e] = v
            }
            for (const f of this.pack[s]) p[f.id] = Math.max(0, Math.ceil(f.life * 100)) // out: its life instead
            return p
          }),
      ...(this.ids.some((s) => this.classOf(s) === 'summoner') && {
        summoner: true,
        intercept: per((s) => (this.pack[this.interceptBy[s]].length ? Math.max(0, this.interceptUntil[s] - now) : 0)),
        covering: per((s) => this.ids.find((x) => this.interceptBy[x] === s && this.interceptUntil[x] > now) ?? null),
        leaving: per((s) => this.leaving(s)?.id ?? null),
        extra: per((s) => {
          const p: Partial<Record<FamiliarId, number>> = {}
          for (const id of FAMILIARS) if ((this.loss[s][id]?.n ?? 0) < 0 && !this.familiar(s, id)) p[id] = Math.round(-this.loss[s][id].n * POWER_STEP * 100)
          return p
        }),
      }),
      familiars: per((s) => this.pack[s].map((f) => ({ id: f.id, life: f.life, strike: f.id === 'raven' && now >= f.strikeAt, stone: f.stone > 0, step: f.step, breath: f.id === 'dragon' && f.stance === 'a' ? Math.min(1, (now - f.breath) / BREATH_MS) : 0, ...(f.stance === 'b' && { b: true }), ...(f.id === 'golem' && f.stance === 'b' && { anger: angryShare(f.anger) }), ...(f.target && this.foes(s).length > 1 && { to: f.target }) }))),
      dust: per((s) => (this.dust[s] && this.dust[s]!.until > now ? this.dust[s]!.n : 0)),
      storm: per((s) => !!this.static[s]?.dmg && this.staticAt(s, now) !== null),
      glacier: per((s) => {
        if (!this.flying.length) return 0
        let soon = Infinity
        for (let i = 0; i < this.flying.length; i++) {
          const f = this.flying[i]
          if (f.target === s && f.el === 'glacier') {
            const left = f.landAt - now
            if (left < soon) soon = left
          }
        }
        return soon < Infinity ? Math.max(0, soon) : 0
      }),
      notes: [...this.notes],
      dealt: { ...this.dealt },
      floats: [...this.floats],
      marks: this.marks.length ? [...this.marks] : undefined,
      bolts: [...this.bolts],
      over: this.winner,
    }
  }
}

