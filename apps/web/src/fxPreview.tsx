// Dev page (/fx-preview.html, not in the build): every look still in the game, by class, to judge them against each other.
// ?set=elementalist|summoner|runesmith shows one class. ?t=<ms> freezes the landings that long after they hit, to look at one moment.
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import './fx2d.css'
import { CLASS_LOOKS, ClassStatusFx, FamiliarFace, SelfFx, fxColor } from './classFx2d'
import { loadFxTextures } from './fxTextures'
import { Impacts, allLooks, projectileArt, setLocalBoltClock } from './effects2d'
import { spellName } from './spells'
import type { Bolt, CombatView } from './combat'
import { ENCHANTER_CHARGES, SIGIL_IDS, type FamiliarId, type SigilView } from './classes'
import { SigilChain } from './SpellHud'

const bolt = (o: Pick<Bolt, 'el' | 'shape' | 'tier' | 'name' | 'color'>, id: number): Bolt => ({ id, from: 'player', by: 'player', to: 'enemy', kind: 'hit', fly: 200, t: 0, ...o })
const tone = (id: keyof typeof ENCHANTER_CHARGES) => ENCHANTER_CHARGES[id].color
const shatter = (runes: string[]) => ({ el: 'verdict', tier: 'heavy' as const, shape: 'line', name: `Shatter ×${runes.length}`, color: tone('verdict'), runes })
const smith = CLASS_LOOKS.filter((l) => l.el in ENCHANTER_CHARGES && !l.name.startsWith('Shatter ×'))
const LOOKS: Record<string, Bolt[]> = {
  elementalist: allLooks().filter((b) => b.kind !== 'counter' && !CLASS_LOOKS.some((l) => l.el === b.el)).map((b) => ({ ...b, name: spellName(b.el, b.shape ?? '') })),
  summoner: CLASS_LOOKS.filter((l) => !(l.el in ENCHANTER_CHARGES)).map((l, k) => bolt(l, k + 100)),
  runesmith: [...smith, ...SIGIL_IDS.map((s, i) => ({ el: s, tier: 'light' as const, shape: '', name: `${ENCHANTER_CHARGES[s].name} over two runes`, color: tone(s), trail: [tone(SIGIL_IDS[(i + 1) % 4]), tone(SIGIL_IDS[(i + 2) % 4])] })), shatter([tone('fury'), tone('blight')]), shatter([tone('time'), tone('veil'), tone('time')]), shatter([tone('fury'), tone('blight'), tone('time'), tone('veil')])].map((l, k) => ({ ...bolt(l, k + 200), runes: 'runes' in l ? l.runes : undefined, trail: 'trail' in l ? l.trail : undefined })),
}

const z = { player: 0, enemy: 0 }
const view = (hex: object, top: object = {}) =>
  ({ exposed: z, doom: z, dust: z, intercept: z, floats: [], notes: [], hex: { player: { bomb: 0, bombDmg: 0, blight: 0, jinxed: false, siphon: 0, rage: 0, doom: 0, purge: 0, ...hex }, enemy: {} }, ...top }) as unknown as CombatView
