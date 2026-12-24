// Training dummy menu: which moves it uses when attacking. One row per element, familiar or rune: its sign (tap to turn
// the whole row on or off), then a tile per move with its drawing and its cast time in a box you can type into. Times
// you changed show in yellow; clear the box to go back to the default.
import { useState } from 'react'
import type { ClassId } from './classes'
import { dummyTimes } from './battle'
import { DUMMY_KITS, type DummyMoveInfo } from './dummyKits'
import { SHAPE_PATHS } from './shapePaths'
import { SPELL_PCT } from './settings'

/** A move's whole cast (sign + draw + ready) in seconds at a share of its default time. */
const castSecs = (key: string, share: number) => {
  const [el, sh] = key.split(':')
  const t = dummyTimes(el, sh, share)
  return (t.chargeMs + t.drawMs + t.readyMs) / 1000
}

type Props = {
  cls: ClassId
  pool: string[]
  onChange: (pool: string[]) => void
  spellPct: Record<string, number> // each move's own speed, % of its default time (missing = 100)
  allPct: number // Cast speed, on top of every move
  onSpellPct: (key: string, pct: number | null) => void
}

export function DummySpells({ cls, pool, onChange, spellPct, allPct, onSpellPct }: Props) {
  const toggle = (keys: string[]) => {
    const allOn = keys.every((k) => pool.includes(k))
    onChange(allOn ? pool.filter((k) => !keys.includes(k)) : [...new Set([...pool, ...keys])])
  }
  const secs = (key: string) => castSecs(key, ((spellPct[key] ?? 100) * allPct) / 10000)
  /** Set a move's cast to `target` seconds (as shown, Cast speed included), kept in range. Time isn't exactly
   *  proportional to the speed % (some parts don't scale), so the % is searched for. */
  const setSecs = (key: string, target: number) => {
    let [lo, hi] = [SPELL_PCT.min, SPELL_PCT.max]
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2
      if (castSecs(key, (mid * allPct) / 10000) < target) lo = mid
      else hi = mid
    }
    onSpellPct(key, (lo + hi) / 2)
  }
  const tile = ({ key, name, color }: DummyMoveInfo) => {
    const isOn = pool.includes(key)
    return (
      <div key={key} className={`gm-sp gm-hx ${isOn ? 'on' : ''}`} style={{ '--c': color } as React.CSSProperties}>
        <button className="gm-sp-pick" aria-pressed={isOn} onClick={() => toggle([key])}>
          <svg viewBox="0 0 40 40" aria-hidden="true"><path d={SHAPE_PATHS[key.split(':')[1]]} /></svg>
          <b>{name}</b>
        </button>
        <TimeBox key={secs(key).toFixed(1)} name={name} secs={secs(key)} custom={key in spellPct && spellPct[key] !== 100}
          min={castSecs(key, (SPELL_PCT.min * allPct) / 10000)} max={castSecs(key, (SPELL_PCT.max * allPct) / 10000)}
          onSet={(t) => setSecs(key, t)} onDefault={() => onSpellPct(key, null)} />
      </div>
    )
  }
  return (
    <div className="gm-list">
      {DUMMY_KITS[cls].map((g) => {
        const keys = g.moves.map((m) => m.key)
        const some = keys.some((k) => pool.includes(k))
        return (
          <section key={g.id} className="gm-el" style={{ '--c': g.color } as React.CSSProperties}>
            <button className={`gm-el-head ${some ? 'on' : ''}`} onClick={() => toggle(keys)} aria-label={`All ${g.name}`} aria-pressed={keys.every((k) => pool.includes(k))}>
              <i className="gm-sign" style={{ '--sign': `url(${g.sign})` } as React.CSSProperties} />
            </button>
            <div className={g.moves.length === 2 ? 'gm-g2' : 'gm-g3'}>{g.moves.map(tile)}</div>
          </section>
        )
      })}
    </div>
  )
}

/** A move's cast time in a box: type a number of seconds (kept between min and max), Enter or leave to set it;
 *  an empty box goes back to the default. */
function TimeBox(p: { name: string; secs: number; custom: boolean; min: number; max: number; onSet: (t: number) => void; onDefault: () => void }) {
  const [text, setText] = useState(p.secs.toFixed(1))
  const commit = () => {
    if (!text.trim()) {
      if (p.custom) p.onDefault()
      return setText(p.secs.toFixed(1))
    }
    const t = Number(text)
    if (!Number.isFinite(t)) return setText(p.secs.toFixed(1))
    const c = Math.round(Math.min(p.max, Math.max(p.min, t)) * 10) / 10
    setText(c.toFixed(1))
    if (Math.abs(c - p.secs) > 0.01) p.onSet(c)
  }
  return (
    <label className={`gm-time ${p.custom ? 'custom' : ''}`}>
      <input type="text" inputMode="decimal" value={text} style={{ width: `${Math.max(text.length, 3) - 0.5}ch` }} aria-label={`${p.name} cast time in seconds`}
        onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }} />
      <span>s</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21l1.2-5.2L16.5 3.5a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L8.2 19.8z" /></svg>
    </label>
  )
}
