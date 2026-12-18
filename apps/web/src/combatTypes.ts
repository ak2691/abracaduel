// Shared combat constants, types, and pure timing helpers (re-exported by combat.ts).
import { COMBO_CHARGES, COUNTER, COUNTERS_ON, PUNCHES, QUICK } from './spells'
import { SUMMON_CHARGES, type ClassId, type FamiliarId, type FamiliarView, type Stance } from './classes'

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
export const MAGMA: [number, number] = [45, 45]
export const STORM = { hit: 25, pulse: 10, zap: 15, count: 5 }
export const GLACIER_MS = 6000
export const GLACIER_DMG = 100
export const GLACIER_HP = 30
export const ICE_FROM = 0.12
export const ICE_TO = 0.93
export const ICE_CURVE = 1.15
export const ICE_MIN_FLY = 200
export const TWILIGHT_MS = 6000
export const TWILIGHT_GUARD = 0.5
export const TWILIGHT_EXPOSE = 1
export const STEAM_MS = 6000
export const STEAM_SOAK = 30
export const STEAM_HIT = 40
export const THERMAL = { hit: 38, burn: 22, chill: 0.75, chillMs: 6000 }
export const PLASMA = { hit: 46, burn: 20, drop: 0.45, cutoff: 0.7 }
export const SUNFIRE: [number, number] = [20, 55]
export const GRAVE = { hit: 34, ms: 10000 }
export const SOAK = { ms: 4000, bonus: 0.5 }
export const SCORCH_BONUS = 0.2
export const BLESS = { ms: 4000, bonus: 0.3 }
export const TIDAL_HEAL = 28
export const TIDAL_WASH_CUTOFF = 0.7
export const HEAL = 42
export const REGEN = { amount: 12, ticks: 5 }
export const FIZZLE_LOCK_MS = 500
export const READY_LIFE_MS = 5000
export const MIN_DRAW_MS = 100
export const PARRY_WINDOW_MS = 100
export const PARRY_WINDOWS = { light: 100, heavy: 150, signature: 200, combo: 100 }
export const REFLECT_SPEED = 1.5
export const PARRY_MISS_MS = 1000
export const LAG_CAP_MS = 150
export const REFLECT_POWER = [1, 0.5]
export const SIG_HIT: Record<string, number> = { flame: 32, cage: 24, zigzag7: 28, battlements: 38, spiral: 25 }
export const COMBO_HIT: Record<string, number> = { magma: MAGMA[0], storm: STORM.hit, glacier: GLACIER_DMG, steam: STEAM_HIT, thermal: THERMAL.hit, plasma: PLASMA.hit, sunfire: SUNFIRE[0], grave: GRAVE.hit }
export const PARRY_HINT_MS = 300
export const PARRY_POWER = 'P'
// Dec 18: 4-pip power system (1 pip = 25%, 0.5 pip = 12.5%, 0 min, +0.5 pip every 4s = +1 pip every 8s).
export const POWER_STEP = 0.25
export const POWER_FLOOR = 0
export const POWER_DECAY_MS = 8000
export const PECK_TICK_MS = 1000
export const POWER_MAX_STEPS = (1 - POWER_FLOOR) / POWER_STEP
export const STATIC_CUTOFF = 0.75
export const QUAKE_CUTOFF = COUNTERS_ON ? 1 : 0.75
export const COUNTER_CUTOFF = 0.75
export const STUN_MIN_MS = 500
export const GROUNDED_MS = { light: 1500, heavy: 3000, quake: 4000 }
export const COUNTER_DRAIN = 1
export const COUNTER_CHIP = 6

export const PUNCH: Record<string, [number, number]> = {
  E: [9, 21],
  F: [7, 18],
  W: [6, 16],
  L: [5, 16],
  I: [5, 12],
}
export const METEOR_BURN = 18
export const BURN: [number, number] = [4, 8]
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
export const canSnap = canLob
export const ARC_FLY = 1.75
export const ARC_PARRY_MS = 75

export const flyMs = (shape: string, tier: keyof typeof FLY_MS, el: string) => (shape === COUNTER ? 240 : shape === QUICK ? 160 : el in COMBO_CHARGES ? COMBO_FLY_MS : FLY_MS[tier])
export function flightOf(el: string, shape: string) {
  if (el === 'glacier') return GLACIER_MS
  const p = PUNCHES.indexOf(shape)
  const tier: keyof typeof FLY_MS = p === 0 || shape === QUICK ? 'light' : p === 1 || shape === COUNTER || el === 'A' || !shape ? 'heavy' : 'signature'
  return flyMs(shape, tier, el)
}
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
  kind: 'stone' | 'cancel' | 'drain' | 'dust' | 'guard'
  on: Fid
  by: Fid
  t: number
}

export interface Familiar {
  id: FamiliarId
  life: number
  power: number
  nextAt: number
  strikeAt: number
  step: number
  stone: number
  breath: number
  target: Fid | null
  stance: Stance
}

export interface FamiliarHit {
  f: Familiar
  power: number
  dust?: number
  swoop?: boolean
  popsDust?: boolean
}

export interface Static {
  dmg?: number
  zap?: number
  soft?: boolean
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
  power: Record<Fid, Record<string, number>>
  glacier: Record<Fid, number>
  familiars: Record<Fid, FamiliarView[]>
  intercept?: Record<Fid, number>
  summoner?: boolean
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
