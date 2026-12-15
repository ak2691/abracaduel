// What the fight screen draws over the 3D arena: status icons, and a health bar's shake. The spells themselves
// are in arena3d/ (the 2D arena's effects were removed Dec 12).
import { useEffect, useRef, type RefObject } from 'react'
import { INTERRUPT_LOCK_MS, type Bolt, type CombatView, type Fid, type Side } from './combat'
import { ICON_COLORS, ICON_NAMES, iconPath, type HandState, type RowIcon } from './statusIcons'

const SHAKE = { light: { px: 4, ms: 180 }, heavy: { px: 5, ms: 320 }, signature: { px: 5, ms: 650 } }

/** Shake the health bar of whoever a spell lands on (Earth shakes up and down); the wizard itself jolts in the
 *  arena. `local`: the fight runs on this page's own clock, so a bolt's flight counts from its throw. */
export function useShake(bolts: Bolt[], refs: Record<Side, RefObject<HTMLDivElement | null>>, local = false) {
  const done = useRef(new Set<number>())
  useEffect(() => {
    for (const b of bolts) {
      if (done.current.has(b.id)) continue
      if ((b.kind === 'counter' || b.hpMax) && !b.landed) continue // wait to see if it hits (a Glacier can break on the way)
      done.current.add(b.id)
      if (b.iceAt) continue // it ends on a Glacier's ice
      if (b.kind !== 'hit' && b.kind !== 'counter') continue
      const target = b.from === 'player' ? 'enemy' : 'player'
      const { px, ms } = SHAKE[b.tier]
      const half = refs[target].current
      const el = half?.querySelector(`[data-fid="${b.to}"] .hp-bar`) ?? half?.querySelector('.hp-bar')
      const vert = b.el === 'E'
      const at = (k: number) => (vert ? `translate(0, ${k * px}px)` : `translate(${k * px}px, ${k * px * 0.35}px)`)
      el?.animate(
        [0, -1, 0.8, -0.6, 0.4, -0.2, 0].map((k) => ({ transform: at(k) })),
        { duration: ms, delay: b.landed ? 0 : Math.max(0, b.fly - (local ? performance.now() - b.t : 0)), easing: 'ease-out' },
      )
    }
  }, [bolts, refs, local])
}

/** Every status on a fighter, as one row of same-size icons under its health bar: debuffs edged red, buffs
 *  green, a bar under each that drains with its time (sized from when it started, so low power or early ends never
 *  confuse it). A number where it matters: chill's bonus, Doom's seconds. `hand`: your own "can't act"
 *  states are drawn on your hand instead, so they're left out here. */
