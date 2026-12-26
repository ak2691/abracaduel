// Wizard classes and the Summoner's kit (design: plans/classes.md). The rules that use these live in combat.ts.
// Numbers were set from crude simulated duels (Dec 13, plans/balance.md), to tune in playtests.

export type ClassId = 'elementalist' | 'summoner' | 'enchanter'
export type FamiliarId = 'wolf' | 'dragon' | 'golem' | 'fairy' | 'raven'
export type EnchanterId = 'blight' | 'ward' | 'time' | 'fury' | 'veil' | 'verdict'

export interface SummonCharge {
  name: string
  color: string
  letter: string // the sign shown in guides
  reads: string[] // letters the model may call this sign (no other Summoner sign looks like them)
}
/** Removed for now to keep Summoner's resource count even with Elementalist (6 charges). */
/** Pack commands: sign, draw a line, open the hand, then one hand move commands every familiar at once. */
export const PACK = 'pack'
export const SUMMON_CHARGES: Record<string, SummonCharge> = {
  wolf: { name: 'Wolf', color: '#b9c6de', letter: 'W', reads: ['W'] },
  dragon: { name: 'Dragon', color: '#ff5f57', letter: 'C', reads: ['C'] },
  golem: { name: 'Golem', color: '#c49a5c', letter: 'A', reads: ['A', 'E', 'S', 'T', 'M', 'N'] },
  fairy: { name: 'Fairy', color: '#ff9ad5', letter: 'F', reads: ['F'] },
  raven: { name: 'Raven', color: '#9a86ff', letter: 'L', reads: ['L'] },
  pack: { name: 'Pack', color: '#ffd166', letter: 'V', reads: ['V'] },
}
/** Human-readable hand sign names and cues (matches ml/synth_summon_signs.py). */
export const SUMMON_SIGN_DESC: Record<string, { name: string; img: string; cue: string }> = {
  wolf: { name: 'Claw', img: '/hands/sign-claw.png', cue: 'Spread all 5 fingers and hook them forward, thumb clear of your index finger' },
  dragon: { name: 'Horns', img: '/hands/sign-horns.png', cue: 'Index + pinky up, middle/ring curled, thumb tucked' },
  golem: { name: 'Fist', img: '/hands/sign-fist.png', cue: 'Closed fist facing the camera' },
  fairy: { name: 'Tips-to-Thumb', img: '/hands/sign-tips.png', cue: 'Palm upright, all 4 fingertips touching your thumb' },
  raven: { name: 'L', img: '/hands/sign-l.png', cue: 'Index finger up, thumb out to the side, the rest folded' },
  pack: { name: 'V', img: '/hands/sign-v.png', cue: 'Index and middle fingers up in a V, the other two folded' },
  // Dec 21: Runesmith signs (ml/synth_enchanter_signs.py). Internal ids stay enchanter keys.
  blight: { name: 'Fangs', img: '/hands/sign-fangs.png', cue: 'Index and middle fingers hooked forward like fangs, thumb out to the side, ring and pinky curled' },
  ward: { name: 'Fist', img: '/hands/sign-fist.png', cue: 'Closed fist facing the camera' },
  time: { name: 'Drop', img: '/asl/F.png', cue: 'Thumb and index tips touching in a small ring, the other three fingers up' },
  fury: { name: 'Flame', img: '/asl/W.png', cue: 'Index, middle and ring fingers up together, thumb holding the pinky down' },
  veil: { name: 'Fork', img: '/hands/sign-v.png', cue: 'Index and middle fingers up and spread apart in a V' },
  verdict: { name: 'Gap', img: '/hands/sign-l.png', cue: 'Index finger up and thumb out to the side in an L' },
}
/** The picture of a sign: a Summoner charge's own hand, an Enchanter charge's ASL letter, or an ASL letter. */
export const signImg = (sign: string) =>
  SUMMON_SIGN_DESC[sign]?.img ?? `/asl/${isEnchanterCharge(sign) ? ENCHANTER_CHARGES[sign].letter : sign}.png`
