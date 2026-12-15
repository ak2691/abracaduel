// The spellbook (Nov 25): How to cast + Spell Info in one book. One spell per page: the drawing and sign on the
// left, how to cast it and what it does on the right (a two-page spread on desktop, one page on a phone).
// Ribbons jump to chapters; arrows, swipes and arrow keys turn pages. Numbers come from combat.ts.
import { BeatWheel } from './BeatWheel'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  HEAL, REGEN, AEGIS_HP, AEGIS_BREAK, AEGIS_MS, GROUNDED_MS, COUNTER_DRAIN, TIDAL_WASH_CUTOFF, STATIC_CUTOFF, GLACIER_DMG, GLACIER_HP, GLACIER_MS, GRAVE, MAGMA, PLASMA, STEAM_HIT, STEAM_MS, STEAM_SOAK, STORM, SUNFIRE, THERMAL,
  TWILIGHT_MS, DOOM_DMG, DOOM_MS, DOOM_LIFT, SHROUD_MS, EXECUTE, BURN, CHILL, CHILL_MS, CHILL_HEAVY_MS, COUNTER_SILENCE_MS, FIZZLE_LOCK_MS, PRISON_CHILL,
  PRISON_SILENCE_MS, PUNCH, READY_LIFE_MS, STATIC_PULSES, COUNTER_CUTOFF, QUAKE_CUTOFF, COUNTER_CHIP, PARRY_MISS_MS, TWILIGHT_GUARD, TWILIGHT_EXPOSE, POWER_STEP, POWER_FLOOR, POWER_DECAY_MS, PARRY_WINDOWS, TIDAL_HEAL, LOB_PULL_MS, LOB_DMG, LOB_MIN_MS, LOB_FLY, LOB_PARRY_MS, SOAK, BLESS,
  SIG_HIT, SCORCH_BONUS,
} from './combat'
import { COMBO, COMBO_CHARGES, COMBO_MIX, COMBO_SHAPE, COMBOS_ON, COUNTER, COUNTERS_ON, MAGIC_ON, ELEMENTS, SIGNATURE } from './spells'
import { BITE, BLAST, BREATH_CURVE, BREATH_MS, CADENCE_MS, DUST_DMG, DUST_HEAL, DUST_MAX, FADE, GEM_DMG, HIT_LOSS, INTERCEPT_MS, LINK, LIFE_DOT, LIFE_DRAIN, LIFE_HIT, LIFE_ORDER, LIFE_RALLY, PACK_MAX, PECK_DRAIN, PECK_HEAL_MULT, PECK_TICKS, STONE_BLOCK, STONE_THROW, SUMMON_CHARGES, STRIKE_MS, SUMMON_SHAPE, SUMMON_SIGN_DESC, SWOOP_LOCK_MS, signImg, type FamiliarId } from './classes'
import { SHAPE_PATHS, SHAPE_STARTS } from './shapePaths'
import { loadDrawHand } from './settings'
import { Chevron, PageTop } from './HomeCorner'
import { iconPath, type RowIcon } from './statusIcons'

const s = (ms: number) => `${ms / 1000} s`
const ATTACK_ELS = ['F', 'I', 'W', 'E', 'L']

type Page = {
  ch: string // chapter id
  title: string
  color?: string
  art: ReactNode
  how: string // how to cast / use it
  does: string // what it does
  chips?: string[]
  spread?: (ch: { name: string; color: string }) => ReactNode // a page that draws both leaves itself (Statuses)
}

