// The Spellbook (Dec 19): a fighting game's command list. Categories are coloured bands, spells are tiles showing
// their drawing, and the open spell shows its signs, its drawing (traced once) and its hand move, then labelled
// numbers. Side by side on wide screens; on a phone the open spell covers the list, with Back. Numbers come from
// the game code. Styles: spellbook.css.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import {
  GROUNDED_MS, GLACIER_DMG, GLACIER_HP, GLACIER_MS, GRAVE, MAGMA, PLASMA, STEAM_HIT, STEAM_MS, STEAM_SOAK, STORM, SUNFIRE, THERMAL,
  TWILIGHT_MS, BURN, castSteps, METEOR_BURN, CHILL, CHILL_MS, CHILL_HEAVY_MS, COUNTER_SILENCE_MS, FIZZLE_LOCK_MS, PRISON_CHILL,
  PRISON_SILENCE_MS, PUNCH, READY_LIFE_MS, STATIC_PULSES, PARRY_MISS_MS, TWILIGHT_GUARD, TWILIGHT_EXPOSE, POWER_STEP, pips, pips as pipText, POWER_DECAY_MS, PARRY_WINDOWS, TIDAL_HEAL, LOB_PULL_MS, LOB_DMG, LOB_MIN_MS, LOB_FLY, SOAK,
  SIG_HIT, SCORCH_BONUS,
} from './combat'
import { COMBO, COMBO_CHARGES, COMBO_MIX, COMBO_SHAPE, COMBOS_ON, chargeInfo, COUNTERS_ON, MAGIC_ON, ELEMENTS, SIGNATURE } from './spells'
import { ALONE_FADE, ENCH, ENCHANTER_CHARGES, ENCHANTER_SHAPE, type EnchanterId, BITE, BLAST, BREATH_CURVE, BREATH_MS, CADENCE_MS, CALL_COST, CLASS_META, DUST_DMG, DUST_HEAL, DUST_MAX, FADE, GEM_DMG, HIT_LOSS, INTERCEPT_MS, LINK, LIFE_DOT, LIFE_DRAIN, LIFE_HIT, LIFE_ORDER, LIFE_RALLY, PACK_MAX, PECK, PECK_DRAIN, PECK_HEAL_MULT, PECK_TICKS, STANCE, STANCE_NAME, STONE_BLOCK, STONE_THROW, SUMMON_CHARGES, STRIKE_MS, SUMMON_SHAPE, SUMMON_SIGN_DESC, SWOOP_LOCK_MS, signImg, type FamiliarId } from './classes'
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
  L: (p) => `Static on them: ${STATIC_PULSES[p]} pulse${STATIC_PULSES[p] > 1 ? 's' : ''}, on 0.5 s, off 1 s. Their throws fizzle while it's on.`,
}

const SIGS: Record<string, { name: string; dmg: number; does: string }> = {
  F: { name: 'Meteor', dmg: SIG_HIT.flame, does: `Burns them for ${METEOR_BURN} over 2.5 s. The most total damage of any signature.` },
  I: { name: 'Frozen Prison', dmg: SIG_HIT.cage, does: `Stuns them for ${s(PRISON_SILENCE_MS)}, whatever their element, then chills: their next hit taken does +${PRISON_CHILL * 100}%, for ${s(CHILL_HEAVY_MS)}.` },
  W: { name: 'Tidal Wave', dmg: SIG_HIT.spiral, does: !MAGIC_ON ? `Heals you ${TIDAL_HEAL}. Washes away Fairy dust.` : `Heals you ${TIDAL_HEAL}. Washes away their buffs (and Fairy dust): Blessed, Regenerating, Guarded and Shrouded. Their Aegis stores the hit, and is washed away too if any of the hit reached it.` },
  E: { name: 'Earthquake', dmg: SIG_HIT.battlements, does: `Grounds them for ${s(GROUNDED_MS.quake)}. It also knocks away the spell they are preparing.` },
  L: { name: 'Thunderbolt', dmg: SIG_HIT.zigzag7, does: `Static on them: 3 pulses, on 0.5 s, off 0.8 s. Their throws fizzle while it's on.` },
}

