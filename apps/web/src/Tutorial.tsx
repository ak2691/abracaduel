// Tutorial (reworked Dec 12): you're in the arena from the start, casting for real. A small card above your camera says
// the one thing to do right now (sign F, draw this, push) and moves on by itself when you've done it. The right chevron passes a step.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chevron } from './HomeCorner'
import { Wisp, type Spot } from './Wisp'
import { loadGuideDone, saveGuideDone } from './settings'
import { COMBO, COMBOS_ON, COMBO_SHAPE, COUNTER, COUNTERS_ON, MAGIC_ON, FORMS, SIGNATURE, chargeInfo, isMixCounter, signsFor, spellName } from './spells'
import { SHAPE_PATHS, SHAPE_STARTS } from './shapePaths'
import type { Snapshot } from './battle'
import { ENCH, PACK_MAX, STANCE, STANCE_NAME, BITE, BLAST, BREATH_CURVE, BREATH_MS, DUST_DMG, DUST_HEAL, DUST_MAX, INTERCEPT_MS, LIFE_DRAIN, LIFE_HIT, LIFE_ORDER, PACK, PECK, PECK_DRAIN, PECK_TICKS, STONE_BLOCK, STONE_THROW, SUMMON_CHARGES, STRIKE_MS, SUMMON_SHAPE, SUMMON_SIGN_DESC, STANCE_SHAPE, isEnchanterCharge, isFamiliar, signImg, summonName, summonShapes, type ClassId } from './classes'
import { AEGIS_HP, AEGIS_BREAK, BLESS, COUNTER_SILENCE_MS, DOOM_DMG, DOOM_MS, GLACIER_MS, GRAVE, GROUNDED_MS, LOB_DMG, MAGMA, PARRY_WINDOWS, PLASMA, QUAKE_CUTOFF, REGEN, SHROUD_MS, SOAK, STEAM_SOAK, STORM, SUNFIRE, THERMAL, TIDAL_HEAL, TIDAL_WASH_CUTOFF, TWILIGHT_EXPOSE, TWILIGHT_GUARD, TWILIGHT_MS, canLob, lobDmg } from './combat'
import type { Hand } from './recognition'

const secs = (ms: number) => `${ms / 1000} second${ms === 1000 ? '' : 's'}`
const pct = (f: number) => `${Math.round(f * 100)}%`
const secsShort = (ms: number) => `${ms / 1000} s`

/** What each spell does, in a line. Numbers come from combat.ts so they never go stale. */
const TIPS: Record<string, string> = {
  'I line': 'Chills them: your next hits hurt more.',
  'W line': `Heals you half its damage and Soaks them: their next Lightning hit +${pct(SOAK.bonus)}.`,
  'W spiral': MAGIC_ON ? `At ${pct(TIDAL_WASH_CUTOFF)}+ power it washes away their buffs.` : `Heals you ${TIDAL_HEAL}.`,
  'E line': `Their power stops coming back for ${secs(GROUNDED_MS.light)}.`,
  'E battlements': `Knocks off their charge at ${pct(QUAKE_CUTOFF)}+ Earth power.`,
  'L line': "Static: their throws fizzle while it's on.",
  'A star': `Heals and clears curses. Your next hit +${pct(BLESS.bonus)}.`,
  'A hourglass': `Heals ${REGEN.amount} every 0.5 s for 2.5 s.`,
  'A aegis': `Holds up to ${AEGIS_HP} of the hits you take and fires it back. Breaks at ${AEGIS_BREAK}.`,
  'U scythe': `They must throw a spell within ${secs(DOOM_MS)} or take ${DOOM_DMG}.`,
  'U veil': `Hides your casting for ${secs(SHROUD_MS)}.`,
  'U blade': 'Double damage on a cursed target.',
  'magma volcano': `Burns ${MAGMA[1]} over 5 s.`,
  'storm cloud': `${STORM.count} pulses of ${STORM.pulse}. Throwing in one costs them ${STORM.zap}.`,
  'glacier iceberg': `Blocks what they throw at you, then lands after ${secs(GLACIER_MS)}. Hitting it breaks the ice.`,
  'twilight yinyang': `For ${secs(TWILIGHT_MS)}: you take ${pct(TWILIGHT_GUARD)} less, they take +${pct(TWILIGHT_EXPOSE)}.`,
  'steam puff': `Blocks their attacks until it takes ${STEAM_SOAK} damage.`,
  'thermal thermo': `Burns ${THERMAL.burn}. Their next hit taken +${pct(THERMAL.chill)}.`,
  'plasma plasma': `Takes ${pct(PLASMA.drop)} power off all their elements.`,
  'sunfire sun': `Burns ${SUNFIRE[1]} over 6 s and heals you the same.`,
  'grave tomb': `No healing or armor for them for ${secs(GRAVE.ms)}.`,
  'wolf fangs': `Bites on its own: ${BITE.join(', then ')} damage as bites land. A parry starts it over.`,
  'wolf line': `A line is an order: act now instead of waiting its turn. Each order costs ${pct(LIFE_ORDER)} of its life.`,
  'dragon wings': `Breathes in for ${secs(BREATH_MS)}, then blasts for up to ${BLAST}. Hits on you hurt it half as much as the others.`,
  'dragon line': `Blasts right away, but early is weak: half a breath does ${pct(0.5 ** BREATH_CURVE)} of the damage.`,
  'golem diamond': `Its stone takes ${STONE_BLOCK} off the next hit on you. Two can be out, so the one with the least life leaves.`,
  'golem line': `Throws its stone for ${STONE_THROW}. With no stone up, it puts one up.`,
  'fairy bowtie': `Dusts them, up to ${DUST_MAX}. Only gems, ordered attacks, Golem stone or Dragon blast set it off (+${DUST_DMG} dmg & +${DUST_HEAL} HP each).`,
  'fairy line': 'Adds 1 dust right away.',
  'pack line': `Push forward: Rally. Every familiar acts now (empty slots send a Gem poke).`,
  'pack aegis': `Pull your hand back: Intercept. Your familiars stand in front of you and take the next direct hit, for up to ${secs(INTERCEPT_MS)}.`,
  'raven zed': `Pecks for ${PECK} and drains ${pct(PECK_DRAIN)} of all their power a second for ${PECK_TICKS} seconds.`,
  'raven line': `A ring around it means its order cancels the spell they're casting. It takes ${secs(STRIKE_MS)} to come back.`,
  'wolf h': `${STANCE_NAME.wolf[1]}: stops biting on its own and bites whoever hits you, for ${STANCE.guardBite}. Each flip costs ${pct(STANCE.flipCost)} of its life.`,
  'golem h': `${STANCE_NAME.golem[1]}: blocks up to ${STONE_BLOCK} off every hit on you, paying life for it. What it can't pay for still hits you.`,
  'fairy h': `${STANCE_NAME.fairy[1]}: stops dusting and heals you ${STANCE.mend} each turn. Less than dust, but steady.`,
  'raven h': `${STANCE_NAME.raven[1]}: no cancel, but its peck drains ${STANCE.drainMult}× as much power.`,
  'dragon h': `${STANCE_NAME.dragon[1]}: no big blast, a small ${STANCE.sprayDmg}-damage breath every ${STANCE.sprayMs / 1000} s instead.`,
  'CIW circle': `Stops a combo, with the two elements that beat it. Stuns up to ${secs(COUNTER_SILENCE_MS)}.`,
}

