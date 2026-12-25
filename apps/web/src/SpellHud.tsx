// Fight HUD pieces & online match overlays extracted from SpellPage.tsx.
import { memo, useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ENCH, ENCHANTER_CHARGES, ENCHANTER_SHAPE, STANCE_NAME, SUMMON_CHARGES, signImg, type ClassId, type EnchanterId, type FamiliarView, type SigilView } from './classes'
import { SHAPE_PATHS } from './shapePaths'
import { LOB_PULL_MS, PARRY_POWER, pips as pipText, type Mark } from './combat'
import { HomeButton } from './HomeCorner'
import { OnlineArena, type LobbyInfo } from './online'
import { PlayMenu } from './PlayMenu'
import { PowerChip } from './PowerChip'
import { CHIP_PATH } from './chipShape'
import { QUICK_CHAT } from './protocol'
import { RoomPage } from './RoomPage'
import { ELEMENTS, chargeInfo, comboOf, elementOn } from './spells'
import { FamiliarFace, ModeMark } from './classFx2d'
import { RuneTravel, Travel } from './arena25/Travel'

export const QuickChat = memo(function QuickChat({ muted, say, setMuted, onBack }: { muted: boolean; say: (line: number) => void; setMuted: (on: boolean) => void; onBack: () => void }) {
  return (
    <>
      <b className="leave-title">Quick chat</b>
      <div className="quick-chat-lines">
        {QUICK_CHAT.map((t, i) => (
          <button key={t} onClick={() => say(i)}>
            {t}
          </button>
        ))}
      </div>
      <button className="btn-stay" onClick={() => setMuted(!muted)}>
        {muted ? 'Show chat' : 'Mute chat'}
      </button>
      <button onClick={onBack}>Back</button>
    </>
  )
})

/** The Slowing fill (Dec 5): a CSS animation from where the hold was when it showed, mounted once per hold. */
export function SlowFill({ pull }: { pull: number }) {
  const [at] = useState(pull)
  return <i className="slow-fill" style={{ '--dur': `${LOB_PULL_MS}ms`, '--at': `${-at * LOB_PULL_MS}ms` } as React.CSSProperties} />
}

/** Holding a super: the edges of that player's window go dark and take on the spell's colour as it fills. One fixed
 *  gradient whose opacity a CSS animation raises, mounted once per hold like SlowFill. The middle stays clear. */
export const SuperAura = memo(function SuperAura({ pull, color }: { pull: number; color: string }) {
  const [at] = useState(pull)
  return <i className="super-aura" style={{ '--dur': `${LOB_PULL_MS}ms`, '--at': `${-at * LOB_PULL_MS}ms`, color } as React.CSSProperties} aria-hidden="true" />
}, (a, b) => a.color === b.color) // `pull` only sets where it starts

/** Aegis armor on the health bar: blue after your health; whatever doesn't fit wraps back in from the left. */
export function ArmorBar({ hp, max, armor }: { hp: number; max: number; armor: number }) {
  if (armor <= 0) return null
  const m = max === Infinity ? 100 : max
  const start = max === Infinity ? 0 : Math.min(hp, m)
  const end = Math.min(m, start + armor)
  const over = start + armor - m
  return (
    <>
      <div className="armor-fill" style={{ left: `${(100 * start) / m}%`, width: `${(100 * (end - start)) / m}%` }} />
      {over > 0 && <div className="armor-fill over" style={{ left: 0, width: `${(100 * Math.min(over, m)) / m}%` }} />}
    </>
  )
}

const POWER_ORDERS: Record<ClassId, string[]> = {
  elementalist: [...Object.keys(ELEMENTS).filter(elementOn), PARRY_POWER],
  summoner: [...Object.keys(SUMMON_CHARGES), PARRY_POWER],
  enchanter: [...Object.keys(ENCHANTER_CHARGES), PARRY_POWER],
}

/** Intercept: the familiars' chips leave their row, meet in the middle of their side and grow, then go back once it's
 *  over. How far each one goes is measured when it starts (or the pack changes); CSS does the moving. */
