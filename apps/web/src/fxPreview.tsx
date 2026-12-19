// Dev page (/fx-preview.html, not in the build): every Summoner and Enchanter look side by side, to judge them against
// each other. ?t=<ms> freezes the landings that long after they hit, to look at one moment.
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import './fx2d.css'
import { CLASS_LOOKS, ClassStatusFx, FamiliarFace, SelfFx, classArt, fxColor } from './classFx2d'
import { Impacts } from './effects2d'
import type { Bolt, CombatView } from './combat'
import { ENCHANTER_CHARGES, type FamiliarId } from './classes'

const bolt = (o: Pick<Bolt, 'el' | 'shape' | 'tier' | 'name' | 'color'>, id: number): Bolt => ({ id, from: 'player', by: 'player', to: 'enemy', kind: 'hit', fly: 200, t: 0, ...o })
const looks = CLASS_LOOKS.map((l, k) => bolt({ ...l, name: l.name || l.el }, k + 1))
const pop = bolt({ el: 'fury', shape: 'bomb_pop', tier: 'signature', name: 'Hex Bomb!', color: ENCHANTER_CHARGES.fury.color }, 50)
const hits = [...looks.filter((b) => ['raven', 'ward', 'wolf', 'time'].includes(b.el)), pop]

const z = { player: 0, enemy: 0 }
const view = (hex: object, top: object = {}) =>
  ({ exposed: z, doom: z, dust: z, intercept: z, floats: [], notes: [], hex: { player: { bomb: 0, bombDmg: 0, blight: 0, jinxed: false, siphon: 0, rage: 0, doom: 0, purge: 0, ...hex }, enemy: {} }, ...top }) as unknown as CombatView
const float = (text: string, color: string, id: number) => [{ id, side: 'player', text, color, t: 0 }]
const GREEN = ENCHANTER_CHARGES.blight.color
const frames: [string, CombatView][] = [
  ['Doom, start', view({ doom: 2600 })], ['Doom, half', view({ doom: 1500 })], ['Doom, about to land', view({ doom: 100 })],
  ['Bomb, start', view({ bomb: 4500 })], ['Bomb, half', view({ bomb: 2500 })], ['Bomb, about to blow', view({ bomb: 100 })],
  ['Aegis', view({}, { aegisMs: { player: 4000 }, aegisStored: z })], ['Aegis, charged', view({}, { aegisMs: { player: 4000 }, aegisStored: { player: 10 } })], ['Expose', view({}, { exposed: { player: 4000 } })],
  ['Blight', view({ blight: 5000 })], ['Jinx', view({ jinxed: true })], ['Siphon', view({ siphon: 3000 })], ['Blood Rage', view({ rage: 3000 })], ['Purge', view({ purge: 3000 })],
  ['Dust 1', view({}, { dust: { player: 1 } })], ['Dust 3', view({}, { dust: { player: 3 } })], ['Intercept', view({}, { intercept: { player: 2000 } })],
  ['Heal 12', view({}, { floats: float('+12', '#6be38a', 901) })], ['Lifesteal 12', view({ siphon: 3000 }, { floats: float('+12', GREEN, 902) })], ['Aegis cast', view({}, { floats: float('Aegis!', ENCHANTER_CHARGES.ward.color, 903) })],
  ['Doom lands', view({}, { notes: [{ id: 904, side: 'player', name: 'Doom!' }] })],
]
const ids: FamiliarId[] = ['wolf', 'dragon', 'golem', 'fairy', 'raven']
const cell = { position: 'relative', height: 170, background: 'linear-gradient(#5a5560, #39363f)', overflow: 'hidden', containerType: 'size' } as const

// eslint-disable-next-line react-refresh/only-export-components
function Page() {
  useEffect(() => {
    const t = new URLSearchParams(location.search).get('t')
    if (t === null) return
    const id = setTimeout(() => {
      for (const a of document.getAnimations()) {
        const el = (a.effect as KeyframeEffect | null)?.target
        if (!el?.closest('.impact, .self-fx')) continue
        a.pause()
        a.currentTime = +t + (el.closest('.impact') ? 200 : 0)
      }
    }, 300)
    return () => clearTimeout(id)
  }, [])
  return (
    <div className="fx2d" style={{ padding: 12, color: '#fff', font: '12px sans-serif' }}>
      <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
        {[34, 96].flatMap((w) => ids.map((id) => <div key={id + w} style={{ width: w, height: w, background: '#1c1830', borderRadius: 6 }}><FamiliarFace id={id} /></div>))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
        {looks.map((b) => (
          <div key={b.id} style={{ background: '#2a2832', textAlign: 'center' }}>
            <div style={{ color: fxColor(b), filter: `drop-shadow(0 0 8px ${fxColor(b)})` }}>{classArt(b)}</div>{b.name}
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginTop: 10 }}>
        {hits.map((b) => <div key={b.id} style={cell}><Impacts side="enemy" bolts={[b]} /></div>)}
        {frames.map(([n, v]) => (
          <div key={n} style={cell}><ClassStatusFx side="player" view={v} /><SelfFx side="player" view={v} /><span style={{ position: 'absolute', left: '40%', top: '45%' }}>{n}</span></div>
        ))}
      </div>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Page />)
