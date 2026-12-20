// The Spellbook (Dec 19): a fighting game's command list. Categories are coloured bands, spells are tiles showing
// their drawing, and the open spell shows its signs, its drawing (traced once) and its hand move, then labelled
// numbers. Side by side on wide screens; on a phone the open spell covers the list, with Back. Numbers come from
// the game code. Styles: spellbook.css.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import {
  GROUNDED_MS, TIDAL_WASH_CUTOFF, STATIC_CUTOFF, GLACIER_DMG, GLACIER_HP, GLACIER_MS, GRAVE, MAGMA, PLASMA, STEAM_HIT, STEAM_MS, STEAM_SOAK, STORM, SUNFIRE, THERMAL,
  TWILIGHT_MS, DOOM_LIFT, BURN, CHILL, CHILL_MS, CHILL_HEAVY_MS, COUNTER_SILENCE_MS, FIZZLE_LOCK_MS, PRISON_CHILL,
  PRISON_SILENCE_MS, PUNCH, READY_LIFE_MS, STATIC_PULSES, QUAKE_CUTOFF, PARRY_MISS_MS, TWILIGHT_GUARD, TWILIGHT_EXPOSE, POWER_STEP, POWER_FLOOR, POWER_DECAY_MS, PARRY_WINDOWS, TIDAL_HEAL, LOB_PULL_MS, LOB_DMG, LOB_MIN_MS, LOB_FLY, SOAK,
  SIG_HIT, SCORCH_BONUS,
} from './combat'
import { COMBO, COMBO_CHARGES, COMBO_MIX, COMBO_SHAPE, COMBOS_ON, chargeInfo, COUNTERS_ON, MAGIC_ON, ELEMENTS, SIGNATURE } from './spells'
import { ENCH, ENCHANTER_CHARGES, ENCHANTER_SHAPE, type EnchanterId, BITE, BLAST, BREATH_CURVE, BREATH_MS, CADENCE_MS, CALL_COST, CLASS_META, DUST_DMG, DUST_HEAL, DUST_MAX, FADE, GEM_DMG, HIT_LOSS, INTERCEPT_CAP, INTERCEPT_MS, LINK, LIFE_DOT, LIFE_DRAIN, LIFE_HIT, LIFE_ORDER, LIFE_RALLY, PACK_MAX, PECK_DRAIN, PECK_HEAL_MULT, PECK_TICKS, STONE_BLOCK, STONE_THROW, SUMMON_CHARGES, STRIKE_MS, SUMMON_SHAPE, SUMMON_SIGN_DESC, SWOOP_LOCK_MS, signImg, type FamiliarId } from './classes'
import { PowerChip } from './PowerChip'
import { SHAPE_PATHS, SHAPE_STARTS } from './shapePaths'
import { loadDrawHand } from './settings'
import { Chevron, PageTop } from './HomeCorner'
import { ICON_COLORS, iconPath, type RowIcon } from './statusIcons'
import './spellbook.css'

const s = (ms: number) => `${ms / 1000} s`
const pct = (x: number) => `${Math.round(x * 100)}%`
const ATTACK_ELS = ['F', 'I', 'W', 'E', 'L']

const ATTACK_DOES: Record<string, (p: 0 | 1) => string> = {
  F: (p) => `Burns them for ${BURN[p]} over 1.5 s.`,
  I: (p) => `Chills them: the next hit they take does +${CHILL[p] * 100}%, for ${s(p ? CHILL_HEAVY_MS : CHILL_MS)}.`,
  W: () => `Heals you half the damage it deals. Soaks them: the next Lightning hit they take within ${s(SOAK.ms)} does +${SOAK.bonus * 100}%.`,
  E: (p) => `Grounds them: their power stops coming back for ${s(p ? GROUNDED_MS.heavy : GROUNDED_MS.light)}. Deals +${SCORCH_BONUS * 100}% to Burning targets.`,
  L: (p) => `Static on them: ${STATIC_PULSES[p]} pulse${STATIC_PULSES[p] > 1 ? 's' : ''}, on 0.5 s, off 1 s. Their throws fizzle while it's on. Below ${STATIC_CUTOFF * 100}% power it still hits, with no static.`,
}

const SIGS: Record<string, { name: string; dmg: number; does: string }> = {
  F: { name: 'Meteor', dmg: SIG_HIT.flame, does: 'Burns them for 18 over 2.5 s. The most total damage of any signature.' },
  I: { name: 'Frozen Prison', dmg: SIG_HIT.cage, does: `Stuns them for ${s(PRISON_SILENCE_MS)}, whatever their element, then chills: their next hit taken does +${PRISON_CHILL * 100}%, for ${s(CHILL_HEAVY_MS)}.` },
  W: { name: 'Tidal Wave', dmg: SIG_HIT.spiral, does: !MAGIC_ON ? `Heals you ${TIDAL_HEAL}. At ${TIDAL_WASH_CUTOFF * 100}%+ power, washes away Fairy dust.` : `Heals you ${TIDAL_HEAL}. At ${TIDAL_WASH_CUTOFF * 100}%+ power, washes away their buffs (and Fairy dust): Blessed, Regenerating, Guarded and Shrouded. Their Aegis stores the hit, and is washed away too if any of the hit reached it.` },
  E: { name: 'Earthquake', dmg: SIG_HIT.battlements, does: `Grounds them for ${s(GROUNDED_MS.quake)}. At ${QUAKE_CUTOFF * 100}%+ Earth power, also knocks off their charge and readied spell.` },
  L: { name: 'Thunderbolt', dmg: SIG_HIT.zigzag7, does: `Static on them: 3 pulses, on 0.5 s, off 0.8 s. Their throws fizzle while it's on. Below ${STATIC_CUTOFF * 100}% power it still hits, with no static.` },
}

