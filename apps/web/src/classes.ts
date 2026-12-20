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
  // Dec 15: the Enchanter's own signs (ml/synth_enchanter_signs.py). Their ENCHANTER_CHARGES letters are only internal codes.
  blight: { name: 'Fangs', img: '/hands/sign-fangs.png', cue: 'Index and middle fingers hooked forward like fangs, thumb out, ring and pinky curled' }, // Dec 16: snake fangs; Veil moved to E so the two don't overlap
  ward: { name: 'I Love You', img: '/hands/sign-ily.png', cue: 'Thumb, index and pinky out, middle and ring folded down' }, // Dec 16: was the Pinch, too close to Blight and Veil
  time: { name: 'F', img: '/asl/F.png', cue: 'Thumb and index in a circle, the other three fingers up' },
  fury: { name: 'W', img: '/asl/W.png', cue: 'Index, middle and ring fingers straight up' },
  veil: { name: 'E', img: '/asl/E.png', cue: 'Start with an open hand, then curl your fingertips down onto your tucked thumb' }, // Dec 16: was U Thumb
  verdict: { name: 'One', img: '/hands/asl-one.png', cue: 'Index finger straight up, thumb held against the curled fingers' },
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
export const isFamiliar = (el: string): el is FamiliarId => el in SUMMON_SHAPE

export const PACK_SHAPES = ['line', 'aegis'] as const // Rally, Intercept
const PACK_NAMES: Record<string, string> = { line: 'Rally', aegis: 'Intercept' }

/** What a Summoner charge can cast: a familiar's call and an order (line), or pack commands. */
export const summonShapes = (el: string): string[] =>
  el === PACK ? [...PACK_SHAPES] : isFamiliar(el) ? ['line', SUMMON_SHAPE[el], ...(STANCE.on ? [STANCE_SHAPE] : [])] : []
/** Dec 15: the stance flip is the familiar's sign + an H (already in the Summoner shape model: it was the Wand's heavy). */
export const STANCE_SHAPE = 'h'

const ORDERS: Record<FamiliarId, string> = { wolf: 'Wolf bite', dragon: 'Dragon blast', golem: 'Golem stone', fairy: 'Fairy dust', raven: 'Raven strike' }
export const summonName = (el: string, shape: string) =>
  el === PACK ? (PACK_NAMES[shape] ?? 'Pack') : isFamiliar(el) ? (shape === 'line' ? ORDERS[el] : shape === STANCE_SHAPE ? `${SUMMON_CHARGES[el].name} stance` : SUMMON_CHARGES[el].name) : el

// ---- Numbers --------------------------------------------------------------------------------

export const PACK_MAX = 2 // familiars out at once (a third replaces the one with the least life)
export const PACK_FIRST_MS = 800 // first action after calling a familiar
/** Each familiar acts on its own cadence (ms) instead of sharing one turn. */
export const CADENCE_MS: Record<FamiliarId, number> = { wolf: 2500, dragon: 8000, golem: 3200, fairy: 3600, raven: 3400 }
// Life is a familiar's HP and time left; strength is locked to its letter's power when called.
export const CALL_COST = 1.5 // power a call takes, in 30% steps; it starts coming back only once the familiar is gone
export const LIFE_DRAIN = 0.1 // per second (Dec 14: was 0.08, to pay for links)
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
export const PECK_DRAIN = 0.05 // off every power the target has, each second...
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
/** Stances (Dec 15, plans/classes.md): each familiar has a second way to behave. The flip drawing isn't chosen yet. */
export const STANCE = {
  on: true,
  flipCost: 0.15, // life a flip takes
  guardBite: 13, // Wolf Guard: bites whoever hits you, at this, never stacking (on its cadence)
  sprayDmg: 9, // Dragon Spray: a small breath on each cadence, no big blast
  sprayMs: 2200,
  rampartCost: 0.02, // Golem Rampart: life per point it blocks (22 a hit at most; what it can't pay for hits you)
  mend: 5, // Fairy Mend: HP you get back on each of its turns (a full dust pop heals 36: Mend must stay the smaller)
  drainMult: 1.8, // Raven Drain: no cancel, its drain this much stronger
}
export type Stance = 'a' | 'b'
export const STANCE_NAME: Record<FamiliarId, [string, string]> = {
  wolf: ['Hunt', 'Guard'],
  golem: ['Wall', 'Rampart'],
  fairy: ['Dust', 'Mend'],
  raven: ['Cancel', 'Drain'],
  dragon: ['Blast', 'Spray'],
}
export const INTERCEPT_MS = 2400 // Intercept: next direct hit is absorbed by the pack instead of the wizard's HP
export const INTERCEPT_CAP = { v: 20, share: 0.5 } // Dec 15: takes half of one hit, at most 20 (it wiped Enchanter hits whole) // Dec 15: the most of one hit the pack can take for you; the rest still hits (Execute was wiped whole)
export const INTERCEPT_MULT = 1.5 // pack takes 1.5x life damage when intercepting (saves HP, risks your board)

// ---- Enchanter (V3 tuned prototype: Push = Curse, Pull = Buff, Drop = Detonate) -------------

