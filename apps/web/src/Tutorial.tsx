// Tutorial (reworked Dec 12): you're in the arena from the start, casting for real. The dummy's window comes forward and says
// the one thing to do right now (sign F, draw this, push) and moves on by itself when you've done it. The right chevron passes a step.
import { useEscape, useMenuFocus } from './useMenuFocus'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chevron } from './HomeCorner'
import { Lesson, type Place, type Spot } from './Lesson'
import { loadGuideDone, saveGuideDone } from './settings'
import { COMBO, COMBOS_ON, COMBO_SHAPE, COUNTER, COUNTERS_ON, MAGIC_ON, FORMS, SIGNATURE, chargeInfo, isMixCounter, signsFor, spellName } from './spells'
import { SHAPE_PATHS, SHAPE_STARTS } from './shapePaths'
import type { Snapshot } from './battle'
import { CALL_COST, PECK_DRAIN, CLASS_META, ENCH, PACK_MAX, STANCE, STANCE_NAME, BITE, BLAST, BREATH_CURVE, BREATH_MS, DUST_DMG, DUST_HEAL, DUST_MAX, INTERCEPT_MS, LIFE_ORDER, PACK, PECK, PECK_TICKS, STONE_BLOCK, STONE_THROW, SUMMON_CHARGES, STRIKE_MS, SUMMON_SHAPE, SUMMON_SIGN_DESC, isEnchanterCharge, isFamiliar, signImg, summonName, summonShapes, type ClassId, type FamiliarId, CADENCE_MS, LIFE_RALLY, ENCHANTER_SHAPE, type EnchanterId } from './classes'
import { POWER_STEP, pips, AEGIS_HP, AEGIS_BREAK, BLESS, COUNTER_SILENCE_MS, DOOM_DMG, DOOM_MS, GLACIER_MS, GRAVE, GROUNDED_MS, LOB_DMG, MAGMA, PARRY_WINDOWS, PLASMA, REGEN, SHROUD_MS, SOAK, STEAM_SOAK, STORM, SUNFIRE, THERMAL, TIDAL_HEAL, TWILIGHT_EXPOSE, TWILIGHT_GUARD, TWILIGHT_MS, canLob, lobDmg } from './combat'
import type { Hand } from './recognition'

const secs = (ms: number) => `${ms / 1000} second${ms === 1000 ? '' : 's'}`
const pct = (f: number) => `${Math.round(f * 100)}%`

/** What each spell does, in a line. Numbers come from combat.ts so they never go stale. */
const TIPS: Record<string, string> = {
  'I line': 'Chills your opponent, so your next hits do more damage.',
  'W line': `Heals you for half its damage. It also soaks your opponent, so your next Lightning hit does ${pct(SOAK.bonus)} more damage.`,
  'W spiral': MAGIC_ON ? `Removes your opponent's buffs.` : `Heals you for ${TIDAL_HEAL}.`,
  'E line': `Stops your opponent's power from coming back for ${secs(GROUNDED_MS.light)}.`,
  'E battlements': `Interrupts the spell your opponent is casting.`,
  'L line': 'Shocks your opponent on and off. Spells they throw during a shock fizzle out.',
  'A star': `Heals and clears curses. Your next hit +${pct(BLESS.bonus)}.`,
  'A hourglass': `Heals ${REGEN.amount} every 0.5 s for 2.5 s.`,
  'A aegis': `Holds up to ${AEGIS_HP} of the hits you take and fires it back. Breaks at ${AEGIS_BREAK}.`,
  'U scythe': `They must throw a spell within ${secs(DOOM_MS)} or take ${DOOM_DMG}.`,
  'U veil': `Hides your casting for ${secs(SHROUD_MS)}.`,
  'U blade': 'Double damage on a cursed target.',
  'magma volcano': `Burns your opponent for ${MAGMA[1]} more damage over 5 seconds.`,
  'storm cloud': `Shocks your opponent ${STORM.count} times for ${STORM.pulse} damage. If they throw a spell during a shock, they take ${STORM.zap} more.`,
  'glacier iceberg': `Moves slowly toward your opponent and hits them after ${secs(GLACIER_MS)}. It blocks their spells on the way, but they can break it.`,
  'twilight yinyang': `For ${secs(TWILIGHT_MS)}: you take ${pct(TWILIGHT_GUARD)} less, they take +${pct(TWILIGHT_EXPOSE)}.`,
  'steam puff': `Makes your opponent's attacks miss until it has blocked ${STEAM_SOAK} damage.`,
  'thermal thermo': `Burns your opponent for ${THERMAL.burn} more damage, and your next hit does ${pct(THERMAL.chill)} more.`,
  'plasma plasma': `Drains ${pips(PLASMA.drop / POWER_STEP)} of power from all of your opponent's spells, including Parry.`,
  'sunfire sun': `Burns your opponent for ${SUNFIRE[1]} more damage over 6 seconds and heals you for the same amount.`,
  'grave tomb': `Your opponent can't heal or use armor for ${secs(GRAVE.ms)}.`,
  'CIW circle': `Stops a combo, with the two elements that beat it. Stuns up to ${secs(COUNTER_SILENCE_MS)}.`,
}

/** Dec 21: what each familiar and rune does. It gets a step of its own (close both fists to go on), right
 *  before you cast it, so the casting steps stay short. Numbers come from the rules, so they never go stale. */
