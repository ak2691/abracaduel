// Settings (Nov 30): its own page from home, like Privacy, instead of a panel popping up over the menu. The
// in-match menu shares the same SettingsSections (SettingRows.tsx).
import { useState } from 'react'
import type { Hand } from './recognition'
import { DRAW_HAND_KEY, loadDrawHand } from './settings'
import { PageTop } from './HomeCorner'
import { SettingsSections } from './SettingRows'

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
        <SettingsSections
          drawHand={draw}
          onDrawHand={(n) => {
            setDraw(n)
            save(DRAW_HAND_KEY, n)
          }}
        />
      </div>
    </main>
  )
}
