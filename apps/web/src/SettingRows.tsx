// Game-style setting rows (Nov 25, reference: TETR.IO's config): each setting is its own slab with the name on
// the left in the title font, a full-width control in the middle (end words under a slider), and the exact
// value in a box on the right. Used by the in-match menu and home Settings.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PUSH_MAX, PUSH_MIN, SIGN_DELAY_MAX, getTrailSetting, getParticleSetting, setParticleSetting, setTrailSetting, getPushGrowth, getSignDelay, setPushGrowth, setSignDelay, loadFpsSetting, getFrameCap, setFrameCap, getPowerPos, setPowerPos, type PowerPos } from './settings'
import { setFpsSetting } from './perfStats'
import { getVolume, play, setVolume } from './sfx'

export function SlabSlider(p: { label: string; min: number; max: number; value: number; lo: string; hi: string; unit?: string; step?: number; show?: string; onChange: (v: number) => void; onRelease?: () => void; hint?: string; children?: ReactNode }) {
  const fill = ((p.value - p.min) / (p.max - p.min)) * 100
  return (
    <div className="slab" data-hint={p.hint}>
      <span className="slab-label">{p.label}</span>
      <div className="slab-track">
        <input
          type="range"
          min={p.min}
          max={p.max}
          step={p.step ?? 1}
          value={p.value}
          aria-label={p.label}
          style={{ '--fill': `${fill}%` } as React.CSSProperties}
          onChange={(e) => p.onChange(+e.target.value)}
          onPointerUp={p.onRelease}
        />
        <div className="slab-ends">
          <small>{p.lo}</small>
          <small>{p.hi}</small>
        </div>
      </div>
      <b className="slab-value">
        {p.show ?? (
          <>
            {p.value}
            <small>{p.unit ?? '%'}</small>
          </>
        )}
      </b>
      {p.children && <div className="slab-hint">{p.children}</div>}
    </div>
  )
}

export function SlabChoice<T extends string>(p: { label: string; value: T; options: { v: T; name: string }[]; onChange: (v: T) => void; hint?: string }) {
  return (
    <div className="slab" data-hint={p.hint}>
      <span className="slab-label">{p.label}</span>
      <div className="slab-choice" role="group" aria-label={p.label}>
        {p.options.map((o) => (
          <button key={o.v} className={o.v === p.value ? 'on' : ''} aria-pressed={o.v === p.value} onClick={() => p.onChange(o.v)}>
            {o.name}
          </button>
        ))}
      </div>
    </div>
  )
}

export function SpellTrailsSlab() {
  const [mode, setMode] = useState(getTrailSetting)
  return (
    <SlabChoice
      label="Spell trails"
      value={mode}
      options={[{ v: 'clean', name: 'Clean' }, { v: 'full', name: 'Full' }, { v: 'off', name: 'Off' }]}
      hint="Lessens or hides flying spell particle trails so drawings and incoming spells stay clear in busy fights."
      onChange={(v) => {
        setMode(v)
        setTrailSetting(v)
      }}
    />
  )
}

export function EffectParticlesSlab() {
  const [level, setLevel] = useState(getParticleSetting)
  return (
    <SlabChoice
      label="Effect particles"
      value={level}
      options={[{ v: 'low', name: 'Low' }, { v: 'medium', name: 'Medium' }, { v: 'high', name: 'High' }]}
      hint="How many sparks, embers and droplets every spell effect shows. Lower it for slower devices or calmer fights."
      onChange={(v) => {
        setLevel(v)
        setParticleSetting(v)
      }}
    />
  )
}

/** Dec 17: an on-screen frame counter in fights (perfStats.ts). Applies from the next fight. */
export function FpsCounterSlab() {
  const [mode, setMode] = useState(loadFpsSetting)
  return (
    <SlabChoice
      label="Frame counter"
      value={mode}
      options={[{ v: 'off', name: 'Off' }, { v: 'fps', name: 'FPS' }, { v: 'full', name: 'Details' }]}
      hint="Shows the frame rate during fights, above your camera. Details also shows what is using the time. Applies from the next fight."
      onChange={(v) => {
        setMode(v)
        setFpsSetting(v)
      }}
    />
  )
}

/** Dec 18: where the 4-pip power chips sit in fights. */
export function PowerPosSlab() {
  const [pos, setPos] = useState<PowerPos>(getPowerPos)
  return (
    <SlabChoice
      label="Power bar"
      value={pos}
      options={[{ v: 'left', name: 'Left' }, { v: 'bottom', name: 'Bottom' }, { v: 'right', name: 'Right' }]}
      hint="Moves your power chips to the left side, bottom center, or right side of your view."
      onChange={(v) => {
        setPos(v)
        setPowerPos(v)
      }}
    />
  )
}