const COMBO_DOES: Record<string, { dmg: number; does: string }> = {
  magma: { dmg: MAGMA[0], does: `Burns them for ${MAGMA[1]} over 5 s.` },
  storm: { dmg: STORM.hit, does: `Storm on them: ${STORM.count} pulses of ${STORM.pulse}, on 0.35 s, off 0.6 s. A throw while it's on fizzles and costs them ${STORM.zap}. Below ${STATIC_CUTOFF * 100}% power the pulses still hurt, but throws don't fizzle.` },
  glacier: { dmg: GLACIER_DMG, does: `Arrives after ${s(GLACIER_MS)} and can't be parried. Until then it blocks everything your target throws at you. The ice has ${GLACIER_HP} HP, and only your target's attacks wear it down. The less ice left, the less it hits for.${COUNTERS_ON ? ' A Fire counterspell shatters it.' : ''}` },
  twilight: { dmg: 0, does: `For ${s(TWILIGHT_MS)}, you take ${TWILIGHT_GUARD * 100}% less damage and they take +${TWILIGHT_EXPOSE * 100}%.` },
  steam: { dmg: STEAM_HIT, does: `A cloud of steam blocks their attacks until it takes ${STEAM_SOAK} damage, for up to ${s(STEAM_MS)}.` },
  thermal: { dmg: THERMAL.hit, does: `Burns them for ${THERMAL.burn} and chills them: their next hit taken does +${THERMAL.chill * 100}%, for ${s(THERMAL.chillMs)}. The strongest chill.` },
  plasma: { dmg: PLASMA.hit, does: `Burns them for ${PLASMA.burn}, takes ${PLASMA.drop * 100}% power off their elements and parry, and at ${PLASMA.cutoff * 100}% power or more knocks off their charge.` },
  sunfire: { dmg: SUNFIRE[0], does: `Burns them for ${SUNFIRE[1]} over 6 s and heals you the same.` },
  grave: { dmg: GRAVE.hit, does: `For ${s(GRAVE.ms)}, they can't heal and an Aegis stores nothing. A Heal clears it but heals nothing.` },
}

/** Effects that need a minimum power (combat.ts). A thrown spell that meets its cutoff shows a white-hot core
 *  in the arena; here it's a chip on the spell's page. Keyed "element:shape" or combo id. */
const CUTOFF_CHIPS: Record<string, string> = {
  'L:line': `Static: needs ${STATIC_CUTOFF * 100}%+ power`,
  'L:h': `Static: needs ${STATIC_CUTOFF * 100}%+ power`,
  [`L:${SIGNATURE.L}`]: `Static: needs ${STATIC_CUTOFF * 100}%+ power`,
  ...(MAGIC_ON && { [`W:${SIGNATURE.W}`]: `Wash: needs ${TIDAL_WASH_CUTOFF * 100}%+ power` }),
  [`E:${SIGNATURE.E}`]: `Knockdown: needs ${QUAKE_CUTOFF * 100}%+ power`,
  'A:star': 'Clears curses: needs 100% power',
  storm: `Fizzles: need ${STATIC_CUTOFF * 100}%+ power`,
  plasma: `Knockdown: needs ${PLASMA.cutoff * 100}%+ power`,
}
const cutStat = (key: string): [string, string][] => (CUTOFF_CHIPS[key] ? [['Needs', CUTOFF_CHIPS[key].replace(/^[^:]*: needs? /i, '')]] : [])

/** Read when a page is shown, so changing the draw hand in Settings takes effect. Pictures are as the camera
 *  shows you (mirrored): drawing right, the signing hand is on the left and unflipped. */
const isDrawRight = () => loadDrawHand() === 'right'

type Stat = [string, string]
type Move = 'Push' | 'Pull' | 'Drop' | 'Lift' | 'Hold'

/** 40x40 line pictures for the few pages with no sign or drawing. */
const GLYPHS = {
  ring: 'M20 4a16 16 0 1 0 0 32a16 16 0 1 0 0-32 M20 13a7 7 0 1 0 0 14a7 7 0 1 0 0-14',
  fade: 'M5 12l6 18 9-16 9 16 6-18 M13 37h3 M24 37h3',
}

/** One tile. `tile`: its short name under a group heading. `moves`: the hand move that casts it (`then`: in that
 *  order; otherwise any of them). `steps`: the power it costs, in quarters. */
type Card = {
  name: string
  tile?: string
  color?: string
  signs?: string[]
  shape?: string
  glyph?: keyof typeof GLYPHS | 'power'
  icon?: RowIcon
  good?: boolean
  moves?: Move[]
  then?: boolean
  does: string
  stats?: Stat[]
  notes?: string[]
  steps?: number
}
type Group = { name: string; sign?: string; color?: string; cols: 1 | 2 | 3 | 4; cards: Card[] }
type Cat = { id: string; name: string; color: string; pic: string; groups: Group[] }