export const ENCHANTER_CHARGES: Record<EnchanterId, SummonCharge> = {
  blight: { name: 'Blight', color: '#7be06b', letter: 'B', reads: ['B'] },
  ward: { name: 'Ward', color: '#63d2ff', letter: 'A', reads: ['A'] },
  time: { name: 'Time', color: '#ffd166', letter: 'O', reads: ['O'] },
  fury: { name: 'Fury', color: '#ff5f6d', letter: 'F', reads: ['F'] },
  veil: { name: 'Veil', color: '#b58cff', letter: 'V', reads: ['V'] },
  verdict: { name: 'Verdict', color: '#ff8a3d', letter: 'U', reads: ['U'] },
}

export const ENCHANTER_SHAPE: Record<EnchanterId, string> = {
  blight: 'tri_down',
  ward: 'arch',
  time: 'fig8',
  fury: 'spike_bolt',
  veil: 'closed_moon',
  verdict: 'pierced_diamond',
}

export const isEnchanterCharge = (el: string): el is EnchanterId => el in ENCHANTER_SHAPE

/** What an Enchanter charge can cast: its signature rune. Verdict also takes a line (Detonate). */
export const enchanterShapes = (el: string): string[] =>
  isEnchanterCharge(el) ? (el === 'verdict' ? ['line', ENCHANTER_SHAPE[el]] : [ENCHANTER_SHAPE[el]]) : []

const ENCH_CURSE_NAME: Record<EnchanterId, string> = {
  blight: 'Blight',
  ward: 'Expose',
  time: 'Doom',
  fury: 'Hex Bomb',
  veil: 'Jinx',
  verdict: 'Execute',
}
export const enchanterName = (el: string, shape: string) =>
  isEnchanterCharge(el) ? (shape === 'line' ? 'Detonate' : ENCH_CURSE_NAME[el]) : el

export const ENCH = {
  BLIGHT_HIT: 17,
  BLIGHT_TICK: 1,
  BLIGHT_TICKS: 20, // Dec 15: 20 poison over 10 s, and the curse lasts exactly as long (6 s was too short to stack for Execute)
  BLIGHT_MS: 10000, // the curse (healing cut, counts for Execute)
  BLIGHT_HEAL: 0.5, // healing on a Blighted foe is cut to this share
  SIPHON_MS: 5000,
  SIPHON_PCT: 0.35,
  EXPOSE_HIT: 32,
  EXPOSE_MS: 8000,
  EXPOSE_MULT: 1.3,
  AEGIS_MS: 5000,
  AEGIS_MAX: 10,
  AEGIS_CD: 5000, // Dec 15: another Aegis only AEGIS_MS + this after the last cast (it was up all fight vs Summoners)
  AEGIS_BREAK: 43, // taking this much breaks it (the Elementalist's Aegis uses the same 45)
  DOOM_MS: 3000,
  DOOM_DMG: 30,
  HASTEN_MS: 2000, // Time Pull: advances all active timers and DoTs on the foe by 2 s
  BOMB_HIT: 24,
  BOMB_BASE: 8,
  BOMB_PER_HIT: 8,
  BOMB_MS: 5000,
  RAGE_COST: 12,
  RAGE_MS: 5000,
  RAGE_MULT: 1.35,
  JINX_HIT: 32,
  JINX_CUT: 0.72,
  JINX_MS: 3000, // Dec 15: Jinx lasts this long (was one hit, which a pack shrugged off)
  JINX_DRAIN: 0.15, // share of the foe's held charge Jinx drains
  SHROUD_MS: 5000, // Veil Pull: 5 s stealth (hides HP, charges, drawings)
  CURSE_PACK_FADE: 1.9, // Universal rule: while cursed by an Enchanter, the foe's familiars fade 1.9x faster
  EXEC_BASE: 12,
  EXEC_PER_CURSE: 24,
  EXEC_PACK: 0.6, // Execute also splashes this share of its damage onto active familiars
  EXEC_TIMERS: 1, // Execute also counts a ticking Hex Bomb and Doom as curses (without using them up)
  PURGE_BASE: 8, // Verdict Pull: cleanses debuffs on you and empowers your next direct hit
  PURGE_PER_DEBUFF: 8,
  PURGE_MS: 5000,
} as const

/** A familiar as the screen sees it. */
export interface FamiliarView {
  id: FamiliarId
  life: number // 0..1
  strike: boolean // Raven: its strike is ready
  stone: boolean
  step: number // Wolf: how hard the next bite is (0..2)
  breath: number // Dragon: 0..1
  to?: string // who it attacks, when there is more than one foe
  b?: boolean // Dec 15: in its second stance (STANCE_NAME)
}

/** Per-class metadata so UI and menus don't switch on class id strings. */
export const CLASS_META: Record<ClassId, { name: string; color: string; sign: string }> = {
  elementalist: { name: 'Elementalist', color: '#ff8a4a', sign: '/asl/F.png' },
  summoner: { name: 'Summoner', color: '#9a86ff', sign: '/hands/sign-horns.png' },
  enchanter: { name: 'Enchanter', color: '#7be06b', sign: '/hands/sign-ily.png' },
}
