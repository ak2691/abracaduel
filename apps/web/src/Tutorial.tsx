// Tutorial (reworked Dec 12): you're in the arena from the start, casting for real. A small card above your camera says
// the one thing to do right now (sign F, draw this, push) and moves on by itself when you've done it. Skip passes a step.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chevron } from './HomeCorner'
import { COMBO, COMBOS_ON, COMBO_SHAPE, COUNTER, COUNTERS_ON, MAGIC_ON, FORMS, SIGNATURE, chargeInfo, isMixCounter, signsFor, spellName } from './spells'
import { SHAPE_PATHS, SHAPE_STARTS } from './shapePaths'
import type { Snapshot } from './battle'
import { BITE, BLAST, BREATH_CURVE, BREATH_MS, DUST_DMG, DUST_HEAL, DUST_MAX, INTERCEPT_MS, LIFE_DRAIN, LIFE_HIT, LIFE_ORDER, PACK, PECK, PECK_DRAIN, PECK_TICKS, STONE_BLOCK, STONE_THROW, SUMMON_CHARGES, STRIKE_MS, SUMMON_SHAPE, SUMMON_SIGN_DESC, isFamiliar, signImg, summonName, summonShapes } from './classes'
import { AEGIS_HP, AEGIS_BREAK, BLESS, COUNTER_SILENCE_MS, DOOM_DMG, DOOM_MS, GLACIER_MS, GRAVE, GROUNDED_MS, LOB_DMG, MAGMA, PLASMA, QUAKE_CUTOFF, REGEN, SHROUD_MS, SOAK, STEAM_SOAK, STORM, SUNFIRE, THERMAL, TIDAL_HEAL, TIDAL_WASH_CUTOFF, TWILIGHT_EXPOSE, TWILIGHT_GUARD, TWILIGHT_MS, canLob, lobDmg } from './combat'
import type { Hand } from './recognition'

const secs = (ms: number) => `${ms / 1000} second${ms === 1000 ? '' : 's'}`
const pct = (f: number) => `${Math.round(f * 100)}%`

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
  mirror: 'Sideways 8',
  scythe: 'Up, a big blade out and back, then cross the handle twice',
  veil: 'Three loops in a row',
  blade: 'A box, a blade under it, a post on top',
  volcano: 'Slopes, a loop on top, then the base',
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
export type TryKind = 'parry' | 'two' | 'counter' | 'lob' | 'spell' | 'watch' | 'summon' | 'fresh' | 'cancel'
type Step =
  | { kind: 'spell'; el: string; shape: string; title?: string; tip?: string; move?: 'Drop' | 'Lift' | 'Pull'; expect?: string } // move: thrown fast, slow, or pulled
  | { kind: 'counter'; title: string } // the dummy holds Fire: counter it with Water
  | { kind: 'hands' | 'parry' | 'power' | 'lob' | 'two'; title: string }
interface Chapter {
  id: string
  name: string
  color: string
  steps: Step[]
}