// ---- Basics ------------------------------------------------------------------------------------
const basics = (): Group[] => {
  const draw = isDrawRight() ? 'right' : 'left'
  const sign = isDrawRight() ? 'left' : 'right'
  return [
    {
      name: 'Cast a spell',
      cols: 2,
      cards: [
        { name: 'Your two hands', signs: ['F'], shape: 'line', does: `Your ${sign} hand signs, your ${draw} hand draws. Swap them in Settings.`, stats: [['Camera', 'Both hands in view, palms facing it']] },
        { name: 'Sign', signs: ['F'], does: "Make a spell's hand sign and hold it. Your hand glows in that spell's colour while it's charged.", stats: [['Drop it', 'Open all five fingers and hold']] },
        { name: 'Draw', shape: 'h', does: "Keep the sign up and trace the spell's shape in the air with your other index finger. Any start and direction works.", stats: [['Yellow dot', 'One place to start']] },
        { name: 'Cast', signs: ['FIVE'], moves: ['Push', 'Pull', 'Drop', 'Lift'], does: "Open your signing hand to a 5, then move it quickly. A slow drift doesn't count.", stats: [['Push', 'Toward the camera'], ['Pull', 'Back, away from it'], ['Drop', 'Straight down'], ['Lift', 'Straight up'], ['Time to cast', `${s(READY_LIFE_MS)} after drawing, or it fizzles`]] },
      ],
    },
    {
      name: 'Go further',
      cols: 3,
      cards: [
        { name: 'Super', signs: ['FIVE'], moves: ['Pull', 'Hold', 'Push'], then: true, does: 'With a heavy or bigger attack ready, pull back, hold, then push. The longer you hold, the harder and slower it flies.', stats: [['Hold', `${s(LOB_MIN_MS)} to ${s(LOB_PULL_MS)}`], ['Damage', `Up to ${LOB_DMG}×`], ['Flight', `Up to ${LOB_FLY}× slower`], ['Parried', 'Goes back without the extra damage']] },
        { name: 'Pick a target', signs: ['FIVE'], does: "Against two foes, move your open hand into the left or right part of the camera before you cast. Left hits the top one, right hits the bottom one." },
        { name: 'Power', signs: ['F'], glyph: 'power', does: 'Every sign has its own power, and so does your parry. Casting lowers it and it comes back over time. Lower power hits softer and gives weaker effects.', stats: [['Light attack', `-${POWER_STEP * 50}%`], ['Any other cast or a parry', `-${POWER_STEP * 100}%`], ['Lowest', `${POWER_FLOOR * 100}%`], ['Comes back', `+${POWER_STEP * 100}% every ${s(POWER_DECAY_MS)}`]] },
      ],
    },
  ]
}

// ---- Elementalist ------------------------------------------------------------------------------
const ELEMENTALIST: Group[] = [
  ...ATTACK_ELS.map((el): Group => {
    const { name, color } = ELEMENTS[el]
    const cast = { color, signs: [el], moves: ['Push'] as Move[] }
    return {
      name,
      color,
      sign: el,
      cols: 3,
      cards: [
        { ...cast, name: `${name} light`, tile: 'Light', shape: 'line', does: ATTACK_DOES[el](0), stats: [['Damage', `${PUNCH[el][0]}`], ['Speed', 'Fast'], ...cutStat(`${el}:line`)], steps: 0.5 },
        { ...cast, name: `${name} heavy`, tile: 'Heavy', shape: 'h', does: ATTACK_DOES[el](1), stats: [['Damage', `${PUNCH[el][1]}`], ['Speed', 'Slower'], ...cutStat(`${el}:h`)], steps: 1 },
        { ...cast, name: SIGS[el].name, shape: SIGNATURE[el], does: SIGS[el].does, stats: [['Damage', `${SIGS[el].dmg}`], ...cutStat(`${el}:${SIGNATURE[el]}`)], steps: 1 },
      ],
    }
  }),
  ...(COMBOS_ON
    ? [{
        name: 'Combos',
        color: '#e8e6f0',
        sign: COMBO,
        cols: 3 as const,
        cards: Object.keys(COMBO_SHAPE).map((c): Card => ({ name: COMBO_CHARGES[c].name, color: COMBO_CHARGES[c].color, signs: [COMBO, ...COMBO_MIX[c]], shape: COMBO_SHAPE[c], moves: ['Push'], does: COMBO_DOES[c].does, stats: [...(COMBO_DOES[c].dmg ? [['Damage', `${COMBO_DOES[c].dmg}`] as Stat] : []), ...cutStat(c)], steps: 1 })),
      }]
    : []),
  {
    name: 'Trick throws',
    cols: 1,
    cards: [{ name: 'Slow or fast heavy', color: ELEMENTS.F.color, signs: ['F'], shape: 'h', moves: ['Lift', 'Drop'], does: "Lift your open hand to throw a heavy slowly, or drop it to snap it out fast. Mixing them breaks the foe's parry timing." }],
  },
]

