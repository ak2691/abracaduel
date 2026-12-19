// TEMP dev preview of the 2D familiar/Enchanter art (delete before commit).
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import './fx2d.css'
import { classArt, ClassStatusFx, FamiliarFace } from './classFx2d'
import type { Bolt, CombatView } from './combat'
import type { FamiliarId } from './classes'

const mk = (el: string, shape: string, name: string, tier: Bolt['tier'], color: string, id: number): Bolt => ({ id, from: 'player', by: 'player', to: 'enemy', name, color, kind: 'hit', el, shape, tier, fly: 600, t: 0 })
const looks: Bolt[] = [
  mk('wolf', 'familiar', 'Bite', 'light', '#b9c6de', 1), mk('dragon', 'familiar', 'Dragon blast', 'signature', '#ff5f57', 2), mk('dragon', 'familiar', 'Spray', 'light', '#ff5f57', 3),
  mk('golem', 'familiar', 'Stone', 'heavy', '#c49a5c', 4), mk('fairy', 'familiar', 'Fairy dust', 'light', '#ff9ad5', 5), mk('raven', 'familiar', 'Peck', 'light', '#9a86ff', 6), mk('raven', 'familiar', 'Swoop', 'light', '#9a86ff', 7),
  mk('blight', 'line', 'Light Hex', 'light', '#7be06b', 8), mk('blight', 'tri_down', 'Blight', 'heavy', '#7be06b', 9), mk('ward', 'arch', 'Expose', 'heavy', '#63d2ff', 10), mk('fury', 'flame', 'Hex Bomb', 'heavy', '#ff5f6d', 11),
  mk('veil', 'veil', 'Jinx', 'heavy', '#b58cff', 12), mk('time', 'fig8', 'Doom', 'heavy', '#ffd166', 13), mk('verdict', 'blade', 'Execute', 'signature', '#ff8a3d', 14),
]
const z = { player: 0, enemy: 0 }
const view = (o: Partial<Record<string, unknown>>) => ({ exposed: z, doom: z, dust: z, intercept: z, hex: { player: { bomb: 0, bombDmg: 0, blight: 0, jinxed: false, siphon: 0, rage: 0, doom: 0, purge: 0, ...o }, enemy: {} }, ...o.top as object }) as unknown as CombatView
const frames: [string, CombatView][] = [
  ['Blight', view({ blight: 5000 })], ['Expose', view({ top: { exposed: { player: 4000 } } })], ['Jinx', view({ jinxed: true })], ['Doom 2s', view({ doom: 2000 })],
  ['Hex Bomb', view({ bomb: 3000, bombDmg: 24 })], ['Rage', view({ rage: 3000 })], ['Siphon', view({ siphon: 3000 })], ['Dust x3', view({ top: { dust: { player: 3 } } })], ['Intercept', view({ top: { intercept: { player: 2000 } } })],
]
const ids: FamiliarId[] = ['wolf', 'dragon', 'golem', 'fairy', 'raven']
createRoot(document.getElementById('root')!).render(
  <div className="fx2d" style={{ padding: 16, color: '#fff', fontFamily: 'sans-serif' }}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 160px)', gap: 8 }}>
      {looks.map((b) => (
        <div key={b.id} style={{ background: '#161622', borderRadius: 8, textAlign: 'center', fontSize: 12 }}>
          <div className="bolt-preview" style={{ width: 160, height: 160, color: b.color, filter: `drop-shadow(0 0 10px ${b.color})` }}>{classArt(b)}</div>{b.name}
        </div>
      ))}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 200px)', gap: 8, marginTop: 12 }}>
      {frames.map(([n, v]) => (
        <div key={n} style={{ position: 'relative', height: 150, background: '#20202c', borderRadius: 4, overflow: 'hidden', containerType: 'size' }}>
          <ClassStatusFx side="player" view={v} /><span style={{ position: 'absolute', left: 8, bottom: 8, fontSize: 12 }}>{n}</span>
        </div>
      ))}
    </div>
    <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
      {ids.map((id) => <div key={id} style={{ width: 48, height: 48, background: '#110e1d', borderRadius: 8 }}><FamiliarFace id={id} /></div>)}
    </div>
  </div>,
)