/** How to draw each shape: count and orientation. */
const HINTS: Record<string, string> = {
  line: 'A straight line, any direction',
  h: 'Down, back up to the middle, across, then the other side',
  flame: 'A circle, then exactly 4 spikes along its top',
  cage: 'A square, then both diagonals, in one stroke',
  zigzag7: '7 lines',
  battlements: '3 towers, flat side down',
  spiral: 'From the middle out, either way round',
  fangs: 'A sharp W (down, up, down, up)',
  wings: 'A sharp M (up, down, up, down)',
  diamond: 'A 4-sided diamond (tilted square)',
  bowtie: 'A sideways hourglass (bowtie)',
  zed: 'A Z in one line, facing either way',
  star: '5 lines, point up',
  hourglass: 'Top, diagonal, bottom, diagonal back',
  circle: 'A circle, then a diagonal line through it',
  aegis: 'Shield outline, then a line up the middle',
  scythe: 'Up, a big blade out and back, then cross the handle twice',
  veil: 'Three loops in a row',
  blade: 'A box, a blade under it, a post on top',
  volcano: 'Slopes, a loop on top, then the base',
  tri_down: 'A triangle with its point down',
  arch: 'A round-topped arch with a flat base',
  fig8: 'An 8 in one stroke, two closed loops',
  spike_bolt: 'A lightning bolt: 3 sharp lines, either way round',
  closed_moon: 'A crescent moon, two curves meeting at sharp tips',
  pierced_diamond: 'A diamond, then a line straight down through it',
  cloud: 'Exactly 4 bumps, then a bolt of three lines out the bottom',
  iceberg: 'Waterline, the peaks, then the big part below',
  yinyang: 'A circle, an S through it, then both dots',
  puff: 'Three humps on top, one each side, three below',
  thermo: 'A thermometer, then a zigzag crack across it',
  plasma: 'Exactly 3 loops from the middle, a line straight up, then the circle',
  sun: 'Exactly 8 points all the way round',
  tomb: 'A tombstone, then a cross inside',
}

/** What the dummy does during a step (SpellPage sets it up). 'watch': passed; it stops while the last hit lands. */
export type TryKind = 'parry' | 'two' | 'counter' | 'lob' | 'spell' | 'watch' | 'summon' | 'fresh' | 'cancel' | 'poison' | 'hit' | 'bomb' | 'drain' | 'refill'
/** Dec 16, guided basics: `say` is what the wisp says over the step, `at` is where it floats. */
type Guide = { say?: string; at?: Spot; drain?: boolean } // drain: power and familiar life really go down on this step
type Step = Guide &
  (
    | { kind: 'spell'; el: string; shape: string; title?: string; tip?: string; move?: 'Drop' | 'Lift' | 'Pull'; expect?: string } // move: thrown fast, slow, or pulled
    | { kind: 'counter'; title: string } // the dummy holds Fire: counter it with Water
    | { kind: 'hands' | 'parry' | 'power' | 'lob' | 'two'; title: string }
    | { kind: 'talk'; title?: string; say: string } // the wisp only talks; it moves on by itself (or on a tap)
  )
interface Chapter {
  id: string
  name: string
  color: string
  steps: Step[]
  guided?: boolean // Dec 16: run by the wisp, chained one class after another
}
const talk = (say: string, at?: Spot, drain?: boolean): Step => ({ kind: 'talk', say, at, drain })
const said = (st: Step, say: string, at?: Spot, drain?: boolean): Step => ({ ...st, say, at, drain })

const spell = (el: string, shape: string, title?: string, tip?: string): Step => ({ kind: 'spell', el, shape, title, tip: tip ?? TIPS[`${el} ${shape}`] })
const ELS = ['F', 'I', 'W', 'E', 'L']
const ELEMENTALIST_BASICS: Chapter = {
  id: 'elementalist-basics',
  name: 'Elementalist basics',
  color: '#ff9f1c',
  guided: true,
  steps: [
    said({ kind: 'hands', title: 'Show your hands' }, "Hi! In this game you cast spells with your hands. Your {sign} hand signs and your {draw} hand draws, so hold both up where the camera sees them", 'wizard'),
    talk("Good! When you're done reading, close both fists to move on to the next step. Try it now", 'wizard'),
    talk("That's the training dummy's health. In a real fight, bring it to zero to win", 'hp-foe'),
    talk('And this is yours. If it hits zero, you lose', 'hp-me'),
    said(spell('F', 'line', 'Cast a light attack'), 'Every spell is a sign, a drawing, then a push. Start with a light Fire attack', 'foe', true),
    talk("Each cast uses some of that element's power, shown down here. Lower power hits softer", 'power', true),
    talk('Power comes back on its own over time. Mixing elements keeps every hit strong', 'power', true),
    said(spell('E', 'h', 'Cast a heavy attack', 'Heavies hit harder.'), 'Heavies take longer to draw and hit harder. Try Earth', 'foe'),
    said(spell('F', 'flame', 'Cast a signature', 'Signatures hit hardest.'), "Each element's signature is its strongest drawing", 'foe'),
    ...(COMBOS_ON ? [spell('magma', 'volcano', 'Cast a combo')] : []),
    talk('When a spell is about to hit you, the ring around your wizard turns white', 'ring'),
    said({ kind: 'parry', title: 'Parry a spell' }, "Push both open hands at the camera while it's white. It's a short window, so watch closely", 'ring'),
    talk('A parry sends the spell back at them. Next up, the Summoner', 'wizard'),
  ],
}
const SUMMONER_BASICS: Chapter = {
  id: 'summoner-basics',
  name: 'Summoner basics',
  color: '#9a86ff',
  guided: true,
  steps: [
    talk('Summoners call familiars that fight on their own while you keep casting', 'wizard'),
    said(spell('wolf', SUMMON_SHAPE.wolf, 'Summon a familiar'), 'Call the Wolf. It bites by itself', 'wizard', true),
    talk('Your familiars show down here. Its number is its life, and it runs down over time', 'power', true),
    talk('A familiar on its own fades slower. Hits on you wear it down too', 'power', true),
    said(spell('wolf', 'line', 'Order your familiar'), `Sign Claw again, then draw a line: the Wolf bites right now. Each order costs ${pct(LIFE_ORDER)} of its life`, 'foe', true),
    ...(STANCE.on ? [said(spell('wolf', STANCE_SHAPE, 'Switch its stance'), `${TIPS['wolf h']} The same sign and H flips it back`, 'wizard')] : []),
    said(spell('golem', SUMMON_SHAPE.golem, 'Summon a second familiar'), 'Call the Golem. Its stone blocks part of the next hit on you', 'wizard'),
    said(spell('fairy', SUMMON_SHAPE.fairy, 'Call a third familiar'), `Only ${PACK_MAX} fit. Call the Fairy and watch it take the place of the one with the least life`, 'power'),
    said(spell(PACK, 'line', 'Pack: Rally'), 'Pack commands them all. Push it for Rally: every familiar acts at once', 'foe'),
    said(spell(PACK, 'aegis', 'Pack: Intercept'), "The dummy is throwing rocks now. Pull Pack for Intercept, and your familiars block the next one for you", 'wizard'),
    talk('Next up, the Enchanter', 'wizard'),
  ],
}
const ENCHANTER_BASICS: Chapter = {
  id: 'enchanter-basics',
  name: 'Enchanter basics',
  color: '#b58cff',
  guided: true,
  steps: [
    talk('Enchanters curse the foe and buff themselves, then cash the curses in', 'wizard'),
    said({ ...spell('blight', 'tri_down', 'Apply a curse to them'), expect: 'Blight' } as Step, 'Push a rune to curse them. Blight poisons them and halves their healing', 'foe'),
    talk('Curses show next to their health and wear off on their own', 'hp-foe'),
    said({ ...spell('blight', 'tri_down', 'Apply a buff to yourself'), move: 'Pull', expect: 'Siphon' } as Step, 'Pull the same rune to buff yourself. Siphon heals you from your hits', 'wizard'),
    said({ ...spell('time', 'fig8', 'Speed up their curses'), move: 'Pull', expect: 'Hasten' } as Step, `The dummy is poisoned. Pull Time for Hasten, and watch every timer on it jump ${secsShort(ENCH.HASTEN_MS)} ahead`, 'hp-foe'),
    said({ ...spell('fury', 'spike_bolt', 'Plant a timer: Hex Bomb'), expect: 'Hex Bomb' } as Step, `Hex Bomb pops after ${secsShort(ENCH.BOMB_MS)}, bigger for every hit you land first`, 'foe'),
    said({ ...spell('verdict', 'line', 'Detonate early'), move: 'Drop', expect: 'Detonate' } as Step, "There's a Hex Bomb on the dummy. Drop Verdict's line to pop it right now with Detonate", 'foe'),
    said({ ...spell('verdict', 'pierced_diamond', 'Cash in: Execute'), expect: 'Execute' } as Step, 'Execute cashes in: it hits harder for every curse on them', 'foe'),
    talk("That's the basics! Every spell is in the Spellbook, where you can try them one at a time", 'wizard'),
  ],
}
const BASICS = ['elementalist-basics', 'summoner-basics', 'enchanter-basics']
const WISP_COLOR = '#8fd3ff' // one guide for every class (Dec 16)