/** The drawing that calls each familiar (Summoner shape model: ml/synth_summon_shapes.py). */
export const SUMMON_SHAPE: Record<FamiliarId, string> = {
  wolf: 'fangs', // twin fangs (W)
  dragon: 'wings', // open wings (M)
  golem: 'diamond', // diamond
  fairy: 'bowtie', // sideways hourglass
  raven: 'zed', // Z, either way round
}
/** Is `key` really in the table? A plain `in` also finds what every object has ('constructor', '__proto__'), and a modified
 *  client can send those as a sign. */
export const owns = (table: object, key: string) => Object.prototype.hasOwnProperty.call(table, key)
export const isFamiliar = (el: string): el is FamiliarId => owns(SUMMON_SHAPE, el)

export const PACK_SHAPES = ['line', 'aegis'] as const // Rally, Intercept
const PACK_NAMES: Record<string, string> = { line: 'Rally', aegis: 'Intercept' }

/** What a Summoner charge can cast: a familiar's call and an order (line), or pack commands. */
export const summonShapes = (el: string): string[] =>
  el === PACK ? [...PACK_SHAPES] : isFamiliar(el) ? ['line', SUMMON_SHAPE[el]] : []

const ORDERS: Record<FamiliarId, string> = { wolf: 'Wolf bite', dragon: 'Dragon blast', golem: 'Golem stone', fairy: 'Fairy dust', raven: 'Raven strike' }
export const summonName = (el: string, shape: string) =>
  el === PACK ? (PACK_NAMES[shape] ?? 'Pack') : isFamiliar(el) ? (shape === 'line' ? ORDERS[el] : SUMMON_CHARGES[el].name) : el

// ---- Numbers --------------------------------------------------------------------------------

export const PACK_MAX = 2 // familiars out at once (a third replaces the one with the least life)
export const PACK_FIRST_MS = 800 // first action after calling a familiar
/** Each familiar acts on its own cadence (ms) instead of sharing one turn. */
export const CADENCE_MS: Record<FamiliarId, number> = { wolf: 2500, dragon: 8000, golem: 3200, fairy: 3600, raven: 3400 }
// Life is a familiar's HP and time left; strength is locked to its letter's power when called.
export const CALL_COST = 2 // power a call takes, in quarters (Dec 20: was 1.5); it starts coming back only once the familiar is gone
export const LIFE_DRAIN = 0.105 // per second (Dec 21: was 0.115; pays the Summoner back for the weaker Raven Drain)
/** Dec 16: a familiar out on its own fades this much slower (0.6 made the Summoner too strong in sims), so the first one isn't half gone by the time its partner
 *  arrives. With two out, the drain is unchanged. */
export const ALONE_FADE = 0.75
export const LIFE_HIT = 0.01 // per point of direct damage its wizard takes
export const LIFE_DOT = 0.006 // per point of burn / Storm pulse damage its wizard takes
/** How fast each one fades with time (1 if not listed). The two that build something up get longer to finish it: the
 *  Dragon's breath takes 8 s, the Fairy's third dust about the same. */
export const FADE: Partial<Record<FamiliarId, number>> = { dragon: 0.75, fairy: 0.75 }
/** How much of the life a hit on the wizard costs each one (1 if not listed). The Dragon is the tough one: it needs its
 *  whole breath before it does anything. Time, orders and Intercept cost it the same as the rest (plans/balance.md, Dec 14). */
