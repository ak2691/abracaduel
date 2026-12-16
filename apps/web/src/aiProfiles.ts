// Practice AI difficulty profiles and ladder roster (re-exported by battle.ts).
import { ANGELIC_SHAPES, COMBO_SHAPE, UNHOLY_SHAPES, hasTag, type SpellTag } from './spells'

export type Difficulty = 'pebble' | 'ember' | 'frost' | 'cleric' | 'hexer' | 'tide' | 'zealot' | 'warden' | 'adept' | 'magus' | 'archmage' | 'lich' | 'ascendant'

export type Habit = 'wall' | 'spammer' | 'setup' | 'curser' | 'counter' | 'shadow' | 'interrupter' | 'combo' | 'punisher' | 'mirror'

export interface AiStyle {
  every: number
  setupDelay?: number
  speed: number
  ramp: boolean
  healBelow: number
  healGap?: number
  react: number
  reactMs: [number, number]
  circle: number
  miss: number
  capitalize: boolean
  reroll: number
  spamCounter: number
  spamAt?: number
  stun: number
  read: number
  heal: number
  dodge: number
  healPunish: boolean
  drop: number
  bail?: number
  feintRead?: number
  fizzlePunish?: number
  feint?: number
  utility: number
  smart: number
  els?: string[]
  moves?: Record<string, number>
  order?: 'alternate' | 'fresh'
  magic?: string[]
  hintMs?: number
  comboHintMs?: number
  combos?: string[]
  comboTags?: SpellTag[]
  magicTags?: SpellTag[]
  comboRate?: number
  comboCounter?: number
  parry?: number
  parrySig?: number
  parryAim?: number
  reparry?: number
  habit?: Habit | 'exam' | 'shapeshift'
  habitStrength?: number
  examOf?: Habit[]
  lobPct?: number
}

const ALL_COMBOS = Object.keys(COMBO_SHAPE)
const ALL_MAGIC = [...ANGELIC_SHAPES, ...UNHOLY_SHAPES].filter((m) => !hasTag(m, 'selfHeal'))
const UNHOLY_MAGIC = UNHOLY_SHAPES
const BOT = { ramp: false, healBelow: 0, react: 0, reactMs: [1500, 2000] as [number, number], circle: 0, miss: 0, capitalize: false, reroll: 0, spamCounter: 0, stun: 0, read: 0, heal: 0, dodge: 0, healPunish: false, drop: 0, utility: 0, smart: 0, magic: [] as string[] }
const LHS = { line: 35, h: 45, signature: 20 }