const ELEMENTALIST_NEW: Chapter = {
  id: 'elementalist',
  name: 'Elementalist moves',
  color: '#ff9f1c',
  steps: [
    { ...spell('F', 'h', 'Throw it slow'), move: 'Lift' } as Step,
    { ...spell('E', 'h', 'Throw it fast'), move: 'Drop' } as Step,
    { kind: 'lob', title: 'Super: draw H, pull back & hold 0.5–2 s, then push (up to 1.5× dmg)' },
    spell('W', 'spiral', 'Tidal Wave: heals & washes away Fairy dust'),
  ],
}

/** The Summoner lesson, run inside Training (that class is only playable there for now). */
const SUMMONER: Chapter = {
  id: 'summoner',
  name: 'Summoner',
  color: '#9a86ff',
  steps: [
    spell('wolf', SUMMON_SHAPE.wolf, 'Call the Wolf'),
    spell('wolf', 'line', 'Order the Wolf'),
    ...(STANCE.on ? [
      spell('wolf', STANCE_SHAPE, `Flip the Wolf to ${STANCE_NAME.wolf[1]}`, `${TIPS['wolf h']} A small 2 beside it means it's in its second stance. The next Wolf you call comes out the same way.`),
      spell('wolf', STANCE_SHAPE, `Flip it back to ${STANCE_NAME.wolf[0]}`, 'The same sign and H flips it back, and the 2 goes away.'),
    ] : []),
    spell('dragon', SUMMON_SHAPE.dragon, 'Call the Dragon', `${TIPS['dragon wings']} With two out, each helps the other: their circles pulse together while they're paired. The Wolf speeds up its partner, the Golem shields its partner's life, the Fairy slows its partner's fading, and the Raven's cancel comes back sooner.`),
    spell('dragon', 'line', 'Order the Dragon'),
    ...(STANCE.on ? [spell('dragon', STANCE_SHAPE, `Flip the Dragon to ${STANCE_NAME.dragon[1]}`)] : []),
    spell('golem', SUMMON_SHAPE.golem, 'Call the Golem'),
    spell('golem', 'line', 'Order the Golem'),
    ...(STANCE.on ? [spell('golem', STANCE_SHAPE, `Flip the Golem to ${STANCE_NAME.golem[1]}`)] : []),
    spell('fairy', SUMMON_SHAPE.fairy, 'Call the Fairy'),
    spell('fairy', 'line', 'Order the Fairy'),
    ...(STANCE.on ? [spell('fairy', STANCE_SHAPE, `Flip the Fairy to ${STANCE_NAME.fairy[1]}`)] : []),
    spell('raven', SUMMON_SHAPE.raven, 'Call the Raven'),
    spell('raven', 'line', 'Cancel its spell'),
    ...(STANCE.on ? [spell('raven', STANCE_SHAPE, `Flip the Raven to ${STANCE_NAME.raven[1]}`)] : []),
    spell(PACK, 'line', 'Pack: Rally'),
    spell(PACK, 'aegis', 'Pack: Intercept'),
  ],
}
/** The Enchanter lesson, run inside Training (Polarity casting: Push = Curse, Pull = Offensive Buff, Drop = Detonate). */
const ENCHANTER: Chapter = {
  id: 'enchanter',
  name: 'Enchanter',
  color: '#b58cff',
  steps: [
    { ...spell('blight', 'line', 'Light Hex', `Push: a fast ${ENCH.LIGHT_DMG}-damage poke. Each hit also grows a Hex Bomb.`), expect: 'Light Hex' } as Step,
    { ...spell('blight', 'tri_down', 'Blight', `Push: ${ENCH.BLIGHT_HIT} damage and ${ENCH.BLIGHT_TICK * ENCH.BLIGHT_TICKS} poison over ${secs(ENCH.BLIGHT_MS)}. Their healing is halved while it lasts.`), expect: 'Blight' } as Step,
    { ...spell('blight', 'tri_down', 'Siphon', `Pull: for ${secs(ENCH.SIPHON_MS)} your hits heal you ${pct(ENCH.SIPHON_PCT)} of their damage.`), move: 'Pull', expect: 'Siphon' } as Step,
    { ...spell('ward', 'arch', 'Expose', `Push: ${ENCH.EXPOSE_HIT} damage, and they take ${pct(ENCH.EXPOSE_MULT - 1)} more for ${secs(ENCH.EXPOSE_MS)}.`), expect: 'Expose' } as Step,
    { ...spell('ward', 'arch', 'Aegis', `Pull: a ${secs(ENCH.AEGIS_MS)} shield that soaks hits and fires them back. Breaks at ${ENCH.AEGIS_BREAK}.`), move: 'Pull', expect: 'Aegis' } as Step,
    { ...spell('time', 'fig8', 'Doom', 'Push: a clock over them. They must cast a strong spell before it runs out, or take the hit.'), expect: 'Doom' } as Step,
    { ...spell('fury', 'spike_bolt', 'Hex Bomb', `Push: sticks a bomb for ${secs(ENCH.BOMB_MS)}. Each of your hits adds ${ENCH.BOMB_PER_HIT} to it before it pops. If they parry the pop, it hits you.`), expect: 'Hex Bomb' } as Step,
    { ...spell('time', 'fig8', 'Hasten', `Pull: advances all active timers and DoTs on the foe by ${secs(ENCH.HASTEN_MS)}.`), move: 'Pull', expect: 'Hasten' } as Step,
    { ...spell('verdict', 'line', 'Detonate', 'Drop: set off your Hex Bomb now, when it suits you.'), move: 'Drop', expect: 'Detonate' } as Step,
    { ...spell('fury', 'spike_bolt', 'Blood Rage', `Pull: pay ${ENCH.RAGE_COST} HP to hit ${pct(ENCH.RAGE_MULT - 1)} harder for ${secs(ENCH.RAGE_MS)}.`), move: 'Pull', expect: 'Blood Rage' } as Step,
    { ...spell('veil', 'closed_moon', 'Jinx', `Push: ${ENCH.JINX_HIT} damage. For ${secs(ENCH.JINX_MS)} all their hits are ${pct(1 - ENCH.JINX_CUT)} weaker, and it drains the charge they hold.`), expect: 'Jinx' } as Step,
    { ...spell('veil', 'closed_moon', 'Shroud', `Pull: hides your HP, charges and drawings for ${secs(ENCH.SHROUD_MS)}.`), move: 'Pull', expect: 'Shroud' } as Step,
    { ...spell('verdict', 'pierced_diamond', 'Execute', `Push: ${ENCH.EXEC_BASE} damage, plus ${ENCH.EXEC_PER_CURSE} for each curse on them. Blight, Expose, Jinx, a ticking bomb and Doom all count.`), expect: 'Execute' } as Step,
    { ...spell('verdict', 'pierced_diamond', 'Purge', `Pull: strips debuffs on you and adds ${ENCH.PURGE_BASE} (+${ENCH.PURGE_PER_DEBUFF} per debuff) to your next hit for ${secs(ENCH.PURGE_MS)}.`), move: 'Pull', expect: 'Purge' } as Step,
  ],
}