const every = (ms: number) => `every ${ms / 1000} seconds`
/** The Dragon's blast after breathing in for `ms`. */
const blastAt = (ms: number) => Math.round(BLAST * (ms / BREATH_MS) ** BREATH_CURVE)
const ABOUT = {
  wolf: `The Wolf attacks on its own ${every(CADENCE_MS.wolf)}. Its first bite does ${BITE[0]} damage, its second does ${BITE[1]}, and every bite after that does ${BITE[2]}`,
  order: `You can also order a familiar to attack right away instead of waiting for it. Each order costs it ${pct(LIFE_ORDER)} of its life`,
  modes: 'Every familiar has two modes. Push your hand to call it in its first mode, or pull your hand back to call it in its second',
  wolfB: `The Wolf's second mode is called ${STANCE_NAME.wolf[1]}. It stops attacking on its own. Instead, it bites back for ${STANCE.guardBite} damage whenever your opponent hits you, and those hits don't cost it any life`,
  dragon: `The Dragon is slow but hits very hard. It breathes in for ${secs(BREATH_MS)}, and then its fire does ${BLAST} damage`,
  dragonOrder: `You can order the Dragon to breathe fire early, but it does less damage. It does ${blastAt(BREATH_MS / 2)} damage after ${secs(BREATH_MS / 2)}, ${blastAt(BREATH_MS * 0.75)} after ${secs(BREATH_MS * 0.75)} and ${BLAST} after ${secs(BREATH_MS)}`,
  dragonB: `The Dragon's second mode is called ${STANCE_NAME.dragon[1]}. Instead of one big blast, it breathes a small flame ${every(STANCE.sprayMs)}. Each flame does ${STANCE.sprayDmg} damage and burns for ${STANCE.sprayBurn} more`,
  golem: `The Golem protects you with a stone, which blocks ${STONE_BLOCK} damage from the next hit you take. When the stone breaks, the Golem makes a new one in ${secs(CADENCE_MS.golem)}`,
  golemOrder: `You can order the Golem to throw its stone at your opponent for ${STONE_THROW} damage. If it doesn't have a stone, the order makes a new one`,
  golemB: `The Golem's second mode is called ${STANCE_NAME.golem[1]}. It doesn't use a stone. It blocks up to ${STANCE.rampartBlock} damage from every hit you take, but blocking uses up its life`,
  golemAnger: `Blocking also makes the Golem angry. When you order it to attack, it throws a rock for ${STANCE.rampartThrow} damage if it's calm, or up to ${STANCE.rampartMax} if it's angry. Then it calms down`,
  fairy: `The Fairy sprinkles dust on your opponent ${every(CADENCE_MS.fairy)}, up to ${DUST_MAX} times. The next attack you order uses up all the dust. Each dust adds ${DUST_DMG} damage and heals you for ${DUST_HEAL}`,
  fairyOrder: `You can order the Fairy to add ${STANCE.fairyOrderDust} dust right away`,
  fairyB: `The Fairy's second mode is called ${STANCE_NAME.fairy[1]}. Instead of using dust, it gives ${pips(STANCE.recharge)} of power every ${secs(STANCE.rechargeMs)} to each familiar you don't have out. Calling one costs ${pips(CALL_COST)}`,
  raven: `The Raven pecks your opponent ${every(CADENCE_MS.raven)} for ${PECK} damage. Each peck also drains ${pips(PECK_DRAIN.pips)} from all of their spells over the next ${PECK_TICKS} seconds`,
  ravenOrder: `When you see a ring around the Raven, you can order it to cancel the spell your opponent is casting, which also does ${STANCE.cancelDmg} damage. The ring comes back after ${secs(STRIKE_MS)}`,
  ravenB: `The Raven's second mode is called ${STANCE_NAME.raven[1]}. It can't cancel spells. When it has a ring, ordering it does ${STANCE.drainDmg} damage and drains ${pips(STANCE.drainSteps)} from all of your opponent's spells, including Parry`,
  links: 'When you have two familiars out, they help each other. The Wolf makes the other one attack faster. The Golem and the Fairy help the other one stay out longer',
  rally: `Pack lets you command all your familiars at once. Push your hand for Rally, which orders all of them right away. It costs each one ${pct(LIFE_RALLY)} of its life`,
  intercept: `Pull your hand back for Intercept. If you get hit in the next ${secs(INTERCEPT_MS)}, your familiars take the damage for you`,
  ember: `Each rune you plant also attacks your opponent. Ember makes the attack hit harder, for ${ENCH.PLANT_CHIP + ENCH.PLANT_EMBER} damage instead of ${ENCH.PLANT_CHIP}`,
  thorn: `Thorn makes your attack poison your opponent for ${ENCH.PLANT_THORN} damage. It also halves their healing for ${secs(ENCH.PLANT_THORN_MS)}`,
  vein: `Heart makes your attack heal you for ${ENCH.PLANT_VEIN} when it lands`,
  echo: 'Echo makes your attack hit twice, but the second hit is weaker',
  chain: 'Your runes stand next to your window, and each new one attacks with all of them. The newest has its full effect, and the one before it has half',
  front: `When you get hit, your oldest rune takes the damage too, and it breaks after ${ENCH.SIGIL_HP}. You can have ${ENCH.SIGIL_MAX} runes at a time. If you plant another one, you lose the oldest`,
  fuse: `If you pull a rune instead of pushing it, it joins your newest rune. It still attacks, and you don't lose your oldest rune. Each rune can hold ${ENCH.FUSE_MAX === 1 ? 'one' : ENCH.FUSE_MAX} extra`,
  facet: `Protect is your defense. Push for Shield, which covers you and your runes for ${secs(ENCH.AEGIS_MS)}. It breaks after ${ENCH.AEGIS_BREAK} damage, but at 4 pips it stops the whole hit that breaks it, however big`,
  temper: `Pull your hand back for Strengthen. It doubles the health of all your runes, makes everything they do hit ${pct(ENCH.TEMPER_AMP - 1)} harder and lets you have a fourth one`,
  chip: "Spark is how you set off your runes. Drop your hand for Chip, which sets off only your oldest rune. It gets a damage bonus for every rune you have out, so the first Chip hits the hardest",
  chipNew: 'You can also Chip your newest rune by lifting your hand instead. Your newest rune adds the most to your attacks, so only do this when you need what it does right away',
  shatter: `Push your hand for Shatter, which sets off all of your runes at once. Each one hits harder: ${ENCH.CHAIN_MULT[1]}× with two runes, or ${ENCH.CHAIN_MULT[2]}× with three. With at least three and a Thorn, it also knocks away your opponent's spell`,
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
  uruz: 'A square arch: up, across, down',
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
  ember: 'A sideways V pointing left, two equal strokes',
  thorn: 'A tall line with a small closed triangle on its right side',
  vein: 'A tall line with a short stroke slanting down-right from the top',
  bulwark: 'A tall line with two V arms rising from the middle, three tips up',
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
export type TryKind = 'parry' | 'two' | 'mate' | 'counter' | 'lob' | 'spell' | 'watch' | 'summon' | 'fresh' | 'cancel' | 'poison' | 'hit' | 'bomb' | 'drain' | 'refill'
/** Dec 16, guided basics: `say` is what the step says first, `at` is what lights up on the HUD. */
type Guide = { say?: string; at?: Spot; drain?: boolean; pic?: TalkPic } // drain: power and familiar life really go down on this step
/** The hand shown next to a talk step's words. */
type TalkPic = 'sign' | 'draw' | 'open' | 'push'
type Step = Guide &
  (
    | { kind: 'spell'; el: string; shape: string; title?: string; tip?: string; move?: 'Drop' | 'Lift' | 'Pull'; expect?: string } // move: thrown fast, slow, or pulled
    | { kind: 'counter'; title: string } // the dummy holds Fire: counter it with Water
    | { kind: 'hands' | 'parry' | 'power' | 'lob' | 'two' | 'mate'; title: string }
    | { kind: 'talk'; title?: string; say: string } // only words; it moves on by itself (or on a tap)
  )
interface Chapter {
  id: string
  name: string
  color: string
  steps: Step[]
  guided?: boolean // Dec 16: chained one class after another
}
const ANGRY = 'angry'
const talk = (say: string, at?: Spot, drain?: boolean): Step => ({ kind: 'talk', say, at, drain })
/** Words with a picture of the hand they're about. */
const show = (pic: TalkPic, say: string): Step => ({ kind: 'talk', say, pic })
const said = (st: Step, say: string, at?: Spot, drain?: boolean): Step => ({ ...st, say, at, drain })

const spell = (el: string, shape: string, title?: string, tip?: string): Step => ({ kind: 'spell', el, shape, title, tip: tip ?? TIPS[`${el} ${shape}`] })
/** A familiar's call, pulled: it comes out in its second mode. */
const pulled = (el: FamiliarId, title: string): Step => ({ kind: 'spell', el, shape: SUMMON_SHAPE[el], title, move: 'Pull' })
/** A Runesmith cast; `expect` is the name the fight gives it. */
const rune = (el: EnchanterId, title: string, expect: string, move?: 'Pull' | 'Drop' | 'Lift'): Step => ({ kind: 'spell', el, shape: ENCHANTER_SHAPE[el], title, expect, move })
/** The one spell that can go to a teammate. In the tutorial they stand on your right. */
const MATE_SAY = 'When you have a teammate, Intercept can protect them instead. Each side of your camera is for one of you, and the window that lights up shows who'
const MATE_STEP: Step = { kind: 'mate', title: 'Protect your teammate' }
const ELS = ['F', 'I', 'W', 'E', 'L']
const ELEMENTALIST_BASICS: Chapter = {
  id: 'elementalist-basics',
  name: 'Elementalist basics',
  color: '#ff9f1c',
  guided: true,
  steps: [
    // Dec 29: how the game is played comes first, before any spell is named.
    said({ kind: 'hands', title: 'Show your hands' }, 'Welcome to Abracaduel! This is a duel between wizards, and you cast every spell with your own hands'),
    talk('Your camera follows your hands, so keep both of them in view. When you finish reading a step, close both fists to go on. Try it now'),
    talk("That's your opponent's health. Hit them with spells until it reaches zero and you win", 'hp-foe'),
    talk('And this is yours. If it reaches zero first, you lose', 'hp-me'),
    show('sign', 'Every spell starts with a hand sign. Your {sign} hand makes it, and the sign decides what kind of spell you get. Your hand changes color once the game has read it'),
    show('draw', 'Next, your {draw} hand draws the shape of the spell in the air with one finger. Keep holding the sign while you draw'),
    show('open', "When the whole shape is drawn, open your {sign} hand and spread all 5 fingers. This is the sign for being done, so don't make it until your drawing is finished"),
    talk("The game then checks how close your drawing is to the real shape. If it's close enough, a circle appears around your {sign} hand and your spell is ready"),
    talk("If it isn't close enough, the spell fizzles and nothing is cast. That's okay, just make the sign and draw it again"),
    show('push', "To cast a spell that's ready, move your open {sign} hand. You push it at the camera for most spells. A few are cast by pulling it back, or by moving it up or down"),
    said(spell('F', 'line', 'Cast a light attack'), 'Now try it yourself. Your first spell is a light Fire attack', undefined, true),
    talk("Casting a spell uses up some of that element's power. The four pips around its sign show how much is left. The less power it has, the weaker its spells are", 'power', true),
    talk('Power comes back on its own over time, so switching between elements keeps your spells strong', 'power', true),
    said(spell('E', 'h', 'Cast a heavy attack', 'Heavies hit harder.'), 'Heavy attacks take longer to draw, but they do more damage for the same power. Try one with Earth'),
    said(spell('F', 'flame', 'Cast a signature', 'Signatures hit hardest.'), "Each element also has a signature, which is its strongest attack. Here's the one for Fire"),
    ...(COMBOS_ON ? [spell('magma', 'volcano', 'Cast a combo')] : []),
    talk('When a spell is coming at you, a ring closes in on your window. It turns white just before the spell hits'),
    said({ kind: 'parry', title: 'Parry a spell' }, "Push both open hands at the camera while the ring is white. You don't have long, so watch closely"),
    talk('That was a parry, and it sends the spell back at your opponent'),
    // Said here because nothing on the fight screen spells it out: only the target's window lights up.
    talk('Against two opponents, you aim with the hand you sign with. Push it on the left or right side of your camera to hit the one on that side'),
    said({ kind: 'two', title: 'Pick your target' }, 'Now try it. Throw a light Fire attack at the dummy on the left'),
    talk('You can hit either one now. Next up is the Summoner'),
  ],
}
const SUMMONER_BASICS: Chapter = {
  id: 'summoner-basics',
  name: 'Summoner basics',
  color: '#9a86ff',
  guided: true,
  steps: [
    talk('Summoners call familiars, creatures that fight for you while you keep casting'),
    talk(ABOUT.wolf),
    said(spell('wolf', SUMMON_SHAPE.wolf, 'Call the Wolf'), 'Call the Wolf', undefined, true),
    talk('Your Wolf now stands next to your window. The line around it is its life. It loses life over time and whenever you get hit', 'pack', true),
    talk(ABOUT.order),
    said(spell('wolf', 'line', 'Order the Wolf'), 'Make the Claw sign again, then draw a line', undefined, true),
    talk(ABOUT.modes),
    talk(ABOUT.wolfB),
    said(pulled('wolf', 'Call the Wolf in Guard'), `Call the Wolf again, but pull your hand back this time`),
    talk(ABOUT.golem),
    said(spell('golem', SUMMON_SHAPE.golem, 'Call the Golem'), 'Call the Golem'),
    talk(ABOUT.links),
    talk(ABOUT.fairy),
    said(spell('fairy', SUMMON_SHAPE.fairy, 'Call a third familiar'), `You can only have ${PACK_MAX} familiars out, so the Fairy replaces the one with a slash. Raise or lower your open hand to switch`, 'power'),
    talk(ABOUT.rally),
    said(spell(PACK, 'line', 'Pack: Rally'), 'Use Rally'),
    talk(ABOUT.intercept),
    said(spell(PACK, 'aegis', 'Pack: Intercept'), 'The dummy is throwing rocks at you now. Use Intercept to block one'),
    talk(MATE_SAY),
    said(MATE_STEP, 'The dummies are throwing rocks at your teammate now. Use Intercept to block one'),
    talk('Your familiars took that one for your teammate. Next up is the Runesmith'),
  ],
}
const ENCHANTER_BASICS: Chapter = {
  id: 'enchanter-basics',
  name: 'Runesmith basics',
  color: '#b58cff',
  guided: true,
  steps: [
    talk('Runesmiths plant runes. Each one makes your attacks stronger, until you set them all off at once for a lot of damage'),
    talk(ABOUT.ember),
    said(rune('fury', 'Plant Ember', 'Ember Rune'), 'Plant an Ember rune'),
    talk(ABOUT.chain, 'hp-me'),
    talk(ABOUT.thorn),
    said(rune('blight', 'Plant Thorn', 'Thorn Rune'), 'Now plant a Thorn rune'),
    talk(ABOUT.front, 'hp-me'),
    talk(ABOUT.fuse),
    talk(ABOUT.vein),
    said(rune('time', 'Fuse Heart', 'Fused Heart', 'Pull'), 'Pull a Heart rune to add it to your newest rune'),
    talk(ABOUT.facet),
    said(rune('ward', 'Shield', 'Shield'), 'Use Shield'),
    talk(ABOUT.chip),
    said(rune('verdict', 'Chip', 'Chip', 'Drop'), 'Use Chip to set off your oldest rune'),
    talk(ABOUT.shatter),
    said(rune('verdict', 'Shatter', 'Shatter'), 'Use Shatter to set off the rest'),
    talk("That's the basics! Every spell is in the Spellbook, where you can try them one at a time"),
  ],
}
const BASICS = ['elementalist-basics', 'summoner-basics', 'enchanter-basics']
const LESSON_COLOR = '#8fd3ff' // the same for every class (Dec 16)

const SUMMONER_ALL: Chapter = {
  id: 'summoner-all',
  name: 'Summoner: All spells',
  color: '#7c6aff',
  steps: [
    talk(ABOUT.wolf),
    spell('wolf', SUMMON_SHAPE.wolf, 'Call the Wolf'),
    talk(ABOUT.order),
    spell('wolf', 'line', 'Order the Wolf'),
    talk(ABOUT.modes),
    talk(ABOUT.wolfB),
    pulled('wolf', `Call the Wolf in ${STANCE_NAME.wolf[1]} mode`),
    talk(ABOUT.dragon),
    spell('dragon', SUMMON_SHAPE.dragon, 'Call the Dragon'),
    talk(ABOUT.links),
    talk(ABOUT.dragonOrder),
    spell('dragon', 'line', 'Order the Dragon'),
    talk(ABOUT.dragonB),
    pulled('dragon', `Call the Dragon in ${STANCE_NAME.dragon[1]} mode`),
    talk(ABOUT.golem),
    spell('golem', SUMMON_SHAPE.golem, 'Call the Golem'),
    talk(ABOUT.golemOrder),
    spell('golem', 'line', 'Order the Golem'),
    talk(ABOUT.golemB),
    pulled('golem', `Call the Golem in ${STANCE_NAME.golem[1]} mode`),
    talk(ABOUT.golemAnger),
    { ...spell('golem', 'line', 'Let the dummy hit you, then order the angry Golem'), expect: ANGRY } as Step,
    talk(ABOUT.fairy),
    spell('fairy', SUMMON_SHAPE.fairy, 'Call the Fairy'),
    talk(ABOUT.fairyOrder),
    spell('fairy', 'line', 'Order the Fairy'),
    talk(ABOUT.fairyB),
    pulled('fairy', `Call the Fairy in ${STANCE_NAME.fairy[1]} mode`),
    talk(ABOUT.raven),
    spell('raven', SUMMON_SHAPE.raven, 'Call the Raven'),
    talk(ABOUT.ravenOrder),
    spell('raven', 'line', 'Cancel the dummy\'s spell'),
    talk(ABOUT.ravenB),
    pulled('raven', `Call the Raven in ${STANCE_NAME.raven[1]} mode`),
    talk(ABOUT.rally),
    spell(PACK, 'line', 'Use Rally'),
    talk(ABOUT.intercept),
    spell(PACK, 'aegis', 'Use Intercept'),
    talk(MATE_SAY),
    MATE_STEP,
  ],
}
/** Push = Plant / Aegis / Shatter, Pull = Fuse / Fortify, Drop / Lift = Chip oldest / newest. */
const ENCHANTER_ALL: Chapter = {
  id: 'enchanter-all',
  name: 'Runesmith: All spells',
  color: '#a370ff',
  steps: [
    talk(ABOUT.ember),
    rune('fury', 'Plant Ember', 'Ember Rune'),
    talk(ABOUT.chain, 'hp-me'),
    talk(ABOUT.thorn),
    rune('blight', 'Plant Thorn', 'Thorn Rune'),
    talk(ABOUT.vein),
    rune('time', 'Plant Heart', 'Heart Rune'),
    talk(ABOUT.front, 'hp-me'),
    talk(ABOUT.echo),
    rune('veil', 'Plant Echo', 'Echo Rune'),
    talk(ABOUT.fuse),
    rune('fury', 'Pull an Ember rune to add it to your newest rune', 'Fused Ember', 'Pull'),
    talk(ABOUT.facet),
    rune('ward', 'Use Shield', 'Shield'),
    talk(ABOUT.temper),
    rune('ward', 'Use Strengthen', 'Strengthen', 'Pull'),
    talk(ABOUT.chip),
    rune('verdict', 'Use Chip on your oldest rune', 'Chip', 'Drop'),
    talk(ABOUT.chipNew),
    rune('verdict', 'Use Chip on your newest rune', 'Chip (newest)', 'Lift'),
    talk(ABOUT.shatter),
    rune('verdict', 'Use Shatter', 'Shatter'),
  ],
}

const ELEMENTALIST_ALL: Chapter = {
  id: 'elementalist-all',
  name: 'Elementalist: All spells',
  color: '#ff5470',
  steps: [
    ...ELS.flatMap((el) => [spell(el, 'line'), spell(el, 'h'), spell(el, SIGNATURE[el])]),
    ...(MAGIC_ON ? [spell('A', 'star'), spell('A', 'hourglass'), spell('A', 'aegis'), spell('U', 'scythe'), spell('U', 'veil'), spell('U', 'blade')] : []),
    ...(COMBOS_ON ? [...Object.entries(COMBO_SHAPE).map(([el, shape]) => spell(el, shape)), ...(COUNTERS_ON ? [spell('CIW', COUNTER)] : [])] : []),
    { ...spell('F', 'h', 'Throw it slow', 'Lift your hand instead of pushing it, and the attack flies slowly.'), move: 'Lift' } as Step,
    { ...spell('E', 'h', 'Throw it fast', 'Drop your hand instead of pushing it, and the attack flies faster.'), move: 'Drop' } as Step,
    { kind: 'lob', title: 'Throw a super' },
    { kind: 'two', title: 'Pick your target' },
  ],
}
/** Class-by-class basics, then each class's full spell list. */
const CHAPTERS: Chapter[] = [ELEMENTALIST_BASICS, SUMMONER_BASICS, ENCHANTER_BASICS, ELEMENTALIST_ALL, SUMMONER_ALL, ENCHANTER_ALL]

/** The Raven's order has to stop a cast, not just go out. */
const mustCancel = (s: Step | undefined) => s?.kind === 'spell' && s.el === 'raven' && s.shape === 'line'
/** ...and the angry Golem has to have blocked something first. The dummy throws rocks at you for this step. */
const mustAnger = (s: Step | undefined) => s?.kind === 'spell' && s.expect === ANGRY
const SUMMON_NAMES = new Set(Object.keys(SUMMON_CHARGES).flatMap((el) => summonShapes(el).map((shape) => summonName(el, shape))))

const HANDS_MS = 500 // both hands in view this long = set up
const FISTS_MS = 500 // both fists closed this long = go on (Dec 16)
const PASS_MS = 1200 // after a pass: at least this long before the next step...
const LAND_MS = 1100 // ...and this long after your spell lands, to see what it did
const FIRST_MS = 4500 // a familiar that attacks on its own: wait up to this long for its first attack
const AUTO = new Set(['wolf a', 'fairy a', 'raven a', 'raven b', 'dragon b']) // familiar + mode: the ones that attack soon after they're called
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
type Now = { keep?: string; text: string; hint?: string; then?: string; pic: Pic; at?: 0 | 1 | 2; color?: string }

export function Tutorial({ fight, drawHand, onTry, handsRef, fistsRef, onClass }: { fistsRef: React.RefObject<boolean>; onClass: (cls: ClassId) => void; fight: Snapshot; drawHand: Hand; onTry: (kind: TryKind | null) => void; handsRef: React.RefObject<boolean> }) {
  const [ch, setCh] = useState('elementalist-basics')
  const [unlocked, setUnlocked] = useState(() => loadGuideDone() || new URLSearchParams(location.search).has('debug'))
  const [i, setI] = useState(0) // steps.length = the end card
  const chapter = CHAPTERS.find((c) => c.id === ch)!
  const step = chapter.steps[i] as Step | undefined
  const stepClass: ClassId =
    step?.kind === 'spell'
      ? isFamiliar(step.el) || step.el === PACK
        ? 'summoner'
        : isEnchanterCharge(step.el)
          ? 'enchanter'
          : 'elementalist'
      : chapter.id.startsWith('summoner')
        ? 'summoner'
        : chapter.id.startsWith('enchanter')
          ? 'enchanter'
          : 'elementalist'
  const isSummonerChapter = stepClass === 'summoner'
  const [done, setDone] = useState<Record<string, number[]>>({})
  const [passed, setPassed] = useState<string | null>(null) // the word shown while the last hit lands
  const [miss, setMiss] = useState<{ text: string; t: number } | null>(null) // what went wrong just now
  const [howTo, setHowTo] = useState(false) // the step's full how-to window (Dec 16)
  const [picking, setPicking] = useState(loadGuideDone) // the Spellbook window (Dec 16); opens first once the basics are done
  const [count, setCount] = useState(0) // casts so far (Power), or 1 once the left dummy is hit (Pick your target)
  const seen = useRef(new Set<string>())
  const handsAt = useRef<number | null>(null)
  const wasFizzled = useRef(false)

  const tryRef = useRef(onTry)
  tryRef.current = onTry
  const classRef = useRef(onClass)
  classRef.current = onClass
  useEffect(() => {
    classRef.current(stepClass)
  }, [stepClass])
  useEffect(() => {
    setPassed(null)
    setMiss(null)
    setCount(0)
    handsAt.current = null
    tryRef.current(step?.drain ? 'drain' : 'refill')
    if (isSummonerChapter && step?.kind === 'spell') {
      const calls = isFamiliar(step.el) && step.shape === SUMMON_SHAPE[step.el]
      const out = fight.familiars.player.some((f) => f.id === step.el)
      tryRef.current(mustCancel(step) ? 'cancel' : (step.el === PACK && step.shape === 'aegis') || mustAnger(step) ? 'hit' : i === 0 || (calls && out) ? 'fresh' : 'summon')
      return
    }
    const k = step?.kind
    // A chapter's first plain step starts clean; later plain steps keep what's on the field (Dec 16).
    tryRef.current(!k ? null : k === 'spell' && step.expect === 'Hasten' ? 'poison' : k === 'spell' && (step.move === 'Pull' ? step.expect?.startsWith('Fused') : step.el === 'verdict') ? 'bomb' : k === 'hands' || k === 'power' || k === 'spell' || k === 'talk' ? (i === 0 ? 'fresh' : 'spell') : k)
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

  // After a pass the dummy is lit up and the words fade. It moves on once the spell has landed; a familiar that attacks
  // on its own gets its first attack shown. Checked every tick, since that attack isn't in the air yet when you pass.
  const leaveAt = useRef<number | null>(null) // when to go on (null: still waiting for the attack)
  const passedAt = useRef(0)
  useEffect(() => {
    if (!passed) {
      passedAt.current = 0
      leaveAt.current = null
      return
    }
    const now = performance.now()
    passedAt.current ||= now
    if (leaveAt.current === null) {
      const waits = step?.kind === 'spell' && isFamiliar(step.el) && step.shape !== 'line' && AUTO.has(`${step.el} ${step.move === 'Pull' ? 'b' : 'a'}`)
      // Calling it is a bolt too, so when waiting for its attack only later ones count.
      const lands = fight.bolts.filter((b) => b.by === 'player' && (!waits || b.t > passedAt.current + 200)).map((b) => b.t + b.fly + LAND_MS)
      if (lands.length || !waits || now - passedAt.current > FIRST_MS) leaveAt.current = Math.max(passedAt.current + PASS_MS, ...lands)
    }
    if (leaveAt.current !== null && now >= leaveAt.current) {
      leaveAt.current = Infinity // once
      next()
    }
  })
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
    if (!fistsRef.current) {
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
  // The teammate step passes when a rock meant for them is really blocked. Protecting yourself says so instead.
  const savedMate = fight.floats.some((f) => f.side === 'ally' && f.text === 'Intercepted!')
  const covering = step?.kind === 'mate' ? fight.covering?.player : null
  useEffect(() => {
    if (savedMate && step?.kind === 'mate') pass('You saved them!')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedMate])
  useEffect(() => {
    if (covering === 'player') setMiss({ text: 'That protected you. Your teammate is on the right', t: performance.now() })
    else if (covering) setMiss(null)
  }, [covering])
  // Both hands up (the page redraws on every fight tick, so this is checked often enough).
  useEffect(() => {
    if (step?.kind !== 'hands' || passed) return
    if (!handsRef.current) return void (handsAt.current = null)
    handsAt.current ??= performance.now()
    if (performance.now() - handsAt.current >= HANDS_MS) pass('Got them!')
  })

  // The Golem's anger a tick ago (its throw has already used it up by the time we hear about it): written after the check below.
  const anger = useRef(0)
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
      if (stepClass === 'enchanter' && step.kind === 'spell' && mine && n.ok) {
        const want = step.expect ?? spellName(step.el, step.shape)
        if (n.name === want || (want === 'Shatter' && n.name.startsWith('Shatter ×'))) return pass('Nice!') // a longer chain says how long
        setMiss({ text: `That was ${n.name}. ${step.move ?? 'Push'} your open hand instead`, t: n.t })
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
          if (step.shape !== 'line' && !!n.detail !== (step.move === 'Pull')) {
            setMiss({ text: step.move === 'Pull' ? 'That was a push. Pull your hand back instead' : 'That was a pull. Push your hand instead', t: n.t })
            continue
          }
          if (mustAnger(step) && !anger.current) {
            setMiss({ text: "It wasn't angry yet. Wait until a rock hits you, then order it", t: n.t })
            continue
          }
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
        } else if (to) setMiss({ text: `That went to Dummy ${count ? 1 : 2}`, t: n.t })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fight.notes, step, passed, count])
  // A drawing that matches no shape fizzles without a note, so say what happened here. (Runs after the notes, which know more.)
  const fizzled = fight.fizzled.player > 0
  useEffect(() => {
    if (fizzled && !wasFizzled.current && step && step.kind !== 'talk' && !passed && !(miss && performance.now() - miss.t < 300) && !fight.notes.some((n) => n.side === 'player' && !n.ok && performance.now() - n.t < 300))
      setMiss({ text: (fight.dry?.player ?? 0) > 0 ? 'You ran out of power for that spell. Wait a moment, then try again' : "It fizzled because your drawing didn't match the shape. Make the sign and draw it again", t: performance.now() })
    wasFizzled.current = fizzled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fizzled])
  useEffect(() => {
    anger.current = fight.familiars.player.find((f) => f.id === 'golem')?.anger ?? 0
  })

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
    if (isIn >= signs.length) return { text: `Draw this with your ${drawHand} hand`, then: `Then open your ${signHand} hand, all 5 fingers`, hint: HINTS[drawn], pic: { shape: drawn }, keep: SUMMON_SIGN_DESC[el] ? el : signs[signs.length - 1], at: 1, color }
    if (SUMMON_SIGN_DESC[el]) {
      const sd = SUMMON_SIGN_DESC[el]
      return { text: `Make the ${sd.name} sign with your ${signHand} hand`, hint: sd.cue, pic: { sign: el }, at: 0, color }
    }
    return { text: isIn ? `Now sign ${signs[isIn]}` : `Sign ${signs[0]} with your ${signHand} hand`, hint: signs.length > 1 ? `${signs.join(', then ')}` : undefined, pic: { sign: signs[isIn] }, at: 0, color }
  }
  const fill = (say: string) => say.replace(/{sign}/g, signHand).replace(/{draw}/g, drawHand)
  const now: Now = (() => {
    switch (step.kind) {
      case 'talk':
        return { text: '', pic: { hands: 'both' } } // unused: a talk step has only words
      case 'spell': {
        if (step.el === PACK && !fight.familiars.player.length) return { ...casting('wolf', SUMMON_SHAPE.wolf), hint: 'Call a familiar first' }
        if (!isSummonerChapter || !isFamiliar(step.el) || step.shape === SUMMON_SHAPE[step.el]) return casting(step.el, step.shape)
        // An order: the familiar has to be out, and the cancel needs the Raven's ring.
        const f = fight.familiars.player.find((x) => x.id === step.el)
        const name = SUMMON_CHARGES[step.el].name
        if (!f) return { ...casting(step.el, SUMMON_SHAPE[step.el]), hint: `Call the ${name} first` }
        if (!mustCancel(step)) return casting(step.el, step.shape)
        const c = casting(step.el, step.shape)
        if (c.at === 2 && !f.strike) return { ...c, text: 'Wait until the Raven flashes, then push' }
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
        return { text: 'When your ring turns white, push both open hands to parry', hint: `Sends the rock back (${PARRY_WINDOWS.heavy} ms window)`, pic: { hands: 'parry' } }
      case 'power':
        return { text: `Cast any ${POWER_CASTS} spells`, hint: 'Casting drains that element; low power hits softer', pic: { sign: 'F' }, color: chargeInfo('F').color }
      case 'lob':
        return ready && canLob(ready.el, ready.shape)
          ? { text: 'Pull your hand back, hold, then push', hint: `A full 2 second hold hits ${LOB_DMG}× as hard`, pic: { hands: 'open' }, at: 2, color: chargeInfo(ready.el).color }
          : { ...casting('E', 'h'), hint: 'Any heavy attack works' }
      case 'mate':
        return ready?.el === PACK
          ? { text: `Move your open ${signHand} hand to the right side of your camera, then pull it back`, pic: { aim: 'right' }, at: 2, color: chargeInfo(PACK).color }
          : casting(PACK, 'aegis')
      case 'two': {
        // The sides are parts of your own camera picture, so this points you at it and draws where your hand goes.
        const side = count ? 'right' : 'left'
        return ready
          ? { text: `Open your ${signHand} hand on the ${side} side of your camera, then push`, pic: { aim: side }, at: 2, color: chargeInfo(ready.el).color }
          : { ...casting('F', 'line'), hint: `Aim ${side} for Dummy ${count + 1}` }
      }
    }
  })()
  const title = step.title ?? (step.kind === 'talk' ? '' : spellName((step as { el: string }).el, (step as { shape: string }).shape))
  const tip = step.kind === 'spell' && now.at === 0 && !now.hint ? step.tip : undefined
  const mirror = signHand === 'right'

  // Dec 21: you read, or you watch. While there's something to read the dummy's window comes forward with the words on it;
  // once your spell is out it goes back to its place, until the next step. A wrong cast stays on the words, which say what
  // to fix.
  const flying = !miss && fight.bolts.some((b) => (step.kind === 'parry' ? b.by !== 'player' : stepClass === 'elementalist' && b.by === 'player'))
  const watching = step.kind !== 'talk' && (!!passed || flying || covering === 'ally' || (step.kind === 'spell' && step.el === PACK && step.shape === 'aegis' && (fight.intercept?.player ?? 0) > 0))
  // These steps are about the dummy itself: its health, the rock to parry, which of two to aim at, or the spell you have to catch it casting. It
  // stays in its place, with the words in a line beside it. After a pass the line only says so.
  const both = !!passed || step.kind === 'parry' || step.at === 'hp-foe' || ((step.kind === 'two' || step.kind === 'mate') && now.at === 2) || ((step.kind === 'counter' || mustCancel(step)) && now.at === 2)
  const place: Place | null = picking ? null : both ? 'line' : watching ? null : 'board'
  const lessons = unlocked ? howToLessons : undefined
  const pic = (
    <div className="gd-pic" aria-hidden="true">
      {passed ? (
        <svg viewBox="0 0 40 40" className="gd-check">
          <path d="M9 21l8 8 15-18" />
        </svg>
      ) : 'sign' in now.pic ? (
        <img key={now.pic.sign} src={signImg(now.pic.sign)} alt="" />
      ) : 'shape' in now.pic ? (
        <>
          {now.keep && <img src={signImg(now.keep)} alt="" className="keep" />}
          <svg key={now.pic.shape} viewBox="-2 -2 44 44">
            <path d={SHAPE_PATHS[now.pic.shape]} className="tut-ghost" />
            <path d={SHAPE_PATHS[now.pic.shape]} pathLength={1} className="tut-draw" />
            <circle cx={SHAPE_STARTS[now.pic.shape][0]} cy={SHAPE_STARTS[now.pic.shape][1]} r="2" fill="#fff" />
          </svg>
        </>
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

    return (
      <>
        {picking && <LessonsModal chapters={list} current={ch} onOpen={openChapter} onClose={closePick} />}
        {howTo && step.kind !== 'talk' && <HowToModal step={step} drawHand={drawHand} onClose={closeHowTo} onLessons={lessons} />}
        <SideButtons onHelp={step.kind === 'talk' ? undefined : openHowTo} onBook={unlocked ? openPick : undefined} />
        <Lesson
          at={step.kind === 'talk' ? step.at : undefined}
          place={place}
          textKey={`${ch}:${i}|${passed ?? now.text}|${now.then ?? ''}|${miss?.text ?? ''}`}
          color={LESSON_COLOR}
          key={ch}
          stepKey={`${ch}:${i}`}
          foot={passed ? null : (
            <>
              <button onClick={back} disabled={i === 0 && BASICS.indexOf(ch) === 0} aria-label="Back a step">
                <Chevron dir="left" />
              </button>
              {step.kind === 'talk' && <span className="wb-more">Close both fists to continue</span>}
              <button onClick={next} aria-label={step.kind === 'talk' ? 'Next' : 'Skip this step'}>
                <Chevron dir="right" />
              </button>
            </>
          )}
        >
          {step.kind === 'talk' ? (
            step.pic ? (
              <div className="wb-show">
                <div className="gd-pic" aria-hidden="true">
                  <img key={step.pic} src={step.pic === 'sign' ? '/asl/F.png' : step.pic === 'draw' ? ONE : FIVE} alt="" className={step.pic === 'push' ? 'push' : ''} />
                </div>
                <p className="wb-say">{fill(step.say)}</p>
              </div>
            ) : (
              <p className="wb-say">{fill(step.say)}</p>
            )
          ) : (
            <div className={`wb-do ${passed ? 'passed' : ''}`} style={{ '--el': now.color ?? chapter.color } as React.CSSProperties}>
              {!passed && place === 'board' && <p className="wb-say">{step.kind === 'two' && count ? 'Now hit the dummy on the right the same way' : step.say ? fill(step.say) : title}</p>}
              {pic}
              <div className="wb-act">
                <b>{passed ?? now.text}</b>
                {!passed && tip && !step.say && <small>{tip}</small>}
                {!passed && now.then && <small>{now.then}</small>}
                {!passed && miss && <small className="wb-miss">{miss.text}</small>}
              </div>
            </div>
          )}
        </Lesson>
      </>
    )

}

/** Dec 16: the Spellbook, over the fight. Every class's spells to try one by one, and the guided basics to replay.
 *  Memoized with stable callbacks, so the page's tick doesn't redraw it. */
type ChapterRow = { id: string; name: string; color: string; got: number; n: number; basics: boolean }
const classOf = (chapterId: string) => CLASS_META[chapterId.split('-')[0] as ClassId]
const LessonsModal = memo(function LessonsModal({ chapters, current, onOpen, onClose }: { chapters: ChapterRow[]; current: string; onOpen: (id: string) => void; onClose: () => void }) {
  useMenuFocus('.gd-modal-box')
  useEscape(onClose)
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
            const cls = classOf(c.id)
            return (
              <button key={c.id} className={`sb-book ${c.id === current ? 'on' : ''}`} style={{ '--el': cls.color } as React.CSSProperties} onClick={() => onOpen(c.id)}>
                <img src={cls.sign} alt="" />
                <b>{cls.name}</b>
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
      { label: 'Watch', sign: { rest: true }, draw: { rest: true }, note: 'The dummy throws an Earth rock at you. Watch the ring close in on your side' },
      { label: 'Push both', sign: { img: FIVE, push: true }, draw: { img: FIVE, push: true }, note: 'Just before it hits, the ring turns white. Push both open hands at the camera then, and it flies back at them' },
    ]
  const [el, shape] = step.kind === 'spell' ? [step.el, step.shape] : step.kind === 'counter' ? ['W', COUNTER] : step.kind === 'lob' ? ['E', 'h'] : step.kind === 'mate' ? [PACK, 'aegis'] : ['F', 'line']
  const sd = SUMMON_SIGN_DESC[el]
  const signs = SUMMON_CHARGES[el] ? [SUMMON_CHARGES[el].letter] : signsFor(el)
  const signPic: HandPic = { img: signImg(sd ? el : signs[0]) }
  const what = sd ? `the ${sd.name} sign` : signs.join(', then ')
  const drawn = el === PACK ? 'line' : shape
  const packMove: Record<string, string> = { line: 'Push', aegis: 'Pull' }
  const move = el === PACK ? packMove[shape] ?? 'Push' : step.kind === 'spell' ? step.move ?? 'Push' : 'Push'
  const moveNote: Record<string, string> = {
    Push: `Push your open ${sh} hand toward the camera`,
    Pull: `Pull your open ${sh} hand back, away from the camera`,
    Drop: `Move your open ${sh} hand straight down`,
    Lift: `Move your open ${sh} hand straight up`,
  }
  let last = moveNote[move] ?? moveNote.Push
  if (step.kind === 'counter') last = 'Wait until the dummy charges Fire, then push your open hand at the camera'
  if (step.kind === 'lob') last = `Pull your open ${sh} hand back, hold it up to 2 seconds, then push. A longer hold hits harder`
  if (step.kind === 'mate') last = `Move your open ${sh} hand to the right side of your camera, where your teammate is, then pull it back`
  if (step.kind === 'two') last = `Move your open ${sh} hand into the left or right part of your camera, then push. Left hits Dummy 1, right hits Dummy 2`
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
const HowToModal = memo(function HowToModal({ step, drawHand, onClose, onLessons }: { step: Step; drawHand: Hand; onClose: () => void; onLessons?: () => void }) {
  useMenuFocus('.gd-modal-box')
  useEscape(onClose)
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
        </div>
      </div>
    </div>
  )
})
