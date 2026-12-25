// Shared combat constants, types, and pure timing helpers (re-exported by combat.ts).
import { COMBO_CHARGES, COUNTER, QUICK } from './spells'
import { SUMMON_CHARGES, type ClassId, type FamiliarId, type FamiliarView, type SigilId, type SigilView, type Stance } from './classes'

export const MAX_HP = 350
export const TICK_MS = 500
export const COUNTER_SILENCE_MS = 3000
export const INTERRUPT_LOCK_MS = 750
export const WHIFF_MS = 1000
export const PRISON_SILENCE_MS = 1000
export const CHILL_MS = 4000
export const CHILL_HEAVY_MS = 5000
export const PRISON_CHILL = 0.6
export const AEGIS_HP = 25
export const AEGIS_BREAK = 45
export const AEGIS_MS = 6000
export const AEGIS_RETURN = 1
export const AEGIS_BURST = 'burst'
export const DOOM_MS = 2500
export const DOOM_DMG = 30
export const DOOM_LIFT = 0.7
export const SHROUD_MS = 6000
export const SHROUD_MIN_MS = 3000
export const EXECUTE = { base: 30, cursed: 60 }
// Dec 22: combo damage up 29-40% in all, not Glacier (2 pips and the longest drawings: Magma should beat every other spell's
// damage per second), with a signature's parry window instead of a tiny one.
export const MAGMA: [number, number] = [58, 58] // at 60 or more, two full supers kill from full HP
export const STORM = { hit: 35, pulse: 14, zap: 15, count: 5 }
export const GLACIER_MS = 6000
export const GLACIER_DMG = 80 // Dec 22: was 110; unparryable and it blocks everything thrown at it, so it was most casts against Summoners
export const GLACIER_HP = 30
export const ICE_FROM = 0.12
export const ICE_TO = 0.93
export const ICE_CURVE = 1.15
export const ICE_MIN_FLY = 200
export const TWILIGHT_MS = 6000
export const TWILIGHT_GUARD = 0.5
export const TWILIGHT_EXPOSE = 1
export const STEAM_MS = 6000
export const STEAM_SOAK = 45
export const STEAM_HIT = 69
export const THERMAL = { hit: 53, burn: 30, chill: 0.75, chillMs: 6000 }
export const PLASMA = { hit: 64, burn: 28, drop: 0.5 }
export const SUNFIRE: [number, number] = [20, 55]
export const GRAVE = { hit: 34, ms: 10000 }
export const SOAK = { ms: 4000, bonus: 0.5 }
export const SCORCH_BONUS = 0.2
export const BLESS = { ms: 4000, bonus: 0.3 }
export const TIDAL_HEAL = 34
export const HEAL = 42
export const REGEN = { amount: 12, ticks: 5 }
export const FIZZLE_LOCK_MS = 500
export const READY_LIFE_MS = 5000
export const MIN_DRAW_MS = 100
export const PARRY_WINDOW_MS = 100
export const PARRY_WINDOWS = { light: 100, heavy: 150, signature: 200, combo: 200 } // Dec 22: combo was 100; damage is the reason to draw one, not being hard to parry
export const REFLECT_SPEED = 1.5
export const PARRY_MISS_MS = 1000
export const LAG_CAP_MS = 150
export const REFLECT_POWER = [1, 0.5]
export const SIG_HIT: Record<string, number> = { flame: 46, cage: 36, zigzag7: 40, battlements: 53, spiral: 36 } // Dec 22: +15%, now that they cost 1.5 pips
export const COMBO_HIT: Record<string, number> = { magma: MAGMA[0], storm: STORM.hit, glacier: GLACIER_DMG, steam: STEAM_HIT, thermal: THERMAL.hit, plasma: PLASMA.hit, sunfire: SUNFIRE[0], grave: GRAVE.hit }
export const PARRY_HINT_MS = 300
export const PARRY_POWER = 'P'
/** The note a big Thorn Shatter leaves on the player whose spell it took. StatusFx draws thorns for it instead of rubble. */
export const TORN = 'Spell torn away!'
// Dec 18: 4-pip power system (1 pip = 25%, 0.5 pip = 12.5%, 0 min, +0.5 pip every 4s = +1 pip every 8s).
export const POWER_STEP = 0.25 // one pip
/** Power as players read it: 'half a pip', '1 pip', '1.5 pips'. Never percent on screen (Dec 22, owner). */
export const pips = (n: number) => (n === 0.5 ? 'half a pip' : `${n} pip${n === 1 ? '' : 's'}`)
export const POWER_FLOOR = 0
export const POWER_DECAY_MS = 8000
export const PECK_TICK_MS = 1000
export const POWER_MAX_STEPS = (1 - POWER_FLOOR) / POWER_STEP
// Dec 22, owner: no Elementalist effect needs a minimum power any more (was 3 pips). What a spell costs is the only limit.
export const COUNTER_CUTOFF = 0.75
export const STUN_MIN_MS = 500
export const GROUNDED_MS = { light: 1500, heavy: 3000, quake: 4000 }
export const COUNTER_DRAIN = 1
export const COUNTER_CHIP = 6