function useGuard(bar: React.RefObject<HTMLDivElement | null>, on: boolean, pack: string) {
  useLayoutEffect(() => {
    const side = bar.current?.closest('.duel-side')?.getBoundingClientRect()
    if (!on || !bar.current || !side) return
    const chips = [...bar.current.querySelectorAll<HTMLElement>('.pchip.fam')]
    // offsetLeft/Top of the bar's own box: not thrown off by a chip that's already on its way.
    const box = bar.current.getBoundingClientRect()
    const grow = parseFloat(getComputedStyle(bar.current).getPropertyValue('--guard')) || 1.65 // how much they grow there (App.css)
    chips.forEach((c, i) => {
      const x = side.left + side.width / 2 + (i - (chips.length - 1) / 2) * c.offsetWidth * grow * 1.27
      c.style.setProperty('--gx', `${x - (box.left + c.offsetLeft + c.offsetWidth / 2)}px`)
      c.style.setProperty('--gy', `${side.top + side.height / 2 - (box.top + c.offsetTop + c.offsetHeight / 2)}px`)
      c.dataset.guard = '' // not a class: React rewrites those as the chip changes
    })
    return () => chips.forEach((c) => delete c.dataset.guard)
  }, [bar, on, pack])
}

/** `mixing`: the first element of a combo is in. It's lit, and the elements that make no combo with it fade back.
 *  4-pip power bar: rounded-square chips with 4 clockwise quarter-pips (half-quarter = 0.5 pip) around each sign. */
export const PowerChips = memo(function PowerChips({ cls, out, power, over, leaving, charging, mixing, guarding, recharge }: { mixing: string | null; guarding: boolean; recharge?: Mark; over?: Partial<Record<string, number>>; leaving?: string | null; cls: ClassId; out: FamiliarView[]; power: Record<string, number> | undefined; charging: string | null; shape: string | null }) {
  const bar = useRef<HTMLDivElement>(null)
  useGuard(bar, guarding && out.length > 0, out.map((f) => f.id).join())
  if (!power) return null
  return (
    <div className="power-bar" ref={bar} aria-label="Element power">
      {POWER_ORDERS[cls].map((e) => {
        const v = power[e] ?? 100
        const pips = Math.min(4, Math.max(0, Math.floor((v + 0.5) / 12.5) * 0.5))
        const cur = e === charging || e === mixing
        const off = !!mixing && !cur && e !== PARRY_POWER && !comboOf([mixing, e])
        const fam = out?.find((f) => f.id === e)
        if (fam) return <FamChip key={e} f={fam} leaving={leaving === e} />
        const low = pips < 1
        const color = e === PARRY_POWER ? '#e8f2ff' : chargeInfo(e).color
        const name = e === PARRY_POWER ? 'Parry' : chargeInfo(e).name
        return <PowerChip key={e} sign={e === PARRY_POWER ? undefined : signImg(e)} name={name} color={color} pips={pips} over={(over?.[e] ?? 0) / 25} gain={recharge?.gain?.[e]} gainId={recharge?.id} className={`${cur ? 'cur' : ''}${off ? ' off' : ''}${low ? ' low' : ''}`} title={`${name} (${pipText(Math.floor((v + (over?.[e] ?? 0) + 0.5) / 12.5) / 2)})`} />
      })}
    </div>
  )
})

// The angry Golem's cracks: one once it has blocked something, a second past half, so anger never reads by colour alone.
const CRACK_A = 'M11 2 L14 8 L10 12 L15 17 L12 22'
const CRACK_B = 'M25 6 L20 13 L24 18 L19 24 L22 30'

/** Dec 18: a familiar that's out takes over its chip. Its face replaces the hand sign, the ring drains with its
 *  life, a slow glow says it's on, and a small cue says what it does next (Slay the Spire intents): the Wolf's
 *  bite count, the Dragon's breath filling the chip, the Raven's eye flashing when its strike is ready, the
 *  Golem's stone up (or, in Payback, red and cracks rising as it gets angry), the Fairy's sparkle. A mark at the bottom says it's in its second mode, and a slash
 *  that it leaves when you throw the call you've readied. */
