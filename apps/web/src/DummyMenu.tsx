// Training dummy settings menu (memoized: the arena keeps running behind it).
import { memo, useState, type ReactNode } from 'react'
import { LADDER, dummyTimes, wizardCastMs, type Difficulty } from './battle'
import { CLASS_META, type ClassId } from './classes'
import { LOB_MIN_MS, LOB_PULL_MS } from './combat'
import { DummySpells } from './DummySpells'
import { ALL_DUMMY_SPELLS, CAST_PCT, GAP_MS, SPELL_PCT, type DummyAids, type DummyPace } from './settings'
import { COUNTERS_ON } from './spells'

const CLASS_TILES: { id: ClassId; name: string; icon: ReactNode }[] = [
  { id: 'elementalist', name: 'Elementalist', icon: <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" /> },
  { id: 'summoner', name: 'Summoner', icon: <g><circle cx="6" cy="9" r="2.2" /><circle cx="10" cy="5" r="2.2" /><circle cx="14" cy="5" r="2.2" /><circle cx="18" cy="9" r="2.2" /><path d="M12 10c3 0 6 4 6 7 0 2-2 3-3.5 3-1.2 0-1.6-.8-2.5-.8s-1.3.8-2.5.8C8 20 6 19 6 17c0-3 3-7 6-7z" /></g> },
  { id: 'enchanter', name: 'Enchanter', icon: <path d="M12 2l2.6 6.6L21 9.5l-5 4.5 1.5 7L12 17.3 6.5 21 8 14 3 9.5l6.4-.9z" /> },
]

export const DummyMenu = memo(function DummyMenu(props: {
  onLearn: () => void
  cls: ClassId
  setCls: (c: ClassId) => void
  twoFoes: boolean
  setTwoFoes: (on: boolean) => void
  allyOn: boolean
  setAlly: (on: boolean) => void
  pools: [string[], string[]]
  setPool: (pool: string[], second: boolean) => void
  pace: DummyPace
  setPace: (p: DummyPace) => void
  aids: DummyAids
  setAids: (a: DummyAids) => void
  onDone: () => void
}) {
  const { onLearn, cls, setCls, twoFoes, setTwoFoes, allyOn, setAlly, pools, setPool, pace, setPace, aids, setAids, onDone } = props
  const total = (el: string, shape: string, pct = pace.castPct) => {
    const sp = dummyTimes(el, shape, pct / 100)
    return (sp.chargeMs + sp.drawMs + sp.readyMs) / 1000
  }
  const applyWizard = (id: string) => {
    if (!id) return setPace({ ...pace, spellPct: {}, template: null, castPct: 100 })
    const spellPct = Object.fromEntries(
      ALL_DUMMY_SPELLS.map((k) => {
        const [el, sh] = k.split(':')
        const pct = (wizardCastMs(id as Difficulty, el, sh) / (total(el, sh, 100) * 1000)) * 100
        return [k, Math.min(SPELL_PCT.max, Math.max(SPELL_PCT.min, Math.round(pct)))]
      }),
    )
    setPace({ ...pace, spellPct, template: id, castPct: 100 })
  }
  const setSpellPct = (k: string, pct: number | null) => {
    const spellPct = { ...pace.spellPct }
    if (pct === null) delete spellPct[k]
    else spellPct[k] = Math.min(SPELL_PCT.max, Math.max(SPELL_PCT.min, Math.round(pct * 10) / 10))
    setPace({ ...pace, spellPct, template: null })
  }
  const [which, setWhich] = useState(0)
  const second = twoFoes && which === 1
  const pool = pools[second ? 1 : 0]
  const gap = (ms: number) => `${(ms / 1000).toFixed(ms % 1000 ? 2 : 0).replace(/0$/, '')} s`
  const speedPct = Math.round(10000 / pace.castPct / 25) * 25
  return (
    <div className="dm dz">
      <header className="dm-head">
        <b className="leave-title">Dummy settings</b>
      </header>
      <div className="dm-body">
        <h3 className="dz-h">You</h3>
        <div className="dz-rows">
          <div className="dz-cls">
            {CLASS_TILES.map((t) => (
              <button key={t.id} className={cls === t.id ? 'on' : ''} onClick={() => setCls(t.id)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{t.icon}</svg>
                <span>{t.name}</span>
              </button>
            ))}
          </div>
          <div className="dz-r">
            <span className="dz-n">{CLASS_META[cls].lessonLabel}</span>
            <span className="dz-seg">
              <button className="on" onClick={onLearn}>Start</button>
            </span>
          </div>
        </div>
        <h3 className="dz-h">Behavior</h3>
        <div className="dz-rows">
          <label className="dz-r">
            <span className="dz-n">Match a wizard</span>
            <select className="dz-v dz-pick" value={pace.template ?? ''} onChange={(e) => applyWizard(e.target.value)}>
              <option value="">{Object.keys(pace.spellPct).length ? 'Custom' : 'Default speeds'}</option>
              {LADDER.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <StepRow label="Cast time" value={speedPct} min={CAST_PCT.min} max={CAST_PCT.max} step={25} show={`${speedPct / 100}×`} lo="Slow" hi="Fast" onChange={(v) => setPace({ ...pace, castPct: 10000 / v })} />
          <StepRow label="Rest" value={pace.gapMs} min={GAP_MS.min} max={GAP_MS.max} step={250} show={gap(pace.gapMs)} lo="Relentless" hi="Relaxed" onChange={(v) => setPace({ ...pace, gapMs: v })} />
          <StepRow label="Parry chance" value={pace.parryPct} min={0} max={100} step={5} show={`${pace.parryPct}%`} lo="Never" hi="Always" onChange={(v) => setPace({ ...pace, parryPct: v })} />
          <StepRow label="Supers" value={pace.pullPct ?? 0} min={0} max={100} step={5} show={`${pace.pullPct ?? 0}%`} lo="Never" hi="Always" onChange={(v) => setPace({ ...pace, pullPct: v })} />
          {(pace.pullPct ?? 0) > 0 && (
            <StepRow label="Super hold" value={pace.pullMs || LOB_MIN_MS - 50} min={LOB_MIN_MS - 50} max={LOB_PULL_MS} step={50} show={pace.pullMs ? `${pace.pullMs / 1000} s` : 'Random'} lo="Random" hi={`${LOB_PULL_MS / 1000} s`} onChange={(v) => setPace({ ...pace, pullMs: v < LOB_MIN_MS ? 0 : v })} />
          )}
        </div>
        <h3 className="dz-h">Help</h3>
        <div className="dz-rows">
          {COUNTERS_ON && <SwitchRow label="Counter hint" on={aids.hint} onChange={(on) => setAids({ ...aids, hint: on })} />}
          <SwitchRow label="Parry timer" on={aids.parryTimer} onChange={(on) => setAids({ ...aids, parryTimer: on })} />
        </div>
        <h3 className="dz-h">Dummies</h3>
        <div className="dz-rows">
          <SwitchRow label="How many" on={twoFoes} onChange={setTwoFoes} off="One" onLabel="Two" />
          <SwitchRow label="Teammate" on={allyOn} onChange={setAlly} />
          {twoFoes && <SwitchRow label="Editing spells of" on={which === 1} onChange={(on) => setWhich(on ? 1 : 0)} off="Left" onLabel="Right" />}
        </div>
        <h3 className="dz-h">
          Spells{twoFoes ? ` (${which ? 'right' : 'left'} dummy)` : ''}
        </h3>
        <DummySpells key={second ? 2 : 1} pool={pool} onChange={(p) => setPool(p, second)} spellPct={pace.spellPct} allPct={pace.castPct} onSpellPct={setSpellPct} />
      </div>
      <footer className="dm-foot">
        <span className="dm-count">
          <b>{pool.length}</b> of {ALL_DUMMY_SPELLS.length} spells on
        </span>
        <span className="dm-seg" role="group" aria-label="Select spells">
          <button onClick={() => setPool(ALL_DUMMY_SPELLS, second)}>All</button>
          <button onClick={() => setPool([], second)}>None</button>
        </span>
        <button className="dm-done" onClick={onDone}>
          Done
        </button>
      </footer>
    </div>
  )
})

function StepRow(props: { label: string; value: number; min: number; max: number; step: number; show: string; lo: string; hi: string; onChange: (v: number) => void }) {
  const { label, value, min, max, step, show, lo, hi, onChange } = props
  return (
    <label className="dz-r" title={`${lo} to ${hi}`}>
      <span className="dz-n">{label}</span>
      <input className="dz-range" type="range" min={min} max={max} step={step} value={value} style={{ '--f': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value))))} />
      <span className="dz-v">{show}</span>
    </label>
  )
}

function SwitchRow({ label, on, onChange, off = 'Off', onLabel = 'On' }: { label: string; on: boolean; onChange: (on: boolean) => void; off?: string; onLabel?: string }) {
  return (
    <div className="dz-r">
      <span className="dz-n">{label}</span>
      <span className="dz-seg" role="group" aria-label={label}>
        <button className={on ? '' : 'on'} aria-pressed={!on} onClick={() => onChange(false)}>{off}</button>
        <button className={on ? 'on' : ''} aria-pressed={on} onClick={() => onChange(true)}>{onLabel}</button>
      </span>
    </div>
  )
}
