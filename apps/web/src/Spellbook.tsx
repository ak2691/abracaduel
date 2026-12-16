// The spellbook (Nov 25): How to cast + Spell Info in one book. One spell per page: the drawing and sign on the
// left, how to cast it and what it does on the right (a two-page spread on desktop, one page on a phone).
// Ribbons jump to chapters; arrows, swipes and arrow keys turn pages. Numbers come from combat.ts.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AEGIS_HP, AEGIS_BREAK, AEGIS_MS, GROUNDED_MS, TIDAL_WASH_CUTOFF, STATIC_CUTOFF, GLACIER_DMG, GLACIER_HP, GLACIER_MS, GRAVE, MAGMA, PLASMA, STEAM_HIT, STEAM_MS, STEAM_SOAK, STORM, SUNFIRE, THERMAL,
  TWILIGHT_MS, DOOM_DMG, DOOM_LIFT, BURN, CHILL, CHILL_MS, CHILL_HEAVY_MS, COUNTER_SILENCE_MS, FIZZLE_LOCK_MS, PRISON_CHILL,
  PRISON_SILENCE_MS, PUNCH, READY_LIFE_MS, STATIC_PULSES, QUAKE_CUTOFF, PARRY_MISS_MS, TWILIGHT_GUARD, TWILIGHT_EXPOSE, POWER_STEP, POWER_FLOOR, POWER_DECAY_MS, PARRY_WINDOWS, TIDAL_HEAL, LOB_PULL_MS, LOB_DMG, LOB_MIN_MS, LOB_FLY, SOAK,
  SIG_HIT, SCORCH_BONUS,
} from './combat'
import { COMBO, COMBO_CHARGES, COMBO_MIX, COMBO_SHAPE, COMBOS_ON, COUNTERS_ON, MAGIC_ON, ELEMENTS, SIGNATURE } from './spells'
import { ENCH, ENCHANTER_CHARGES, ENCHANTER_SHAPE, type EnchanterId, BITE, BLAST, BREATH_CURVE, BREATH_MS, CADENCE_MS, DUST_DMG, DUST_HEAL, DUST_MAX, FADE, GEM_DMG, HIT_LOSS, INTERCEPT_MS, LINK, LIFE_DOT, LIFE_DRAIN, LIFE_HIT, LIFE_ORDER, LIFE_RALLY, PACK_MAX, PECK_DRAIN, PECK_HEAL_MULT, PECK_TICKS, STONE_BLOCK, STONE_THROW, SUMMON_CHARGES, STRIKE_MS, SUMMON_SHAPE, SUMMON_SIGN_DESC, SWOOP_LOCK_MS, signImg, type FamiliarId } from './classes'
import { SHAPE_PATHS, SHAPE_STARTS } from './shapePaths'
import { loadDrawHand } from './settings'
import { PageTop } from './HomeCorner'
import { iconPath, type RowIcon } from './statusIcons'

const s = (ms: number) => `${ms / 1000} s`
const ATTACK_ELS = ['F', 'I', 'W', 'E', 'L']


const Shape = ({ shape, color, size = 150 }: { shape: string; color?: string; size?: number }) => (
  <svg className="book-shape" viewBox="-2 -2 44 44" width={size} height={size} style={{ color }} aria-hidden>
    <path d={SHAPE_PATHS[shape]} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx={SHAPE_STARTS[shape][0]} cy={SHAPE_STARTS[shape][1]} r="2.6" fill="#ffd24d" stroke="#1d1b2e" strokeWidth="1" />
  </svg>
)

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
 *  in the 3D arena (plans/3d-arena.md); here it's a chip on the spell's page. Keyed "element:shape" or combo id. */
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


/** ASL "5" (open hand) and "1" (pointing), cut from the public-domain Gallaudet sheet on Wikimedia (public/hands). */
const Hand = ({ kind, flip, size = 76 }: { kind: 'open' | 'point'; flip?: boolean; size?: number }) => (
  <img className="book-hand" src={kind === "open" ? "/hands/asl-five.png" : "/hands/asl-one.png"} alt="" style={{ width: size, height: size * 1.33, transform: flip ? 'scaleX(-1)' : undefined }} />
)
/** Read when a page is shown, so changing the draw hand in Settings takes effect. Pictures are as the camera
 *  shows you (mirrored): drawing right, the signing hand is on the left and unflipped. */