const spell = (el: string, shape: string, title?: string, tip?: string): Step => ({ kind: 'spell', el, shape, title, tip: tip ?? TIPS[`${el} ${shape}`] })
const CORE: Chapter = {
  id: 'core',
  name: 'Basics',
  color: '#ff9f1c',
  steps: [
    { kind: 'hands', title: 'Show your hands' },
    spell('F', 'line', 'Cast a light attack'),
    spell('E', 'h', 'Cast a heavy attack', 'Heavies hit harder.'),
    spell('F', 'flame', 'Cast a signature', 'Signatures hit hardest.'),
    ...(COMBOS_ON ? [spell('magma', 'volcano', 'Cast a combo')] : []),
    { kind: 'parry', title: 'Parry a spell' },
    ...(COUNTERS_ON ? [{ kind: 'counter' as const, title: 'Counter its Fire' }] : []),
    { kind: 'power', title: 'Watch your power' },
  ],
}
const ELS = ['F', 'I', 'W', 'E', 'L']
/** Optional chapters, picked from the end card. */
const CHAPTERS: Chapter[] = [
  CORE,
  {
    id: 'elements',
    name: 'Elements',
    color: '#ff5470',
    steps: ELS.flatMap((el) => ['line', 'h'].map((shape) => ({ el, shape })))
      .filter((s) => !(s.el === 'F' && s.shape === 'line') && !(s.el === 'E' && s.shape === 'h'))
      .map((s) => spell(s.el, s.shape)),
  },
  { id: 'signatures', name: 'Signatures', color: '#8f88ff', steps: ELS.filter((el) => el !== 'F').map((el) => spell(el, SIGNATURE[el])) },
  ...(MAGIC_ON ? [{ id: 'magic', name: 'Angelic & Unholy', color: '#ffd23f', steps: [spell('A', 'star'), spell('A', 'hourglass'), spell('A', 'aegis'), spell('U', 'scythe'), spell('U', 'veil'), spell('U', 'blade')] }] : []),
  ...(COMBOS_ON ? [{ id: 'combos', name: 'Combos', color: '#2ec4b6', steps: [...Object.entries(COMBO_SHAPE).filter(([el]) => el !== 'magma').map(([el, shape]) => spell(el, shape)), ...(COUNTERS_ON ? [spell('CIW', COUNTER)] : [])] }] : []),
  {
    id: 'slow',
    name: 'Supers and aiming',
    color: '#b197fc',
    steps: [
      { kind: 'lob', title: 'Throw a super' },
      { kind: 'two', title: 'Pick your target' },
    ],
  },
]

/** The new Elementalist moves lesson, run inside Training. */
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
    spell('dragon', SUMMON_SHAPE.dragon, 'Call the Dragon'),
    spell('dragon', 'line', 'Order the Dragon'),
    spell('golem', SUMMON_SHAPE.golem, 'Call the Golem'),
    spell('golem', 'line', 'Order the Golem'),
    spell('fairy', SUMMON_SHAPE.fairy, 'Call the Fairy'),
    spell('fairy', 'line', 'Order the Fairy'),
    spell('raven', SUMMON_SHAPE.raven, 'Call the Raven'),
    spell('raven', 'line', 'Cancel its spell'),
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
    { ...spell('blight', 'line', 'Light Hex (Push): fast 11-dmg poke to chip or charge Hex Bomb'), expect: 'Light Hex' } as Step,
    { ...spell('blight', 'star', 'Blight (Push): 22 damage, poison, and their healing halved for 10 s'), expect: 'Blight' } as Step,
    { ...spell('blight', 'star', 'Siphon (Pull): 5s lifesteal — your direct hits steal 35% HP'), move: 'Pull', expect: 'Siphon' } as Step,
    { ...spell('ward', 'aegis', 'Expose (Push): 22 damage, and they take more damage for 8 s'), expect: 'Expose' } as Step,
    { ...spell('ward', 'aegis', 'Aegis (Pull): a 5 s shield that takes 12 damage, then sends it back'), move: 'Pull', expect: 'Aegis' } as Step,
    { ...spell('time', 'hourglass', 'Doom (Push): 3s clock — foe must cast strong or take 30 dmg'), expect: 'Doom' } as Step,
    { ...spell('time', 'hourglass', 'Prolong (Pull): your Blight, Expose and Hex Bomb on them last 4 s longer'), move: 'Pull', expect: 'Prolong' } as Step,
    { ...spell('fury', 'flame', 'Hex Bomb (Push): sticks a 5s bomb; each hit charges +8 dmg before pop'), expect: 'Hex Bomb' } as Step,
    { ...spell('verdict', 'line', 'Detonate (U, line, Drop): sets off the Hex Bomb now, before it runs out'), move: 'Drop', expect: 'Detonate' } as Step,
    { ...spell('fury', 'flame', 'Blood Rage (Pull): pay 12 HP for +35% damage for 5 s'), move: 'Pull', expect: 'Blood Rage' } as Step,
    { ...spell('veil', 'veil', 'Jinx (Push): 22 damage + cuts foe next hit by 28% & drains charge'), expect: 'Jinx' } as Step,
    { ...spell('veil', 'veil', 'Shroud (Pull): hides you for 5 s'), move: 'Pull', expect: 'Shroud' } as Step,
    { ...spell('verdict', 'blade', 'Execute (Push): 12 damage, +20 for each curse on them, and clears those curses'), expect: 'Execute' } as Step,
    { ...spell('verdict', 'blade', 'Purge (Pull): clears curses on you and heals 12'), move: 'Pull', expect: 'Purge' } as Step,
  ],
}