const COMBO_DOES: Record<string, { dmg: number; does: string }> = {
  magma: { dmg: MAGMA[0], does: `Burns them for ${MAGMA[1]} over 5 s.` },
  storm: { dmg: STORM.hit, does: `Storm on them: ${STORM.count} pulses of ${STORM.pulse}, on 0.35 s, off 0.6 s. A throw while it's on fizzles and costs them ${STORM.zap}.` },
  glacier: { dmg: GLACIER_DMG, does: `Arrives after ${s(GLACIER_MS)} and can't be parried. Until then it blocks everything your target throws at you. The ice has ${GLACIER_HP} HP, and only your target's attacks wear it down. The less ice left, the less it hits for.${COUNTERS_ON ? ' A Fire counterspell shatters it.' : ''}` },
  twilight: { dmg: 0, does: `For ${s(TWILIGHT_MS)}, you take ${TWILIGHT_GUARD * 100}% less damage and they take +${TWILIGHT_EXPOSE * 100}%.` },
  steam: { dmg: STEAM_HIT, does: `A cloud of steam blocks their attacks until it takes ${STEAM_SOAK} damage, for up to ${s(STEAM_MS)}.` },
  thermal: { dmg: THERMAL.hit, does: `Burns them for ${THERMAL.burn} and chills them: their next hit taken does +${THERMAL.chill * 100}%, for ${s(THERMAL.chillMs)}. The strongest chill.` },
  plasma: { dmg: PLASMA.hit, does: `Burns them for ${PLASMA.burn}, takes ${pips(PLASMA.drop / POWER_STEP)} off all their spells and Parry, and knocks away the spell they are preparing.` },
  sunfire: { dmg: SUNFIRE[0], does: `Burns them for ${SUNFIRE[1]} over 6 s and heals you the same.` },
  grave: { dmg: GRAVE.hit, does: `For ${s(GRAVE.ms)}, they can't heal and an Aegis stores nothing. A Heal clears it but heals nothing.` },
}

/** Effects that need a minimum power (combat.ts). A thrown spell that meets its cutoff shows a white-hot core
 *  in the arena; here it's a chip on the spell's page. Keyed "element:shape" or combo id. */