export const AI: Record<Difficulty, AiStyle> = {
  pebble: { ...BOT, miss: 0.33, every: 2600, speed: 1.0, els: ['E', 'W', 'F'], moves: { line: 15, h: 80, signature: 5 }, order: 'alternate', react: 0.05, spamCounter: 0.25, habit: 'wall', habitStrength: 0.8 },
  ember: { ...BOT, bail: 0.05, feintRead: 0.1, fizzlePunish: 0, feint: 0.02, dodge: 0.03, miss: 0.28, every: 1300, speed: 0.95, els: ['F', 'L', 'I'], moves: LHS, order: 'fresh', react: 0.1, spamCounter: 0.35, habit: 'spammer', habitStrength: 0.8 },
  frost: { ...BOT, bail: 0.08, feintRead: 0.15, fizzlePunish: 0.05, feint: 0.03, dodge: 0.05, miss: 0.26, order: 'fresh', every: 1400, speed: 0.9, els: ['I', 'E', 'F'], moves: LHS, react: 0.2, spamCounter: 0.5, combos: ['thermal'], comboRate: 0.15, habit: 'setup', habitStrength: 0.8 },
  cleric: { lobPct: 0.12, ...BOT, bail: 0.1, feintRead: 0.2, fizzlePunish: 0.05, feint: 0.04, dodge: 0.06, miss: 0.26, order: 'fresh', every: 1420, speed: 0.9, els: ['W', 'I', 'E'], moves: LHS, healBelow: 0.4, magic: ['aegis'], utility: 0.15, smart: 0.3, react: 0.2, spamCounter: 0.5, parry: 0.08, parrySig: 0.12, parryAim: 0.32, combos: ['glacier'], comboRate: 0.1, habit: 'exam', examOf: ['wall', 'spammer', 'setup'], habitStrength: 0.5 },
  hexer: { lobPct: 0.1, setupDelay: 600, ...BOT, bail: 0.12, feintRead: 0.25, fizzlePunish: 0.08, feint: 0.05, dodge: 0.08, miss: 0.16, order: 'fresh', every: 850, speed: 0.79, els: ['E', 'L', 'I'], moves: LHS, magic: UNHOLY_MAGIC, utility: 0.25, smart: 0.35, react: 0.33, reactMs: [1050, 1400], spamCounter: 0.6, combos: ['grave'], comboRate: 0.18, parry: 0.17, parrySig: 0.2, parryAim: 0.35, habit: 'curser', habitStrength: 0.6 },
  tide: { lobPct: 0.12, setupDelay: 550, ...BOT, bail: 0.15, feintRead: 0.3, fizzlePunish: 0.1, feint: 0.06, dodge: 0.1, miss: 0.2, order: 'fresh', every: 1000, speed: 0.78, els: ['W', 'I', 'L'], moves: LHS, healBelow: 0.2, react: 0.35, reactMs: [1000, 1400], circle: 0.3, spamCounter: 0.6, combos: ['storm'], comboRate: 0.17, parry: 0.15, parrySig: 0.2, parryAim: 0.36, smart: 0.32, magic: ['aegis'], utility: 0.1, habit: 'counter', habitStrength: 0.45 },
  zealot: { lobPct: 0.14, setupDelay: 500, ...BOT, bail: 0.18, feintRead: 0.35, fizzlePunish: 0.12, feint: 0.07, dodge: 0.12, miss: 0.18, order: 'fresh', every: 980, speed: 0.78, els: ['F', 'E', 'W'], moves: LHS, magic: ALL_MAGIC, utility: 0.4, smart: 0.4, healBelow: 0.25, react: 0.42, reactMs: [1000, 1400], circle: 0.3, spamCounter: 0.65, combos: ['sunfire', 'twilight'], comboRate: 0.24, comboCounter: 0.3, parry: 0.18, parrySig: 0.2, parryAim: 0.38, habit: 'shadow', habitStrength: 0.6 },
  warden: { lobPct: 0.16, setupDelay: 450, ...BOT, bail: 0.2, feintRead: 0.4, fizzlePunish: 0.15, feint: 0.08, dodge: 0.14, miss: 0.17, every: 1120, speed: 0.75, healBelow: 0.25, react: 0.38, reactMs: [1000, 1300], spamCounter: 0.75, stun: 0.2, read: 0.1, magic: ALL_MAGIC, utility: 0.03, smart: 0.42, combos: ['magma', 'glacier'], comboRate: 0.12, parry: 0.2, parrySig: 0.25, parryAim: 0.4, circle: 0.32, habit: 'interrupter', habitStrength: 0.6 },
  adept: { lobPct: 0.18, setupDelay: 400, parry: 0.22, parrySig: 0.28, parryAim: 0.42, reparry: 0.02, spamAt: 3, every: 800, speed: 0.68, ramp: false, healBelow: 0.3, react: 0.5, reactMs: [900, 1200], circle: 0.35, miss: 0.12, capitalize: false, reroll: 0, spamCounter: 0.8, stun: 0.3, read: 0.35, heal: 0.25, dodge: 0.15, bail: 0.3, feintRead: 0.5, fizzlePunish: 0.2, feint: 0.1, healPunish: false, drop: 0.05, utility: 0.08, smart: 0.45, combos: ['magma', 'steam'], comboRate: 0.15, comboCounter: 0.25, habit: 'exam', examOf: ['curser', 'counter', 'shadow', 'interrupter', 'combo'], habitStrength: 0.45 },
  magus: { lobPct: 0.22, setupDelay: 300, parry: 0.3, parrySig: 0.35, parryAim: 0.45, reparry: 0.04, spamAt: 3, every: 760, speed: 0.62, ramp: false, healBelow: 0.33, react: 0.48, reactMs: [800, 1050], circle: 0.35, miss: 0.1, capitalize: true, reroll: 2400, spamCounter: 0.85, stun: 0.35, read: 0.45, heal: 0.5, dodge: 0.2, bail: 0.4, feintRead: 0.6, fizzlePunish: 0.3, feint: 0.12, healPunish: false, drop: 0.15, utility: 0.12, smart: 0.5, combos: ['magma', 'steam', 'storm', 'sunfire'], comboRate: 0.17, comboCounter: 0.25, habit: 'punisher', habitStrength: 0.35 },
  archmage: { lobPct: 0.26, setupDelay: 250, parry: 0.42, parrySig: 0.46, parryAim: 0.48, reparry: 0.08, spamAt: 3, every: 650, speed: 0.57, ramp: true, healBelow: 0.36, react: 0.56, reactMs: [700, 950], circle: 0.45, miss: 0.07, capitalize: true, reroll: 1800, spamCounter: 0.9, stun: 0.45, read: 0.65, heal: 0.65, dodge: 0.15, bail: 0.5, feintRead: 0.7, fizzlePunish: 0.4, feint: 0.15, healPunish: false, drop: 0.28, utility: 0.2, smart: 0.75, combos: ALL_COMBOS.filter((c) => c !== 'glacier'), comboRate: 0.19, comboCounter: 0.5, habit: 'shapeshift', habitStrength: 0.35 },
  lich: { lobPct: 0.3, setupDelay: 200, parry: 0.45, parrySig: 0.5, parryAim: 0.5, reparry: 0.12, spamAt: 3, every: 610, speed: 0.55, ramp: true, healBelow: 0.4, react: 0.6, reactMs: [650, 880], circle: 0.5, miss: 0.04, capitalize: true, reroll: 1400, spamCounter: 0.92, stun: 0.55, read: 0.9, heal: 0.8, dodge: 0.32, bail: 0.6, feintRead: 0.85, fizzlePunish: 0.5, feint: 0.18, healPunish: true, drop: 0.33, utility: 0.26, smart: 1, combos: ALL_COMBOS, comboRate: 0.22, comboCounter: 0.75, habit: 'mirror', habitStrength: 0.35 },
  ascendant: { lobPct: 0.35, setupDelay: 150, parry: 0.5, parrySig: 0.55, parryAim: 0.53, reparry: 0.15, spamAt: 3, every: 498, speed: 0.53, ramp: true, healBelow: 0.4, react: 0.66, reactMs: [580, 780], circle: 0.6, miss: 0, capitalize: true, reroll: 1200, spamCounter: 0.95, stun: 0.6, read: 1, heal: 0.88, dodge: 0.38, bail: 0.7, feintRead: 1, fizzlePunish: 0.6, feint: 0.2, healPunish: true, drop: 0.38, utility: 0.3, smart: 1, combos: ALL_COMBOS, comboRate: 0.3, comboCounter: 1, habit: 'exam', examOf: ['setup', 'counter', 'interrupter', 'punisher', 'mirror', 'mirror'], habitStrength: 0.3 },
}

export const LADDER: { id: Difficulty; name: string }[] = [
  { id: 'pebble', name: 'Old Bram' },
  { id: 'ember', name: 'Pip' },
  { id: 'frost', name: 'Miss Hollis' },
  { id: 'cleric', name: 'Brother Alden' },
  { id: 'hexer', name: 'Morwen' },
  { id: 'tide', name: 'Master Ito' },
  { id: 'zealot', name: 'Nyx' },
  { id: 'warden', name: 'Proctor Vell' },
  { id: 'adept', name: 'Rook' },
  { id: 'magus', name: 'Gideon' },
  { id: 'archmage', name: 'Tamsin' },
  { id: 'lich', name: 'Lady Glass' },
  { id: 'ascendant', name: 'The Archwizard' },
]