const isDrawRight = () => loadDrawHand() === 'right'

/** Super: the open hand pulls back (smaller), holds while a ring fills, then pushes forward. */
export const SlowArt = () => (
  <div className="book-slow" style={{ color: ELEMENTS.E.color }}>
    <span className="book-slow-hand">
      <Hand kind="open" flip={!isDrawRight()} size={110} />
    </span>
    <svg className="book-slow-ring" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="17" pathLength={1} />
    </svg>
  </div>
)



/** A status as the fight shows it: its icon (red edge bad, green good), one effect line, then labeled numbers
 *  (stat-line style, like a MOBA tooltip: plans/ and memory "text style"). */
type StatusInfo = { icon: RowIcon; name: string; effect: string; stats: string[]; good?: boolean }
const PCT = 'The number on the icon is its %'
const ONE = 'A new one replaces the old one'
/** Statuses only Angelic, Unholy and their combos give. */
const MAGIC_ICONS = ['doom', 'exposed', 'noHeal', 'regen', 'aegis', 'blessed', 'guard', 'shroud']
const ALL_GROUPS: { name: string; rows: StatusInfo[] }[] = [
  {
    name: 'Damage',
    rows: [
      { icon: 'burn', name: 'Burning', effect: 'Takes damage every 0.5 s.', stats: ['The damage numbers show each tick', 'Several burns can run at once'] },
      { icon: 'chill', name: 'Chilled', effect: 'The next direct hit you take does more damage.', stats: [PCT, 'Used up by that hit', 'A weaker chill never replaces a stronger one'] },
    ],
  },
  {
    name: 'Pulses',
    rows: [
      { icon: 'static', name: 'Static', effect: "Throwing while it's on fizzles your spell.", stats: ['Switches on and off', "The icon dims while it's off"] },
      { icon: 'storm', name: 'Storm', effect: `Static that hurts: ${STORM.pulse} damage each time it's on.`, stats: [`Throwing while it's on fizzles and costs ${STORM.zap}`] },
    ],
  },
  {
    name: "Can't act",
    rows: [
      ...(!COUNTERS_ON ? [] : [{ icon: 'silenced' as const, name: 'Stunned', effect: "Can't draw or charge. Charge lost. Ends when you're hit.", stats: [`Up to ${s(COUNTER_SILENCE_MS)}`] }]),
      { icon: 'silenced', name: 'Frozen', effect: "Can't draw or charge.", stats: [s(PRISON_SILENCE_MS)] },
    ],
  },
  {
    name: 'Your mistakes',
    rows: [
      { icon: 'fizzled', name: 'Fizzled', effect: "Can't throw. Charge lost. Comes from a bad drawing or a late throw.", stats: [s(FIZZLE_LOCK_MS)] },
      { icon: 'staggered', name: 'Staggered', effect: "Can't throw or parry. Comes from a missed parry.", stats: [s(PARRY_MISS_MS)] },
    ],
  },
  {
    name: 'Curses',
    rows: [
      { icon: 'doom', name: 'Doomed', effect: `Take ${DOOM_DMG} damage when it runs out.`, stats: ['The number on the icon is the seconds left', `Lift it: throw a spell at ${DOOM_LIFT * 100}%+ power`] },
      { icon: 'grounded', name: 'Grounded', effect: 'Your power stops coming back.', stats: ['A longer one replaces a shorter one'] },
      { icon: 'soaked', name: 'Soaked', effect: 'The next Lightning hit you take does more damage.', stats: [PCT, 'Used up by that hit'] },
      { icon: 'exposed', name: 'Exposed', effect: 'Every hit you take does more damage.', stats: [PCT, ONE] },
      { icon: 'dust', name: 'Dusted', effect: "The Summoner's next hit does more and heals them.", stats: ['The number on the icon is how much dust', 'Parry any of their attacks to clear it'] },
      { icon: 'fog', name: 'Fogged', effect: 'Your attacks miss.', stats: ['The number on the icon is the damage it can still block'] },
      { icon: 'noHeal', name: 'No healing', effect: "You can't heal, and an Aegis stores nothing.", stats: ['A Heal clears it but heals nothing'] },
    ],
  },
  {
    name: 'Buffs',
    rows: [
      { icon: 'regen', name: 'Regenerating', effect: 'Heals you every 0.5 s.', stats: ['The heal numbers show each tick', ...(COUNTERS_ON ? ['An Unholy counterspell ends it'] : [])], good: true },
      { icon: 'aegis', name: 'Aegis', effect: `Takes the damage you take, burns and curses included, and fires it back.`, stats: ['The number on the icon is the damage it holds', `Holds up to ${AEGIS_HP}`, `Breaks at ${AEGIS_BREAK} taken: nothing comes back`, `Fires after ${s(AEGIS_MS)}, or push with no spell ready`, ...(COUNTERS_ON ? ['An Unholy counterspell shatters it onto you'] : [])], good: true },
      { icon: 'blessed', name: 'Blessed', effect: 'Your next direct hit does more damage.', stats: [PCT, 'Used up by that hit'], good: true },
      { icon: 'guard', name: 'Guarded', effect: 'Every hit you take does less damage.', stats: [PCT, ONE], good: true },
      { icon: 'shroud', name: 'Shrouded', effect: "They can't see your charge, drawing, statuses or HP.", stats: [], good: true },
    ],
  },
]
const GROUPS = MAGIC_ON ? ALL_GROUPS : ALL_GROUPS.map((g) => ({ ...g, rows: g.rows.filter((r) => !MAGIC_ICONS.includes(r.icon)) })).filter((g) => g.rows.length)
/** Every status on one page: its icons as the fight shows them (tap one to read it below). The lockouts share
 *  one symbol in a fight, so they share one icon here too, and its entry lists every cause. */