// ---- Summoner ----------------------------------------------------------------------------------
const FAMILIAR: Record<FamiliarId, { does: string; stats: Stat[] }> = {
  wolf: {
    does: 'Each bite that lands makes the next one harder. A parry starts it over.',
    stats: [['Bites', BITE.join(', then ')], ['Every', s(CADENCE_MS.wolf)], ['Order', 'Bites now'], ['Linked', `The other familiar out acts ${LINK.wolf * 100}% more often`]],
  },
  dragon: {
    does: 'Breathes in, then blasts. Tougher than the others.',
    stats: [['Blast', `Up to ${BLAST}`], ['Breath', s(BREATH_MS)], ['Order', `Blasts now, but half a breath does ${pct(0.5 ** BREATH_CURVE)} of the damage`], ['Hits on you', `Cost it ${HIT_LOSS.dragon! * 100}% as much life`], ['Fades', `${pct(1 - FADE.dragon!)} slower`], ['Linked', 'Gives nothing']],
  },
  golem: {
    does: 'Puts up a stone that softens the next hit on you.',
    stats: [['Stone', `-${STONE_BLOCK} off the next hit`], ['Thrown', `${STONE_THROW} damage`], ['Order', 'Throws the stone, or puts one up'], ['Linked', `Hits on you cost the other familiar out ${pct(1 - LINK.golem)} less life`]],
  },
  fairy: {
    does: 'Dusts them. Gems, ordered attacks, Golem stone or Dragon blast set it off: more damage, and it heals you. Their parry clears it.',
    stats: [['Each dust', `+${DUST_DMG} damage, +${DUST_HEAL} HP`], ['Most dust', `${DUST_MAX}`], ['Order', 'Adds 1 dust now'], ['Fades', `${pct(1 - FADE.fairy!)} slower`], ['Linked', `The other familiar out fades ${pct(1 - LINK.fairy)} slower, and its attacks set off dust without an order`]],
  },
  raven: {
    does: 'Pecks at their power and their healing. While its ring shows, an order cancels the spell they are drawing or holding.',
    stats: [['Drains', `${PECK_DRAIN * 100}% of all their power each second`], ['Healing cut', pct(1 - PECK_HEAL_MULT)], ['Each peck', `${PECK_TICKS} s`], ['Order', 'Cancels with the ring, pecks without it'], ['Cancel lock', s(SWOOP_LOCK_MS)], ['Ready every', s(STRIKE_MS)], ['Linked', `Each attack from the other familiar out brings the ring back ${s(LINK.raven)} sooner`]],
  },
}
const packCast = { color: SUMMON_CHARGES.pack.color, signs: ['pack'], shape: 'line', steps: 1 }
const SUMMONER: Group[] = [
  {
    name: 'Familiars',
    cols: 3,
    cards: [
      ...(Object.keys(SUMMON_SHAPE) as FamiliarId[]).map((id): Card => ({ name: SUMMON_CHARGES[id].name, color: SUMMON_CHARGES[id].color, signs: [id], shape: SUMMON_SHAPE[id], moves: ['Push'], does: FAMILIAR[id].does, stats: FAMILIAR[id].stats, steps: CALL_COST })),
      { name: 'Orders', color: SUMMON_CHARGES.wolf.color, signs: ['wolf'], shape: 'line', moves: ['Push'], does: 'Familiars fight on their own timer. Sign one again and draw a line to give it an order.', stats: [['Out at once', `${PACK_MAX}`], ['Life lost', `${Math.round(LIFE_DRAIN * 100)}% a second`], ['Each hit on you', `-${LIFE_HIT * 100}% life, ${LIFE_DOT * 100}% per tick`], ['Each order', `-${LIFE_ORDER * 100}% life`], ['A third call', 'Replaces the one with the least life'], ['Two out', 'Linked: each helps the other']] },
    ],
  },
  {
    name: 'Pack',
    color: SUMMON_CHARGES.pack.color,
    sign: 'pack',
    cols: 2,
    cards: [
      { name: 'Rally', ...packCast, moves: ['Push'], does: 'Every familiar out acts now. Each empty slot throws a gem instead.', stats: [['Cost', `${LIFE_RALLY * 100}% life per familiar`], ['Gem', `${GEM_DMG} damage`]] },
      { name: 'Intercept', ...packCast, moves: ['Pull'], does: 'Your familiars stand in front of you for the next direct hit. They take part of its damage, and none of its effects reach you.', stats: [['Blocks', `Half the hit, up to ${INTERCEPT_CAP.v}`], ['Lasts', `Up to ${s(INTERCEPT_MS)}, less at lower power`]] },
    ],
  },
]

// ---- Enchanter ---------------------------------------------------------------------------------
const rune = (id: EnchanterId, cards: Omit<Card, 'signs' | 'color'>[]): Group => {
  const { name, color } = ENCHANTER_CHARGES[id]
  return { name, color, sign: id, cols: cards.length === 3 ? 3 : 2, cards: cards.map((c) => ({ color, signs: [id], shape: ENCHANTER_SHAPE[id], steps: 1, ...c })) }
}
const PUSH: Move[] = ['Push']
const PULL: Move[] = ['Pull']
const ENCHANTER: Group[] = [
  rune('blight', [
    { name: 'Blight', moves: PUSH, does: 'Poisons them and halves their healing.', stats: [['Damage', `${ENCH.BLIGHT_HIT}`], ['Poison', `${ENCH.BLIGHT_TICK * ENCH.BLIGHT_TICKS} over ${s(ENCH.BLIGHT_MS)}`], ['Healing cut', pct(1 - ENCH.BLIGHT_HEAL)]] },
    { name: 'Siphon', moves: PULL, does: 'Your hits heal you for part of their damage.', stats: [['Heals', `${pct(ENCH.SIPHON_PCT)} of damage dealt`], ['Lasts', s(ENCH.SIPHON_MS)]] },
  ]),
  rune('ward', [
    { name: 'Expose', moves: PUSH, does: 'They take more damage from everything.', stats: [['Damage', `${ENCH.EXPOSE_HIT}`], ['Damage taken', `+${pct(ENCH.EXPOSE_MULT - 1)}`], ['Lasts', s(ENCH.EXPOSE_MS)]] },
    { name: 'Aegis', moves: PULL, does: 'A shield that soaks the hits you take, then fires them back at the foe.', stats: [['Lasts', s(ENCH.AEGIS_MS)], ['Breaks at', `${ENCH.AEGIS_BREAK} damage`], ['Again after', s(ENCH.AEGIS_MS + ENCH.AEGIS_CD)]] },
  ]),
  rune('time', [
    { name: 'Doom', moves: PUSH, does: 'A skull that dooms them. They take the hit unless they cast a strong spell before time runs out.', stats: [['Damage', `${ENCH.DOOM_DMG}`], ['Time to answer', s(ENCH.DOOM_MS)], ['Lifted by', `A cast at ${pct(DOOM_LIFT)}+ power`]] },
    { name: 'Hasten', moves: PULL, does: 'Moves every timer and poison on them forward at once.', stats: [['Skips', s(ENCH.HASTEN_MS)]] },
  ]),
  rune('fury', [
    { name: 'Hex Bomb', moves: PUSH, does: 'Plants a bomb that pops when its time runs out. Every hit you land first makes it bigger. If they parry the pop, it hits you.', stats: [['Damage', `${ENCH.BOMB_HIT}`], ['Bomb', `${ENCH.BOMB_BASE}, +${ENCH.BOMB_PER_HIT} per hit`], ['Pops after', s(ENCH.BOMB_MS)]] },
    { name: 'Blood Rage', moves: PULL, does: 'Pay health to hit harder.', stats: [['Cost', `${ENCH.RAGE_COST} HP`], ['Damage', `+${pct(ENCH.RAGE_MULT - 1)}`], ['Lasts', s(ENCH.RAGE_MS)]] },
  ]),
  rune('veil', [
    { name: 'Jinx', moves: PUSH, does: 'Weakens all their hits and drains the charge they hold.', stats: [['Damage', `${ENCH.JINX_HIT}`], ['Their hits', `-${pct(1 - ENCH.JINX_CUT)}`], ['Charge drained', pct(ENCH.JINX_DRAIN)], ['Lasts', s(ENCH.JINX_MS)]] },
    { name: 'Shroud', moves: PULL, does: 'Hides your health, charges and drawings from them.', stats: [['Lasts', s(ENCH.SHROUD_MS)]] },
  ]),
  rune('verdict', [
    { name: 'Execute', moves: PUSH, does: 'A finisher that grows with every curse on them, and splashes onto their familiars.', stats: [['Damage', `${ENCH.EXEC_BASE}, +${ENCH.EXEC_PER_CURSE} per curse`], ['Curses', 'Blight, Expose, Jinx, a Hex Bomb, Doom'], ['Familiars', `${pct(ENCH.EXEC_PACK)} of it`]] },
    { name: 'Purge', moves: PULL, does: 'Clears the curses on you and powers up your next hit.', stats: [['Next hit', `+${ENCH.PURGE_BASE}, +${ENCH.PURGE_PER_DEBUFF} per curse cleared`], ['Lasts', s(ENCH.PURGE_MS)]] },
    { name: 'Detonate', shape: 'line', moves: ['Drop'], does: 'Sets off your Hex Bomb now, before they can time a parry.' },
  ]),
  {
    name: 'Curses',
    color: '#e8e6f0',
    cols: 2,
    cards: [
      { name: 'Push or pull', color: ENCHANTER_CHARGES.veil.color, signs: ['FIVE'], moves: ['Push', 'Pull'], does: 'Each rune has two spells. Push it at the foe for damage and a curse, or pull it back for a buff on you.', stats: [['Curses', 'Count toward Execute'], ['Their clean parry', 'Shakes off one curse']] },
      { name: 'Their familiars', color: ENCHANTER_CHARGES.blight.color, glyph: 'fade', does: 'While you have a curse on them, their familiars fade faster.', stats: [['Fading', `${ENCH.CURSE_PACK_FADE}× faster`]] },
    ],
  },
]

