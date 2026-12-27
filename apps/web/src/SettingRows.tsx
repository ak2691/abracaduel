// Setting rows (Dec 24, menus.css): the name on the left, a thick slider or a few choices, and the value on the right.
// Used by the fight Menu, home Settings and the training dummy's panel.
import { memo, useState, type ReactNode } from 'react'
import { PUSH_MAX, PUSH_MIN, SIGN_DELAY_MAX, getPushGrowth, getSignDelay, setPushGrowth, setSignDelay, loadFpsSetting } from './settings'
import { setFpsSetting } from './perfStats'
import { getVolume, play, setVolume } from './sfx'

export function GameRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="gm-row">
      <span className="gm-row-name">{label}</span>
      {children}
    </div>
  )
}

export function GameSlider(p: { label: string; min: number; max: number; value: number; step?: number; show: string; onChange: (v: number) => void; onRelease?: () => void }) {
  const fill = ((p.value - p.min) / (p.max - p.min)) * 100
  return (
    <label className="gm-row">
      <span className="gm-row-name">{p.label}</span>
      <input type="range" min={p.min} max={p.max} step={p.step ?? 1} value={p.value} style={{ '--f': `${fill}%` } as React.CSSProperties}
        onChange={(e) => p.onChange(Math.min(p.max, Math.max(p.min, +e.target.value)))} onPointerUp={p.onRelease} />
      <span className="gm-row-value">{p.show}</span>
    </label>
  )
}

export function GameSwitch<T extends string>(p: { label: string; value: T; options: { v: T; name: string }[]; onChange: (v: T) => void }) {
  return (
    <GameRow label={p.label}>
      <span className="gm-seg" role="group" aria-label={p.label}>
        {p.options.map((o) => (
          <button key={o.v} className={o.v === p.value ? 'on' : ''} aria-pressed={o.v === p.value} onClick={() => p.onChange(o.v)}>
            {o.name}
          </button>
        ))}
      </span>
    </GameRow>
  )
}

/** Dec 17: an on-screen frame counter in fights (perfStats.ts). Applies from the next fight. */
export function FpsCounterSlab() {
  const [mode, setMode] = useState(loadFpsSetting)
  return (
    <GameSwitch
      label="Frame counter"
      value={mode}
      options={[{ v: 'off', name: 'Off' }, { v: 'fps', name: 'FPS' }, { v: 'full', name: 'Details' }]}
      onChange={(v) => {
        setMode(v)
        setFpsSetting(v)
      }}
    />
  )
}

/** Dec 7: laptops with two graphics chips often run the browser on the weaker built-in one, which made hand
 *  tracking slow and the arena drop frames (fixed by switching to the dedicated chip). A web page can't switch it,
 *  so this tells players how. Not shown on phones and tablets, which use their one chip. */
export function GpuTipSlab() {
  const ua = navigator.userAgent
  if (/Android|iPhone|iPad|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return null
  return (
    <div className="gm-row">
      <span className="gm-row-name">Choppy?</span>
      <p>Make sure your browser runs on your computer's dedicated graphics card (GPU), not the built-in one. Set it to high performance in your system's graphics settings, then restart the browser.</p>
    </div>
  )
}

export function PushSlab() {
  const [pct, setPct] = useState(() => Math.round((getPushGrowth() - 1) * 100))
  return (
    <GameSlider
      label="Push"
      min={PUSH_MIN}
      max={PUSH_MAX}
      value={pct}
      show={`${pct}%`}
      onChange={(v) => {
        setPct(v)
        setPushGrowth(1 + v / 100)
      }}
    />
  )
}

export function SignDelaySlab() {
  const [ms, setMs] = useState(getSignDelay)
  return (
    <GameSlider
      label="Sign delay"
      min={0}
      max={SIGN_DELAY_MAX}
      step={10}
      value={ms}
      show={`${ms} ms`}
      onChange={(v) => {
        setMs(v)
        setSignDelay(v)
      }}
    />
  )
}

export function VolumeSlab() {
  const [vol, setVol] = useState(() => Math.round(getVolume() * 100))
  return (
    <GameSlider
      label="Volume"
      min={0}
      max={100}
      value={vol}
      show={`${vol}%`}
      onChange={(v) => {
        setVol(v)
        setVolume(v / 100)
      }}
      onRelease={() => play('charge_F', { vol: 0.6 })}
    />
  )
}

/** Every setting at once (Dec 24: nothing folded away), on both the Settings page and the fight Menu. Memoized: the fight
 *  keeps redrawing the page behind the Menu. */
export const SettingsSections = memo(function SettingsSections({ drawHand, onDrawHand }: { drawHand: 'left' | 'right'; onDrawHand: (h: 'left' | 'right') => void }) {
  return (
    <div className="gm gm-sets">
      <div className="gm-g2" role="group" aria-label="Draw with" style={{ '--c': '#ffd24d', '--sign': 'url(/hands/asl-one.png)' } as React.CSSProperties}>
        {(['left', 'right'] as const).map((h) => (
          <button key={h} className={`gm-pick gm-hx tall ${h}${h === drawHand ? ' on' : ''}`} aria-pressed={h === drawHand} onClick={() => onDrawHand(h)}>
            <i className={`gm-sign ${h === 'left' ? 'flip' : ''}`} aria-hidden="true" />
            <span className="gm-t">Draw with {h}</span>
          </button>
        ))}
      </div>
      <div className="gm-list">
        <PushSlab />
        <SignDelaySlab />
        <VolumeSlab />
      </div>
      <div className="gm-list">
        <FpsCounterSlab />
        <GpuTipSlab />
      </div>
    </div>
  )
})