const LOCKOUTS = GROUPS.filter((g) => g.name === "Can't act" || g.name === 'Your mistakes').flatMap((g) => g.rows)
type Entry = { key: string; icon: RowIcon; good?: boolean; group: string; rows: StatusInfo[]; compact?: boolean }
const ENTRIES: Entry[] = GROUPS.flatMap((g): Entry[] =>
  g.name === 'Your mistakes'
    ? []
    : g.name === "Can't act"
      ? [{ key: 'lockouts', icon: 'silenced', group: "Can't act", rows: LOCKOUTS, compact: true }]
      : g.rows.map((r) => ({ key: r.name, icon: r.icon, good: r.good, group: g.name, rows: [r] })),
)
function StatusSpread({ ch }: { ch: { name: string; color: string } }) {
  const [k, setK] = useState(0)
  const e = ENTRIES[Math.min(k, ENTRIES.length - 1)]
  const one = e.rows.length === 1 ? e.rows[0] : null
  return (
    <>
      <div className="book-leaf left status-left">
        <span className="book-chapter" style={{ background: ch.color }}>{ch.name}</span>
        <div className="book-status-list" onPointerDown={(ev) => ev.stopPropagation()} onPointerUp={(ev) => ev.stopPropagation()}>
          <div className="book-status-grid" role="tablist" aria-label="Statuses">
            {ENTRIES.map((x, j) => (
              <button key={x.key} role="tab" aria-selected={j === k} aria-label={x.rows.length > 1 ? x.group : x.rows[0].name} className={j === k ? 'on' : ''} onClick={() => setK(j)}>
                <span className={`st-icon ${x.good ? 'good' : 'bad'}`}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={iconPath(x.icon)} />
                  </svg>
                </span>
              </button>
            ))}
          </div>
          <small className="book-status-note">Shown under each health bar. Red edge hurts you, green helps. Tap one to read it.</small>
        </div>
      </div>
      <div className="book-leaf right status-right" role="tabpanel">
        {one && <small className="book-status-group">{e.group}</small>}
        <h2>{one ? one.name : e.group}</h2>
        {one ? (
          <>
            <p className="book-how">{one.effect}</p>
            <div className="book-chips">
              {one.stats.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          </>
        ) : (
          <ul className="book-lockouts">
            {e.rows.map((r) => (
              <li key={r.name}>
                <b>
                  {r.name} <em>{r.stats[0]}</em>
                </b>
                <small>
                  {r.effect}
                </small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

const FAMILIAR_DOES: Record<FamiliarId, string> = {
  wolf: `Bites every ${s(CADENCE_MS.wolf)}. Each bite that lands makes the next one harder; a parry starts it over. Order: bites now. Linked: the other familiar out acts ${LINK.wolf * 100}% more often.`,
  dragon: `Breathes in for ${s(BREATH_MS)}, then blasts. Order: blasts now, but early is weak: half a breath does ${Math.round(0.5 ** BREATH_CURVE * 100)}% of the damage. Tougher than the others: damage you take costs it ${HIT_LOSS.dragon! * 100}% as much life, and it fades ${Math.round((1 - FADE.dragon!) * 100)}% slower. Linked: gives nothing, it's strong enough alone.`,
  golem: `Puts up a stone that takes ${STONE_BLOCK} off the next hit on you. Order: throws the stone, or puts one up. Linked: hits on you cost the other familiar out ${Math.round((1 - LINK.golem) * 100)}% less life.`,
  fairy: `Dusts them, up to ${DUST_MAX} times. Gems, ordered attacks, Golem stone or Dragon blast set it off: more damage, and it heals you. Their parry clears it. Order: adds 1 dust now. Fades ${Math.round((1 - FADE.fairy!) * 100)}% slower than the others. Linked: the other familiar out fades ${Math.round((1 - LINK.fairy) * 100)}% slower, and its attacks set off dust without an order.`,
  raven: `Pecks, draining ${PECK_DRAIN * 100}% of all their power each second and cutting their healing by ${(1 - PECK_HEAL_MULT) * 100}% for ${PECK_TICKS} s. Order: cancels the spell they're drawing or holding, but only once its ring shows. Before that, it just pecks. Linked: each attack from the other familiar out brings its ring back ${s(LINK.raven)} sooner.`,
}
const FAMILIAR_STATS: Record<FamiliarId, [string, string][]> = {
  wolf: [['Bites', `${BITE.join(', then ')}`], ['Every', s(CADENCE_MS.wolf)]],
  dragon: [['Blast', `Up to ${BLAST}`], ['Breath', s(BREATH_MS)]],
  golem: [['Stone', `-${STONE_BLOCK} off the next hit`], ['Thrown', `${STONE_THROW} damage`]],
  fairy: [['Each dust', `+${DUST_DMG} damage, +${DUST_HEAL} HP`], ['Most dust', `${DUST_MAX}`]],
  raven: [['Cancel lock', s(SWOOP_LOCK_MS)], ['Ready every', s(STRIKE_MS)]],
}
/** Dec 16 rebuild: one book in the middle of the page, a category list beside it (across the top on a phone),
 *  and every spell of the open category as a card: its sign, its drawing, one effect line, then labelled numbers.
 *  Copies the tutorial's Spellbook look (white sign tiles, title font). Numbers come from the game code. */
type Card = { name: string; color?: string; signs?: string[]; shape?: string; move?: string; how?: string; does: string; stats?: [string, string][] }
type Cat = { id: string; name: string; color: string; sign: string; cards: Card[]; extra?: ReactNode }

const drawSide = () => (isDrawRight() ? 'right' : 'left')
const signSide = () => (isDrawRight() ? 'left' : 'right')
const ELEM_NAME: Record<string, string> = { F: 'Fire', I: 'Ice', W: 'Water', E: 'Earth', L: 'Lightning' }
const sec = (ms: number) => `${ms / 1000} s`
const pct = (x: number) => `${Math.round(x * 100)}%`

const basics = (): Card[] => [
  { name: 'Your two hands', signs: ['F'], shape: 'line', does: `Your ${signSide()} hand signs, your ${drawSide()} hand draws. Swap them in Settings.`, stats: [['Camera', 'Both hands in view, palms facing it']] },
  { name: 'Sign', signs: ['F'], does: "Make a spell's hand sign and hold it. Your hand glows in that spell's colour while it's charged.", stats: [['Drop it', 'Open all five fingers and hold']] },
  { name: 'Draw', shape: 'h', does: "Keep the sign up and trace the spell's shape in the air with your other index finger. Any start and direction works.", stats: [['Yellow dot', 'One place to start']] },
  { name: 'Cast', signs: ['FIVE'], does: "Open your signing hand to a 5, then move it quickly. A slow drift doesn't count.", stats: [['Push', 'Toward the camera'], ['Pull', 'Back, away from it'], ['Drop', 'Straight down'], ['Lift', 'Straight up'], ['Time to cast', `${s(READY_LIFE_MS)} after drawing, or it fizzles`]] },
  { name: 'Super', signs: ['FIVE'], move: 'Pull, hold, push', does: 'With a heavy or bigger attack ready, pull back, hold, then push. The longer you hold, the harder and slower it flies.', stats: [['Hold', `${s(LOB_MIN_MS)} to ${s(LOB_PULL_MS)}`], ['Damage', `Up to ${LOB_DMG}×`], ['Flight', `Up to ${LOB_FLY}× slower`], ['Parried', 'Goes back without the extra damage']] },
  { name: 'Pick a target', signs: ['FIVE'], does: "Against two foes, move your open hand into the left or right part of the camera before you cast. That side's foe gets hit." },
  { name: 'Power', does: 'Every sign has its own power, and so does your parry. Casting lowers it and it comes back over time. Lower power hits softer and gives weaker effects.', stats: [['Light attack', `-${POWER_STEP * 50}%`], ['Any other cast or a parry', `-${POWER_STEP * 100}%`], ['Lowest', `${POWER_FLOOR * 100}%`], ['Comes back', `+${POWER_STEP * 100}% every ${s(POWER_DECAY_MS)}`]] },
]

const ELEMENTALIST: Card[] = [
  ...ATTACK_ELS.flatMap((el): Card[] => [
    { name: `${ELEM_NAME[el]} light`, color: ELEMENTS[el].color, signs: [el], shape: 'line', does: ATTACK_DOES[el](0), stats: [['Damage', `${PUNCH[el][0]}`], ['Speed', 'Fast'], ...cutStat(`${el}:line`)] },
    { name: `${ELEM_NAME[el]} heavy`, color: ELEMENTS[el].color, signs: [el], shape: 'h', does: ATTACK_DOES[el](1), stats: [['Damage', `${PUNCH[el][1]}`], ['Speed', 'Slower'], ...cutStat(`${el}:h`)] },
    { name: SIGS[el].name, color: ELEMENTS[el].color, signs: [el], shape: SIGNATURE[el], does: SIGS[el].does, stats: [['Damage', `${SIGS[el].dmg}`], ...cutStat(`${el}:${SIGNATURE[el]}`)] },
  ]),
  { name: 'Slow or fast heavy', color: ELEMENTS.F.color, signs: ['F'], shape: 'h', move: 'Lift or drop', does: "Lift your open hand to throw a heavy slowly, or drop it to snap it out fast. Mixing them breaks the foe's parry timing." },
  ...(COMBOS_ON
    ? Object.keys(COMBO_SHAPE).map((c): Card => ({ name: COMBO_CHARGES[c].name, color: COMBO_CHARGES[c].color, signs: [COMBO, ...COMBO_MIX[c]], shape: COMBO_SHAPE[c], does: COMBO_DOES[c].does, stats: [...(COMBO_DOES[c].dmg ? [['Damage', `${COMBO_DOES[c].dmg}`] as [string, string]] : []), ...cutStat(c)] }))
    : []),
]

const SUMMONER: Card[] = [
  { name: 'Familiars', color: SUMMON_CHARGES.wolf.color, signs: ['wolf'], does: 'Sign a familiar and draw its shape to call it. It fights on its own timer. Sign it again and draw a line to give it an order.', stats: [['Out at once', `${PACK_MAX}`], ['Life lost', `${Math.round(LIFE_DRAIN * 100)}% a second`], ['Each hit on you', `-${LIFE_HIT * 100}% life, ${LIFE_DOT * 100}% per tick`], ['Each order', `-${LIFE_ORDER * 100}% life`], ['A third call', 'Replaces the one with the least life'], ['Two out', 'Linked: each helps the other']] },
  ...(Object.keys(SUMMON_SHAPE) as FamiliarId[]).map((id): Card => ({ name: SUMMON_CHARGES[id].name, color: SUMMON_CHARGES[id].color, signs: [id], shape: SUMMON_SHAPE[id], how: `${SUMMON_SIGN_DESC[id].name} sign, then this shape`, does: FAMILIAR_DOES[id], stats: FAMILIAR_STATS[id] })),
  { name: 'Rally', color: SUMMON_CHARGES.pack.color, signs: ['pack'], shape: 'line', move: 'Push', does: 'Every familiar out acts now. Each empty slot throws a gem instead.', stats: [['Cost', `${LIFE_RALLY * 100}% life per familiar`], ['Gem', `${GEM_DMG} damage`]] },
  { name: 'Intercept', color: SUMMON_CHARGES.pack.color, signs: ['pack'], shape: 'line', move: 'Pull', does: 'Your familiars stand in front of you and take the next direct hit instead of you.', stats: [['Lasts', `Up to ${s(INTERCEPT_MS)}, less at lower power`]] },
]

const rune = (id: EnchanterId) => ({ color: ENCHANTER_CHARGES[id].color, signs: [id], shape: ENCHANTER_SHAPE[id] })
const ENCHANTER: Card[] = [
  { name: 'Push curses, pull buffs', color: ENCHANTER_CHARGES.veil.color, signs: ['veil'], does: 'Each rune has two spells. Push it at the foe for damage and a curse, or pull it back for a buff on you.', stats: [['Curses', 'Count toward Execute'], ['Their clean parry', 'Shakes off one curse']] },
  { name: 'Light Hex', color: ENCHANTER_CHARGES.blight.color, signs: ['blight'], shape: 'line', move: 'Push', how: 'Any rune, then a line', does: 'A fast poke. Each one that lands grows a planted Hex Bomb.', stats: [['Damage', `${ENCH.LIGHT_DMG}`], ['Hex Bomb', `+${ENCH.BOMB_PER_HIT}`]] },
  { name: 'Blight', ...rune('blight'), move: 'Push', does: 'Poisons them and halves their healing.', stats: [['Damage', `${ENCH.BLIGHT_HIT}`], ['Poison', `${ENCH.BLIGHT_TICK * ENCH.BLIGHT_TICKS} over ${sec(ENCH.BLIGHT_MS)}`], ['Healing cut', pct(1 - ENCH.BLIGHT_HEAL)]] },
  { name: 'Siphon', ...rune('blight'), move: 'Pull', does: 'Your hits heal you for part of their damage.', stats: [['Heals', `${pct(ENCH.SIPHON_PCT)} of damage dealt`], ['Lasts', sec(ENCH.SIPHON_MS)]] },
  { name: 'Expose', ...rune('ward'), move: 'Push', does: 'They take more damage from everything.', stats: [['Damage', `${ENCH.EXPOSE_HIT}`], ['Damage taken', `+${pct(ENCH.EXPOSE_MULT - 1)}`], ['Lasts', sec(ENCH.EXPOSE_MS)]] },
  { name: 'Aegis', ...rune('ward'), move: 'Pull', does: 'A shield that soaks the hits you take, then fires them back at the foe.', stats: [['Lasts', sec(ENCH.AEGIS_MS)], ['Breaks at', `${ENCH.AEGIS_BREAK} damage`], ['Again after', sec(ENCH.AEGIS_MS + ENCH.AEGIS_CD)]] },
  { name: 'Doom', ...rune('time'), move: 'Push', does: 'A clock over them. They take the hit unless they cast a strong spell before it runs out.', stats: [['Damage', `${ENCH.DOOM_DMG}`], ['Clock', sec(ENCH.DOOM_MS)], ['Lifted by', `A cast at ${pct(DOOM_LIFT)}+ power`]] },
  { name: 'Hasten', ...rune('time'), move: 'Pull', does: 'Moves every timer and poison on them forward at once.', stats: [['Skips', sec(ENCH.HASTEN_MS)]] },
  { name: 'Hex Bomb', ...rune('fury'), move: 'Push', does: 'Plants a bomb that pops when its time runs out. Every hit you land first makes it bigger. If they parry the pop, it hits you.', stats: [['Damage', `${ENCH.BOMB_HIT}`], ['Bomb', `${ENCH.BOMB_BASE}, +${ENCH.BOMB_PER_HIT} per hit`], ['Pops after', sec(ENCH.BOMB_MS)]] },
  { name: 'Blood Rage', ...rune('fury'), move: 'Pull', does: 'Pay health to hit harder.', stats: [['Cost', `${ENCH.RAGE_COST} HP`], ['Damage', `+${pct(ENCH.RAGE_MULT - 1)}`], ['Lasts', sec(ENCH.RAGE_MS)]] },
  { name: 'Jinx', ...rune('veil'), move: 'Push', does: 'Weakens all their hits and drains the charge they hold.', stats: [['Damage', `${ENCH.JINX_HIT}`], ['Their hits', `-${pct(1 - ENCH.JINX_CUT)}`], ['Charge drained', pct(ENCH.JINX_DRAIN)], ['Lasts', sec(ENCH.JINX_MS)]] },
  { name: 'Shroud', ...rune('veil'), move: 'Pull', does: 'Hides your health, charges and drawings from them.', stats: [['Lasts', sec(ENCH.SHROUD_MS)]] },
  { name: 'Execute', ...rune('verdict'), move: 'Push', does: 'A finisher that grows with every curse on them, and splashes onto their familiars.', stats: [['Damage', `${ENCH.EXEC_BASE}, +${ENCH.EXEC_PER_CURSE} per curse`], ['Curses', 'Blight, Expose, Jinx, a Hex Bomb, Doom'], ['Familiars', `${pct(ENCH.EXEC_PACK)} of it`]] },
  { name: 'Purge', ...rune('verdict'), move: 'Pull', does: 'Clears the curses on you and powers up your next hit.', stats: [['Next hit', `+${ENCH.PURGE_BASE}, +${ENCH.PURGE_PER_DEBUFF} per curse cleared`], ['Lasts', sec(ENCH.PURGE_MS)]] },
  { name: 'Detonate', color: ENCHANTER_CHARGES.verdict.color, signs: ['verdict'], shape: 'line', move: 'Drop', does: 'Sets off your Hex Bomb now, before they can time a parry.' },
  { name: 'Their familiars', color: ENCHANTER_CHARGES.blight.color, does: 'While you have a curse on them, their familiars fade faster.', stats: [['Fading', `${ENCH.CURSE_PACK_FADE}× faster`]] },
]

const DEFENSE: Card[] = [
  { name: 'Parry', signs: ['FIVE', 'FIVE'], move: 'Push both', does: 'Push both open hands at the camera just before a spell hits. It flies back at whoever threw it. Every class can parry.', stats: [['Light', `Last ${PARRY_WINDOWS.light} ms`], ['Heavy', `Last ${PARRY_WINDOWS.heavy} ms`], ['Signature', `Last ${PARRY_WINDOWS.signature} ms`], ['Spells landing together', 'One push catches them all']] },
  { name: 'Parry costs', signs: ['FIVE', 'FIVE'], does: 'Parrying drops whatever you were casting. Each push, hit or miss, lowers your parry power: a weak parry sends less back and lets the rest hit you.', stats: [['Power', `-${POWER_STEP * 100}% per push`], ['Miss', `Staggered ${s(PARRY_MISS_MS)}`], ['Sent back again', 'Half power, then it breaks']] },
  { name: 'The ring', does: "A ring shows around a spell flying at you. Just before it lands, the ring around your wizard turns white: that's the moment to push. Training shows a parry timer too." },
  { name: 'Elementalist', color: ELEMENTS.F.color, signs: ['F'], does: 'Defends with the parry alone, and every parry also deals the damage back. Frozen Prison, Earthquake and Thunderbolt stop their casts.' },
  { name: 'Summoner', color: SUMMON_CHARGES.golem.color, signs: ['golem'], does: "Familiars defend too. The Golem's stone softens the next hit, and Intercept has the pack take the next hit for you.", stats: [['Golem stone', `-${STONE_BLOCK} damage`], ['Intercept', `Up to ${s(INTERCEPT_MS)}`]] },
  { name: 'Enchanter', color: ENCHANTER_CHARGES.ward.color, signs: ['ward'], does: 'Aegis soaks the hits you take and fires them back. Purge clears the curses on you.', stats: [['Aegis', `${sec(ENCH.AEGIS_MS)}, breaks at ${ENCH.AEGIS_BREAK}`]] },
  { name: 'Against a Summoner', color: SUMMON_CHARGES.fairy.color, signs: ['fairy'], does: "Parrying their attacks shakes off Fairy dust and starts a Wolf's bites over. Hitting the Summoner wears all their familiars down." },
  { name: 'Against an Enchanter', color: ENCHANTER_CHARGES.blight.color, signs: ['blight'], does: 'A clean parry of any Enchanter spell shakes off one curse: Expose first, then Blight, then Jinx. Lift Doom with a strong cast, and parry a Hex Bomb as it pops.' },
]

const CATS = (): Cat[] => [
  { id: 'basics', name: 'Basics', color: '#ffd24d', sign: 'FIVE', cards: basics() },
  { id: 'elementalist', name: 'Elementalist', color: '#ff8a4a', sign: 'F', cards: ELEMENTALIST },
  { id: 'summoner', name: 'Summoner', color: '#9a86ff', sign: 'wolf', cards: SUMMONER },
  { id: 'enchanter', name: 'Enchanter', color: '#7be06b', sign: 'blight', cards: ENCHANTER },
  { id: 'defense', name: 'Defense', color: '#8fd8ff', sign: 'FIVE', cards: DEFENSE },
  { id: 'status', name: 'Statuses', color: '#b197fc', sign: 'E', cards: [], extra: <StatusSpread ch={{ name: 'Statuses', color: '#b197fc' }} /> },
]

const picOf = (l: string) => (l === 'FIVE' ? '/hands/asl-five.png' : signImg(l))
const signLabel = (l: string) => (l === 'FIVE' ? 'Open hand' : SUMMON_SIGN_DESC[l]?.name ?? `ASL ${l}`)

const SpellCard = ({ c, color }: { c: Card; color: string }) => (
  <article className="sbk-card" style={{ '--c': c.color ?? color } as React.CSSProperties}>
    {(!!c.signs?.length || c.shape) && (
      <div className="sbk-pics">
        {c.signs?.map((l, i) => <img key={i} className="sbk-sign" src={picOf(l)} alt={signLabel(l)} />)}
        {c.shape && <span className="sbk-shape"><Shape shape={c.shape} color={c.color ?? color} size={58} /></span>}
      </div>
    )}
    <div className="sbk-txt">
      <h3>
        {c.name}
        {c.move && <span className="sbk-move">{c.move}</span>}
      </h3>
      {c.how && <p className="sbk-how">{c.how}</p>}
      <p>{c.does}</p>
      {!!c.stats?.length && (
        <dl>
          {c.stats.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  </article>
)

let lastCat = 'basics' // the book opens where you left it (this visit)
/** `inMatch`: opened from the in-match menu, as an overlay over the fight, with Back instead of Home. */
export function Spellbook({ onHome, inMatch }: { onHome: () => void; inMatch?: boolean }) {
  const [cat, setCatState] = useState(lastCat)
  const setCat = (id: string) => {
    lastCat = id
    setCatState(id)
  }
  const cats = CATS()
  const c = cats.find((x) => x.id === cat) ?? cats[0]
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
  }, [cat])
  return (
    <main className={`page info-page sbk-page ${inMatch ? 'in-match' : ''}`}>
      <PageTop low crumb="Spellbook" color="#bfeaff" onBack={onHome} back={inMatch ? 'Back' : 'Home'} />
      <div className="sbk-box">
        <nav className="sbk-cats" aria-label="Categories">
          {cats.map((x) => (
            <button key={x.id} className={x.id === cat ? 'on' : ''} style={{ '--c': x.color } as React.CSSProperties} onClick={() => setCat(x.id)}>
              <img src={picOf(x.sign)} alt="" />
              <b>{x.name}</b>
            </button>
          ))}
        </nav>
        <div className="sbk-body" ref={body} style={{ '--c': c.color } as React.CSSProperties}>
          <h2>{c.name}</h2>
          {c.cards.map((card) => <SpellCard key={card.name} c={card} color={c.color} />)}
          {c.extra && <div className="sbk-extra">{c.extra}</div>}
        </div>
      </div>
    </main>
  )
}