// ---- Defense -----------------------------------------------------------------------------------
const DEFENSE: Group[] = [
  {
    name: 'Parry',
    cols: 3,
    cards: [
      { name: 'Parry', signs: ['FIVE', 'FIVE'], moves: ['Push'], does: 'Push both open hands at the camera just before a spell hits. It flies back at whoever threw it. Every class can parry.', stats: [['Light', `Last ${PARRY_WINDOWS.light} ms`], ['Heavy', `Last ${PARRY_WINDOWS.heavy} ms`], ['Signature', `Last ${PARRY_WINDOWS.signature} ms`], ['Spells landing together', 'One push catches them all']] },
      { name: 'Parry costs', tile: 'Cost', glyph: 'power', does: 'Parrying drops whatever you were casting. Each push, hit or miss, lowers your parry power: a weak parry sends less back and lets the rest hit you.', stats: [['Miss', `Staggered ${s(PARRY_MISS_MS)}`], ['Sent back again', 'Half power, then it breaks']], steps: 1 },
      { name: 'The ring', glyph: 'ring', does: 'In Training, the tutorial and 2v2, a ring closes in on your side as a spell flies at you. When it turns white, push.' },
    ],
  },
  {
    name: 'Your class',
    cols: 3,
    cards: [
      { name: 'Elementalist', color: CLASS_META.elementalist.color, signs: ['F'], does: 'Defends with the parry alone, and every parry also deals the damage back. Frozen Prison, Earthquake and Thunderbolt stop their casts.' },
      { name: 'Summoner', color: CLASS_META.summoner.color, signs: ['golem'], does: "Familiars defend too. The Golem's stone softens the next hit, and Intercept has the pack block the next hit's effects.", stats: [['Golem stone', `-${STONE_BLOCK} damage`], ['Intercept', `Up to ${s(INTERCEPT_MS)}`]] },
      { name: 'Enchanter', color: CLASS_META.enchanter.color, signs: ['ward'], does: 'Aegis soaks the hits you take and fires them back. Purge clears the curses on you.', stats: [['Aegis', `${s(ENCH.AEGIS_MS)}, breaks at ${ENCH.AEGIS_BREAK}`]] },
    ],
  },
  {
    name: 'Fighting against',
    cols: 2,
    cards: [
      { name: 'Against a Summoner', tile: 'A Summoner', color: CLASS_META.summoner.color, signs: ['dragon'], does: "Parrying their attacks shakes off Fairy dust and starts a Wolf's bites over. Hitting the Summoner wears all their familiars down." },
      { name: 'Against an Enchanter', tile: 'An Enchanter', color: CLASS_META.enchanter.color, signs: ['blight'], does: 'A clean parry of any Enchanter spell shakes off one curse: Expose first, then Blight, then Jinx. Lift Doom with a strong cast, and parry a Hex Bomb as it pops.' },
    ],
  },
]