export function StatusRow({ view, side, hand = false, max = 5 }: { view: CombatView; side: Fid; hand?: boolean; max?: number }) {
  const peaks = useRef<Record<string, number>>({})
  type It = { k: RowIcon; ms?: number; n?: string | number; good?: boolean; dim?: boolean }
  const st = view.static[side]
  const lk = view.locked?.[side] ?? 0
  const whiff = useRef(false) // a lockout's kind is decided when it starts (a whiff is the longer one)
  const lastLk = useRef(0)
  if (lk > lastLk.current + 60) whiff.current = lk > INTERRUPT_LOCK_MS
  lastLk.current = lk
  const can = !hand && canActState(view, side, whiff.current)
  const items = ([
    can && { k: can.k, ms: can.ms },
    view.doom[side] > 0 && { k: 'doom', ms: view.doom[side], n: Math.ceil(view.doom[side] / 1000) },
    view.chill[side] > 0 && { k: 'chill', ms: view.chillMs?.[side], n: view.chill[side] },
    st && { k: view.storm[side] ? 'storm' : 'static', dim: st === 'gap' },
    view.burning[side] && { k: 'burn' },
    view.exposed[side] > 0 && { k: 'exposed', ms: view.exposed[side], n: view.boost?.[side]?.exposed },
    (view.soaked?.[side] ?? 0) > 0 && { k: 'soaked', ms: view.soaked[side], n: view.boost?.[side]?.soaked },
    (view.grounded?.[side] ?? 0) > 0 && { k: 'grounded', ms: view.grounded[side] },
    view.fog[side] > 0 && { k: 'fog', ms: view.fog[side], n: view.fogShots?.[side] },
    view.noHeal[side] > 0 && { k: 'noHeal', ms: view.noHeal[side] },
    (view.hex?.[side]?.bomb ?? 0) > 0 && { k: 'hexBomb', ms: view.hex![side].bomb, n: view.hex![side].bombDmg },
    (view.hex?.[side]?.blight ?? 0) > 0 && { k: 'blight', ms: view.hex![side].blight },
    view.hex?.[side]?.jinxed && { k: 'jinx' },
    (view.hex?.[side]?.siphon ?? 0) > 0 && { k: 'siphon', ms: view.hex![side].siphon, good: true },
    (view.hex?.[side]?.rage ?? 0) > 0 && { k: 'rage', ms: view.hex![side].rage, good: true },
    (view.dust?.[side] ?? 0) > 0 && { k: 'dust', n: view.dust[side] },
    view.glacier[side] > 0 && { k: 'glacier', ms: view.glacier[side], n: view.bolts.find((b) => b.hp && !b.landed && b.to === side)?.hp },
    view.regen[side] && { k: 'regen', good: true },
    view.mirror[side] > 0 && { k: 'mirror', ms: view.mirror[side], good: true },
    (view.aegisMs?.[side] ?? 0) > 0 && { k: 'aegis', ms: view.aegisMs[side], n: view.aegisStored?.[side], good: true },
    view.shroud[side] > 0 && { k: 'shroud', ms: view.shroud[side], good: true },
    view.guard[side] > 0 && { k: 'guard', ms: view.guard[side], good: true, n: view.boost?.[side]?.guard },
    (view.blessed?.[side] ?? 0) > 0 && { k: 'blessed', ms: view.blessed[side], good: true, n: view.boost?.[side]?.blessed },
  ] as (It | false | null | undefined)[]).filter((x): x is It => !!x)
  // Each timer's length = its value when it first showed (or grew).
  const seen = new Set(items.map((t) => t.k))
  for (const k of Object.keys(peaks.current)) if (!seen.has(k as RowIcon)) delete peaks.current[k]
  for (const t of items) if (t.ms !== undefined && t.ms > (peaks.current[t.k] ?? 0)) peaks.current[t.k] = t.ms
  if (!items.length) return null
  const shown = items.length > max ? items.slice(0, max - 1) : items
  const more = items.length - shown.length
  return (
    <div className="status-row">
      {shown.map((t) => (
        <span key={t.k} className={`st-icon ${t.good ? 'good' : 'bad'} ${t.dim ? 'dim' : ''}`} title={ICON_NAMES[t.k]} style={{ color: ICON_COLORS[t.k] }}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={iconPath(t.k)} />
          </svg>
          {t.n !== undefined && <b>{t.n}</b>}
          {t.ms !== undefined && (
            <i style={{ width: `${Math.min(1, t.ms / (peaks.current[t.k] || 1)) * 100}%` }} />
          )}
        </span>
      ))}
      {more > 0 && (
        <span className="st-more" title={items.slice(shown.length).map((t) => ICON_NAMES[t.k]).join(', ')}>
          +{more}
        </span>
      )}
    </div>
  )
}

/** Why a fighter can't act right now, and for how long (null = free). Your own shows on your hand. */
export function canActState(view: CombatView, side: Fid, whiff = false): { k: HandState; ms: number } | null {
  const locked = view.locked?.[side] ?? 0
  if (locked > 0) return { k: whiff ? 'whiffed' : 'interrupted', ms: locked }
  if (view.silenced[side] > 0) return { k: 'silenced', ms: view.silenced[side] }
  if ((view.staggered?.[side] ?? 0) > 0) return { k: 'staggered', ms: view.staggered[side] }
  if (view.fizzled[side] > 0) return { k: 'fizzled', ms: view.fizzled[side] }
  if ((view.recover?.[side] ?? 0) > 0) return { k: 'recover', ms: view.recover[side] }
  return null
}
