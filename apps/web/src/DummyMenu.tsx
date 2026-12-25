// Training dummy panel (Dec 24: corner panel with three short tabs, so the dummy stays in view while you change it).
// Memoized: the arena keeps running behind it.
import { memo, useState } from 'react'
import { CLASS_META, type ClassId } from './classes'
import { LOB_MIN_MS, LOB_PULL_MS } from './combat'
import { DUMMY_MOVES } from './dummyKits'
import { DummySpells } from './DummySpells'
import { Icon } from './HomeCorner'
import { GameRow, GameSlider, GameSwitch } from './SettingRows'
import { CAST_PCT, GAP_MS, SPELL_PCT, type DummyAids, type DummyClasses, type DummyPace } from './settings'

const CLASSES: ClassId[] = ['elementalist', 'summoner', 'enchanter']
const TABS = ['Dummy', 'Spells', 'You'] as const
const BLUE = { '--c': '#5a96ff' } as React.CSSProperties

export const DummyMenu = memo(function DummyMenu(props: {
  cls: ClassId
  setCls: (c: ClassId) => void
  foeCls: DummyClasses
  setFoeCls: (c: ClassId, bot: number) => void
  twoFoes: boolean
  setTwoFoes: (on: boolean) => void
  allyOn: boolean
  setAlly: (on: boolean) => void
  pools: string[][] // dummy 1, dummy 2, your teammate, like foeCls and paces
  setPool: (pool: string[], bot: number) => void
  paces: DummyPace[]
  setPace: (p: DummyPace, bot: number) => void
  aids: DummyAids
  setAids: (a: DummyAids) => void
  onDone: () => void
}) {
  const { cls, setCls, foeCls, setFoeCls, twoFoes, setTwoFoes, allyOn, setAlly, pools, setPool, paces, aids, setAids, onDone } = props
  const [tab, setTab] = useState<(typeof TABS)[number]>('Dummy')
  const [which, setWhich] = useState(0)
  const bots = allyOn ? ['Dummy 1', 'Dummy 2', 'Teammate'] : twoFoes ? ['Dummy 1', 'Dummy 2'] : ['Dummy 1']
  const bot = which < bots.length ? which : 0
  const pool = pools[bot]
  const its = foeCls[bot]
  const pace = paces[bot]
  const setPace = (p: DummyPace) => props.setPace(p, bot)
  const setSpellPct = (k: string, pct: number | null) => {
    const spellPct = { ...pace.spellPct }
    if (pct === null) delete spellPct[k]
    else spellPct[k] = Math.min(SPELL_PCT.max, Math.max(SPELL_PCT.min, Math.round(pct * 10) / 10))
    setPace({ ...pace, spellPct })
  }
  const speedPct = Math.round(10000 / pace.castPct / 25) * 25
  const size = !twoFoes ? '1v1' : allyOn ? '2v2' : '1v2'
  const setSize = (s: string) => {
    if (s === size) return
    if (s === '1v1') setTwoFoes(false)
    else if (s === '2v2') setAlly(true)
    else if (allyOn) setAlly(false)
    else setTwoFoes(true)
  }
  const pick = (names: readonly string[], on: string, set: (n: string) => void) => (
    <div className={names.length === 2 ? 'gm-g2' : 'gm-g3'} style={BLUE}>
      {names.map((n) => (
        <button key={n} className={`gm-pick gm-hx short ${n === on ? 'on' : ''}`} aria-pressed={n === on} onClick={() => set(n)}>
          <span className="gm-t">{n}</span>
        </button>
      ))}
    </div>
  )
  const classPick = (on: ClassId, set: (c: ClassId) => void) => (
    <div className="gm-g3">
      {CLASSES.map((id) => (
        <button key={id} className={`gm-pick gm-hx ${id === on ? 'on' : ''}`} style={{ '--c': CLASS_META[id].color, '--sign': `url(${CLASS_META[id].sign})` } as React.CSSProperties} aria-pressed={id === on} onClick={() => set(id)}>
          <i className="gm-sign" aria-hidden="true" />
          <span className="gm-t">{CLASS_META[id].name}</span>
        </button>
      ))}
    </div>
  )
  const who = twoFoes && pick(bots, bots[bot], (n) => setWhich(bots.indexOf(n)))
  return (
    <div className="gm gm-panel" role="dialog" aria-label="Training dummy">
      <header className="gm-head">
        <b className="gm-t">Training dummy</b>
        <button className="gm-x" aria-label="Close" onClick={onDone}>
          <Icon d="M6 6l12 12 M18 6L6 18" />
        </button>
      </header>
      <div className="gm-tabs">{pick(TABS, tab, (n) => setTab(n as typeof tab))}</div>
      <div className="dm-body gm-body" key={tab}>
        {tab === 'Dummy' && (
          <>
            {pick(['1v1', '1v2', '2v2'], size, setSize)}
            {who}
            {classPick(its, (c) => c !== its && setFoeCls(c, bot))}
            <div className="gm-list">
              <GameSlider label="Cast speed" value={speedPct} min={CAST_PCT.min} max={CAST_PCT.max} step={25} show={`${speedPct / 100}×`} onChange={(v) => setPace({ ...pace, castPct: 10000 / v })} />
              <GameSlider label="Rest" value={pace.gapMs} min={GAP_MS.min} max={GAP_MS.max} step={250} show={`${+(pace.gapMs / 1000).toFixed(2)} s`} onChange={(v) => setPace({ ...pace, gapMs: v })} />
              <GameSlider label="Parries" value={pace.parryPct} min={0} max={100} step={5} show={`${pace.parryPct}%`} onChange={(v) => setPace({ ...pace, parryPct: v })} />
              {/* Supers are the Elementalist's only. */}
              {its === 'elementalist' && <GameSlider label="Supers" value={pace.pullPct ?? 0} min={0} max={100} step={5} show={`${pace.pullPct ?? 0}%`} onChange={(v) => setPace({ ...pace, pullPct: v })} />}
              {its === 'elementalist' && (pace.pullPct ?? 0) > 0 && (
                <GameSlider label="Super hold" value={pace.pullMs || LOB_MIN_MS - 50} min={LOB_MIN_MS - 50} max={LOB_PULL_MS} step={50} show={pace.pullMs ? `${pace.pullMs / 1000} s` : 'Random'} onChange={(v) => setPace({ ...pace, pullMs: v < LOB_MIN_MS ? 0 : v })} />
              )}
              <GameSwitch label="Parry timer" value={aids.parryTimer ? 'on' : 'off'} options={[{ v: 'off', name: 'Off' }, { v: 'on', name: 'On' }]} onChange={(v) => setAids({ ...aids, parryTimer: v === 'on' })} />
            </div>
          </>
        )}
        {tab === 'Spells' && (
          <>
            {who}
            <DummySpells key={`${bot}${its}`} cls={its} pool={pool} onChange={(p) => setPool(p, bot)} spellPct={pace.spellPct} allPct={pace.castPct} onSpellPct={setSpellPct} />
            <GameRow label={`${pool.length} on`}>
              <span className="gm-seg">
                <button onClick={() => setPool(DUMMY_MOVES[its], bot)}>All</button>
                <button onClick={() => setPool([], bot)}>None</button>
              </span>
            </GameRow>
          </>
        )}
        {tab === 'You' && classPick(cls, (c) => c !== cls && setCls(c))}
      </div>
    </div>
  )
})
