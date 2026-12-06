// Training dummy menu: pick which spells it throws at you when attacking (Dec 4 mockup). One small heading per
// element (click it to turn them all on or off), then one row per spell: a checkbox, the name, and its cast time
// in a box you can type into. Times you changed show in yellow; clear the box to go back to the default.
import { useState } from 'react'
import { COMBO_INFO, ELEMENTS, chargeInfo, shapesFor, spellName } from './spells'
import { DUMMY_COMBOS, DUMMY_ELEMENTS, SPELL_PCT } from './settings'
import { dummyTimes } from './battle'

/** One section per element, plus one for all the combos. */
const GROUPS = [
  ...DUMMY_ELEMENTS.map((el) => ({ id: el, name: ELEMENTS[el].name, color: ELEMENTS[el].color, els: [el] })),
  ...(DUMMY_COMBOS.length ? [{ id: 'C', name: 'Combos', color: COMBO_INFO.color, els: DUMMY_COMBOS }] : []),
]

/** A spell's whole cast (sign + draw + ready) in seconds at a share of its default time. */
const castSecs = (key: string, share: number) => {
  const [el, sh] = key.split(':')
  const t = dummyTimes(el, sh, share)
  return (t.chargeMs + t.drawMs + t.readyMs) / 1000
}

type Props = {
  pool: string[]
  onChange: (pool: string[]) => void
  spellPct: Record<string, number> // each spell's own speed, % of its default time (missing = 100)
  allPct: number // Cast time, on top of every spell
  onSpellPct: (key: string, pct: number | null) => void
}

/** The spell rows. The menu around it (DummyMenu) has the count and the All / None / Done footer. */
export function DummySpells({ pool, onChange, spellPct, allPct, onSpellPct }: Props) {
  const toggle = (keys: string[]) => {
    const allOn = keys.every((k) => pool.includes(k))
    onChange(allOn ? pool.filter((k) => !keys.includes(k)) : [...new Set([...pool, ...keys])])
  }
  const secs = (key: string) => castSecs(key, ((spellPct[key] ?? 100) * allPct) / 10000)
  /** Set a spell's cast to `target` seconds (as shown, Cast time included), kept in range. Time isn't exactly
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
  return (
    <div className="dz-spells">
      {GROUPS.map((g) => {
        const keys = g.els.flatMap((el) => shapesFor(el).map((sh) => `${el}:${sh}`))
        const on = keys.filter((k) => pool.includes(k)).length
        return (
          <section key={g.id} style={{ '--c': g.color } as React.CSSProperties}>
            <button className="dz-el" onClick={() => toggle(keys)} title={on === keys.length ? 'Turn all off' : 'Turn all on'}>
              {g.name}
              <small>
                {on} of {keys.length} on
              </small>
            </button>
            {keys.map((key) => {
              const [el, sh] = key.split(':')
              const isOn = pool.includes(key)
              return (
                <div key={key} className={`dz-sp ${isOn ? '' : 'off'}`} style={{ '--c': chargeInfo(el).color } as React.CSSProperties}>
                  <button className="dz-pick-sp" aria-pressed={isOn} onClick={() => toggle([key])}>
                    <i className="dz-ck" aria-hidden="true" />
                    {spellName(el, sh)}
                  </button>
                  <TimeBox key={secs(key).toFixed(1)} name={spellName(el, sh)} secs={secs(key)} custom={key in spellPct && spellPct[key] !== 100}
                    min={castSecs(key, (SPELL_PCT.min * allPct) / 10000)} max={castSecs(key, (SPELL_PCT.max * allPct) / 10000)}
                    onSet={(t) => setSecs(key, t)} onDefault={() => onSpellPct(key, null)} />
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}

/** A spell's cast time in a box: type a number of seconds (kept between min and max), Enter or leave to set it;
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
    <label className={`dz-t ${p.custom ? 'custom' : ''}`} title={`${p.min.toFixed(1)} to ${p.max.toFixed(1)} s. Clear for the default.`}>
      <input type="text" inputMode="decimal" value={text} aria-label={`${p.name} cast time in seconds`}
        onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }} />
      <span>s</span>
    </label>
  )
}