export const PUNCH: Record<string, [number, number]> = {
  // light, heavy (Dec 21: heavies +25%, so they keep up with signatures; plans/balance.md)
  E: [11, 32],
  F: [9, 27],
  W: [8, 25],
  L: [7, 25],
  I: [7, 21],
}
export const METEOR_BURN = 22
export const BURN: [number, number] = [5, 10]
export const CHILL: [number, number] = [0.25, 0.5]
export const STATIC_PULSES: [number, number] = [1, 3]
export const PUNCH_STATIC = { on: 500, off: 1000 }
export const THUNDERBOLT_STATIC = { on: 500, off: 800, count: 3 }

export const iceBurn = (el: string, shape: string) =>
  el === 'storm' ? STORM.count * STORM.pulse : el === 'magma' ? MAGMA[1] : el === 'thermal' ? THERMAL.burn : el === 'plasma' ? PLASMA.burn : el === 'sunfire' ? SUNFIRE[1] : el !== 'F' ? 0 : shape === 'line' ? BURN[0] : shape === 'h' ? BURN[1] : METEOR_BURN

export type Side = 'player' | 'enemy'
export const other = (s: Side): Side => (s === 'player' ? 'enemy' : 'player')
export type Fid = string
export interface FighterSpec {
  id: Fid
  team: Side
  maxHp: number
  cls?: ClassId
  seat?: number // online: their place in the lobby, the same number on everyone's screen. Lower stands further left.
}

export interface Note {
  id: number
  side: Fid
  name: string
  detail: string
  color: string
  ok: boolean
  t: number
  lob?: number
}

export interface Float {
  id: number
  side: Fid
  text: string
  color: string
  t: number
}

export const FLY_MS = { light: 320, heavy: 700, signature: 850 }
export const COMBO_FLY_MS = 900
export const LOB_PULL_MS = 2000
export const LOB_MIN_MS = 500
export const lobK = (heldMs: number) => (heldMs < LOB_MIN_MS ? 0 : Math.min(1, heldMs / LOB_PULL_MS))
export const LOB_FLY = 3
export const LOB_DMG = 1.5
export const lobDmg = (k = 0) => 1 + (LOB_DMG - 1) * k
export const LOB_PARRY_MS = 200
export const canLob = (el: string, shape: string) =>
  !!shape && shape !== 'line' && shape !== QUICK && shape !== COUNTER && shape !== 'veil' && el !== 'glacier' && el !== 'A' && el !== 'twilight' && !(el in SUMMON_CHARGES)
export const SNAP_FLY = 0.7
export const SNAP_WEAR = 0.5
/** Power an Elementalist spell takes, in quarters. Dec 21: a heavy costs the same as a light (it had a signature's price
 *  for much less damage). Light is quick, heavy is cheap for its damage, signature is strongest. Dec 22: a signature
 *  costs 1.5 (was 1), so the same one can't be repeated at full effect. A combo costs 1 from each of its two elements. */
export const castSteps = (el: string, shape: string) => (shape === 'line' || shape === 'h' || el === 'A' ? 0.5 : shape in SIG_HIT ? 1.5 : 1)
export const canSnap = canLob
export const ARC_FLY = 1.75
export const ARC_PARRY_MS = 75

export const flyMs = (shape: string, tier: keyof typeof FLY_MS, el: string) => (shape === COUNTER ? 240 : shape === QUICK ? 160 : el in COMBO_CHARGES ? COMBO_FLY_MS : FLY_MS[tier])
export const parryMs = (b: Pick<Bolt, 'tier' | 'el' | 'reflected'> & { lobK?: number; arc?: boolean }) => {
  if (b.reflected || b.el === 'dragon') return PARRY_WINDOW_MS
  const base = b.el in COMBO_CHARGES ? PARRY_WINDOWS.combo : PARRY_WINDOWS[b.tier]
  if (b.lobK) return Math.round(base + LOB_PARRY_MS * b.lobK)
  return b.arc ? base + ARC_PARRY_MS : base
}

export interface Bolt {
  id: number
  from: Side
  by: Fid
  to: Fid
  name: string
  color: string
  kind: 'hit' | 'heal' | 'counter' | 'missed' | 'fizzle'
  el: string
  shape: string
  tier: 'light' | 'heavy' | 'signature'
  fly: number
  landed?: boolean
  parryable?: boolean
  parried?: boolean
  reflected?: boolean
  power?: number
  charged?: boolean
  lobK?: number
  arc?: boolean
  parryMs?: number
  hp?: number
  hpMax?: number
  broken?: boolean
  iceAt?: number
  ice?: number // the Glacier (its bolt id) this spell ends on, instead of reaching its target
  iceDmg?: number // ...and what it took off the ice, once it got there (0: nothing)
  freed?: boolean // that Glacier was gone first, so it flew on
  fuses?: string[] // ...and the colours of the runes fused into them (art only)
  trail?: string[] // a planted rune's attack: colours of the runes behind it, newest first (art only)
  runes?: string[] // Runesmith Shatter/Chip: colours of the sigils that fired, front first (art only)
  t: number
}