/** Main tutorial chapters: class-by-class basics, then per-class full spell lists. */
const ELEMENTALIST_ALL: Chapter = {
  id: 'elementalist-all',
  name: 'Elementalist: All spells',
  color: '#ff5470',
  steps: [
    ...ELS.flatMap((el) => [spell(el, 'line'), spell(el, 'h'), spell(el, SIGNATURE[el])]),
    ...(MAGIC_ON ? [spell('A', 'star'), spell('A', 'hourglass'), spell('A', 'aegis'), spell('U', 'scythe'), spell('U', 'veil'), spell('U', 'blade')] : []),
    ...(COMBOS_ON ? [...Object.entries(COMBO_SHAPE).map(([el, shape]) => spell(el, shape)), ...(COUNTERS_ON ? [spell('CIW', COUNTER)] : [])] : []),
    { ...spell('F', 'h', 'Throw it slow', 'Lift your hand to throw a slow heavy.'), move: 'Lift' } as Step,
    { ...spell('E', 'h', 'Throw it fast', 'Drop your hand to snap a fast heavy.'), move: 'Drop' } as Step,
    { kind: 'lob', title: 'Throw a super' },
    { kind: 'two', title: 'Pick your target' },
  ],
}
const SUMMONER_ALL: Chapter = {
  id: 'summoner-all',
  name: 'Summoner: All spells',
  color: '#7c6aff',
  steps: SUMMONER.steps,
}
const ENCHANTER_ALL: Chapter = {
  id: 'enchanter-all',
  name: 'Enchanter: All spells',
  color: '#a370ff',
  steps: ENCHANTER.steps,
}
const CHAPTERS: Chapter[] = [ELEMENTALIST_BASICS, SUMMONER_BASICS, ENCHANTER_BASICS, ELEMENTALIST_ALL, SUMMONER_ALL, ENCHANTER_ALL]

/** The Raven's order has to stop a cast, not just go out. */
const mustCancel = (s: Step | undefined) => s?.kind === 'spell' && s.el === 'raven' && s.shape === 'line'
const SUMMON_NAMES = new Set(Object.keys(SUMMON_CHARGES).flatMap((el) => summonShapes(el).map((shape) => summonName(el, shape))))

const READ_MS = 2200 // the Summoner lesson: time to watch what it did and read why
const HANDS_MS = 500 // both hands in view this long = set up
const FISTS_MS = 500 // both fists closed this long = go on (Dec 16)
const PASS_MS = 750 // after a pass: at least this long before the next step...
const LAND_MS = 600 // ...and this long after your spell lands (the next step clears the arena)
const MISS_MS = 4000
const POWER_CASTS = 3
const SPELL_FORMS = new Set(Object.values(FORMS))

/** How many of `signs` are in: a combo goes C, then its two elements. */
function signsIn(signs: string[], el: string, charge: string | null | undefined, mix: string[]) {
  if (!charge) return 0
  const full = charge === el || (isMixCounter(charge) && isMixCounter(el) && [...charge].sort().join() === [...el].sort().join())
  if (full) return signs.length
  if (signs.length > 1 && charge === COMBO) return mix.every((m) => signs.slice(1).includes(m)) ? 1 + mix.length : 0 // a counter's two elements stay under C
  return 0
}

type Pic = { sign: string } | { shape: string } | { hands: 'both' | 'open' | 'parry' | 'drop' } | { aim: 'left' | 'right' }
type Now = { text: string; hint?: string; then?: string; pic: Pic; at?: 0 | 1 | 2; color?: string }