// ---- Statuses: the icons a fight shows under each health bar -------------------------------------
const PCT = 'The number on the icon is its %'
const ONE = 'A new one replaces the old one'
const status = (icon: RowIcon, name: string, does: string, stats: Stat[], notes: string[] = [], good = false): Card => ({ icon, name, color: ICON_COLORS[icon], does, stats, notes, good })
const STATUSES: Group[] = [
  {
    name: 'Damage',
    cols: 2,
    cards: [
      status('burn', 'Burning', 'Takes damage every 0.5 s.', [], ['The damage numbers show each tick', 'Several burns can run at once']),
      status('chill', 'Chilled', 'The next direct hit you take does more damage.', [], [PCT, 'Used up by that hit', 'A weaker chill never replaces a stronger one']),
    ],
  },
  {
    name: 'Pulses',
    cols: 2,
    cards: [
      status('static', 'Static', "Throwing while it's on fizzles your spell.", [], ['Switches on and off', "The icon dims while it's off"]),
      status('storm', 'Storm', 'Static that hurts.', [['Each pulse', `${STORM.pulse} damage`], ["Throwing while it's on", `Fizzles and costs ${STORM.zap}`]]),
    ],
  },
  {
    name: "Can't act",
    cols: COUNTERS_ON ? 3 : 4,
    cards: [
      ...(COUNTERS_ON ? [status('silenced', 'Stunned', "Can't draw or charge. Charge lost. Ends when you're hit.", [['Lasts', `Up to ${s(COUNTER_SILENCE_MS)}`]])] : []),
      status('silenced', 'Frozen', "Can't draw or charge.", [['Lasts', s(PRISON_SILENCE_MS)]]),
      status('fizzled', 'Fizzled', "Can't throw. Charge lost.", [['Lasts', s(FIZZLE_LOCK_MS)], ['Comes from', 'A bad drawing or a late throw']]),
      status('dry', 'Out of power', "Can't throw. Charge lost.", [['Lasts', s(FIZZLE_LOCK_MS)], ['Comes from', 'Throwing a spell without the power for it']]),
      status('staggered', 'Staggered', "Can't throw or parry.", [['Lasts', s(PARRY_MISS_MS)], ['Comes from', 'A missed parry']]),
    ],
  },
  {
    name: 'Curses',
    cols: 3,
    cards: [
      status('grounded', 'Grounded', 'Your power stops coming back.', [], ['A longer one replaces a shorter one']),
      status('soaked', 'Soaked', 'The next Lightning hit you take does more damage.', [], [PCT, 'Used up by that hit']),
      status('dust', 'Dusted', "The Summoner's next hit does more and heals them.", [], ['The number on the icon is how much dust', 'Parry any of their attacks to clear it']),
      status('fog', 'Fogged', 'Your attacks miss.', [], ['The number on the icon is the damage it can still block']),
      status('blight', 'Blighted', 'Poisoned, and your healing is cut.', [['Healing cut', pct(1 - ENCH.BLIGHT_HEAL)], ['Lasts', s(ENCH.BLIGHT_MS)]]),
      status('exposed', 'Exposed', 'Every hit you take does more damage.', [['Lasts', s(ENCH.EXPOSE_MS)]], [PCT, ONE]),
      status('jinx', 'Jinxed', 'Your hits do less.', [['Your hits', `-${pct(1 - ENCH.JINX_CUT)}`], ['Lasts', s(ENCH.JINX_MS)]]),
      status('doom', 'Doomed', 'Take a hit when time runs out.', [['Damage', `${ENCH.DOOM_DMG}`], ['Lift it', `Throw a spell at ${pct(DOOM_LIFT)}+ power`]]),
      status('hexBomb', 'Hex Bomb', 'Goes off when its time is up. Each hit you take makes it bigger.', [['Pops after', s(ENCH.BOMB_MS)]], ['The number on the icon is its damage']),
      ...(MAGIC_ON ? [status('noHeal', 'No healing', "You can't heal, and an Aegis stores nothing.", [], ['A Heal clears it but heals nothing'])] : []),
    ],
  },
  {
    name: 'Buffs',
    color: '#6be38a',
    cols: 4,
    cards: [
      status('aegis', 'Aegis', 'Soaks the hits you take, then fires them back.', [['Fires after', s(ENCH.AEGIS_MS)], ['Breaks at', `${ENCH.AEGIS_BREAK} taken`]], ['The number on the icon is the damage it holds'], true),
      status('shroud', 'Shrouded', "They can't see your charge, drawing, statuses or HP.", [['Lasts', s(ENCH.SHROUD_MS)]], [], true),
      status('siphon', 'Siphon', 'Your hits heal you.', [['Heals', `${pct(ENCH.SIPHON_PCT)} of damage dealt`], ['Lasts', s(ENCH.SIPHON_MS)]], [], true),
      status('rage', 'Blood Rage', 'Your hits do more.', [['Damage', `+${pct(ENCH.RAGE_MULT - 1)}`], ['Lasts', s(ENCH.RAGE_MS)]], [], true),
      ...(MAGIC_ON
        ? [
            status('regen', 'Regenerating', 'Heals you every 0.5 s.', [], ['The heal numbers show each tick', ...(COUNTERS_ON ? ['An Unholy counterspell ends it'] : [])], true),
            status('blessed', 'Blessed', 'Your next direct hit does more damage.', [], [PCT, 'Used up by that hit'], true),
            status('guard', 'Guarded', 'Every hit you take does less damage.', [], [PCT, ONE], true),
          ]
        : []),
    ],
  },
]

const cats = (): Cat[] => [
  { id: 'basics', name: 'Basics', color: '#ffd24d', pic: '/hands/asl-five.png', groups: basics() },
  { id: 'elementalist', name: 'Elementalist', color: CLASS_META.elementalist.color, pic: CLASS_META.elementalist.sign, groups: ELEMENTALIST },
  { id: 'summoner', name: 'Summoner', color: CLASS_META.summoner.color, pic: CLASS_META.summoner.sign, groups: SUMMONER },
  { id: 'enchanter', name: 'Enchanter', color: CLASS_META.enchanter.color, pic: CLASS_META.enchanter.sign, groups: ENCHANTER },
  { id: 'defense', name: 'Defense', color: '#8fd8ff', pic: '/hands/sign-fist.png', groups: DEFENSE },
  { id: 'status', name: 'Statuses', color: '#ff8aa0', pic: '/asl/E.png', groups: STATUSES },
]