function FamChip({ f, leaving, travel, mine = false }: { f: FamiliarView; leaving?: boolean; travel?: boolean; mine?: boolean }) {
  const [here, setHere] = useState(() => !travel || matchMedia('(prefers-reduced-motion: reduce)').matches) // 2.5D: still on its way to its place
  const color = SUMMON_CHARGES[f.id].color
  const life = Math.max(0, Math.min(1, f.life))
  const over = Math.max(0, f.life - 1) * 4 // called overcharged: the same white line as on its resting chip
  const cls = `pchip fam fam-${f.id}${f.strike ? ' ready' : ''}${f.breath >= 0.9 || (f.anger ?? 0) >= 0.9 ? ' hot' : ''}${life < 0.25 ? ' fading' : ''}${leaving ? ' leaving' : ''}${here ? '' : ' coming'}`
  return (
    <span className={cls} title={`${SUMMON_CHARGES[f.id].name}: ${STANCE_NAME[f.id][f.b ? 1 : 0]} (${Math.round(f.life * 100)}% life)`} style={{ '--el': f.anger ? `color-mix(in srgb, #ff3b2e ${Math.round(f.anger * 100)}%, ${color})` : color, '--breath': f.anger ?? f.breath } as React.CSSProperties}>
      <svg className="pchip-ring" viewBox="0 0 48 48" aria-hidden="true">
        <path d={CHIP_PATH} fill={`color-mix(in srgb, ${color} 22%, #110e1d)`} stroke="none" />
        <path d={CHIP_PATH} pathLength={100} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={4.2} />
        {life > 0 && <path d={CHIP_PATH} pathLength={100} fill="none" stroke={color} strokeWidth={4.6} strokeDasharray={`${life * 100} 100`} />}
        {over > 0 && <path d={CHIP_PATH} pathLength={100} fill="none" stroke="#fff" strokeWidth={1.8} strokeDasharray={`${Math.min(1, over) * 100} 100`} />}
      </svg>
      <span className="pchip-in pchip-face">
        {f.id === 'dragon' && !f.b && <i className="fam-breath" />}
        <FamiliarFace id={f.id} />
        {!!f.anger && <i className="fam-breath fam-anger" />}
        {!!f.anger && <svg className="fam-cracks" viewBox="0 0 32 32" aria-hidden="true"><path d={f.anger > 0.5 ? `${CRACK_A} ${CRACK_B}` : CRACK_A} /></svg>}
      </span>
      {f.id === 'wolf' && !f.b && <span className="fam-step" aria-hidden="true">{[0, 1, 2].map((k) => <i key={k} className={k <= f.step ? 'on' : ''} />)}</span>}
      {f.id === 'golem' && f.stone && !f.b && <span className="fam-stone" aria-hidden="true" />}
      {f.id === 'fairy' && <span className="fam-spark" aria-hidden="true" />}
      {f.b && <ModeMark id={f.id} />}
      {!here && <Travel id={f.id} mine={mine} onDone={() => setHere(true)} />}
    </span>
  )
}

/** Runesmith Sigil Chain HUD (Dec 21 art pass): each sigil is a standing crystal with its rune carved in, joined by
 *  chain links that glow brighter as the multiplier climbs. The crystal's light drains as it loses HP and it cracks at
 *  two-thirds and one-third (so HP never reads by colour alone); a lost sigil bursts into shards at the front.
 *  Side Totem Stack in 1v1, Top Chain Arc in 2v2 / short landscape. */
const CRYSTAL = 'M20 2 L32 15 L29 46 L20 55 L11 46 L8 15 Z'
const CRACK_1 = 'M31 22 L24 27 L27 32 L21 36'
const CRACK_2 = 'M9 30 L16 33 L13 39 L20 42 L18 49'
const SHATTER_MS = 650
type Ghost = { key: number; colors: string[]; end?: boolean } // end: it left from the newest end
let ghostKey = 0
/** Dec 22, owner's pick: the newest rune is the strongest, so it's the biggest and older ones shrink. Gentler than the real
 *  fade (a half, a quarter), which would be unreadable on a phone. Three add up to the width of three normal ones. */
const RUNE_SIZE = [1.15, 1, 0.85, 0.7]
/** `cast` (2.5D): the last rune cast, as "float id|rune|fuse or plant". A new one travels in from the hand, and a planted
 *  crystal only shows once its rune gets there. */
