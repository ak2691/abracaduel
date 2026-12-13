// Tutorial (reworked Dec 12): you're in the arena from the start, casting for real. A small card above your camera says
// the one thing to do right now (sign F, draw this, push) and moves on by itself when you've done it. Skip passes a step.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chevron } from './HomeCorner'
import { COMBO, COMBOS_ON, COMBO_SHAPE, COUNTER, FORMS, SIGNATURE, chargeInfo, isMixCounter, signsFor, spellName } from './spells'
import { SHAPE_PATHS, SHAPE_STARTS } from './shapePaths'
import type { Snapshot } from './battle'
import { AEGIS_HP, AEGIS_BREAK, BLESS, COUNTER_SILENCE_MS, DOOM_DMG, DOOM_MS, GLACIER_MS, GRAVE, GROUNDED_MS, LOB_DMG, MAGMA, PLASMA, REGEN, SHROUD_MS, SOAK, STEAM_SOAK, STORM, SUNFIRE, THERMAL, TIDAL_WASH_CUTOFF, TWILIGHT_EXPOSE, TWILIGHT_GUARD, TWILIGHT_MS, canLob, lobDmg } from './combat'
import type { Hand } from './recognition'

const secs = (ms: number) => `${ms / 1000} second${ms === 1000 ? '' : 's'}`
const pct = (f: number) => `${Math.round(f * 100)}%`

/** What each spell does, in a line. Numbers come from combat.ts so they never go stale. */
const TIPS: Record<string, string> = {
  'I line': 'Chills them: your next hits hurt more.',
  'W line': `Heals you half its damage and Soaks them: their next Lightning hit +${pct(SOAK.bonus)}.`,
  'W spiral': `At ${pct(TIDAL_WASH_CUTOFF)}+ power it washes away their buffs.`,
  'E line': `Their power stops coming back for ${secs(GROUNDED_MS.light)}.`,
  'E battlements': 'Knocks off their charge at 100% Earth power.',
  'L line': "Static: their throws fizzle while it's on.",
  'A star': `Heals and clears curses. Your next hit +${pct(BLESS.bonus)}.`,
  'A hourglass': `Heals ${REGEN.amount} every 0.5 s for 2.5 s.`,
  'A aegis': `Holds up to ${AEGIS_HP} of the hits you take and fires it back. Breaks at ${AEGIS_BREAK}.`,
  'U scythe': `They must throw a spell within ${secs(DOOM_MS)} or take ${DOOM_DMG}.`,
  'U veil': `Hides your casting for ${secs(SHROUD_MS)}.`,
  'U blade': 'Double damage on a cursed target.',
  'magma volcano': `Burns ${MAGMA[1]} over 5 s.`,
  'storm cloud': `${STORM.count} pulses of ${STORM.pulse}. Throwing in one costs them ${STORM.zap}.`,
  'glacier iceberg': `Lands after ${secs(GLACIER_MS)} and can't be parried.`,
  'twilight yinyang': `For ${secs(TWILIGHT_MS)}: you take ${pct(TWILIGHT_GUARD)} less, they take +${pct(TWILIGHT_EXPOSE)}.`,
  'steam puff': `Blocks their attacks until it takes ${STEAM_SOAK} damage.`,
  'thermal thermo': `Burns ${THERMAL.burn}. Their next hit taken +${pct(THERMAL.chill)}.`,
  'plasma plasma': `Takes ${pct(PLASMA.drop)} power off all their elements.`,
  'sunfire sun': `Burns ${SUNFIRE[1]} over 6 s and heals you the same.`,
  'grave tomb': `No healing or armor for them for ${secs(GRAVE.ms)}.`,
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
export type TryKind = 'parry' | 'two' | 'counter' | 'lob' | 'spell' | 'watch'
type Step =
  | { kind: 'spell'; el: string; shape: string; title?: string; tip?: string }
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
    { kind: 'counter', title: 'Counter its Fire' },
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
  { id: 'magic', name: 'Angelic & Unholy', color: '#ffd23f', steps: [spell('A', 'star'), spell('A', 'hourglass'), spell('A', 'aegis'), spell('U', 'scythe'), spell('U', 'veil'), spell('U', 'blade')] },
  ...(COMBOS_ON ? [{ id: 'combos', name: 'Combos', color: '#2ec4b6', steps: [...Object.entries(COMBO_SHAPE).filter(([el]) => el !== 'magma').map(([el, shape]) => spell(el, shape)), spell('CIW', COUNTER)] }] : []),
  {
    id: 'slow',
    name: 'Slow spells and aiming',
    color: '#b197fc',
    steps: [
      { kind: 'lob', title: 'Slow a spell' },
      { kind: 'two', title: 'Pick your target' },
    ],
  },
]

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