const CUTOFF_CHIPS: Record<string, string> = {
  'A:star': 'Clears curses: needs all 4 pips',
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
type Group = { name: string; sign?: string; color?: string; cols: 1 | 2 | 3 | 4; map?: boolean; cards: Card[] }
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
        { name: 'Pick a target', signs: ['FIVE'], does: "Against two foes, move your open hand into the left or right part of the camera before you cast. Left hits the one on the left, right hits the one on the right. The one you're aiming at lights up." },
        { name: 'Power', signs: ['F'], glyph: 'power', does: 'Every sign has 4 pips of power, and so does your parry. Casting lowers it and it comes back over time. Lower power hits softer and gives weaker effects.', stats: [['Light or heavy', pips(castSteps('F', 'h'))], ['Signature', pips(castSteps('F', SIGNATURE.F))], ['Most other casts, or a parry', pips(1)], ['Comes back', `${pips(1)} every ${s(POWER_DECAY_MS)}`]] },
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
        { ...cast, name: `${name} light`, tile: 'Light', shape: 'line', does: ATTACK_DOES[el](0), stats: [['Damage', `${PUNCH[el][0]}`], ['Speed', 'Fast'], ...cutStat(`${el}:line`)], steps: castSteps(el, 'line') },
        { ...cast, name: `${name} heavy`, tile: 'Heavy', shape: 'h', does: ATTACK_DOES[el](1), stats: [['Damage', `${PUNCH[el][1]}`], ['Speed', 'Slower'], ...cutStat(`${el}:h`)], steps: castSteps(el, 'h') },
        { ...cast, name: SIGS[el].name, shape: SIGNATURE[el], does: SIGS[el].does, stats: [['Damage', `${SIGS[el].dmg}`], ...cutStat(`${el}:${SIGNATURE[el]}`)], steps: castSteps(el, SIGNATURE[el]) },
      ],
    }
  }),
  ...(COMBOS_ON
    ? [{
        name: 'Combos',
        color: '#e8e6f0',
        sign: COMBO,
        cols: 3 as const,
        map: true,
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
// Each familiar: its call pushed (first mode), its call pulled (second mode), and what its order does.
type Job = { does: string; stats?: Stat[] }
const FAMILIAR: Record<FamiliarId, { push: Job; pull: Job; order: Job }> = {
  wolf: {
    push: { does: 'Attacks on its own. Each bite does more damage than the last one. If a bite is parried, it goes back to the weakest bite.', stats: [['Bites', BITE.join(', then ')], ['Every', s(CADENCE_MS.wolf)]] },
    pull: { does: "Stops attacking on its own and bites your opponent whenever they hit you. Those hits don't cost the Wolf any life. Its bites also use up Fairy dust and help the Raven get its ring back.", stats: [['Bite', `${STANCE.guardBite} damage`], ['Ready every', s(STANCE.guardMs)]] },
    order: { does: `Bites right away. In Guard mode, the bite does ${STANCE.guardOrder} damage.` },
  },
  dragon: {
    push: { does: 'Breathes in slowly and then does one big blast of fire.', stats: [['Blast', `Up to ${BLAST}`], ['Breath', s(BREATH_MS)]] },
    pull: { does: 'Breathes small flames that burn your opponent, instead of one big blast.', stats: [['Each breath', `${STANCE.sprayDmg} hit, ${STANCE.sprayBurn} burn over 2 s`], ['Every', s(STANCE.sprayMs)]] },
    order: { does: `Breathes fire early. The longer it has been breathing in, the more damage it does. In Spray mode, it does ${STANCE.sprayOrderDmg} damage and burns for ${STANCE.sprayOrderBurn} more.`, stats: [0.5, 0.75, 1].map((x): Stat => [`After ${s(BREATH_MS * x)}`, `${Math.round(BLAST * x ** BREATH_CURVE)} damage`]) },
  },
  golem: {
    push: { does: 'Holds a stone that blocks part of the next hit you take. When it breaks, the Golem makes a new one.', stats: [['Stone', `-${STONE_BLOCK} off one hit`], ['New stone', s(CADENCE_MS.golem)]] },
    pull: { does: 'Blocks part of every hit you take without using a stone. Blocking uses up its life and makes it angry.', stats: [['Blocks', `Up to ${STANCE.rampartBlock} a hit`], ['Cost', `${pct(STANCE.rampartCost)} life for each point`]] },
    order: { does: "Throws its stone at your opponent. If it doesn't have one, it makes a new one instead. In Payback mode, the angrier it is, the more damage its throw does. Then it calms down.", stats: [['Damage', `${STONE_THROW}`], ['In Payback', `${STANCE.rampartThrow}, +${STANCE.rampartAnger} for each damage blocked, up to ${STANCE.rampartMax}`]] },
  },
  fairy: {
    push: { does: "Sprinkles dust on your opponent. Attacks you order, gems, the other familiar's attacks and Dragon blasts use up the dust to do more damage and heal you. A parry removes it.", stats: [['Each dust', `+${DUST_DMG} damage, +${DUST_HEAL} HP`], ['Most dust', `${DUST_MAX}`], ['Every', s(CADENCE_MS.fairy)]] },
    pull: { does: "Doesn't use dust. It gives power to every familiar you don't have out, up to a fifth pip. You can call familiars more often, and one called with more power hits harder and stays out longer.", stats: [['Each turn', `${pips(STANCE.recharge)} to each`], ['Every', s(STANCE.rechargeMs)], ['Most it can give', pips(4 + STANCE.over)], ['A call costs', pips(CALL_COST)]] },
    order: { does: `Adds ${STANCE.fairyOrderDust} dust right away. In Recharge mode, it gives power right away.` },
  },
  raven: {
    push: { does: "Pecks your opponent, which drains their power and weakens their healing. When it has a ring, ordering it cancels the spell they're casting.", stats: [['Peck', `${PECK} damage`], ['Drains', `${pips(PECK_DRAIN.pips)} from every spell over ${PECK_TICKS} s`], ['Healing cut', pct(1 - PECK_HEAL_MULT)], ['Cancelling a spell', `${STANCE.cancelDmg} damage`], ['Ring ready every', s(STRIKE_MS)]] },
    pull: { does: "Pecks your opponent, which drains their power and weakens their healing. When it has a ring, ordering it does a little damage and drains power from all of their spells at once, including Parry.", stats: [['Ring order', `${STANCE.drainDmg} damage`], ['Drains', `${pips(STANCE.drainSteps)} from every spell`], ['Ring ready every', s(STRIKE_MS)]] },
    order: { does: 'When it has a ring, it cancels or drains, depending on its mode. Without a ring, it pecks right away.', stats: [["Can't cast after a cancel", s(SWOOP_LOCK_MS)]] },
  },
}
const packCast = { color: SUMMON_CHARGES.pack.color, signs: ['pack'], shape: 'line', steps: 1 }
const SUMMONER: Group[] = [
  ...(Object.keys(SUMMON_SHAPE) as FamiliarId[]).map((id): Group => {
    const { name, color } = SUMMON_CHARGES[id]
    const call = { color, signs: [id], shape: SUMMON_SHAPE[id], steps: CALL_COST }
    const { push, pull, order } = FAMILIAR[id]
    return {
      name,
      color,
      sign: id,
      cols: 3,
      cards: [
        { ...call, name: STANCE_NAME[id][0], moves: ['Push'], ...push },
        { ...call, name: STANCE_NAME[id][1], moves: ['Pull'], ...pull },
        { name: `${name} order`, tile: 'Order', color, signs: [id], shape: 'line', moves: ['Push'], does: order.does, stats: [...(order.stats ?? []), ['Cost', `${pct(LIFE_ORDER)} of its life`]] },
      ],
    }
  }),
  {
    name: 'All familiars',
    cols: 3,
    cards: [
      { name: 'Their life', tile: 'Life', glyph: 'ring', color: SUMMON_CHARGES.wolf.color, does: 'The line around a familiar is its life. It leaves when that runs out, and it keeps the mode you called it in.', stats: [['Out at once', `${PACK_MAX}`], ['Fades', `${pct(LIFE_DRAIN)} a second, ${pct(1 - ALONE_FADE)} slower when alone`], ['Dragon and Fairy', `Fade ${pct(1 - FADE.dragon!)} slower`], ['Damage you take', `-${LIFE_HIT * 100}% for each point, -${LIFE_DOT * 100}% for burns`], ['Dragon', `Loses ${pct(1 - HIT_LOSS.dragon!)} less to hits`]] },
      { name: 'Make room', color: SUMMON_CHARGES.raven.color, signs: ['FIVE'], moves: ['Lift', 'Drop'], does: 'With two out, a new call replaces one. Before you push or pull, flick your open hand up for the left one or down for the right one. The slash shows who leaves.', stats: [['No flick', 'The one with the least life leaves']] },
      { name: 'Pairs', signs: ['wolf', 'golem'], color: SUMMON_CHARGES.golem.color, does: 'With two out, each one helps the other, in either mode.', stats: [['Wolf', `The other acts ${LINK.wolf * 100}% more often`], ['Golem', `Hits on you cost the other ${pct(1 - LINK.golem)} less life`], ['Fairy', `The other fades ${pct(1 - LINK.fairy)} slower, and its attacks set off dust without an order`], ['Raven', `When the other acts, the Raven's ring comes back ${s(LINK.raven)} sooner`], ['Dragon', 'Gives nothing']] },
    ],
  },
  {
    name: 'Pack',
    color: SUMMON_CHARGES.pack.color,
    sign: 'pack',
    cols: 2,
    cards: [
      { name: 'Rally', ...packCast, moves: ['Push'], does: 'Orders all your familiars at once. Each empty familiar slot throws a gem instead.', stats: [['Cost', `${LIFE_RALLY * 100}% life per familiar`], ['Gem', `${GEM_DMG} damage`]] },
      { name: 'Intercept', ...packCast, moves: ['Pull'], does: 'Your familiars take the next direct hit for you. They lose life, and you take no damage or effects from it. In 2v2, move your hand to your teammate\'s side of the camera before you pull to protect them instead.', stats: [['Blocks', 'All of the next direct hit and its effects'], ['Lasts', `Up to ${s(INTERCEPT_MS)}, less at lower power`]] },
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
  rune('fury', [
    { name: 'Ember Rune', moves: PUSH, does: 'Plants a rune that makes your attacks hit harder. It also does the most damage when you set it off.', stats: [['Attack', `+${ENCH.PLANT_EMBER} damage`], ['Set off', `${ENCH.FURY_DMG} damage`], ['Rune HP', `${ENCH.SIGIL_HP}`]] },
    { name: 'Fuse Ember', moves: PULL, does: 'Adds this rune to your newest one instead of planting it. It attacks just like planting does, and you keep all your runes. It adds HP, but it still counts as one rune, and it has half its usual effect when you set it off.', stats: [['Bonus HP', `+${ENCH.FUSE_HP}`], ['Set off', `${pct(ENCH.FUSE_SET_OFF)} effect`], ['Max fuses', `${ENCH.FUSE_MAX} per rune`]] },
  ]),
  rune('blight', [
    { name: 'Thorn Rune', moves: PUSH, does: 'Plants a rune that makes your attacks poison your opponent and cut their healing. The poison is stronger when you set the rune off. If you Shatter three or more runes and one is Thorn, it knocks away the spell your opponent is preparing instead of poisoning them.', stats: [['Attack', `${ENCH.PLANT_THORN} poison`], ['Set off', `${ENCH.BLIGHT_DMG} damage, ${ENCH.BLIGHT_POISON} poison`], ['Healing cut', pct(1 - ENCH.BLIGHT_HEAL)], ['Rune HP', `${ENCH.SIGIL_HP}`]] },
    { name: 'Fuse Thorn', moves: PULL, does: 'Adds this rune to your newest one instead of planting it. It attacks just like planting does, and you keep all your runes. It adds HP, but it still counts as one rune, and it has half its usual effect when you set it off.', stats: [['Bonus HP', `+${ENCH.FUSE_HP}`], ['Set off', `${pct(ENCH.FUSE_SET_OFF)} effect`], ['Max fuses', `${ENCH.FUSE_MAX} per rune`]] },
  ]),
  rune('time', [
    { name: 'Heart Rune', moves: PUSH, does: 'Plants a rune that heals you each time your attack lands. When you set it off, it heals you for part of all the damage your runes do together.', stats: [['Attack', `Heals ${ENCH.PLANT_VEIN}`], ['Set off', `${ENCH.SIPHON_DMG} damage, heals ${pct(ENCH.SIPHON_PCT)} of the total`], ['Rune HP', `${ENCH.SIGIL_HP}`]] },
    { name: 'Fuse Heart', moves: PULL, does: 'Adds this rune to your newest one instead of planting it. It attacks just like planting does, and you keep all your runes. It adds HP, but it still counts as one rune, and it has half its usual effect when you set it off.', stats: [['Bonus HP', `+${ENCH.FUSE_HP}`], ['Set off', `${pct(ENCH.FUSE_SET_OFF)} effect`], ['Max fuses', `${ENCH.FUSE_MAX} per rune`]] },
  ]),
  rune('veil', [
    { name: 'Echo Rune', moves: PUSH, does: "Plants a rune that makes your attack hit twice. When you set it off, it makes your other runes stronger and drains the power of your opponent's signs and Parry.", stats: [['Attack', `Second hit at ${pct(ENCH.PLANT_ECHO)}`], ['Set off', `${ENCH.VEIL_DMG} damage, all runes +${pct(ENCH.VEIL_AMP)}`], ['Drain', `${pips(ENCH.VEIL_DRAIN)} from every spell`], ['Rune HP', `${ENCH.SIGIL_HP}`]] },
    { name: 'Fuse Echo', moves: PULL, does: 'Adds this rune to your newest one instead of planting it. It attacks just like planting does, and you keep all your runes. It adds HP, but it still counts as one rune, and it has half its usual effect when you set it off.', stats: [['Bonus HP', `+${ENCH.FUSE_HP}`], ['Set off', `${pct(ENCH.FUSE_SET_OFF)} effect`], ['Max fuses', `${ENCH.FUSE_MAX} per rune`]] },
  ]),
  rune('ward', [
    { name: 'Shield Up', moves: PUSH, does: `Shields you and your runes until it has taken ${ENCH.AEGIS_BREAK} damage. At 4 pips, it stops the whole hit that breaks it, however big. With less power, part of that hit gets through.`, stats: [['Lasts', s(ENCH.AEGIS_MS)], ['Breaks at', `${ENCH.AEGIS_BREAK} at full power`], ['Sends back', `Up to ${ENCH.AEGIS_MAX} if it doesn't break`]] },
    { name: 'Strengthen', moves: PULL, does: 'Doubles the HP of all your runes, makes your attacks and your runes do more damage, and lets you have a fourth rune. It lasts until your runes are gone.', stats: [['Rune HP', `${ENCH.FORTIFY_MULT}×`], ['Damage', `+${pct(ENCH.TEMPER_AMP - 1)}`], ['Max runes', `${ENCH.SIGIL_MAX_FORTIFY}`]] },
  ]),
  rune('verdict', [
    { name: 'Shatter', shape: 'line', moves: PUSH, does: 'Sets off all your runes at once. The more runes you have, the more damage each one does. With no runes, it throws a small spark.', stats: [['With 1 to 4 runes', ENCH.CHAIN_MULT.map((x) => `${x}×`).join(', ')], ['Most damage', `${ENCH.SHATTER_MAX}`], ['With no runes', `${ENCH.SPARK_DMG}`]] },
    { name: 'Chip', shape: 'line', moves: ['Drop', 'Lift'], does: "Sets off one rune and keeps the others. Drop your hand for your oldest rune, or lift it for your newest. It gets the damage bonus for every rune you have out, so the bonus drops with each Chip.", stats: [['Drop', 'Oldest rune'], ['Lift', 'Newest rune']], steps: ENCH.CHIP_COST },
  ]),
  {
    name: 'Rune chains',
    color: '#e8e6f0',
    cols: 1,
    cards: [
      { name: 'Every rune attacks', color: ENCHANTER_CHARGES.veil.color, signs: ['FIVE'], moves: ['Push', 'Pull'], does: 'Each time you plant or fuse a rune, you attack with all the runes you have. Your newest rune has its full effect, and the effects of older ones get weaker, so the order you plant them in matters.', stats: [['Attack', `${ENCH.PLANT_CHIP} damage plus effects`], ['Newest rune', 'Full effect, shown biggest'], ['Each older one', 'Half of the one after it']] },
      { name: 'Your chain', color: ENCHANTER_CHARGES.veil.color, signs: ['ward'], does: "Only your oldest rune takes damage when you get hit. One hit can't break more than one rune, however big it is. If your chain is full, planting another rune makes you lose the oldest.", stats: [['Max runes', `${ENCH.SIGIL_MAX} (${ENCH.SIGIL_MAX_FORTIFY} with Strengthen)`], ['Rune HP', `${ENCH.SIGIL_HP}`]] },
    ],
  },
]

// ---- Defense -----------------------------------------------------------------------------------
const DEFENSE: Group[] = [
  {
    name: 'Parry',
    cols: 3,
    cards: [
      { name: 'Parry', signs: ['FIVE', 'FIVE'], moves: ['Push'], does: 'Push both open hands at the camera just before a spell hits. It flies back at whoever threw it. Every class can parry.', stats: [['Light', `Last ${PARRY_WINDOWS.light} ms`], ['Heavy', `Last ${PARRY_WINDOWS.heavy} ms`], ['Signature', `Last ${PARRY_WINDOWS.signature} ms`], ['Combo', `Last ${PARRY_WINDOWS.combo} ms`], ['Spells landing together', 'One push catches them all']] },
      { name: 'Parry costs', tile: 'Cost', glyph: 'power', does: 'Parrying drops whatever you were casting. Each push, hit or miss, lowers your parry power: a weak parry sends less back and lets the rest hit you.', stats: [['Miss', `Can't throw or parry for ${s(PARRY_MISS_MS)}`], ['Sent back again', 'Half power, then it breaks']], steps: 1 },
      { name: 'The ring', glyph: 'ring', does: 'In Training, the tutorial and 2v2, a ring closes in on your side as a spell flies at you. When it turns white, push.' },
    ],
  },
  {
    name: 'Your class',
    cols: 3,
    cards: [
      { name: 'Elementalist', color: CLASS_META.elementalist.color, signs: ['F'], does: 'Defends with the parry alone, and every parry also deals the damage back. Frozen Prison, Earthquake and Thunderbolt stop their casts.' },
      { name: 'Summoner', color: CLASS_META.summoner.color, signs: ['golem'], does: "Familiars defend too. The Golem's stone softens the next hit, and Intercept has the pack block the next hit's effects.", stats: [['Golem stone', `-${STONE_BLOCK} damage`], ['Intercept', `Up to ${s(INTERCEPT_MS)}`]] },
      { name: 'Runesmith', color: CLASS_META.enchanter.color, signs: ['ward'], does: 'Shield Up protects your HP and your Runes. Strengthen doubles the HP of your Runes, makes them hit harder and lets you have a fourth one.', stats: [['Shield Up', `${s(ENCH.AEGIS_MS)}, breaks at ${ENCH.AEGIS_BREAK}`], ['One big hit', 'Stopped at 4 pips']] },
    ],
  },
  {
    name: 'Fighting against',
    cols: 2,
    cards: [
      { name: 'Against a Summoner', tile: 'A Summoner', color: CLASS_META.summoner.color, signs: ['dragon'], does: "Parrying their attacks shakes off Fairy dust and starts a Wolf's bites over. Hitting the Summoner wears all their familiars down." },
      { name: 'Against a Runesmith', tile: 'A Runesmith', color: CLASS_META.enchanter.color, signs: ['blight'], does: 'Attack them to shatter their front Rune before their chain grows. Save a clean parry for a big Shatter to send the whole blast back. If they have three runes and one is Thorn, a Shatter can knock away your spell, so long drawings are risky.' },
    ],
  },
]

// ---- Statuses: a fight shows each one on the player's window, so the notes say what to look for -----
const ONE = 'A new one replaces the old one'
const status = (icon: RowIcon, name: string, does: string, stats: Stat[], notes: string[] = [], good = false): Card => ({ icon, name, color: ICON_COLORS[icon], does, stats, notes, good })
const STATUSES: Group[] = [
  {
    name: 'Damage',
    cols: 2,
    cards: [
      status('burn', 'Burning', 'Takes damage every 0.5 s.', [], ['Flames climb the sides of your window', 'Several burns can run at once']),
      status('chill', 'Chilled', 'The next direct hit you take does more damage.', [['More damage', `Up to ${pct(THERMAL.chill)}`]], ['Ice grows in your corners. Bigger ice means more damage', 'Used up by that hit', 'A weaker chill never replaces a stronger one']),
    ],
  },
  {
    name: 'Pulses',
    cols: 2,
    cards: [
      status('static', 'Static', "Throwing while it's on fizzles your spell.", [], ['Switches on and off', 'Lightning runs around your edges while it is on, and fades between pulses']),
      status('storm', 'Storm', 'Static that hurts.', [['Each pulse', `${STORM.pulse} damage`], ["Throwing while it's on", `Fizzles and costs ${STORM.zap}`]]),
    ],
  },
  {
    name: "Can't act",
    cols: COUNTERS_ON ? 3 : 4,
    cards: [
      ...(COUNTERS_ON ? [status('silenced', 'Stunned', "Can't draw or charge. Charge lost. Ends when you're hit.", [['Lasts', `Up to ${s(COUNTER_SILENCE_MS)}`]])] : []),
      status('silenced', 'Frozen', "Can't draw or charge.", [['Lasts', s(PRISON_SILENCE_MS)]], ['Ice covers the whole edge of your window']),
      status('fizzled', 'Fizzled', "Can't throw. Charge lost.", [['Lasts', s(FIZZLE_LOCK_MS)], ['Comes from', 'A bad drawing or a late throw']]),
      status('dry', 'Out of power', "Can't throw. Charge lost.", [['Lasts', s(FIZZLE_LOCK_MS)], ['Comes from', 'Throwing a spell without the power for it']]),
      status('staggered', 'Missed parry', "Can't throw or parry.", [['Lasts', s(PARRY_MISS_MS)], ['Comes from', 'Parrying too early or too late']]),
    ],
  },
  {
    name: 'Curses',
    cols: 3,
    cards: [
      status('grounded', 'Grounded', 'Your power stops coming back.', [], ['Rocks pile up in your bottom corners', 'A longer one replaces a shorter one']),
      status('soaked', 'Soaked', 'The next Lightning hit you take does more damage.', [['More damage', pct(SOAK.bonus)]], ['Water fills the bottom of your window', 'Used up by that hit']),
      status('dust', 'Dusted', "The Summoner's next hit does more and heals them.", [], ['More and bigger sparkles around your edges mean more dust', 'Parry any of their attacks to clear it']),
      status('fog', 'Fogged', `Your attacks miss until they would have done ${STEAM_SOAK} damage in all.`, [], ['Steam covers the edges of your window']),
      status('blight', 'Poisoned', 'Your healing is cut, and you usually take damage over time too.', [['Healing cut', pct(1 - ENCH.BLIGHT_HEAL)], ['Lasts', s(ENCH.BLIGHT_MS)]]),
      ...(MAGIC_ON ? [status('noHeal', 'No healing', "You can't heal, and an Aegis stores nothing.", [], ['A Heal clears it but heals nothing'])] : []),
    ],
  },
  {
    name: 'Buffs',
    color: '#6be38a',
    cols: 4,
    cards: [
      status('aegis', 'Shield Up', 'Soaks the hits you take, then fires them back.', [['Fires after', s(ENCH.AEGIS_MS)], ['Breaks at', `${ENCH.AEGIS_BREAK} at full power`]], ['The plates in your corners glow brighter the more it holds'], true),
      ...(MAGIC_ON
        ? [
            status('regen', 'Regenerating', 'Heals you every 0.5 s.', [], ['The heal numbers show each tick', ...(COUNTERS_ON ? ['An Unholy counterspell ends it'] : [])], true),
            status('blessed', 'Blessed', 'Your next direct hit does more damage.', [], ['Used up by that hit'], true),
            status('guard', 'Guarded', 'Every hit you take does less damage.', [], [ONE], true),
          ]
        : []),
    ],
  },
]

const cats = (): Cat[] => [
  { id: 'basics', name: 'Basics', color: '#ffd24d', pic: '/hands/asl-five.png', groups: basics() },
  { id: 'elementalist', name: 'Elementalist', color: CLASS_META.elementalist.color, pic: CLASS_META.elementalist.sign, groups: ELEMENTALIST },
  { id: 'summoner', name: 'Summoner', color: CLASS_META.summoner.color, pic: CLASS_META.summoner.sign, groups: SUMMONER },
  { id: 'enchanter', name: 'Runesmith', color: CLASS_META.enchanter.color, pic: CLASS_META.enchanter.sign, groups: ENCHANTER },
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
  <span className="tm-cost" role="img" aria-label={c.steps ? `Costs ${pipText(c.steps)}` : 'Full power'}>
    {payers(c)?.map((l) => <PowerChip key={l} sign={signImg(l)} name={signLabel(l)} color={chargeInfo(l).color} pips={pips} />) ?? <PowerChip name="Parry" color="#e8f2ff" pips={pips} />}
  </span>
)

/** Where the element map puts each element and combo, in % of its box. Fire mixes with all four, so it's in the middle;
 *  the other two pairs are the top and bottom edges. */
const MAP_EL: Record<string, [number, number]> = { W: [14, 13], L: [86, 13], I: [14, 87], E: [86, 87], F: [50, 50] }
const MAP_COMBO: Record<string, [x: number, y: number, name: string]> = {
  storm: [50, 11, 'Storm'], steam: [31, 31, 'Steam'], plasma: [69, 31, 'Plasma'], thermal: [30, 69, 'Thermal'], magma: [70, 69, 'Magma'], glacier: [50, 88, 'Glacier'],
}
const comboId = (c: Card) => Object.keys(MAP_COMBO).find((k) => COMBO_SHAPE[k] === c.shape)
const spot = ([x, y]: readonly [number, number, ...unknown[]]) => ({ left: `${x}%`, top: `${y}%` })

/** The combos as a map: five elements, with a line and a button for each pair that mixes. */
const ComboMap = memo(function ComboMap({ cards, on, onPick }: { cards: Card[]; on?: string; onPick: (name: string) => void }) {
  return (
    <div className="tm-map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {cards.map((c) => {
          const [a, b] = payers(c)!.map((l) => MAP_EL[l])
          return <line key={c.name} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c.color} />
        })}
      </svg>
      {Object.entries(MAP_EL).map(([l, at]) => (
        <span key={l} className="tm-el" style={{ ...vars({ '--c': ELEMENTS[l].color }), ...spot(at) }}>
          <Hand src={picOf(l)} />
          {ELEMENTS[l].name}
        </span>
      ))}
      {cards.map((c) => {
        const at = MAP_COMBO[comboId(c)!]
        return (
          <button key={c.name} className={`tm-combo ${on === c.name ? 'on' : ''}`} style={{ ...vars({ '--c': c.color! }), ...spot(at) }} aria-pressed={on === c.name} aria-label={`${c.name}: ${payers(c)!.map((l) => ELEMENTS[l].name).join(' and ')}`} onClick={() => onPick(c.name)}>
            <Shape shape={c.shape!} />
            {at[2]}
          </button>
        )
      })}
    </div>
  )
})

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
      {c.icon && <p className={`tm-side ${c.good ? 'good' : 'bad'}`}>{c.good ? 'Helps you' : 'Hurts you'}</p>}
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
                {pips(c.steps)}{c.signs && c.signs.length > 2 ? ' of both elements' : ''} <Cost c={c} pips={c.steps} />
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
              <h2>
                {g.sign && <Hand src={picOf(g.sign)} label={signLabel(g.sign)} />}
                {g.name}
              </h2>
              {g.map && <ComboMap cards={g.cards.filter(comboId)} on={wide ? c.name : undefined} onPick={pick} />}
              <div className={`tm-grid c${g.cols}`}>
                {(g.map ? g.cards.filter((x) => !comboId(x)) : g.cards).map((x) => (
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