export const SigilChain = memo(function SigilChain({ sigils, fortified, shielded, side, cast }: { sigils?: SigilView[]; fortified?: boolean; shielded?: boolean; side: 'you' | 'opp'; cast?: string }) {
  const uid = useId() // several chains can be on screen at once
  const prev = useRef<SigilView[]>([])
  const [coming, setComing] = useState<{ key: string; id: EnchanterId; at: number; fuse: boolean } | null>(null)
  const seen = useRef('')
  useLayoutEffect(() => {
    if (!cast || cast === seen.current) return
    seen.current = cast
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const [, id, how] = cast.split('|')
    const now = sigils ?? []
    const fuse = how === 'fuse'
    const at = fuse ? now.findIndex((s, i) => s.fuses.length > (prev.current[i]?.fuses.length ?? 0)) : now.length - 1
    if (now.length) setComing({ key: cast, id: id as EnchanterId, at: Math.max(0, at), fuse })
  }, [cast, sigils])
  const [ghosts, setGhosts] = useState<Ghost[]>([])
  useLayoutEffect(() => {
    const cur = sigils ?? []
    const was = prev.current
    prev.current = cur
    const lost = was.length - cur.length
    // Runes leave from the front (broken, Chip, an overflow), all at once (Shatter), or from the newest end (Chip, hand up).
    if (lost <= 0) return
    const same = (a: SigilView[]) => a.every((x, i) => x.id === cur[i].id && x.hpMax === cur[i].hpMax && x.hp >= cur[i].hp)
    const end = cur.length > 0 && !same(was.slice(lost)) && same(was.slice(0, cur.length))
    const g = { key: ++ghostKey, colors: (end ? was.slice(cur.length) : was.slice(0, lost)).map((x) => ENCHANTER_CHARGES[x.id].color), end }
    setGhosts((gs) => [...gs, g])
    // Not cleared on cleanup: `sigils` is a new array every tick, so that would cancel it and the shards would stay.
    setTimeout(() => setGhosts((gs) => gs.filter((x) => x.key !== g.key)), SHATTER_MS)
  }, [sigils])
  const cur = sigils ?? []
  const hidden = coming && !coming.fuse ? cur.length - 1 : -1
  if (!cur.length && !ghosts.length) return null
  const mult = cur.length ? ENCH.CHAIN_MULT[Math.min(cur.length, ENCH.CHAIN_MULT.length) - 1] : 1
  const glow = (mult - 1) / (ENCH.CHAIN_MULT[ENCH.CHAIN_MULT.length - 1] - 1)
  return (
    <div className={`sigil-chain ${side}${fortified ? ' fortified' : ''}${shielded ? ' shielded' : ''}`} style={{ '--glow': glow.toFixed(2) } as React.CSSProperties} aria-label="Planted runes">
      {ghosts.map((g) => (
        <span key={g.key} className={`sigil-ghosts${g.end ? ' end' : ''}`} aria-hidden="true">
          {g.colors.flatMap((c, j) =>
            [0, 1, 2, 3, 4].map((k) => {
              const a = (k / 5) * Math.PI * 2 + j
              return <i key={`${g.key}-${j}-${k}`} style={{ color: c, '--dx': `${Math.cos(a) * 34}px`, '--dy': `${Math.sin(a) * 34}px`, '--rot': `${k * 70}deg` } as React.CSSProperties} />
            }),
          )}
        </span>
      ))}
      {cur.map((s, i) => {
        const c = ENCHANTER_CHARGES[s.id].color
        const hp = Math.max(0, Math.min(1, s.hp / Math.max(1, s.hpMax)))
        const age = cur.length - 1 - i
        const fuseList = s.fuses.length ? ` + ${s.fuses.map((f) => ENCHANTER_CHARGES[f].name).join(', ')}` : ''
        const clip = `sg-${uid}-${i}`
        return (
          <div key={`${s.id}-${i}`} className={`sigil-slot${i === hidden ? ' coming' : ''}`}>
            {i > 0 && (
              <svg className="sigil-link" viewBox="0 0 12 20" aria-hidden="true">
                <rect x="3" y="0.5" width="6" height="11" rx="3" />
                <rect x="3" y="8.5" width="6" height="11" rx="3" />
              </svg>
            )}
            <span className={`sigil-node${age === 0 ? ' newest' : ''}`} style={{ '--el': c, '--k': RUNE_SIZE[Math.min(age, RUNE_SIZE.length - 1)] } as React.CSSProperties} title={`${ENCHANTER_CHARGES[s.id].name} Sigil${fuseList} (${s.hp}/${s.hpMax} HP)`}>
              <svg className="sigil-crystal" viewBox="0 0 40 57" aria-hidden="true">
                <defs>
                  <clipPath id={clip}><rect x="0" y={57 * (1 - hp)} width="40" height="57" /></clipPath>
                </defs>
                {s.fuses.map((f, k) => (
                  <path key={k} d={k ? 'M30 44 L38 36 L36 52 Z' : 'M10 44 L2 36 L4 52 Z'} fill={ENCHANTER_CHARGES[f].color} stroke="#fff" strokeWidth="0.8" strokeLinejoin="round" />
                ))}
                <path d={CRYSTAL} fill={`color-mix(in srgb, ${c} 38%, #0e0b18)`} />
                <path d={CRYSTAL} fill={c} clipPath={`url(#${clip})`} opacity="0.9" />
                <path d="M20 2 L20 55 M8 15 L20 22 L32 15" fill="none" stroke="#fff" strokeWidth="0.7" opacity="0.4" />
                <g transform="translate(7.5 14.5) scale(0.62)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <path d={SHAPE_PATHS[ENCHANTER_SHAPE[s.id]]} stroke="#0e0b18" strokeWidth="8" />
                  <path d={SHAPE_PATHS[ENCHANTER_SHAPE[s.id]]} stroke="#fff" strokeWidth="4" />
                </g>
                {hp < 0.67 && <path d={CRACK_1} className="sigil-crack" />}
                {hp < 0.34 && <path d={CRACK_2} className="sigil-crack" />}
                {fortified && <path d="M10.8 45 L29.2 45 L27.6 50 L12.4 50 Z" fill="#63d2ff" stroke="#fff" strokeWidth="0.8" />}
                <path d={CRYSTAL} fill="none" stroke={c} strokeWidth="2.4" strokeLinejoin="round" />
              </svg>
            </span>
          </div>
        )
      })}
      {coming && <RuneTravel key={coming.key} id={coming.id} at={coming.at} mine={side === 'you'} onDone={() => setComing((c) => (c?.key === coming.key ? null : c))} />}
      {mult > 1 && <b className="sigil-mult">{mult}×</b>}
    </div>
  )
})