export function Tutorial({ fight, drawHand, onTry, handsRef }: { fight: Snapshot; drawHand: Hand; onTry: (kind: TryKind | null) => void; handsRef: React.RefObject<boolean> }) {
  const [ch, setCh] = useState('core')
  const [i, setI] = useState(0) // steps.length = the end card
  const chapter = CHAPTERS.find((c) => c.id === ch)!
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
    const t = setTimeout(next, Math.max(PASS_MS, ...lands))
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
      const cast = mine && n.ok && SPELL_FORMS.has(n.detail)
      if (mine && !n.ok && n.detail) setMiss({ text: n.detail, t: n.t })
      if (step.kind === 'spell' && cast) {
        if (n.name === spellName(step.el, step.shape)) return pass('Nice!')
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
  if (!step) return <EndCard chapters={list} onOpen={openChapter} />

  const signHand = drawHand === 'right' ? 'left' : 'right'
  const charge = fight.charge.player
  const ready = fight.ready.player
  /** The move to make right now for one spell: sign, draw, push. */
  const casting = (el: string, shape: string): Now => {
    const signs = signsFor(el)
    const color = chargeInfo(el).color
    const isIn = signsIn(signs, el, charge, fight.mix.player)
    if (ready && ready.shape === shape && isIn === signs.length) return { text: `Push your open ${signHand} hand at the camera`, pic: { hands: 'open' }, at: 2, color }
    // The wrong letters in a combo: signing again does nothing until it's dropped.
    if (!isIn && charge && !ready && (charge === COMBO || signsFor(charge).length > 1)) return { text: `Open your ${signHand} hand to start over`, hint: `Then sign ${signs.join(', then ')}`, pic: { hands: 'drop' }, at: 0, color }
    if (isIn >= signs.length) return { text: `Draw this with your ${drawHand} hand`, then: `Then open your ${signHand} hand`, hint: HINTS[shape], pic: { shape }, at: 1, color }
    return { text: isIn ? `Now sign ${signs[isIn]}` : `Sign ${signs[0]} with your ${signHand} hand`, hint: signs.length > 1 ? `${signs.join(', then ')}` : undefined, pic: { sign: signs[isIn] }, at: 0, color }
  }
  const now: Now = (() => {
    switch (step.kind) {
      case 'spell':
        return casting(step.el, step.shape)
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
  const tip = step.kind === 'spell' && now.at === 0 && !now.hint ? step.tip : undefined
  const mirror = signHand === 'right'

  return (
    <div className={`coach ${passed ? 'passed' : ''} ${step.kind === 'two' ? 'two' : ''}`} style={{ '--el': now.color ?? chapter.color } as React.CSSProperties} role="status">
      <div className="gd-pic" aria-hidden="true">
        {passed ? (
          <svg viewBox="0 0 40 40" className="gd-check">
            <path d="M9 21l8 8 15-18" />
          </svg>
        ) : 'sign' in now.pic ? (
          <img key={now.pic.sign} src={`/asl/${now.pic.sign}.svg`} alt="" />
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
                {'aim' in now.pic && now.pic.aim === s && <img src="/hands/asl-five.svg" alt="" />}
              </i>
            ))}
          </div>
        ) : now.pic.hands === 'open' || now.pic.hands === 'drop' ? (
          <img key={now.pic.hands} src="/hands/asl-five.svg" alt="" className={now.pic.hands === 'open' ? 'push' : ''} />
        ) : (
          <>
            <img src={now.pic.hands === 'parry' ? '/hands/asl-five.svg' : mirror ? '/hands/asl-one.svg' : '/asl/F.svg'} alt="" className={now.pic.hands === 'parry' ? 'push' : ''} />
            <img src={now.pic.hands === 'parry' ? '/hands/asl-five.svg' : mirror ? '/asl/F.svg' : '/hands/asl-one.svg'} alt="" className={now.pic.hands === 'parry' ? 'push flip' : ''} />
          </>
        )}
      </div>
      <div className="gd-text">
        <b className="gd-title">{title}</b>
        <p className="gd-do">{passed ?? now.text}</p>
        {!passed && now.then && <p className="gd-then">{now.then}</p>}
        {!passed && (miss ? <p className="gd-miss">{miss.text}</p> : (now.hint ?? tip) && <p className="gd-hint">{now.hint ?? tip}</p>)}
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
        <span>
          {chapter.steps.length} steps
        </span>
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