export function Tutorial({ fight, drawHand, onTry, handsRef, fistsRef, summoner, lesson, onClose, onClass }: { fistsRef?: React.RefObject<boolean>; summoner?: boolean; lesson?: 'summoner' | 'elementalist' | 'enchanter'; onClose?: () => void; onClass?: (cls: ClassId) => void; fight: Snapshot; drawHand: Hand; onTry: (kind: TryKind | null) => void; handsRef: React.RefObject<boolean> }) {
  const mode = lesson ?? (summoner ? 'summoner' : null)
  const [ch, setCh] = useState(mode ?? 'elementalist-basics')
  const [unlocked, setUnlocked] = useState(() => loadGuideDone() || new URLSearchParams(location.search).has('debug'))
  const [i, setI] = useState(0) // steps.length = the end card
  const chapter = mode === 'summoner' ? SUMMONER : mode === 'elementalist' ? ELEMENTALIST_NEW : mode === 'enchanter' ? ENCHANTER : CHAPTERS.find((c) => c.id === ch)!
  const step = chapter.steps[i] as Step | undefined
  const stepClass: ClassId =
    step?.kind === 'spell'
      ? isFamiliar(step.el) || step.el === PACK
        ? 'summoner'
        : isEnchanterCharge(step.el)
          ? 'enchanter'
          : 'elementalist'
      : ch === 'summoner-basics'
        ? 'summoner'
        : ch === 'enchanter-basics'
          ? 'enchanter'
          : 'elementalist'
  const isSummonerChapter = summoner || stepClass === 'summoner'
  const [done, setDone] = useState<Record<string, number[]>>({})
  const [passed, setPassed] = useState<string | null>(null) // the word shown while the last hit lands
  const [miss, setMiss] = useState<{ text: string; t: number } | null>(null) // what went wrong just now
  const [howTo, setHowTo] = useState(false) // the step's full how-to window (Dec 16)
  const [picking, setPicking] = useState(() => !mode && loadGuideDone()) // the Spellbook window (Dec 16); opens first once the basics are done
  const [tucked, setTucked] = useState(false) // phones: the card slid off to the right edge (Dec 16)
  const [count, setCount] = useState(0) // casts so far (Power), or 1 once the left dummy is hit (Pick your target)
  const seen = useRef(new Set<string>())
  const handsAt = useRef<number | null>(null)

  const tryRef = useRef(onTry)
  tryRef.current = onTry
  const classRef = useRef(onClass)
  classRef.current = onClass
  useEffect(() => {
    if (!mode) classRef.current?.(stepClass)
  }, [stepClass, mode])
  useEffect(() => {
    setPassed(null)
    setMiss(null)
    setCount(0)
    handsAt.current = null
    if (!mode) tryRef.current(step?.drain ? 'drain' : 'refill')
    if (isSummonerChapter && step?.kind === 'spell') {
      const calls = isFamiliar(step.el) && step.shape === SUMMON_SHAPE[step.el]
      const out = fight.familiars.player.some((f) => f.id === step.el)
      tryRef.current(mustCancel(step) ? 'cancel' : step.el === PACK && step.shape === 'aegis' ? 'hit' : i === 0 || (calls && out) ? 'fresh' : 'summon')
      return
    }
    const k = step?.kind
    // A chapter's first plain step starts clean; later plain steps keep what's on the field (Dec 16).
    tryRef.current(!k ? null : k === 'spell' && step.expect === 'Hasten' ? 'poison' : k === 'spell' && step.expect === 'Detonate' ? 'bomb' : k === 'hands' || k === 'power' || k === 'spell' || k === 'talk' ? (i === 0 ? 'fresh' : 'spell') : k)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch, i])

  const pass = (text: string) => {
    if (passed) return
    setPassed(text)
    setMiss(null)
    setDone((d) => ({ ...d, [ch]: [...new Set([...(d[ch] ?? []), i])] }))
    tryRef.current('watch')
  }
  /** One step back; from a guided chapter's first step, to the end of the class before it. */
  const back = () => {
    if (i > 0) return setI(i - 1)
    const k = BASICS.indexOf(ch)
    if (chapter.guided && k > 0) {
      const prev = CHAPTERS.find((c) => c.id === BASICS[k - 1])!
      setCh(prev.id)
      setI(prev.steps.length - 1)
    }
  }
  const next = () => {
    if (chapter.guided && i + 1 >= chapter.steps.length) {
      const k = BASICS.indexOf(ch)
      if (k + 1 < BASICS.length) {
        setCh(BASICS[k + 1])
        setI(0)
        return
      }
      saveGuideDone()
      setUnlocked(true)
    }
    setI((x) => Math.min(chapter.steps.length, x + 1))
  }

  useEffect(() => {
    if (!passed) return
    const now = performance.now()
    const lands = fight.bolts.filter((b) => b.by === 'player').map((b) => b.t + b.fly - now + LAND_MS)
    const t = setTimeout(next, Math.max(summoner ? READ_MS : PASS_MS, ...lands))
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passed])
  useEffect(() => {
    if (!miss) return
    const t = setTimeout(() => setMiss(null), MISS_MS)
    return () => clearTimeout(t)
  }, [miss])

  // Dec 16: both fists closed for half a second = go on (talk steps). Once per close: the hands must open again before
  // the next go-on counts, so holding fists doesn't skip every line. Checked every tick, like the hands step.
  const fistsAt = useRef<number | null>(null)
  const fistsHeld = useRef(false) // went on with these fists; waiting for the hands to open
  useEffect(() => {
    if (!fistsRef?.current) {
      fistsAt.current = null
      fistsHeld.current = false
      return
    }
    if (step?.kind !== 'talk' || fistsHeld.current) return
    fistsAt.current ??= performance.now()
    if (performance.now() - fistsAt.current >= FISTS_MS) {
      fistsHeld.current = true
      fistsAt.current = null
      next()
    }
  })
  // Intercept's step passes when it really blocks one of the dummy's rocks (Dec 16).
  const blocked = fight.floats.some((f) => f.text === 'Intercepted!')
  useEffect(() => {
    if (blocked && step?.kind === 'spell' && step.el === PACK && step.shape === 'aegis') pass('Blocked!')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked])
  // Both hands up (the page redraws on every fight tick, so this is checked often enough).
  useEffect(() => {
    if (step?.kind !== 'hands' || passed) return
    if (!handsRef.current) return void (handsAt.current = null)
    handsAt.current ??= performance.now()
    if (performance.now() - handsAt.current >= HANDS_MS) pass('Got them!')
  })

  // What just happened in the fight.
  useEffect(() => {
    for (const n of fight.notes) {
      const id = `${n.id}:${n.t}` // ids start over when the dummy fight is reset
      if (seen.current.has(id)) continue
      seen.current.add(id)
      if (!step || passed) continue
      const mine = n.side === 'player'
      const cast = mine && n.ok && (isSummonerChapter ? SUMMON_NAMES.has(n.name) : SPELL_FORMS.has(n.detail))
      if (mine && !n.ok && n.detail) setMiss({ text: n.detail, t: n.t })
      if ((mode === 'enchanter' || stepClass === 'enchanter') && step.kind === 'spell' && mine && n.ok) {
        const want = step.expect ?? spellName(step.el, step.shape)
        if (n.name === want) return pass('Nice!')
        setMiss({ text: `That was ${n.name} — try ${step.move ? `${step.move}ing` : 'pushing'} your open hand`, t: n.t })
        continue
      }
      if (isSummonerChapter && step.kind === 'spell') {
        if (mustCancel(step)) {
          if (n.side === 'enemy' && n.name === 'Cancelled!') return pass('Cancelled!')
          continue
        }
        if (!cast) continue
        if (step.el === PACK && step.shape === 'aegis') continue // passes when it blocks a hit (below)
        if (n.name === spellName(step.el, step.shape)) {
          if (step.el !== 'golem' || step.shape !== 'line' || fight.bolts.some((b) => b.by === 'player' && b.name === 'Stone' && Math.abs(b.t - n.t) < 300)) return pass('Nice!')
          setMiss({ text: 'It had no stone to throw, so it put one up. Order it again', t: n.t })
        } else if (!(isFamiliar(step.el) ? n.name === SUMMON_CHARGES[step.el].name : Object.values(SUMMON_CHARGES).some((c) => c.name === n.name))) setMiss({ text: `That was ${n.name}`, t: n.t })
        continue
      }
      if (step.kind === 'spell' && cast) {
        if (n.name === spellName(step.el, step.shape)) {
          if (!step.move || fight.floats.some((f) => f.text === (step.move === 'Drop' ? 'Fast!' : 'Slow!'))) return pass('Nice!')
          setMiss({ text: `That was a push. ${step.move} your hand instead`, t: n.t })
          continue
        }
        setMiss({ text: `That was ${n.name}`, t: n.t })
      }
      if (step.kind === 'parry' && mine && (n.name === 'Parried!' || n.name === 'Destroyed!')) return pass('Parried!')
      if (step.kind === 'counter' && n.side === 'enemy' && n.name === 'Countered!') return pass('Countered!')
      if (step.kind === 'power' && cast) {
        if (count + 1 >= POWER_CASTS) return pass('It refills on its own')
        setCount(count + 1)
      }
      if (step.kind === 'lob' && mine && n.lob !== undefined) {
        if (n.lob > 0) return pass(`${lobDmg(n.lob).toFixed(1)}× damage!`)
        setMiss({ text: 'Too quick. Hold the pull longer', t: n.t })
      }
      if (step.kind === 'two' && cast) {
        const to = fight.bolts.reduce<string | null>((to, b) => (b.by === 'player' ? b.to : to), null)
        if (to === (count ? 'enemy2' : 'enemy')) {
          if (count) return pass('You can aim!')
          setCount(1)
          setMiss(null)
        } else if (to) setMiss({ text: `That went to the ${count ? 'left' : 'right'} dummy`, t: n.t })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fight.notes, step, passed, count])

  const openChapter = useCallback((id: string) => {
    setCh(id)
    setI(0)
    setPicking(false)
  }, [])
  const closePick = useCallback(() => setPicking(false), [])
  const openPick = useCallback(() => setPicking(true), [])
  const closeHowTo = useCallback(() => setHowTo(false), [])
  const openHowTo = useCallback(() => setHowTo(true), [])
  const howToLessons = useCallback(() => {
    setHowTo(false)
    setPicking(true)
  }, [])
  const list = useMemo(() => CHAPTERS.map((c) => ({ id: c.id, name: c.name, color: c.color, got: done[c.id]?.length ?? 0, n: c.steps.length, basics: !!c.guided })), [done])
  if (!step && summoner)
    return (
      <div className="coach end">
        <div className="gd-text">
          <b className="gd-title">That's the Summoner!</b>
          <p className="gd-hint">
            In a fight, most familiars last up to {Math.round(1 / LIFE_DRAIN)} seconds, and {Math.round(1 / LIFE_HIT)} damage to you takes most of them out
          </p>
        </div>
        <div className="gd-list">
          <button onClick={() => setI(0)}>
            <b>Start over</b>
          </button>
          <button onClick={onClose}>
            <b>Free practice</b>
          </button>
        </div>
      </div>
    )
  if (!step)
    return (
      <>
        {picking && <LessonsModal chapters={list} current={ch} onOpen={openChapter} onClose={closePick} />}
        <SideButtons onBook={openPick} />
      </>
    )

  const signHand = drawHand === 'right' ? 'left' : 'right'
  const charge = fight.charge.player
  const ready = fight.ready.player
  /** The move to make right now for one spell: sign, draw, push. */
  const casting = (el: string, shape: string): Now => {
    const signs = SUMMON_CHARGES[el] ? [SUMMON_CHARGES[el].letter] : signsFor(el)
    const color = chargeInfo(el).color
    const drawn = el === PACK ? 'line' : shape // every Pack command starts with a line; the hand move picks which
    const isIn = signsIn(signs, el, charge, fight.mix.player)
    if (el === PACK && ready?.el === PACK) {
      const move = { line: 'Push', aegis: 'Pull' }[shape]
      const way = { line: 'at the camera', aegis: 'back, away from the camera' }[shape]
      return { text: `${move} your open ${signHand} hand ${way}`, pic: { hands: shape === 'line' ? 'open' : 'drop' }, at: 2, color }
    }
    const move = step.kind === 'spell' && step.move
    if (move && ready?.shape === shape && isIn === signs.length) return { text: move === 'Pull' ? `Pull your open ${signHand} hand back, away from the camera` : `${move} your open ${signHand} hand straight ${move === 'Drop' ? 'down' : 'up'}`, pic: { hands: 'drop' }, at: 2, color }
    if (ready && ready.shape === shape && isIn === signs.length) return { text: `Open your ${signHand} hand, all 5 fingers, and push it at the camera`, pic: { hands: 'open' }, at: 2, color }
    // The wrong letters in a combo: signing again does nothing until it's dropped.
    if (!isIn && charge && !ready && (charge === COMBO || signsFor(charge).length > 1)) return { text: `Open your ${signHand} hand to start over`, hint: `Then sign ${signs.join(', then ')}`, pic: { hands: 'drop' }, at: 0, color }
    if (isIn >= signs.length) return { text: `Draw this with your ${drawHand} hand`, then: `Then open your ${signHand} hand, all 5 fingers`, hint: HINTS[drawn], pic: { shape: drawn }, at: 1, color }
    if (SUMMON_SIGN_DESC[el]) {
      const sd = SUMMON_SIGN_DESC[el]
      return { text: `Make the ${sd.name} sign with your ${signHand} hand`, hint: sd.cue, pic: { sign: el }, at: 0, color }
    }
    return { text: isIn ? `Now sign ${signs[isIn]}` : `Sign ${signs[0]} with your ${signHand} hand`, hint: signs.length > 1 ? `${signs.join(', then ')}` : undefined, pic: { sign: signs[isIn] }, at: 0, color }
  }
  const now: Now = (() => {
    switch (step.kind) {
      case 'talk':
        return { text: '', pic: { hands: 'both' } } // unused: the wisp only talks
      case 'spell': {
        if (step.el === PACK && !fight.familiars.player.length) return { ...casting('wolf', SUMMON_SHAPE.wolf), hint: 'Call a familiar first' }
        if (!isSummonerChapter || !isFamiliar(step.el) || step.shape === SUMMON_SHAPE[step.el]) return casting(step.el, step.shape)
        // An order: the familiar has to be out, and the cancel needs the Raven's ring.
        const f = fight.familiars.player.find((x) => x.id === step.el)
        const name = SUMMON_CHARGES[step.el].name
        if (!f) return { ...casting(step.el, SUMMON_SHAPE[step.el]), hint: `Call the ${name} first` }
        if (!mustCancel(step)) return casting(step.el, step.shape)
        const c = casting(step.el, step.shape)
        if (c.at === 2 && !f.strike) return { ...c, text: 'Wait for the ring around it, then push' }
        return c.at === 2 && !fight.charge.enemy ? { ...c, text: 'Wait until it starts a spell, then push' } : c
      }
      case 'counter': {
        const c = casting('W', COUNTER)
        if (c.at === 2 && fight.charge.enemy !== 'F') return { ...c, text: 'Wait until it charges Fire, then push' }
        return c.at === 0 ? { ...c, hint: 'Water beats Fire' } : c
      }
      case 'hands':
        return { text: 'Sit back and hold both hands up', hint: `Your ${signHand} hand signs, your ${drawHand} hand draws`, pic: { hands: 'both' } }
      case 'parry':
        return { text: 'When the Earth rock is about to hit you, the ring around your wizard turns white. Push both open hands at the camera then', hint: `You have ${PARRY_WINDOWS.heavy} ms for a heavy. Too early or too late and it hits you. A parry sends it back at them`, pic: { hands: 'parry' } }
      case 'power':
        return { text: `Cast any ${POWER_CASTS} spells`, hint: 'Each cast drains that element at the bottom of the screen. Low power hits softer', pic: { sign: 'F' }, color: chargeInfo('F').color }
      case 'lob':
        return ready && canLob(ready.el, ready.shape)
          ? { text: 'Pull your hand back, hold, then push', hint: `A full 2 second hold hits ${LOB_DMG}× as hard`, pic: { hands: 'open' }, at: 2, color: chargeInfo(ready.el).color }
          : { ...casting('E', 'h'), hint: 'Any heavy attack works' }
      case 'two': {
        // The sides are parts of your own camera picture, so this points you at it and draws where your hand goes.
        const side = count ? 'right' : 'left'
        return ready
          ? { text: `Look at your camera. Move your ${signHand} hand into the ${side} part, then push`, pic: { aim: side }, at: 2, color: chargeInfo(ready.el).color }
          : { ...casting('F', 'line'), hint: `This one is for the ${side} dummy` }
      }
    }
  })()
  const title = step.title ?? (step.kind === 'talk' ? '' : spellName((step as { el: string }).el, (step as { shape: string }).shape))
  const tip = step.kind === 'spell' && (summoner || mode === 'enchanter' || (now.at === 0 && !now.hint)) ? step.tip : undefined
  const mirror = signHand === 'right'
  /** Dec 16: the phone drawer's short line (what to do) and its smaller second line (which hand, or when). */
  const short = ((): [string, string] => {
    if (passed) return ['Done', '']
    const p = now.pic
    const sub = miss ? 'Try again' : ''
    if ('sign' in p) return [step.kind === 'power' ? `Cast ${POWER_CASTS - count}` : p.sign.length === 1 ? `Sign ${p.sign}` : 'Sign', sub || `${signHand} hand`]
    if ('shape' in p) return ['Draw', sub || `${drawHand} hand, then open your ${signHand} hand, all 5 fingers`]
    if ('aim' in p) return [`Aim ${p.aim}`, 'then push']
    if (p.hands === 'both') return ['Hands up', 'both hands']
    if (p.hands === 'parry') return ['Push both', 'as your ring turns white']
    if (p.hands === 'open') return [`Open ${signHand} hand`, 'all 5 fingers, then push it at the camera']
    return [now.at === 0 ? 'Open hand' : now.text.split(' ')[0], `${signHand} hand`]
  })()

  const lessons = onClose || !unlocked ? undefined : howToLessons
  const pic = (
    <div className="gd-pic" aria-hidden="true">
      {passed ? (
        <svg viewBox="0 0 40 40" className="gd-check">
          <path d="M9 21l8 8 15-18" />
        </svg>
      ) : 'sign' in now.pic ? (
        <img key={now.pic.sign} src={signImg(now.pic.sign)} alt="" />
      ) : 'shape' in now.pic ? (
        <svg key={now.pic.shape} viewBox="-2 -2 44 44">
          <path d={SHAPE_PATHS[now.pic.shape]} className="tut-ghost" />
          <path d={SHAPE_PATHS[now.pic.shape]} pathLength={1} className="tut-draw" />
          <circle cx={SHAPE_STARTS[now.pic.shape][0]} cy={SHAPE_STARTS[now.pic.shape][1]} r="2" fill="#fff" />
        </svg>
      ) : 'aim' in now.pic ? (
        <div className={`gd-cam ${signHand}`}>
          {(['left', 'right'] as const).map((s) => (
            <i key={s} className={'aim' in now.pic && now.pic.aim === s ? 'on' : ''}>
              {'aim' in now.pic && now.pic.aim === s && <img src="/hands/asl-five.png" alt="" />}
            </i>
          ))}
        </div>
      ) : now.pic.hands === 'open' || now.pic.hands === 'drop' ? (
        <img key={now.pic.hands} src="/hands/asl-five.png" alt="" className={now.pic.hands === 'open' ? 'push' : ''} />
      ) : (
        <>
          <img src={now.pic.hands === 'parry' ? '/hands/asl-five.png' : mirror ? '/hands/asl-one.png' : '/asl/F.png'} alt="" className={now.pic.hands === 'parry' ? 'push' : ''} />
          <img src={now.pic.hands === 'parry' ? '/hands/asl-five.png' : mirror ? '/asl/F.png' : '/hands/asl-one.png'} alt="" className={now.pic.hands === 'parry' ? 'push flip' : ''} />
        </>
      )}
    </div>
  )

  if (chapter.guided && !mode)
    return (
      <>
        {picking && <LessonsModal chapters={list} current={ch} onOpen={openChapter} onClose={closePick} />}
        {howTo && step.kind !== 'talk' && <HowToModal step={step} drawHand={drawHand} onClose={closeHowTo} onLessons={lessons} />}
        <SideButtons onHelp={step.kind === 'talk' ? undefined : openHowTo} onBook={unlocked ? openPick : undefined} />
        <Wisp
          at={step.kind === 'talk' ? (step.at ?? 'wizard') : 'side'}
          color={WISP_COLOR}
          key={ch}
          stepKey={`${ch}:${i}`}
          foot={
            <>
              <button onClick={back} disabled={i === 0 && BASICS.indexOf(ch) === 0} aria-label="Back a step">
                <Chevron dir="left" />
              </button>
              {step.kind === 'talk' && <span className="wb-more">Close both fists to move on to the next step</span>}
              <button onClick={next} aria-label={step.kind === 'talk' ? 'Next' : 'Skip this step'}>
                <Chevron dir="right" />
              </button>
            </>
          }
        >
          {step.say && <p className="wb-say">{step.say.replace('{sign}', signHand).replace('{draw}', drawHand)}</p>}
          {step.kind !== 'talk' && (
            <div className={`wb-do ${passed ? 'passed' : ''}`} style={{ '--el': now.color ?? chapter.color } as React.CSSProperties}>
              {pic}
              <div>
                <b>{passed ?? now.text}</b>
                {!passed && now.then && <small>{now.then}</small>}
                {!passed && miss && <small className="wb-miss">{miss.text}</small>}
              </div>
            </div>
          )}
        </Wisp>
      </>
    )

  return (
    <>
    {picking && <LessonsModal chapters={list} current={ch} onOpen={openChapter} onClose={closePick} />}
    {howTo && step.kind !== 'talk' && <HowToModal step={step} drawHand={drawHand} onClose={closeHowTo} onLessons={lessons} onLeave={onClose} />}
    <div className={`coach ${passed ? 'passed' : ''} ${step.kind === 'two' ? 'two' : ''} ${tucked ? 'tucked' : ''}`} style={{ '--el': now.color ?? chapter.color } as React.CSSProperties} role="status">
      {/* Phones: × hides the drawer; the "?" tab left on the edge brings it back. */}
      {/* Phones: the dash folds the card into a tab on the edge that names the current move; the tab opens it again. */}
      <button className={tucked ? 'gd-tab' : 'gd-hide'} onClick={() => setTucked((t) => !t)} aria-label={tucked ? 'Show the tutorial' : 'Fold the tutorial away'}>
        {tucked ? short[0] : '–'}
      </button>
      <div className="gd-chap">{chapter.name}</div>
      <div className="gd-short">
        <b>{short[0]}</b>
        {short[1] && <small>{short[1]}</small>}
      </div>
      <div className="gd-pic" aria-hidden="true">
        {passed ? (
          <svg viewBox="0 0 40 40" className="gd-check">
            <path d="M9 21l8 8 15-18" />
          </svg>
        ) : 'sign' in now.pic ? (
          <img key={now.pic.sign} src={signImg(now.pic.sign)} alt="" />
        ) : 'shape' in now.pic ? (
          <svg key={now.pic.shape} viewBox="-2 -2 44 44">
            <path d={SHAPE_PATHS[now.pic.shape]} className="tut-ghost" />
            <path d={SHAPE_PATHS[now.pic.shape]} pathLength={1} className="tut-draw" />
            <circle cx={SHAPE_STARTS[now.pic.shape][0]} cy={SHAPE_STARTS[now.pic.shape][1]} r="2" fill="#fff" />
          </svg>
        ) : 'aim' in now.pic ? (
          <div className={`gd-cam ${signHand}`}>
            {(['left', 'right'] as const).map((s) => (
              <i key={s} className={'aim' in now.pic && now.pic.aim === s ? 'on' : ''}>
                {'aim' in now.pic && now.pic.aim === s && <img src="/hands/asl-five.png" alt="" />}
              </i>
            ))}
          </div>
        ) : now.pic.hands === 'open' || now.pic.hands === 'drop' ? (
          <img key={now.pic.hands} src="/hands/asl-five.png" alt="" className={now.pic.hands === 'open' ? 'push' : ''} />
        ) : (
          <>
            <img src={now.pic.hands === 'parry' ? '/hands/asl-five.png' : mirror ? '/hands/asl-one.png' : '/asl/F.png'} alt="" className={now.pic.hands === 'parry' ? 'push' : ''} />
            <img src={now.pic.hands === 'parry' ? '/hands/asl-five.png' : mirror ? '/asl/F.png' : '/hands/asl-one.png'} alt="" className={now.pic.hands === 'parry' ? 'push flip' : ''} />
          </>
        )}
      </div>
      <div className="gd-text">
        <b className="gd-title">{title}</b>
        <p className="gd-do">{passed ?? now.text}</p>
        {!passed && now.then && <p className="gd-then">{now.then}</p>}
        {!passed && (miss ? <p className="gd-miss">{miss.text}</p> : (now.hint ?? tip) && <p className="gd-hint">{now.hint ?? tip}</p>)}
        {summoner && tip && (passed || (now.hint && !miss)) && <p className="gd-hint">{tip}</p>}
        {!passed && step.kind === 'power' && (
          <p className="gd-hint">
            {POWER_CASTS - count} to go
          </p>
        )}
      </div>
      {now.at !== undefined && (
        <div className="gd-moves" aria-hidden="true">
          {['Sign', 'Draw', 'Open', 'Push'].map((m, k) => (
            <span key={m} className={passed || k < now.at! ? 'ok' : k === now.at || (k === 3 && now.at === 2) ? 'on' : ''}>
              {m}
            </span>
          ))}
        </div>
      )}
      <div className="gd-foot">
        <button className="gd-back" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} aria-label="Previous step">
          <Chevron dir="left" />
        </button>
        <button className="gd-how" onClick={() => setHowTo(true)} aria-label="How to do this step">
          ?
        </button>
        <button className="gd-next" onClick={next} aria-label={passed ? 'Next step' : 'Skip this step'}>
          <Chevron dir="right" />
        </button>
      </div>
    </div>
    </>
  )
}

/** Dec 16: the Spellbook, over the fight. Every class's spells to try one by one, and the guided basics to replay.
 *  Memoized with stable callbacks, so the page's tick doesn't redraw it. */
type ChapterRow = { id: string; name: string; color: string; got: number; n: number; basics: boolean }
const BOOK_SIGN: Record<string, string> = { elementalist: 'F', summoner: 'wolf', enchanter: 'blight' }
const LessonsModal = memo(function LessonsModal({ chapters, current, onOpen, onClose }: { chapters: ChapterRow[]; current: string; onOpen: (id: string) => void; onClose: () => void }) {
  const books = chapters.filter((c) => !c.basics)
  const basics = chapters.filter((c) => c.basics)
  return (
    <div className="gd-modal" onClick={onClose}>
      <div className="gd-modal-box sb-box" role="dialog" aria-label="Spellbook" onClick={(e) => e.stopPropagation()}>
        <div className="gd-modal-head">
          <b>Spellbook</b>
          <button onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="gd-modal-list sb-list">
          {books.map((c) => {
            const cls = c.id.split('-')[0]
            return (
              <button key={c.id} className={`sb-book ${c.id === current ? 'on' : ''}`} style={{ '--el': c.color } as React.CSSProperties} onClick={() => onOpen(c.id)}>
                <img src={signImg(BOOK_SIGN[cls] ?? 'F')} alt="" />
                <b>{cls[0].toUpperCase() + cls.slice(1)}</b>
                <small>{c.got >= c.n ? 'All tried' : `${c.got ? `${c.got} of ` : ''}${c.n} spells`}</small>
              </button>
            )
          })}
          <b className="sb-head">Replay the basics</b>
          {basics.map((c) => (
            <button key={c.id} className={`sb-basic ${c.id === current ? 'on' : ''}`} style={{ '--el': c.color } as React.CSSProperties} onClick={() => onOpen(c.id)}>
              {c.name.replace(' basics', '')}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
})

/** Dec 16: the always-there buttons on the right: "?" shows how to do the current step, the book opens the Spellbook. */
const SideButtons = memo(function SideButtons({ onHelp, onBook }: { onHelp?: () => void; onBook?: () => void }) {
  return (
    <div className="tut-side">
      {onHelp && (
        <button onClick={onHelp} aria-label="How to do this step">
          ?
        </button>
      )}
      {onBook && (
        <button onClick={onBook} aria-label="Spellbook">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 6.5C9.8 5 6.8 4.6 3.5 5v13c3.3-.4 6.3 0 8.5 1.5 2.2-1.5 5.2-1.9 8.5-1.5V5c-3.3-.4-6.3 0-8.5 1.5zM12 6.5v13" />
          </svg>
        </button>
      )}
    </div>
  )
})

type HandPic = { img: string; push?: boolean } | { shape: string } | { rest: true }
type Stage = { label: string; sign: HandPic; draw: HandPic; note: string }
const ONE = '/hands/asl-one.png'
const FIVE = '/hands/asl-five.png'

/** Dec 16: what both hands do at every stage of a step, shown all at once. */
function stagesFor(step: Step, drawHand: Hand): Stage[] {
  const sh = drawHand === 'right' ? 'left' : 'right'
  if (step.kind === 'hands')
    return [{ label: 'Hands up', sign: { img: '/asl/F.png' }, draw: { img: ONE }, note: `Sit back so both hands fit in the camera. Your ${sh} hand signs, your ${drawHand} hand draws` }]
  if (step.kind === 'parry')
    return [
      { label: 'Watch', sign: { rest: true }, draw: { rest: true }, note: 'The dummy throws an Earth rock at you. Watch the ring around it' },
      { label: 'Push both', sign: { img: FIVE, push: true }, draw: { img: FIVE, push: true }, note: 'Just before it hits, the ring around your wizard turns white. Push both open hands at the camera then, and it flies back at them' },
    ]
  const [el, shape] = step.kind === 'spell' ? [step.el, step.shape] : step.kind === 'counter' ? ['W', COUNTER] : step.kind === 'lob' ? ['E', 'h'] : ['F', 'line']
  const sd = SUMMON_SIGN_DESC[el]
  const signs = SUMMON_CHARGES[el] ? [SUMMON_CHARGES[el].letter] : signsFor(el)
  const signPic: HandPic = { img: signImg(sd ? el : signs[0]) }
  const what = sd ? `the ${sd.name} sign` : signs.join(', then ')
  const drawn = el === PACK ? 'line' : shape
  const packMove: Record<string, string> = { line: 'Push', aegis: 'Pull' }
  const move = step.kind === 'spell' ? (el === PACK ? packMove[shape] ?? 'Push' : step.move ?? 'Push') : 'Push'
  const moveNote: Record<string, string> = {
    Push: `Push your open ${sh} hand toward the camera`,
    Pull: `Pull your open ${sh} hand back, away from the camera`,
    Drop: `Move your open ${sh} hand straight down`,
    Lift: `Move your open ${sh} hand straight up`,
  }
  let last = moveNote[move] ?? moveNote.Push
  if (step.kind === 'counter') last = 'Wait until the dummy charges Fire, then push your open hand at the camera'
  if (step.kind === 'lob') last = `Pull your open ${sh} hand back, hold it up to 2 seconds, then push. A longer hold hits harder`
  if (step.kind === 'two') last = `Move your open ${sh} hand into the left or right part of your camera, then push. That side's dummy gets hit`
  return [
    { label: 'Sign', sign: signPic, draw: { img: ONE }, note: `Make ${what} with your ${sh} hand. Hold your ${drawHand} index finger up, ready to draw` },
    { label: 'Draw', sign: signPic, draw: { shape: drawn }, note: `Keep the sign up. Draw this in the air with your ${drawHand} index finger` },
    { label: 'Open', sign: { img: FIVE }, draw: { rest: true }, note: `Open your ${sh} hand, all 5 fingers spread. Your ${drawHand} hand can rest` },
    { label: move, sign: { img: FIVE, push: true }, draw: { rest: true }, note: last },
  ]
}

function HandBox({ pic, side }: { pic: HandPic; side: string }) {
  return (
    <figure className="gh-hand">
      {'img' in pic ? (
        <img src={pic.img} alt="" className={pic.push ? 'push' : ''} />
      ) : 'shape' in pic ? (
        <svg viewBox="-2 -2 44 44">
          <path d={SHAPE_PATHS[pic.shape]} className="tut-ghost" />
          <path d={SHAPE_PATHS[pic.shape]} pathLength={1} className="tut-draw" />
          <circle cx={SHAPE_STARTS[pic.shape][0]} cy={SHAPE_STARTS[pic.shape][1]} r="2" fill="#fff" />
        </svg>
      ) : (
        <img src={ONE} alt="" className="rest" />
      )}
      <figcaption>{side}</figcaption>
    </figure>
  )
}

/** The "?" window: every stage of the step with both hands, top to bottom. Memoized (the fight redraws behind it). */
const HowToModal = memo(function HowToModal({ step, drawHand, onClose, onLessons, onLeave }: { step: Step; drawHand: Hand; onClose: () => void; onLessons?: () => void; onLeave?: () => void }) {
  const stages = useMemo(() => stagesFor(step, drawHand), [step, drawHand])
  const sh = drawHand === 'right' ? 'Left' : 'Right'
  const dh = drawHand === 'right' ? 'Right' : 'Left'
  const title = step.title ?? spellName((step as { el: string }).el, (step as { shape: string }).shape)
  return (
    <div className="gd-modal" onClick={onClose}>
      <div className="gd-modal-box gh-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="gd-modal-head">
          <b>{title}</b>
          <button onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <ol className="gh-list">
          {stages.map((st, k) => (
            <li key={k}>
              <b className="gh-label">{st.label}</b>
              <div className="gh-hands">
                {drawHand === 'right' ? (
                  <>
                    <HandBox pic={st.sign} side={sh} />
                    <HandBox pic={st.draw} side={dh} />
                  </>
                ) : (
                  <>
                    <HandBox pic={st.draw} side={dh} />
                    <HandBox pic={st.sign} side={sh} />
                  </>
                )}
              </div>
              <p>{st.note}</p>
            </li>
          ))}
        </ol>
        <div className="gh-foot">
          {onLessons && <button onClick={onLessons}>Spellbook</button>}
          {onLeave && <button onClick={onLeave}>Leave the lesson</button>}
        </div>
      </div>
    </div>
  )
})
