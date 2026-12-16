// Pure HUD formatting helpers extracted from SpellHud.tsx (keeps React Fast Refresh clean).
import { beaterOf, type Snapshot } from './battle'
import type { Fid } from './combat'
import { BEATS, COMBO, COMBO_MIX, COUNTERS_ON, ELEMENTS, chargeInfo, isMixCounter, mixCounter } from './spells'

/** A fighter's charge as words for their health bar, in three lengths. */
export function chargeWords(el: string | null, mix: string[]): { full: string; short: string; tiny: string; len: string } | null {
  if (!el) return null
  const one = (w: string) => ({ full: w, short: w, tiny: w, len: '' })
  if (el === '?') return one('Hidden')
  const parts = el === COMBO ? mix : COMBO_MIX[el]
  if (!parts) return one(chargeInfo(el).name)
  if (!parts.length) return one('Combo')
  const name = el === COMBO ? '' : `${chargeInfo(el).name}: `
  const full = name + parts.map((e) => ELEMENTS[e].name).join(' + ')
  const short = name + parts.join(' + ')
  const TINY: Record<string, string> = { glacier: 'Glacier', thermal: 'Thermal' }
  const tiny = (el === COMBO ? '' : `${TINY[el] ?? chargeInfo(el).name}: `) + parts.join('+')
  const len = full.length >= 24 ? 'len-l' : full.length >= 20 ? 'len-m' : full.length >= 15 ? 'len-s' : ''
  return { full, short, tiny, len: `combo ${len}` }
}

/** What beats what a fighter is charging or casting (Training's counter hint, or a practice bot's intro hint). */
export function counterHint(fight: Snapshot, id: Fid, c: Snapshot['enemyCast'] | null | undefined, show: boolean): { text: string; color: string } | null {
  const silenced = fight.running && fight.silenced[id] > 0
  if (!COUNTERS_ON || silenced || fight.shroud[id] > 0) return null
  const el = fight.charge[id] ?? (c && c.el !== '?' ? c.el : null)
  const dummyHint = !show ? null : el && el in COMBO_MIX ? mixCounter(COMBO_MIX[el].map(beaterOf)) : c && c.el in BEATS ? beaterOf(c.el) : null
  const hint = dummyHint ?? (id === 'enemy' ? fight.hint ?? null : null)
  if (!hint) return null
  return {
    text: isMixCounter(hint) ? `Counter with C, ${ELEMENTS[hint[1]].name}, ${ELEMENTS[hint[2]].name}` : `Counter with ${ELEMENTS[hint].name}`,
    color: chargeInfo(hint).color,
  }
}
