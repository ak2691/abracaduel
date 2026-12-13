// Settings (Nov 30): its own page from home, like Privacy, instead of a panel popping up over the menu. The
// in-match menu keeps the same sections (SettingRows.tsx).
import { useState } from 'react'
import type { Hand } from './recognition'
import { DRAW_HAND_KEY, loadDrawHand } from './settings'
import { PageTop } from './HomeCorner'
import { GpuTipSlab, PushSlab, SignDelaySlab, SlabChoice, SlabSection, HintLine, SpellTrailsSlab, EffectParticlesSlab, VolumeSlab } from './SettingRows'

const save = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* not saved: fine */
  }
}

export function SettingsPage({ onHome }: { onHome: () => void }) {
  const [draw, setDraw] = useState<Hand>(() => loadDrawHand())
  return (
    <main className="page info-page settings-page">
      <PageTop low crumb="Settings" color="#c9c7d6" onBack={onHome} back="Home" />
      <div className="settings-list">
        <HintLine />
        <SlabSection title="Controls" startOpen>
          <SlabChoice
            label="Draw with"
            value={draw}
            options={[{ v: 'left', name: 'Left' }, { v: 'right', name: 'Right' }]}
            onChange={(n) => {
              setDraw(n)
              save(DRAW_HAND_KEY, n)
            }}
          />
          <PushSlab />
          <SignDelaySlab />
        </SlabSection>
        <SlabSection title="Display">
          <SpellTrailsSlab />
          <EffectParticlesSlab />
          <GpuTipSlab />
        </SlabSection>
        <SlabSection title="Sound">
          <VolumeSlab />
        </SlabSection>
      </div>
    </main>
  )
}