/** The Raven's order has to stop a cast, not just go out. */
const mustCancel = (s: Step | undefined) => s?.kind === 'spell' && s.el === 'raven' && s.shape === 'line'
const SUMMON_NAMES = new Set(Object.keys(SUMMON_CHARGES).flatMap((el) => summonShapes(el).map((shape) => summonName(el, shape))))

const READ_MS = 4500 // the Summoner lesson: time to watch what it did and read why
const HANDS_MS = 700 // both hands in view this long = set up
const PASS_MS = 1500 // after a pass: at least this long before the next step...
const LAND_MS = 1200 // ...and this long after your spell lands (the next step clears the arena)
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

export function Tutorial({ fight, drawHand, onTry, handsRef, summoner, lesson, onClose }: { summoner?: boolean; lesson?: 'summoner' | 'elementalist' | 'enchanter'; onClose?: () => void; fight: Snapshot; drawHand: Hand; onTry: (kind: TryKind | null) => void; handsRef: React.RefObject<boolean> }) {
  const mode = lesson ?? (summoner ? 'summoner' : null)
  const [ch, setCh] = useState(mode ?? 'core')
  const [i, setI] = useState(0) // steps.length = the end card
  const chapter = mode === 'summoner' ? SUMMONER : mode === 'elementalist' ? ELEMENTALIST_NEW : mode === 'enchanter' ? ENCHANTER : CHAPTERS.find((c) => c.id === ch)!
  const step = chapter.steps[i] as Step | undefined
  const [done, setDone] = useState<Record<string, number[]>>({})
  const [passed, setPassed] = useState<string | null>(null) // the word shown while the last hit lands
  const [miss, setMiss] = useState<{ text: string; t: number } | null>(null) // what went wrong just now
  const [count, setCount] = useState(0) // casts so far (Power), or 1 once the left dummy is hit (Pick your target)
  const seen = useRef(new Set<string>())
  const handsAt = useRef<number | null>(null)

  const tryRef = useRef(onTry)
  tryRef.current = onTry
  useEffect(() => {
    setPassed(null)
    setMiss(null)
    setCount(0)
    handsAt.current = null
    if (summoner && step?.kind === 'spell') {
      const calls = isFamiliar(step.el) && step.shape === SUMMON_SHAPE[step.el]
      const out = fight.familiars.player.some((f) => f.id === step.el)
      tryRef.current(mustCancel(step) ? 'cancel' : i === 0 || (calls && out) ? 'fresh' : 'summon')
      return
    }
    const k = step?.kind
    tryRef.current(!k ? null : k === 'hands' || k === 'power' ? 'spell' : k)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch, i])

  const pass = (text: string) => {
    if (passed) return
    setPassed(text)
    setMiss(null)
    setDone((d) => ({ ...d, [ch]: [...new Set([...(d[ch] ?? []), i])] }))
    tryRef.current('watch')
  }
  const next = () => setI((x) => Math.min(chapter.steps.length, x + 1))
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
      const cast = mine && n.ok && (summoner ? SUMMON_NAMES.has(n.name) : SPELL_FORMS.has(n.detail))
      if (mine && !n.ok && n.detail) setMiss({ text: n.detail, t: n.t })
      if (mode === 'enchanter' && step.kind === 'spell' && mine && n.ok) {
        const want = step.expect ?? spellName(step.el, step.shape)
        if (n.name === want) return pass('Nice!')
        setMiss({ text: `That was ${n.name} — try ${step.move ? `${step.move}ing` : 'pushing'} your open hand`, t: n.t })
        continue
      }
      if (summoner && step.kind === 'spell') {
        if (mustCancel(step)) {
          if (n.side === 'enemy' && n.name === 'Cancelled!') return pass('Cancelled!')
          continue
        }
        if (!cast) continue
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
  }, [])
  const list = useMemo(() => CHAPTERS.map((c) => ({ id: c.id, name: c.name, color: c.color, got: done[c.id]?.length ?? 0, n: c.steps.length })), [done])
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
  if (!step) return <EndCard chapters={list} onOpen={openChapter} />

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
    if (move && ready?.shape === shape && isIn === signs.length) return { text: `${move} your open ${signHand} hand straight ${move === 'Drop' ? 'down' : 'up'}`, pic: { hands: 'drop' }, at: 2, color }
    if (ready && ready.shape === shape && isIn === signs.length) return { text: `Push your open ${signHand} hand at the camera`, pic: { hands: 'open' }, at: 2, color }
    // The wrong letters in a combo: signing again does nothing until it's dropped.
    if (!isIn && charge && !ready && (charge === COMBO || signsFor(charge).length > 1)) return { text: `Open your ${signHand} hand to start over`, hint: `Then sign ${signs.join(', then ')}`, pic: { hands: 'drop' }, at: 0, color }
    if (isIn >= signs.length) return { text: `Draw this with your ${drawHand} hand`, then: `Then open your ${signHand} hand`, hint: HINTS[drawn], pic: { shape: drawn }, at: 1, color }
    if (SUMMON_SIGN_DESC[el]) {
      const sd = SUMMON_SIGN_DESC[el]
      return { text: `Make the ${sd.name} sign with your ${signHand} hand`, hint: sd.cue, pic: { sign: el }, at: 0, color }
    }
    return { text: isIn ? `Now sign ${signs[isIn]}` : `Sign ${signs[0]} with your ${signHand} hand`, hint: signs.length > 1 ? `${signs.join(', then ')}` : undefined, pic: { sign: signs[isIn] }, at: 0, color }
  }
  const now: Now = (() => {
    switch (step.kind) {
      case 'spell': {
        if (step.el === PACK && !fight.familiars.player.length) return { ...casting('wolf', SUMMON_SHAPE.wolf), hint: 'Call a familiar first' }
        if (!summoner || !isFamiliar(step.el) || step.shape === SUMMON_SHAPE[step.el]) return casting(step.el, step.shape)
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
        return { text: 'Push both hands at the camera when the ring turns white', hint: 'The spell flies back at them', pic: { hands: 'parry' } }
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
  const title = step.title ?? spellName((step as { el: string }).el, (step as { shape: string }).shape)
  const tip = step.kind === 'spell' && (summoner || (now.at === 0 && !now.hint)) ? step.tip : undefined
  const mirror = signHand === 'right'

  return (
    <div className={`coach ${passed ? 'passed' : ''} ${step.kind === 'two' ? 'two' : ''}`} style={{ '--el': now.color ?? chapter.color } as React.CSSProperties} role="status">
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
          {['Sign', 'Draw', 'Push'].map((m, k) => (
            <span key={m} className={passed || k < now.at! ? 'ok' : k === now.at ? 'on' : ''}>
              {m}
            </span>
          ))}
        </div>
      )}
      <div className="gd-foot">
        <button className="gd-back" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} aria-label="Previous step">
          <Chevron dir="left" />
        </button>
        {onClose ? <button onClick={onClose}>Close</button> : <span>{chapter.steps.length} steps</span>}
        <button onClick={next}>{passed ? 'Next' : 'Skip'}</button>
      </div>
    </div>
  )
}

/** A chapter is finished: the others to pick from. Memoized, since the fight keeps redrawing the page behind it. */
const EndCard = memo(function EndCard({ chapters, onOpen }: { chapters: { id: string; name: string; color: string; got: number; n: number }[]; onOpen: (id: string) => void }) {
  return (
    <div className="coach end">
      <div className="gd-text">
        <b className="gd-title">You're ready!</b>
        <p className="gd-hint">Go fight a wizard, or learn more</p>
      </div>
      <div className="gd-list">
        {chapters.map((c) => (
          <button key={c.id} style={{ '--el': c.color } as React.CSSProperties} onClick={() => onOpen(c.id)}>
            <b>{c.name}</b>
            <small>
              {c.got >= c.n ? 'Done' : `${c.n} steps`}
            </small>
          </button>
        ))}
      </div>
    </div>
  )
})