// ---- Pictures ----------------------------------------------------------------------------------
const picOf = (l: string) => (l === 'FIVE' ? '/hands/asl-five.png' : signImg(l))
const signLabel = (l: string) => (l === 'FIVE' ? 'Open hand' : (SUMMON_SIGN_DESC[l]?.name ?? `ASL ${l}`))
const vars = (v: Record<string, string>) => v as CSSProperties

/** A hand sign, tinted (the picture is used as a mask, like the Home bands). */
const Hand = ({ src, label }: { src: string; label?: string }) => <i className="tm-hand" style={vars({ '--sign': `url(${src})` })} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />

/** `trace`: a faint guide with the line drawing itself over it once. */
const Shape = ({ shape, trace }: { shape: string; trace?: boolean }) => (
  <svg className="tm-shape" viewBox="-2 -2 44 44" aria-hidden>
    {trace && <path className="guide" d={SHAPE_PATHS[shape]} />}
    <path className={trace ? 'trace' : undefined} d={SHAPE_PATHS[shape]} pathLength={1} />
    {trace && <circle cx={SHAPE_STARTS[shape][0]} cy={SHAPE_STARTS[shape][1]} r="2.6" />}
  </svg>
)
const Glyph = ({ d }: { d: string }) => (
  <svg className="tm-shape" viewBox="0 0 40 40" aria-hidden>
    <path d={d} />
  </svg>
)
const StatusIcon = ({ icon, good }: { icon: RowIcon; good?: boolean }) => (
  <span className={`tm-st ${good ? 'good' : 'bad'}`}>
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d={iconPath(icon)} />
    </svg>
  </span>
)
/** What to do with the open hand: arrows out (push), in (pull), up, down, or a ring (hold). */
const MOVE_ART: Record<Move, string> = {
  Push: 'M11 3H3v8 M29 3h8v8 M11 37H3v-8 M29 37h8v-8',
  Pull: 'M11 3v8H3 M29 3v8h8 M11 37v-8H3 M29 37v-8h8',
  Lift: 'M2 12l5-6 5 6 M7 7v26 M28 12l5-6 5 6 M33 7v26',
  Drop: 'M2 28l5 6 5-6 M7 33V7 M28 28l5 6 5-6 M33 33V7',
  Hold: 'M20 2a18 18 0 1 0 0 36a18 18 0 1 0 0-36',
}
const MoveArt = ({ move }: { move: Move }) => (
  <span className={`tm-move ${move.toLowerCase()}`}>
    <Hand src={picOf('FIVE')} />
    <svg viewBox="0 0 40 40" aria-hidden>
      <path d={MOVE_ART[move]} />
    </svg>
  </span>
)
const Art = ({ c, trace }: { c: Card; trace?: boolean }) =>
  c.icon ? <StatusIcon icon={c.icon} good={c.good} /> : c.shape ? <Shape shape={c.shape} trace={trace} /> : c.glyph === 'power' ? <Cost c={c} pips={c.steps ?? 4} /> : c.glyph ? <Glyph d={GLYPHS[c.glyph]} /> : <>{c.signs?.map((l, i) => <Hand key={i} src={picOf(l)} />)}</>

/** The signs whose power a spell uses: a combo takes it from both its elements, not from the combo sign. */
const payers = (c: Card) => (c.signs && c.signs.length > 2 ? c.signs.slice(1) : c.signs)
/** What a spell costs, on the fight's own power chips: the quarters around the edge that it uses up. */
const Cost = ({ c, pips }: { c: Card; pips: number }) => (
  <span className="tm-cost" role="img" aria-label={c.steps ? `Costs ${POWER_STEP * 100 * c.steps}% power` : 'Full power'}>
    {payers(c)?.map((l) => <PowerChip key={l} sign={signImg(l)} name={signLabel(l)} color={chargeInfo(l).color} pips={pips} />) ?? <PowerChip name="Parry" color="#e8f2ff" pips={pips} />}
  </span>
)

// ---- The page ----------------------------------------------------------------------------------
const Tile = memo(function Tile({ c, color, corner, move, on, onPick }: { c: Card; color: string; corner: boolean; move?: string; on: boolean; onPick: (name: string) => void }) {
  return (
    <button className={`tm-tile ${on ? 'on' : ''} ${c.signs && c.signs.length > 2 ? 'many' : ''}`} style={vars({ '--c': c.color ?? color })} aria-pressed={on} onClick={() => onPick(c.name)}>
      <span className="tm-art">
        <Art c={c} />
      </span>
      {corner && c.shape && c.signs && !(c.steps && c.signs.length === 1) && (
        <span className="tm-corner">
          {(c.steps ? c.signs.filter((l) => !payers(c)!.includes(l)) : c.signs).map((l) => (
            <Hand key={l} src={picOf(l)} />
          ))}
        </span>
      )}
      {move && <span className="tm-corner word">{move}</span>}
      {!!c.steps && !c.glyph && <Cost c={c} pips={c.steps} />}
      <span className="tm-name">{c.tile ?? c.name}</span>
    </button>
  )
})