const Sign = ({ l, size = 64 }: { l: string; size?: number }) => <img className="book-sign" src={signImg(l)} alt={SUMMON_SIGN_DESC[l]?.name ?? `ASL ${l}`} style={{ width: size, height: size }} />
const Shape = ({ shape, color, size = 150 }: { shape: string; color?: string; size?: number }) => (
  <svg className="book-shape" viewBox="-2 -2 44 44" width={size} height={size} style={{ color }} aria-hidden>
    <path d={SHAPE_PATHS[shape]} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx={SHAPE_STARTS[shape][0]} cy={SHAPE_STARTS[shape][1]} r="2.6" fill="#ffd24d" stroke="#1d1b2e" strokeWidth="1" />
  </svg>
)
const SignShape = ({ signs, shape, color }: { signs: string[]; shape: string; color?: string }) => (
  <div className="book-art">
    <Shape shape={shape} color={color} />
    <div className="book-signs">
      {signs.map((l, i) => (
        <span key={i}>
          {i > 0 && <b>+</b>}
          <Sign l={l} size={signs.length > 1 ? 48 : 64} />
        </span>
      ))}
    </div>
  </div>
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
const cutChip = (key: string) => (CUTOFF_CHIPS[key] ? [CUTOFF_CHIPS[key]] : [])

const MAGIC: { el: 'A' | 'U'; shape: string; name: string; does: string; chips: string[] }[] = [
  { el: 'A', shape: 'star', name: 'Heal', does: `Heals you at once and Blesses you: your next direct hit within ${s(BLESS.ms)} does +${BLESS.bonus * 100}% damage. At 100% Angelic power, it also clears your curses. Under a Grave, it clears the Grave and heals nothing.`, chips: [`+${HEAL} HP`, `Blessed +${BLESS.bonus * 100}%`] },
  { el: 'A', shape: 'hourglass', name: 'Regen', does: `Heals you over 2.5 s, more than Heal.${COUNTERS_ON ? ' An Unholy counterspell ends it.' : ''}`, chips: [`+${REGEN.amount * REGEN.ticks} HP`, '2.5 s'] },
  { el: 'A', shape: 'aegis', name: 'Aegis', does: `Takes the damage you take, burns and curses included, so it doesn't hurt you, then fires what it holds back at them after ${s(AEGIS_MS)} (or sooner: push with no spell ready). Hit with ${AEGIS_BREAK} or more in all, it breaks and sends nothing.${COUNTERS_ON ? ' An Unholy counterspell shatters it onto you.' : ''}`, chips: [`Holds up to ${AEGIS_HP}`, `Breaks at ${AEGIS_BREAK}`, s(AEGIS_MS)] },
  { el: 'U', shape: 'scythe', name: 'Doom', does: `They take ${DOOM_DMG} unless they throw a spell at ${DOOM_LIFT * 100}%+ power within ${s(DOOM_MS)}.`, chips: [`${DOOM_DMG} dmg`, s(DOOM_MS)] },
  { el: 'U', shape: 'veil', name: 'Shroud', does: "Hides you from them: your charge, drawing, statuses and HP. They still see the spells you throw.", chips: [s(SHROUD_MS)] },
  { el: 'U', shape: 'blade', name: 'Execute', does: 'Double damage if they have a curse when it lands: burning, chilled, grounded, static, Doomed and more.', chips: [`${EXECUTE.base} dmg`, `${EXECUTE.cursed} cursed`] },
]

/** ASL "5" (open hand) and "1" (pointing), cut from the public-domain Gallaudet sheet on Wikimedia (public/hands). */
const Hand = ({ kind, flip, size = 76 }: { kind: 'open' | 'point'; flip?: boolean; size?: number }) => (
  <img className="book-hand" src={kind === "open" ? "/hands/asl-five.png" : "/hands/asl-one.png"} alt="" style={{ width: size, height: size * 1.33, transform: flip ? 'scaleX(-1)' : undefined }} />
)
/** Read when a page is shown, so changing the draw hand in Settings takes effect. Pictures are as the camera
 *  shows you (mirrored): drawing right, the signing hand is on the left and unflipped. */
const isDrawRight = () => loadDrawHand() === 'right'

/** Parry: the light-blue circle the camera view flashes around each palm when you push both hands. */
const parryArt = (
  <div className="book-parry">
    <span className="book-parry-hand"><span className="book-pusher"><Hand kind="open" size={92} /></span></span>
    <span className="book-parry-hand"><span className="book-pusher"><Hand kind="open" flip size={92} /></span></span>
  </div>
)
/** Throw: the signing hand opened to a 5 and pushed at the camera; the drawing hand smaller behind. */
const ThrowArt = () => {
  const r = isDrawRight()
  return (
    <div className="book-two-hands" style={{ flexDirection: r ? 'row' : 'row-reverse' }}>
      <div className="book-push-sign" style={{ color: ELEMENTS.F.color }}>
        <span className="book-pusher">
          <Hand kind="open" flip={!r} size={110} />
        </span>
        <span className="book-push-lines" aria-hidden />
      </div>
      <span className="book-back-hand">
        <Hand kind="point" flip={r} size={80} />
      </span>
    </div>
  )
}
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
/** Power: the same chips a fight shows on your status row (only elements below full power appear). */
const powerArt = (
  <div className="book-power-demo">
    <div className="power-chips">
      {[['F', 70], ['I', 40], ['W', 85]].map(([e, v]) => (
        <span key={e as string} style={{ '--el': ELEMENTS[e as string].color } as React.CSSProperties}>
          {e} {v}
        </span>
      ))}
    </div>
    <small>Power left, shown under your health bar. Elements at full power don't show.</small>
  </div>
)

/** Draw: the pointing hand with its fingertip on the H's yellow start dot. */
const DrawDemo = () => {
  const drawRight = isDrawRight()
  const box = 140
  const [sx, sy] = SHAPE_STARTS.h
  const dot = { x: `${((sx + 2) / 44) * 100}%`, y: `${((sy + 2) / 44) * 100}%` } // the drawing's viewBox is 44 wide
  return (
    <div className="book-draw-demo" style={{ width: box, height: box }}>
      <Shape shape="h" color={ELEMENTS.F.color} size={box} />
      <span className="book-fingertip" style={{ left: dot.x, top: dot.y, transform: drawRight ? 'scaleX(-1)' : undefined }}>
        <img src="/hands/asl-one.png" alt="" />
      </span>
    </div>
  )
}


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
const FAMILIAR_CHIPS: Record<FamiliarId, string[]> = {
  wolf: [`${BITE.join(' / ')} dmg`],
  dragon: [`${BLAST} dmg`],
  golem: [`Blocks ${STONE_BLOCK}`, `Throw ${STONE_THROW} dmg`],
  fairy: [`+${DUST_DMG} dmg each`, `+${DUST_HEAL} HP each`],
  raven: [`Cancel locks ${s(SWOOP_LOCK_MS)}`, `Ready every ${s(STRIKE_MS)}`],
}
const PAGES: Page[] = [
  { ch: 'basics', title: 'Charge', art: <div className="book-signs wrap">{[...ATTACK_ELS, ...(MAGIC_ON ? ['A', 'U'] : [])].map((l) => <span key={l} className="book-sign-cap" style={{ color: ELEMENTS[l].color }}><Sign l={l} size={68} /><small>{ELEMENTS[l].name}</small></span>)}</div>, how: 'Sign a letter with one hand and hold it.', does: 'Your hand charges with that element. Open all five fingers and hold to drop it.' },
  { ch: 'basics', title: 'Draw', art: <DrawDemo />, how: "Keep holding the letter. Trace a shape with your other hand's index finger.", does: 'Open your signing hand to finish. The yellow dot is one place to start: any start or direction works.' },
  { ch: 'basics', title: 'Throw', art: <ThrowArt />, how: 'Open your signing hand to a 5, then push it quickly at the camera.', does: `A slow drift doesn't count. Push within ${s(READY_LIFE_MS)} of drawing, or the spell fizzles.` },
  { ch: 'basics', title: 'Super', art: <SlowArt />, how: `With a heavy or bigger attack ready, pull your signing hand back, hold, then push.`, does: `Hold ${s(LOB_MIN_MS)} to ${s(LOB_PULL_MS)}: the longer, the harder it hits and the slower it flies. Energy gathers around you while you hold, and they see it too. A parry sends it back without the extra damage. Example: ${MAGIC_ON ? `a super Execute, then an Earth light. The light lands first and grounds them, so Execute hits for ${EXECUTE.cursed * LOB_DMG}, not ${EXECUTE.base * LOB_DMG}.` : 'a super Meteor, then an Ice light. The light lands first and chills them, so Meteor hits harder.'} Can't be a super: lights, ${COUNTERS_ON ? 'counterspells, ' : ''}${MAGIC_ON ? 'Angelic, Shroud, Twilight, ' : ''}Glacier.`, chips: [`Up to ${LOB_DMG}× damage`, `Up to ${LOB_FLY}× slower`, `Parry window up to +${LOB_PARRY_MS} ms`] },
  ...(!COUNTERS_ON ? [] : [{ ch: 'basics', title: 'What beats what', art: <BeatWheel />, how: 'Each element beats the next one, round the circle. Angelic and Unholy beat each other.', does: 'Counter with the element that beats theirs.' } as Page]),
  ...ATTACK_ELS.flatMap((el): Page[] => [
    { ch: 'elements', title: `${ELEMENTS[el].name} light`, color: ELEMENTS[el].color, art: <SignShape signs={[el]} shape="line" color={ELEMENTS[el].color} />, how: `Sign ${el}, draw one line.`, does: ATTACK_DOES[el](0), chips: [`${PUNCH[el][0]} dmg`, 'Fast', ...cutChip(`${el}:line`)] },
    { ch: 'elements', title: `${ELEMENTS[el].name} heavy`, color: ELEMENTS[el].color, art: <SignShape signs={[el]} shape="h" color={ELEMENTS[el].color} />, how: `Sign ${el}, draw an H.`, does: ATTACK_DOES[el](1), chips: [`${PUNCH[el][1]} dmg`, 'Slower', ...cutChip(`${el}:h`)] },
  ]),
  { ch: 'summoner', title: 'Familiars', art: <div className="book-signs wrap">{Object.entries(SUMMON_CHARGES).map(([id, c]) => <span key={id} className="book-sign-cap" style={{ color: c.color }}><Sign l={id} size={68} /><small>{c.name}</small></span>)}</div>, how: 'Training only for now: pick Summoner in the dummy settings. Sign a familiar and draw its shape to call it. Sign it again and draw a line to give it an order.', does: `Familiars fight beside you on their own timers. Against two opponents, each attacks whoever you aimed at when you called it, until you aim an order at the other. Strength is set by their power when called; life is their health and time left. They lose ${Math.round(LIFE_DRAIN * 100)}% a second, ${LIFE_HIT * 100}% per direct damage you take (${LIFE_DOT * 100}% per burn or Storm tick) and ${LIFE_ORDER * 100}% for each order. An order also restarts its timer. Their power comes back once they're gone. Calling a third replaces the one with the least life. With two out they're linked: each gives the other something, shown by a thread between them.`, chips: [`${PACK_MAX} out at most`, 'Own timers', 'Linked in pairs'] },
  ...(Object.keys(SUMMON_SHAPE) as FamiliarId[]).map((id): Page => ({ ch: 'summoner', title: SUMMON_CHARGES[id].name, color: SUMMON_CHARGES[id].color, art: <SignShape signs={[id]} shape={SUMMON_SHAPE[id]} color={SUMMON_CHARGES[id].color} />, how: `Make the ${SUMMON_SIGN_DESC[id].name} sign (${SUMMON_SIGN_DESC[id].cue}), then draw this shape.`, does: FAMILIAR_DOES[id], chips: FAMILIAR_CHIPS[id] })),
  { ch: 'summoner', title: 'Pack', color: SUMMON_CHARGES.pack.color, art: <SignShape signs={['pack']} shape="line" color={SUMMON_CHARGES.pack.color} />, how: `Make the ${SUMMON_SIGN_DESC.pack.name} sign (${SUMMON_SIGN_DESC.pack.cue}), draw a line and open your hand. Then push or pull back that hand.`, does: `Commands every familiar at once. Each costs ${POWER_STEP * 100}% Pack power. Rally: active familiars act now for ${LIFE_RALLY * 100}% of their life each, and empty slots send a ${GEM_DMG}-dmg Gem poke, all weaker at lower Pack power. Intercept: they stand in front of you and take the next direct hit. That lasts less at lower Pack power.`, chips: ['Push: Rally', `Pull back: Intercept ${s(INTERCEPT_MS)}`] },
  ...ATTACK_ELS.map((el): Page => ({ ch: 'signatures', title: SIGS[el].name, color: ELEMENTS[el].color, art: <SignShape signs={[el]} shape={SIGNATURE[el]} color={ELEMENTS[el].color} />, how: `Sign ${el}, draw the ${SIGS[el].name}.`, does: SIGS[el].does, chips: [`${SIGS[el].dmg} dmg`, ...cutChip(`${el}:${SIGNATURE[el]}`)] })),
  ...(MAGIC_ON ? MAGIC : []).map((m): Page => ({ ch: 'magic', title: m.name, color: ELEMENTS[m.el].color, art: <SignShape signs={[m.el]} shape={m.shape} color={ELEMENTS[m.el].color} />, how: `Sign ${m.el}, draw the ${m.name}.`, does: m.does, chips: [...m.chips, ...cutChip(`${m.el}:${m.shape}`)] })),
  ...(COMBOS_ON
    ? Object.keys(COMBO_SHAPE).map((c): Page => ({
        ch: 'combos',
        title: COMBO_CHARGES[c].name,
        color: COMBO_CHARGES[c].color,
        art: <SignShape signs={[COMBO, ...COMBO_MIX[c]]} shape={COMBO_SHAPE[c]} color={COMBO_CHARGES[c].color} />,
        how: `Sign C, ${COMBO_MIX[c].map((l) => ELEMENTS[l].name).join(', then ')}. Then draw.`,
        does: COMBO_DOES[c].does,
        chips: [...(COMBO_DOES[c].dmg ? [`${COMBO_DOES[c].dmg} dmg`] : []), ...cutChip(c)],
      }))
    : []),
  ...(!COUNTERS_ON ? [] : [{ ch: 'defense', title: 'Counterspell', art: <SignShape signs={['W']} shape={COUNTER} color={ELEMENTS.W.color} />, how: 'They charge Fire? Water beats Fire: sign W, draw a circle with a diagonal line through it, push.', does: `If they still hold the element yours beats, they're stunned until your next hit, up to ${s(COUNTER_SILENCE_MS)}, and that element loses ${COUNTER_DRAIN * POWER_STEP * 100}% power. If not, it still hits for ${COUNTER_CHIP}. An Unholy counterspell also stops a heal, even one already ticking.`, chips: [`Stun up to ${s(COUNTER_SILENCE_MS)}`, `Miss: ${COUNTER_CHIP} damage`, `Needs ${COUNTER_CUTOFF * 100}%+ power`, `Power −${POWER_STEP * 50}%`] } as Page]),
  { ch: 'defense', title: 'Parry', art: parryArt, how: `Push both hands at the camera in the last ${PARRY_WINDOWS.light} ms before a spell hits you (heavies ${PARRY_WINDOWS.heavy} ms, signatures ${PARRY_WINDOWS.signature} ms, combos ${PARRY_WINDOWS.combo} ms).`, does: `Parried spells fly back at the caster. Spells landing together are all caught by one push: a Double parry. Parry timer in the Training dummy shows that moment. Each parry, hit or miss, lowers your parry's power ${POWER_STEP * 100}%: at 70%, 70% goes back and 30% hits you.`, chips: [`Miss: stagger ${s(PARRY_MISS_MS)}`] },
  { ch: 'status', title: 'Power', art: powerArt, how: 'Each element has its own power, and so does your parry. Casting lowers it, and it comes back over time.', does: `Spells do less at lower power: at 70%, a ${PUNCH.E[1]} damage heavy does ${Math.round(PUNCH.E[1] * 0.7)}. Burns, chills and heals shrink too. Earth hits stop it coming back for a while.`, chips: [`-${POWER_STEP * 50}% from a light${COUNTERS_ON ? ', Angelic spell or counterspell' : MAGIC_ON ? ' or Angelic spell' : ''}`, `-${POWER_STEP * 100}% from any other spell or a parry`, `A combo takes it from both elements`, `Never drops below ${POWER_FLOOR * 100}%`, `+${POWER_STEP * 100}% back every ${s(POWER_DECAY_MS)}`] },
  { ch: 'status', title: 'Statuses', art: null, spread: (ch) => <StatusSpread ch={ch} />, how: 'Icons under each health bar. Red edge hurts you, green helps.', does: 'The bar under an icon is its time left. A number on it is its strength. Low-power spells give weaker statuses.' + (MAGIC_ON ? ' A Heal at 100% power clears curses.' : '') },
]

const CHAPTERS: { id: string; name: string; color: string }[] = [
  { id: 'basics', name: 'Basics', color: '#ff9f1c' },
  { id: 'elements', name: 'Elements', color: '#ff5470' },
  { id: 'signatures', name: 'Signatures', color: '#6c63ff' },
  ...(MAGIC_ON ? [{ id: 'magic', name: 'Angelic & Unholy', color: '#ffd23f' }] : []),
  ...(COMBOS_ON ? [{ id: 'combos', name: 'Combos', color: '#2ec4b6' }] : []),
  { id: 'summoner', name: 'Summoner', color: '#9a86ff' },
  { id: 'defense', name: 'Defense', color: '#4dabf7' },
  { id: 'status', name: 'Status', color: '#b197fc' },
]

/** `inMatch`: opened from the in-match menu, as an overlay over the fight, with Back instead of Home. */
let lastPage = 0 // the book opens where you left it (this visit)
let lastCodex = true // phones: the chapter list shows until you open a chapter (this visit)
const PHONE = '(max-width: 640px)'
/** Phones (Dec 6, codex mockup): a chapter list, then one chapter's pages. No sideways-scrolling tab strips. */
function usePhone() {
  const [phone, setPhone] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(PHONE).matches)
  useEffect(() => {
    const m = matchMedia(PHONE)
    const on = () => setPhone(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return phone
}
export function Spellbook({ onHome, inMatch }: { onHome: () => void; inMatch?: boolean }) {
  const [i, setI] = useState(() => lastPage)
  const phone = usePhone()
  const [codex, setCodexState] = useState(() => lastCodex)
  const setCodex = (v: boolean) => {
    lastCodex = v
    setCodexState(v)
  }
  const showList = phone && codex
  const go = (to: number) => {
    const n = Math.max(0, Math.min(PAGES.length - 1, to))
    if (n === i) return
    lastPage = n
    setI(n)
  }
  const goRef = useRef(go)
  goRef.current = go
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goRef.current(iRef.current + 1)
      if (e.key === 'ArrowLeft') goRef.current(iRef.current - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const iRef = useRef(i)
  iRef.current = i
  const swipe = useRef<number | null>(null)
  const p = PAGES[i]
  const ch = CHAPTERS.find((c) => c.id === p.ch)!
  const chPages = PAGES.flatMap((q, k) => (q.ch === p.ch ? [k] : []))
  const inCh = chPages.indexOf(i)
  // The chapter tabs scroll sideways on a phone: the open chapter's tab slides to the middle (Nov 26: the last
  // ones were off screen with nothing saying so), so tapping the last visible tab brings the next ones in.
  const ribbons = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = ribbons.current
    const tab = nav?.querySelector<HTMLElement>('button.on')
    if (!nav || !tab) return
    nav.scrollTo({ left: tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' })
  }, [p.ch])
  return (
    <main className={`page info-page book-page ${inMatch ? 'in-match' : ''}`}>
      {phone && !codex ? (
        <PageTop low crumb={`Spellbook / ${ch.name}`} color="#bfeaff" onBack={() => setCodex(true)} back="Chapters" onHome={onHome} />
      ) : (
        <PageTop low crumb="Spellbook" color="#bfeaff" onBack={onHome} back={inMatch ? 'Back' : 'Home'} />
      )}
      {showList ? (
        <nav className="sb-codex" aria-label="Chapters">
          <p>Pick a chapter</p>
          {CHAPTERS.map((c) => (
            <button
              key={c.id}
              className="sb-row"
              style={{ '--c': c.color } as React.CSSProperties}
              onClick={() => {
                if (c.id !== p.ch) go(PAGES.findIndex((q) => q.ch === c.id))
                setCodex(false)
              }}
            >
              <b>{c.name}</b>
              <span>{PAGES.filter((q) => q.ch === c.id).length} pages</span>
              <Chevron dir="right" />
            </button>
          ))}
        </nav>
      ) : (
      /* Approved mockup-spellbook (Dec 4): chapters, the chapter's entries, then the open entry. */
      <div className="sb-cols">
        <nav className="sb-chaps" aria-label="Chapters" ref={ribbons}>
          {CHAPTERS.map((c) => (
            <button key={c.id} className={`sb-chap ${c.id === p.ch ? 'on' : ''}`} style={{ '--c': c.color } as React.CSSProperties} onClick={() => go(PAGES.findIndex((q) => q.ch === c.id))}>
              <b>{c.name}</b>
              <span>{PAGES.filter((q) => q.ch === c.id).length}</span>
            </button>
          ))}
        </nav>
        <div className="sb-list">
          {PAGES.map((q, k) =>
            q.ch !== p.ch ? null : (
              <button key={k} className={`sb-ent ${k === i ? 'on' : ''}`} style={{ '--c': q.color ?? ch.color } as React.CSSProperties} onClick={() => go(k)}>
                <b>{q.title}</b>
              </button>
            ),
          )}
        </div>
        <section
          className="sb-det"
          style={{ '--c': p.color ?? ch.color } as React.CSSProperties}
          key={i}
          onPointerDown={(e) => (swipe.current = e.pointerType === 'touch' ? e.clientX : null)}
          onPointerUp={(e) => {
            if (swipe.current === null) return
            const dx = e.clientX - swipe.current
            swipe.current = null
            if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1))
          }}
        >
          {phone && <div className="sb-prog" style={{ '--k': `${((inCh + 1) / chPages.length) * 100}%` } as React.CSSProperties} />}
          {p.spread ? (
            <div className="sb-spread">{p.spread(ch)}</div>
          ) : (
            <>
              <div className="sb-art">{p.art}</div>
              <h2>{p.title}</h2>
              <p className="sb-how">{p.how}</p>
              <p className="sb-does">{p.does}</p>
              {!!p.chips?.length && (
                <div className="sb-stats">
                  {p.chips.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="sb-foot">
            <button onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous page">
              <Chevron dir="left" />
            </button>
            <span>{phone ? `${inCh + 1} of ${chPages.length}` : `${i + 1} of ${PAGES.length}`}</span>
            <button onClick={() => go(i + 1)} disabled={i === PAGES.length - 1} aria-label="Next page">
              <Chevron dir="right" />
            </button>
          </div>
        </section>
      </div>
      )}
    </main>
  )
}