export const HIT_LOSS: Partial<Record<FamiliarId, number>> = { dragon: 0.5 }
export const LIFE_ORDER = 0.2 // an order (acts right now)
export const LIFE_RALLY = 0.25 // ...and a Rally, from each familiar: two attacks for one cast has to cost more than two orders
export const BITE = [8, 13, 19] // each bite that lands makes the next harder
export const BREATH_MS = 8000 // the Dragon's full breath
export const BREATH_CURVE = 1.5 // blast = breath to this power: early blasts are weaker, but usable as a timing mix-up
export const BLAST = 72 // at a full breath and full summon power
export const STONE_BLOCK = 22 // taken off the next hit
export const STONE_THROW = 36
export const DUST_MAX = 3
export const DUST_MS = 8000
export const DUST_DMG = 12 // extra damage per dust when a gem, ordered, or big hit sets it off
export const DUST_HEAL = 12 // ...and this much healing for the Summoner
export const PECK = 8
export const PECK_DRAIN = { pips: 0.5 } // Dec 22, in pips: off every power the target has, over PECK_TICKS seconds (was 0.6)...
export const PECK_TICKS = 3 // ...this many times (a new peck restarts it, never stacks)
export const PECK_HEAL_MULT = 0.5 // healing is halved while Raven's drain is active (breaks Golem+Fairy mirrors)
export const SWOOP_LOCK_MS = 750 // the Raven's strike: their cast is gone and they can't start another for this long
export const SWOOP_FLY_MS = 200 // faster than a light so reactions can catch heavies and signatures
export const STRIKE_FIRST_MS = 1500 // how soon after calling the Raven its strike is ready
export const STRIKE_MS = 4000 // ...and how long it takes to recharge after each strike (an order before that is a peck)
// Pack commands
export const GEM_DMG = 5 // empty-slot placeholder gem damage on Rally (at most 10 with 2 empty slots)
/** Links (Dec 14): with two out, each familiar gives the other something (plans/classes.md). */
export const LINK = {
  on: true,
  wolf: 0.25, // the partner's timers run this much faster
  dragon: 0, // ms of breath the Dragon gets each time the partner acts (0: Dragon pairs were already ahead)
  golem: 0.6, // the partner loses this share of the usual life to hits on you
  fairy: 0.7, // the partner fades this share as fast...
  pops: true, // ...and its attacks set off dust even when not ordered
  raven: 1600, // ms sooner the Raven's cancel comes back each time the partner acts
}
/** How long a recharged chip stays lit (App.css pip-gain runs as long). */
export const RECHARGE_SHOW_MS = 1200

/** Modes (plans/classes.md): push a familiar's call for its first mode ('a'), pull it for its second ('b'). It keeps
 *  that mode until it leaves (Dec 20: no flipping while it's out). */
export const STANCE = {
  guardBite: 14, // Wolf Guard: bites whoever hits you (0.8 s CD), triggers links
  guardOrder: 16, // Wolf Guard: Order bites for flat 16
  guardMs: 800, // Wolf Guard: counter-bite cooldown
  guardLoss: 0, // Dec 21, Wolf Guard: share of the usual life it loses when you're hit (getting hit is its job)
  guardRavenMs: 1500, // Wolf Guard: min gap between counter-bites advancing Raven's ring
  sprayDmg: 4, // Dragon Spray: burn-focused breath (4 direct + 6 burn over 2 s)
  sprayBurn: 6,
  sprayMs: 2500,
  sprayOrderDmg: 8, // Dragon Spray: Order fires a bigger burn burst (8 + 10 burn)
  sprayOrderBurn: 10,
  rampartBlock: 22, // Golem Payback (code name rampart): the most it takes off each hit
  rampartCost: 0.02, // ...life per point it blocks, twice what damage that gets through costs it
  rampartThrow: 5, // Dec 21, the angry Golem: what its order throws for when it isn't angry (it never holds a stone)...
  rampartAnger: 2, // ...plus this much for each point it has blocked since its last throw...
  rampartMax: 60, // ...up to this much in all
  fairyOrderDust: 2, // Fairy Dust: Order applies 2 dust (auto applies 1)
  recharge: 0.5, // Fairy Recharge: pips each resting familiar gains on each of her turns (Dec 22: was 0.4 every 3.6 s)
  rechargeMs: 4500, // ...and how often she takes one
  over: 1, // ...up to this many quarters past full (an overcharged familiar is called with more life and strength)
  drainMult: 1, // Raven Drain: passive peck stays 5%/s
  cancelDmg: 12, // Raven Cancel: damage when it catches a cast (Dec 22: was 8, for the pecks' smaller drain)
  // Dec 21: the Drain swoop does no damage and starts no peck drain (it did a peck's of both, so Cancel was never worth it).
  // Dec 22: it was 19% off Parry and the held charge, plus 1.5 s Grounded; the owner found the Parry part odd next to pecks that drain everything.
  drainSteps: 0.5, // Raven Drain ring swoop: half a pip off every spell they have, Parry included
  drainDmg: 5, // ...and a little damage, half a peck's (owner, Dec 22: an order that does no damage never feels worth it)
}
export type Stance = 'a' | 'b'
export const STANCE_NAME: Record<FamiliarId, [string, string]> = {
  wolf: ['Hunt', 'Guard'],
  golem: ['Wall', 'Payback'],
  fairy: ['Dust', 'Recharge'],
  raven: ['Cancel', 'Drain'],
  dragon: ['Blast', 'Spray'],
}
export const INTERCEPT_MS = 2400 // Intercept: next direct hit is absorbed by the pack instead of the wizard's HP
export const INTERCEPT_CAP = { v: Infinity, share: 1 } // Dec 21: blocks 100% of the hit + effects (0 HP taken); familiars absorb the hit's damage as life instead
export const INTERCEPT_MULT = 1 // familiars take normal hit-loss instead of the wizard taking HP damage