const Detail = memo(function Detail({ c, color }: { c: Card; color: string }) {
  const [run, setRun] = useState(0) // tap the drawing to trace it again
  const spell = !!c.shape && !!c.signs
  return (
    <div className="tm-card" style={vars({ '--c': c.color ?? color })}>
      <h2>{c.name}</h2>
      {c.shape ? (
        <button className="tm-stage" onClick={() => setRun((n) => n + 1)} aria-label="Trace it again">
          <Art key={run} c={c} trace />
        </button>
      ) : (
        <div className="tm-stage">
          <Art c={c} />
        </div>
      )}
      {(spell || c.moves) && (
        <ol className="tm-cmd">
          {spell &&
            c.signs!.map((l) => (
              <li key={l}>
                <Hand src={picOf(l)} />
                {signLabel(l)}
              </li>
            ))}
          {spell && (
            <li>
              <Shape shape={c.shape!} />
              Draw
            </li>
          )}
          {c.moves?.map((m, i) => (
            <li key={m} className={i && !c.then ? 'or' : ''}>
              <MoveArt move={m} />
              {m}
            </li>
          ))}
        </ol>
      )}
      {c.icon && <p className={`tm-side ${c.good ? 'good' : 'bad'}`}>{c.good ? 'Green edge: helps you' : 'Red edge: hurts you'}</p>}
      <p>{c.does}</p>
      {(!!c.stats?.length || !!c.steps) && (
        <dl>
          {c.stats?.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          {!!c.steps && (
            <div>
              <dt>Power</dt>
              <dd>
                -{POWER_STEP * 100 * c.steps}%{c.signs && c.signs.length > 2 ? ' of both elements' : ''} <Cost c={c} pips={c.steps} />
              </dd>
            </div>
          )}
        </dl>
      )}
      {!!c.notes?.length && (
        <ul>
          {c.notes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
    </div>
  )
})

const WIDE = '(min-width: 800px), (min-width: 740px) and (orientation: landscape)' // the open spell sits beside the list (spellbook.css matches)
const onWide = (cb: () => void) => {
  const q = window.matchMedia(WIDE)
  q.addEventListener('change', cb)
  return () => q.removeEventListener('change', cb)
}
const isWide = () => window.matchMedia(WIDE).matches

let last = { cat: 'basics', card: '' } // the book opens where you left it (this visit)

/** `inMatch`: opened from the in-match menu, as an overlay over the fight, with Back instead of Home.
 *  The fight behind redraws its page all the time: the book itself is memoized, so it never redraws with it. */
export function Spellbook({ onHome, inMatch }: { onHome: () => void; inMatch?: boolean }) {
  const leave = useRef(onHome)
  useLayoutEffect(() => {
    leave.current = onHome
  })
  const onLeave = useCallback(() => leave.current(), [])
  return <Book onLeave={onLeave} inMatch={inMatch} />
}

const Book = memo(function Book({ onLeave, inMatch }: { onLeave: () => void; inMatch?: boolean }) {
  const all = useMemo(cats, [])
  const [at, setAt] = useState(last)
  const [open, setOpen] = useState(false) // phones: the spell covers the list
  const wide = useSyncExternalStore(onWide, isWide)
  useEffect(() => {
    last = at
  }, [at])
  const cat = all.find((x) => x.id === at.cat) ?? all[0]
  const cards = cat.groups.flatMap((g) => g.cards)
  const i = Math.max(0, cards.findIndex((c) => c.name === at.card))
  const c = cards[i]
  const list = useRef<HTMLDivElement>(null)
  const detail = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.scrollTo({ top: 0 })
  }, [at.cat])
  useEffect(() => {
    detail.current?.scrollTo({ top: 0 })
  }, [at])
  const pick = useCallback((card: string) => {
    setAt((a) => ({ ...a, card }))
    setOpen(true)
  }, [])
  const close = useCallback(() => setOpen(false), [])
  const step = (d: number) => pick(cards[(i + d + cards.length) % cards.length].name)
  const covering = open && !wide
  const groupColor = (g: Group) => g.color ?? cat.color
  return (
    <main id="tome" className={`page info-page tome ${inMatch ? 'in-match' : ''}`}>
      <PageTop low crumb="Spellbook" color="#bfeaff" onBack={covering ? close : onLeave} back={inMatch || covering ? 'Back' : 'Home'} onHome={onLeave} />
      <div className={`tm-book ${covering ? 'open' : ''}`} style={vars({ '--c': cat.color })}>
        <nav className="tm-cats" aria-label="Categories">
          {all.map((x) => (
            <button
              key={x.id}
              className={x.id === cat.id ? 'on' : ''}
              aria-current={x.id === cat.id}
              style={vars({ '--c': x.color })}
              onClick={() => {
                setAt({ cat: x.id, card: '' })
                setOpen(false)
              }}
            >
              <span>{x.name}</span>
              <Hand src={x.pic} />
            </button>
          ))}
        </nav>
        <div className="tm-list" ref={list}>
          {cat.groups.map((g) => (
            <section key={g.name} style={vars({ '--c': groupColor(g) })}>
              <h3>
                {g.sign && <Hand src={picOf(g.sign)} label={signLabel(g.sign)} />}
                {g.name}
              </h3>
              <div className={`tm-grid c${g.cols}`}>
                {g.cards.map((x) => (
                  <Tile key={x.name} c={x} color={groupColor(g)} corner={!g.sign || (x.signs?.length ?? 0) > 1} on={wide && x === c} move={new Set(g.cards.map((y) => y.moves?.[0])).size > 1 && g.sign ? x.moves?.[0] : undefined} onPick={pick} />
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="tm-detail" ref={detail}>
          <Detail key={c.name} c={c} color={cat.color} />
        </div>
      </div>
      {covering && (
        <div className="tm-turn">
          <button onClick={() => step(-1)} aria-label="Previous">
            <Chevron dir="left" />
          </button>
          <button onClick={() => step(1)} aria-label="Next">
            <Chevron dir="right" />
          </button>
        </div>
      )}
    </main>
  )
})