export interface Ticking {
  leech?: boolean
  side: Fid
  by: Fid
  amount: number
  left: number
  next: number
  color: string
}

export interface Mark {
  id: number
  kind: 'stone' | 'cancel' | 'drain' | 'dust' | 'guard' | 'recharge'
  on: Fid
  by: Fid
  t: number
  gain?: Partial<Record<string, number>> // Fairy Recharge: the pips each resting familiar just got
}

export interface Familiar {
  id: FamiliarId
  life: number
  power: number
  nextAt: number
  strikeAt: number
  step: number
  stone: number
  anger: number // Golem Payback: damage blocked since its last throw
  breath: number
  target: Fid | null
  stance: Stance
  guardRavenAt?: number // Wolf Guard: last time a counter-bite shaved Raven's ring
}

export interface FamiliarHit {
  f: Familiar
  power: number
  dust?: number
  swoop?: boolean
  drainSwoop?: boolean
  burn?: number
  popsDust?: boolean
}

export interface Sigil {
  id: SigilId
  hp: number
  hpMax: number
  power: number
  fuses: { id: SigilId; power: number }[]
}

export interface ChainPayload {
  fury: number // sum of Fury powers in the detonated chain
  blight: number // sum of Blight powers
  siphon: number // sum of Siphon powers
  veil: number // sum of Veil powers
  count: number // number of sigils that detonated
  attack?: boolean // a planted rune's attack: the numbers are its smaller PLANT_ effects, faded by place in the chain
}

export interface Static {
  dmg?: number
  zap?: number
  hits?: number
  by?: Fid
  start: number
  on: number
  off: number
  count: number
}

export type CastResult = 'ok' | 'invalid' | 'silenced' | 'static' | 'fizzled'

export interface HexView {
  bomb: number
  bombDmg: number
  blight: number
  jinxed: boolean
  siphon: number
  rage: number
  doom: number
  purge: number
}

export interface CombatView {
  fighters: FighterSpec[]
  aim: Record<Fid, Fid | null>
  hp: Record<Fid, number>
  maxHp: Record<Fid, number>
  silenced: Record<Fid, number>
  static: Record<Fid, 'on' | 'gap' | null>
  chill: Record<Fid, number>
  chillMs: Record<Fid, number>
  burning: Record<Fid, boolean>
  regen: Record<Fid, boolean>
  knocked: Record<Fid, number>
  charge: Record<Fid, string | null>
  mix: Record<Fid, string[]>
  ready: Record<Fid, { el: string; shape: string } | null>
  fizzled: Record<Fid, number>
  dry?: Record<Fid, number> // fizzled because they threw without enough power (ms left)
  staggered: Record<Fid, number>
  locked: Record<Fid, number>
  recover: Record<Fid, number>
  shield: Record<Fid, number>
  aegisStored: Record<Fid, number>
  aegisMs: Record<Fid, number>
  doom: Record<Fid, number>
  shroud: Record<Fid, number>
  shroudHp: Record<Fid, number>
  guard: Record<Fid, number>
  exposed: Record<Fid, number>
  soaked: Record<Fid, number>
  grounded: Record<Fid, number>
  blessed: Record<Fid, number>
  boost: Record<Fid, Record<string, number>>
  fog: Record<Fid, number>
  fogShots: Record<Fid, number>
  noHeal: Record<Fid, number>
  hex?: Record<Fid, HexView>
  sigils?: Record<Fid, SigilView[]>
  fortified?: Record<Fid, boolean>
  power: Record<Fid, Record<string, number>>
  glacier: Record<Fid, number>
  familiars: Record<Fid, FamiliarView[]>
  intercept?: Record<Fid, number> // ms left, by who is protected
  covering?: Record<Fid, Fid | null> // whose pack is protecting whom: a Summoner -> who they cover
  summoner?: boolean
  leaving?: Record<Fid, FamiliarId | null> // who makes room for the call you've readied
  extra?: Record<Fid, Partial<Record<FamiliarId, number>>> // resting familiars' power past 100, in %
  dust: Record<Fid, number>
  storm: Record<Fid, boolean>
  notes: Note[]
  dealt: Record<Fid, number>
  floats: Float[]
  marks?: Mark[]
  bolts: Bolt[]
  over: Side | null
}

export interface FighterStats {
  casts: number
  byElement: Record<string, number>
  bySpell: Record<string, number>
  fastestMs: number | null
  castMsTotal: number
  drawings: number
  fizzles: number
  parries: number
  parryMisses: number
  silences: number
  dealt: number
  taken: number
  healed: number
}

export const newStats = (): FighterStats => ({
  casts: 0,
  byElement: {},
  bySpell: {},
  fastestMs: null,
  castMsTotal: 0,
  drawings: 0,
  fizzles: 0,
  parries: 0,
  parryMisses: 0,
  silences: 0,
  dealt: 0,
  taken: 0,
  healed: 0,
})