/** Dec 21, every mode: the row a foe's spell is aimed at gets a rim in that spell's colour, on from the cast until it
 *  lands or is parried. Steady on purpose: no ramp toward impact and no flash at the parry window, so it says who it's
 *  for, never when to parry. Two at once show as two rings (`colors` is "a,b", stable so the tick doesn't redraw it). */
export const TargetRim = memo(function TargetRim({ colors }: { colors: string }) {
  if (!colors) return null
  // Dashed, with no glow: every status on the frame (Frozen, Shield Up, Chill, Static, Doom, Hex Bomb) is a solid line or a
  // glow, so a dashed edge only ever means "a spell is locked on to this row".
  return (
    <div className="target-rim" aria-hidden="true">
      {colors.split(',').map((c, i) => (
        <i key={c} style={{ inset: `${3 + i * 7}px`, color: c }} />
      ))}
    </div>
  )
})

/** The other side's familiars, on their half where your chips sit on yours (only familiars: no pools). */
export const FoeFamiliars = memo(function FoeFamiliars({ out, guarding }: { out: FamiliarView[] | undefined; guarding: boolean }) {
  const bar = useRef<HTMLDivElement>(null)
  useGuard(bar, guarding && !!out?.length, out?.map((f) => f.id).join() ?? '')
  if (!out?.length) return null
  return (
    <div className="power-dock foe-fams">
      <div className="power-bar" ref={bar} aria-label="Their familiars">
        {out.map((f, k) => <FamChip key={`${f.id}${k}`} f={f} />)}
      </div>
    </div>
  )
})

/** 2.5D: a player's familiars, standing beside their window (on top of the frame where there's no room beside it).
 *  `away`: they're over at a teammate's window, covering them (CoverPack), so their own place stands empty. */
export const StandingPack = memo(function StandingPack({ out, guarding, leaving, mine, away }: { away?: boolean; out: FamiliarView[] | undefined; guarding: boolean; leaving?: string | null; mine?: boolean }) {
  const bar = useRef<HTMLDivElement>(null)
  useGuard(bar, guarding && !!out?.length, out?.map((f) => f.id).join() ?? '')
  if (!out?.length) return null
  return (
    <div className={`beside25${away ? ' away' : ''}`}>
      <div className="power-bar" ref={bar} aria-label={mine ? 'Your familiars' : 'Their familiars'}>
        {out.map((f) => <FamChip key={f.id} f={f} leaving={leaving === f.id} travel mine={mine} />)}
      </div>
    </div>
  )
})

/** 2v2: a teammate's pack covering this player with Intercept, in the middle of the covered player's window.
 *  `from` (2.5D): whose pack it is. It runs over from its place beside their window. */
export const CoverPack = memo(function CoverPack({ out, from }: { out: FamiliarView[]; from?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const home = from && el?.closest('.duel')?.querySelector(`[data-fid="${from}"] > .beside25 .power-bar`)
    if (!el || !home || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const h = home.getBoundingClientRect()
    const r = el.parentElement!.getBoundingClientRect()
    const dx = h.left + h.width / 2 - r.left - r.width / 2
    const dy = h.top + h.height / 2 - r.top - r.height / 2
    const go = el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 300, easing: 'cubic-bezier(.3, 0, .2, 1)' })
    return () => go.cancel()
  }, [from])
  return <div className={`cover-pack${from ? ' runs' : ''}`} ref={ref}><div className="power-bar" aria-label="Protected by a teammate">{out.map((f) => <FamChip key={f.id} f={f} />)}</div></div>
})