// ---- Enchanter (Dec 21: Breakable Sigil Chains — Push = Plant / Aegis / Shatter, Pull = Fuse / Fortify, Drop / Lift = Chip oldest / newest) ----

export type SigilId = 'fury' | 'blight' | 'time' | 'veil'
export const SIGIL_IDS: readonly SigilId[] = ['fury', 'blight', 'time', 'veil']
export const isSigilId = (el: string): el is SigilId => el === 'fury' || el === 'blight' || el === 'time' || el === 'veil'

export const ENCHANTER_CHARGES: Record<EnchanterId, SummonCharge> = {
  blight: { name: 'Thorn', color: '#7be06b', letter: 'B', reads: ['B'] },
  ward: { name: 'Protect', color: '#63d2ff', letter: 'A', reads: ['A'] },
  time: { name: 'Heart', color: '#ffd166', letter: 'O', reads: ['O'] }, // keeps internal id 'time' for ML sign/shape models
  fury: { name: 'Ember', color: '#ff5f6d', letter: 'F', reads: ['F'] },
  veil: { name: 'Echo', color: '#b58cff', letter: 'V', reads: ['V'] },
  verdict: { name: 'Spark', color: '#ff8a3d', letter: 'U', reads: ['U'] },
}

export const ENCHANTER_SHAPE: Record<EnchanterId, string> = {
  blight: 'thorn',
  ward: 'bulwark',
  time: 'vein',
  fury: 'ember',
  veil: 'uruz', // Dec 21: was bowtie, the Fairy's drawing
  verdict: 'line', // Dec 21: fast, easy drawing — building/protecting the chain is the skill
}

export const isEnchanterCharge = (el: string): el is EnchanterId => owns(ENCHANTER_SHAPE, el)

/** What an Enchanter charge can cast: its signature rune (Spark uses a fast line for Shatter & Chip). */
export const enchanterShapes = (el: string): string[] =>
  isEnchanterCharge(el) ? [ENCHANTER_SHAPE[el]] : []

const ENCH_SPELL_NAME: Record<EnchanterId, string> = {
  blight: 'Thorn Rune',
  ward: 'Shield',
  time: 'Heart Rune',
  fury: 'Ember Rune',
  veil: 'Echo Rune',
  verdict: 'Shatter',
}
export const enchanterName = (el: string, shape: string) =>
  isEnchanterCharge(el) ? (el === 'verdict' && shape === 'line' ? 'Shatter' : ENCH_SPELL_NAME[el]) : el