/** Dec 17: 30 fps draws the arena half as often, leaving more of a phone's graphics chip to hand tracking. */
export function FrameCapSlab() {
  const [cap, setCap] = useState(getFrameCap)
  return (
    <SlabChoice
      label="Arena frame rate"
      value={String(cap) as '60' | '30'}
      options={[{ v: '60', name: '60' }, { v: '30', name: '30' }]}
      hint="30 draws the arena half as often, so hand tracking gets more of the graphics chip. Try it if your hands feel laggy on a phone."
      onChange={(v) => {
        const n = v === '30' ? 30 : 60
        setCap(n)
        setFrameCap(n)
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
    <div className="slab gpu-tip">
      <span className="slab-label">Choppy?</span>
      <p className="slab-hint">Make sure your browser runs on your computer's dedicated graphics card (GPU), not the built-in one. Set it to high performance in your system's graphics settings, then restart the browser.</p>
    </div>
  )
}

export function PushSlab() {
  const [pct, setPct] = useState(() => Math.round((getPushGrowth() - 1) * 100))
  return (
    <SlabSlider
      label="Push"
      min={PUSH_MIN}
      max={PUSH_MAX}
      value={pct}
      lo="Gentle"
      hi="Big shove"
      hint="How much closer your hand moves to throw. Lower is easier but can go off by accident."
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
    <SlabSlider
      label="Sign delay"
      min={0}
      max={SIGN_DELAY_MAX}
      step={10}
      value={ms}
      unit="ms"
      lo="Instant"
      hi="Steady"
      hint="How long you hold a letter before it counts. Add some if letters go off while you move between them."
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
    <SlabSlider
      label="Volume"
      min={0}
      max={100}
      value={vol}
      lo="Quiet"
      hi="Loud"
      onChange={(v) => {
        setVol(v)
        setVolume(v / 100)
      }}
      onRelease={() => play('charge_F', { vol: 0.6 })}
    />
  )
}

/** A settings group (Nov 30): a header you tap to open or close it. Closed at first, so the menu is a short list. */
export function SlabSection({ title, children, startOpen = false }: { title: string; children: ReactNode; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  return (
    <section className={`slab-section ${open ? 'open' : ''}`}>
      <h3>
        <button className="slab-head" aria-expanded={open} onClick={() => setOpen(!open)}>
          {title}
          <svg className="slab-caret" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </h3>
      {open && children}
    </section>
  )
}


/** One line above the settings that shows what the setting under the pointer (or last tapped) does (Dec 4 menus
 *  mockup), instead of a paragraph under every row. Listens on its own parent only, and redraws only itself. */
export function HintLine() {
  const ref = useRef<HTMLParagraphElement>(null)
  const [hint, setHint] = useState<string | null>(null)
  useEffect(() => {
    const host = ref.current?.parentElement
    if (!host) return
    const over = (e: Event) => setHint((e.target as Element).closest?.('[data-hint]')?.getAttribute('data-hint') ?? null)
    const out = () => setHint(null)
    host.addEventListener('pointerover', over)
    host.addEventListener('focusin', over)
    host.addEventListener('pointerleave', out)
    return () => {
      host.removeEventListener('pointerover', over)
      host.removeEventListener('focusin', over)
      host.removeEventListener('pointerleave', out)
    }
  }, [])
  return (
    <p ref={ref} className={`hint-line ${hint ? 'on' : ''}`} aria-live="polite">
      {hint ?? 'Hover or tap a setting to see what it does'}
    </p>
  )
}

/** Shared settings sections (Controls, Display, Sound) used on both the Settings page and the in-match menu. */
export function SettingsSections({ drawHand, onDrawHand, soundExtra }: { drawHand: 'left' | 'right'; onDrawHand: (h: 'left' | 'right') => void; soundExtra?: ReactNode }) {
  return (
    <>
      <HintLine />
      <SlabSection title="Controls" startOpen>
        <SlabChoice label="Draw with" value={drawHand} options={[{ v: 'left', name: 'Left' }, { v: 'right', name: 'Right' }]} onChange={onDrawHand} />
        <PushSlab />
        <SignDelaySlab />
      </SlabSection>
      <SlabSection title="Display">
        <PowerPosSlab />
        <SpellTrailsSlab />
        <EffectParticlesSlab />
        <FrameCapSlab />
        <FpsCounterSlab />
        <GpuTipSlab />
      </SlabSection>
      <SlabSection title="Sound">
        <VolumeSlab />
        {soundExtra}
      </SlabSection>
    </>
  )
}