const float = (text: string, color: string, id: number) => [{ id, side: 'player', text, color, t: 0 }]
const FRAMES: Record<string, [string, CombatView][]> = {
  elementalist: [],
  summoner: [['Fairy dust ×1', view({}, { dust: { player: 1 } })], ['Fairy dust ×3', view({}, { dust: { player: 3 } })]],
  runesmith: [
    ...SIGIL_IDS.flatMap((s, k): [string, CombatView][] => [
      [`Plant ${ENCHANTER_CHARGES[s].name}`, view({}, { floats: float(`${ENCHANTER_CHARGES[s].name} Rune`, tone(s), 910 + k) })],
      [`Fuse ${ENCHANTER_CHARGES[s].name}`, view({}, { floats: float(`Fused ${ENCHANTER_CHARGES[s].name}!`, tone(s), 920 + k) })],
    ]),
    ['Shield', view({}, { aegisMs: { player: 4000 }, aegisStored: z })], ['Shield, charged', view({}, { aegisMs: { player: 4000 }, aegisStored: { player: 10 } })],
    ['Strengthen', view({}, { floats: float('Strengthened!', tone('ward'), 903) })],
    ['Thorn on them', view({ blight: 5000 })], ['Heart heals you', view({}, { floats: float('+12', tone('time'), 902) })],
  ],
}
const sg = (id: SigilView['id'], hp: number, hpMax = 48, fuses: SigilView['fuses'] = []): SigilView => ({ id, hp, hpMax, fuses })
const chains: [string, SigilView[], boolean][] = [
  ['Chain of 1', [sg('fury', 48)], false],
  ['Chain of 3, front fused and hurt', [sg('blight', 30, 96, ['fury', 'veil']), sg('time', 48), sg('veil', 48)], false],
  ['Chain of 4, strengthened, shield up', [sg('fury', 14, 96), sg('blight', 60, 96), sg('time', 96, 96), sg('veil', 96, 96)], true],
]
const ids: FamiliarId[] = ['wolf', 'dragon', 'golem', 'fairy', 'raven']
// ?cols=3&h=300 makes the landing cells bigger, e.g. to look at one on a phone-shaped window.
const query = new URLSearchParams(location.search)
// ?view=away or ?view=front shows the 2.5D art: a spell's back, or its face coming at you.
const SIDE = (query.get('view') ?? undefined) as 'away' | 'front' | undefined
const cell = { position: 'relative', height: +(query.get('h') ?? 170), background: 'linear-gradient(#5a5560, #39363f)', overflow: 'hidden', containerType: 'size' } as const
const tag = { position: 'absolute', left: 8, top: 6, zIndex: 9, textShadow: '0 1px 3px #000' } as const
const grid = (n: number) => ({ display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, gap: 6 })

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
  const only = new URLSearchParams(location.search).get('set')
  return (
    <div className="fx2d" style={{ padding: 12, color: '#fff', font: '13px sans-serif' }}>
      {Object.keys(LOOKS).filter((c) => !only || c === only).map((c) => (
        <section key={c} data-set={c} style={{ marginBottom: 24 }}>
          <h2 style={{ textTransform: 'capitalize', margin: '0 0 8px' }}>{c}</h2>
          {c === 'summoner' && (
            <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
              {[34, 96].flatMap((w) => ids.map((id) => <div key={id + w} style={{ width: w, height: w, background: '#1c1830', borderRadius: 6 }}><FamiliarFace id={id} /></div>))}
            </div>
          )}
          <div style={grid(8)}>
            {LOOKS[c].map((b) => [b, projectileArt(b, SIDE)] as const).filter(([, art]) => art).map(([b, art]) => (
              <div key={b.id} style={{ background: '#2a2832', textAlign: 'center', paddingBottom: 6 }}>
                <div style={{ color: fxColor(b), filter: `drop-shadow(0 0 8px ${fxColor(b)})` }}>{art}</div>{b.name}
              </div>
            ))}
          </div>
          <h3 style={{ margin: '14px 0 6px' }}>When it lands</h3>
          <div style={grid(+(query.get('cols') ?? 5))}>
            {LOOKS[c].filter((b) => b.kind === 'hit').map((b) => <div key={b.id} style={cell}><Impacts side="enemy" bolts={[b]} /><span style={tag}>{b.name}</span></div>)}
          </div>
          {FRAMES[c].length > 0 && <h3 style={{ margin: '14px 0 6px' }}>On a player's side</h3>}
          <div style={grid(+(query.get('cols') ?? 5))}>
            {FRAMES[c].map(([n, v]) => (
              <div key={n} style={cell}><ClassStatusFx side="player" view={v} /><SelfFx side="player" view={v} /><span style={tag}>{n}</span></div>
            ))}
            {c === 'runesmith' && chains.map(([n, l, f]) => (
              <div key={n} style={{ ...cell, '--st': '30px', '--nm': '14px' } as React.CSSProperties}><div style={{ padding: 20 }}><SigilChain sigils={l} fortified={f} shielded={f} side="you" /></div><span style={tag}>{n}</span></div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
// Only once the textures are baked: they'd otherwise pop in after ?t= has frozen the page.
const start = () => (document.documentElement.classList.contains('tx') ? createRoot(document.getElementById('root')!).render(<Page />) : void setTimeout(start, 50))
setLocalBoltClock(false) // nothing here was really thrown: a flight starts as it appears
loadFxTextures()
start()