export const ENCH = {
  // Sigil board & chain scaling
  SIGIL_HP: 48,
  SIGIL_MAX: 3, // 4 when Fortify is active
  SIGIL_MAX_FORTIFY: 4,
  FUSE_HP: 24, // Pull (Fuse) adds +24 HP to the newest sigil (Dec 22: was the oldest)
  FUSE_MAX: 1, // max fuses per sigil (Dec 22: was 2; packing the newest rune beat ever using Spark)
  FUSE_SET_OFF: 0.5, // Dec 22: a fused rune's share when set off (Shatter, Chip): at full, four fused tempered runes hit for 450 of 350 HP
  SHATTER_MAX: 340, // Dec 22, owner: never a one-shot from full HP (350); a chain full of Ember reached 431
  // Dec 22: every rune planted or fused attacks with the whole chain. The newest rune's effect is at full strength,
  // and each one further back is at half of the one after it.
  PLANT_CHIP: 7, // the attack itself, whatever the runes
  FADE: 0.5,
  PLANT_EMBER: 7, // extra damage
  PLANT_THORN: 8, // poison, and healing halved for PLANT_THORN_MS
  PLANT_THORN_MS: 4000,
  PLANT_VEIN: 8, // healing, if the attack lands
  PLANT_ECHO: 0.3, // a second hit with this much of the attack
  PLANT_ECHO_MS: 500, // how far behind it lands
  CHAIN_MULT: [1, 1.5, 1.95, 2.4] as readonly number[], // 1 / 2 / 3 / 4 sigils in chain
  SPARK_DMG: 14, // Shatter on an empty board
  // Per-sigil base damage & chain effects. Dec 22: damage cut by 40% (was 32, 18, 16, 18), now that planting does its share.
  FURY_DMG: 19,
  FURY_PACK: 0, // Shatter already hits familiars via normal LIFE_HIT
  BLIGHT_DMG: 11,
  BLIGHT_POISON: 20, // over 4 s (8 ticks of 2.5 -> 20 total)
  BLIGHT_TICKS: 8,
  BLIGHT_MS: 8000, // anti-heal duration
  BLIGHT_HEAL: 0.5,
  THORN_KNOCK: 3, // Dec 22: a Shatter of this many runes, Thorn among them, knocks away their spell instead of poisoning
  SIPHON_DMG: 10,
  SIPHON_PCT: 0.35, // heals 35% of the ENTIRE chain's dealt damage
  VEIL_DMG: 11,
  VEIL_AMP: 0.15, // Was 0.25, then 0.2 (Dec 21): too close to a must-have. +20% bonus damage to the ENTIRE chain
  VEIL_DRAIN: 0.5, // in pips, off every enemy charge & Parry (Dec 21: was 1; Dec 22: was 0.6)
  // Ward (Push = Aegis, Pull = Fortify)
  AEGIS_MS: 4000,
  AEGIS_MAX: 10,
  AEGIS_BREAK: 24, // scales with Ward power; no arbitrary cooldown
  TEMPER_AMP: 1.5, // Dec 21: runes do this much more while tempered, planting too (Dec 22), so Strengthen pays before the fourth rune is down
  CHIP_COST: 0.5, // Dec 21: Spark power a Chip takes, in quarters (a Shatter takes 1)
  FORTIFY_MULT: 2, // doubles all planted sigils' HP and opens the 4th slot
  // Anti-pack universal rule while Blighted (1 = normal fade)
  CURSE_PACK_FADE: 1,
} as const

/** A planted Enchanter sigil as the screen sees it. */
export interface SigilView {
  id: SigilId
  hp: number
  hpMax: number
  fuses: SigilId[] // extra runes fused into this sigil (Pull)
}

/** A familiar as the screen sees it. */
export interface FamiliarView {
  id: FamiliarId
  life: number // 0..1 (up to 1.25 when called overcharged)
  strike: boolean // Raven: its strike is ready
  stone: boolean
  step: number // Wolf: how hard the next bite is (0..2)
  breath: number // Dragon: 0..1
  anger?: number // Golem in Payback: 0..1, how close its throw is to its strongest
  to?: string // who it attacks, when there is more than one foe
  b?: boolean // Dec 15: in its second stance (STANCE_NAME)
}

/** Per-class metadata so UI and menus don't switch on class id strings. */
export const CLASS_META: Record<ClassId, { name: string; color: string; sign: string }> = {
  elementalist: { name: 'Elementalist', color: '#ff8a4a', sign: '/asl/F.png' },
  summoner: { name: 'Summoner', color: '#9a86ff', sign: '/hands/sign-horns.png' },
  enchanter: { name: 'Runesmith', color: '#7be06b', sign: '/hands/sign-fangs.png' },
}

/** Runesmith Plant ("Fury Sigil") and Fuse ("Fused Fury!") floats: which rune, and which of the two. */
export const runeCast = (text: string): { id: EnchanterId; fuse: boolean } | null => {
  const fuse = /^Fused (\w+)!$/.exec(text)
  const plant = /^(\w+) (?:Rune|Sigil)$/.exec(text)
  const name = fuse?.[1] ?? plant?.[1]
  const hit = name && Object.entries(ENCHANTER_CHARGES).find(([, c]) => c.name === name)
  return hit ? { id: hit[0] as EnchanterId, fuse: !!fuse } : null
}