/** Online lobby: Play menu, Room page, or reconnect/error card. */
export function LobbyScreen(props: {
  lobby: LobbyInfo
  joinCode: string
  setJoinCode: (c: string) => void
  arena: OnlineArena | null
  onReconnect: () => void
  onHome: () => void
  onSignIn?: () => void
  onFind: (mode: 'casual' | 'ranked', size: '1v1' | '2v2') => void
}) {
  const { lobby, joinCode, setJoinCode, arena, onReconnect, onHome, onSignIn, onFind } = props
  const homeRef = useRef(onHome)
  homeRef.current = onHome
  const goHome = useCallback(() => homeRef.current(), [])
  const inRoom = (lobby.phase === 'lobby' || lobby.phase === 'over') && !!lobby.code
  // Your own connection dropped: retrying by itself, then (after RETRY_FOR_MS) only when you ask.
  let title = lobby.ranked ? 'Ranked match' : lobby.quick ? 'Casual match' : 'Custom game'
  let body: ReactNode = null
  switch (lobby.phase) {
    case 'reconnecting':
      title = 'Reconnecting…'
      break
    case 'offline':
      title = 'Connection lost'
      body = <button onClick={onReconnect}>Reconnect</button>
      break
    case 'connecting':
    case 'menu':
      return (
        <>
          <PlayMenu arena={arena} joinCode={joinCode} setJoinCode={setJoinCode} onSignIn={onSignIn} queue={lobby.queue} onFind={onFind} party={lobby.party} onHome={onHome} />
          {lobby.note && <span className="p2-toast">{lobby.note}</span>}
        </>
      )
  }
  if (inRoom) return <RoomPage lobby={lobby} arena={arena} onHome={goHome} />
  return (
    <section className="lobby-screen">
      <div className="lobby-card">
        <b className="lobby-title">{title}</b>
        {body}
        {lobby.awayUntil !== null && <span className="note-line">A player disconnected. Their seat is held 15 s.</span>}
        {lobby.note && <span className="note-line">{lobby.note}</span>}
        <HomeButton className="lobby-home" onClick={onHome} />
      </div>
    </section>
  )
}

function FlagIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 21V4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6 4.5h11l-2.5 4 2.5 4H6z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  )
}

const TOAST_MS = 4000

/** During an online match: a short toast for a disconnect or a forfeit vote (the flag button stays lit for the vote). */
export function OnlineNotice({ lobby, clock }: { lobby: LobbyInfo; clock: number }) {
  const f = lobby.forfeit
  const kind = f && !f.mine ? 'forfeit' : lobby.awayUntil !== null ? 'away' : lobby.note ? `note:${lobby.note}` : ''
  const seen = useRef({ kind: '', at: 0 })
  if (seen.current.kind !== kind) seen.current = { kind, at: clock }
  const fresh = clock - seen.current.at < TOAST_MS
  const notice = !fresh
    ? null
    : kind === 'forfeit'
      ? `Your teammate wants to forfeit. Press the flag to agree.`
      : kind === 'away'
        ? 'A player disconnected'
        : lobby.note
  return notice ? <div className="online-toast">{notice}</div> : null
}

/** Forfeit button during an online fight (team fights vote). */
export function ForfeitButton({ lobby, arena, onForfeit }: { lobby: LobbyInfo; arena: OnlineArena | null; onForfeit: () => void }) {
  const f = lobby.forfeit
  if (lobby.phase !== 'fighting') return null
  return f?.mine ? (
    <button className="small icon-btn forfeit-btn voted" onClick={() => arena?.forfeit()} title="Take back your forfeit vote" aria-label="Take back your forfeit vote">
      <FlagIcon />
      <span className="forfeit-count">{f.votes}/{f.needed}</span>
    </button>
  ) : (
    <button className={`small icon-btn forfeit-btn ${f ? 'asked' : ''}`} onClick={() => (f ? arena?.forfeit() : onForfeit())} title={f ? 'Your teammate wants to forfeit. Press to agree.' : 'Forfeit'} aria-label={f ? 'Your teammate wants to forfeit. Press to agree.' : 'Forfeit'}>
      <FlagIcon />
      {f && <span className="forfeit-count">!</span>}
    </button>
  )
}
