// Fight HUD pieces & online match overlays extracted from SpellPage.tsx.
import { memo, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ENCHANTER_CHARGES, SUMMON_CHARGES, signImg, type ClassId, type FamiliarView } from './classes'
import { LOB_PULL_MS, PARRY_POWER } from './combat'
import { HomeButton } from './HomeCorner'
import { OnlineArena, type LobbyInfo } from './online'
import { PlayMenu } from './PlayMenu'
import { PowerChip } from './PowerChip'
import { CHIP_PATH } from './chipShape'
import { QUICK_CHAT } from './protocol'
import { RoomPage } from './RoomPage'
import { ELEMENTS, chargeInfo, elementOn } from './spells'
import { FamiliarFace } from './classFx2d'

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
    chips.forEach((c, i) => {
      const x = side.left + side.width / 2 + (i - (chips.length - 1) / 2) * c.offsetWidth * 2.1
      c.style.setProperty('--gx', `${x - (box.left + c.offsetLeft + c.offsetWidth / 2)}px`)
      c.style.setProperty('--gy', `${side.top + side.height / 2 - (box.top + c.offsetTop + c.offsetHeight / 2)}px`)
      c.dataset.guard = '' // not a class: React rewrites those as the chip changes
    })
    return () => chips.forEach((c) => delete c.dataset.guard)
  }, [bar, on, pack])
}

/** 4-pip power bar: rounded-square chips with 4 clockwise quarter-pips (half-quarter = 0.5 pip) around each sign. */
export const PowerChips = memo(function PowerChips({ cls, out, power, charging, guarding }: { guarding: boolean; cls: ClassId; out: FamiliarView[]; power: Record<string, number> | undefined; charging: string | null; shape: string | null }) {
  const bar = useRef<HTMLDivElement>(null)
  useGuard(bar, guarding && out.length > 0, out.map((f) => f.id).join())
  if (!power) return null
  return (
    <div className="power-bar" ref={bar} aria-label="Element power">
      {POWER_ORDERS[cls].map((e) => {
        const v = power[e] ?? 100
        const pips = Math.min(4, Math.max(0, Math.floor((v + 0.5) / 12.5) * 0.5))
        const cur = e === charging
        const fam = out?.find((f) => f.id === e)
        if (fam) return <FamChip key={e} f={fam} />
        const low = pips < 1
        const color = e === PARRY_POWER ? '#e8f2ff' : chargeInfo(e).color
        const name = e === PARRY_POWER ? 'Parry' : chargeInfo(e).name
        return <PowerChip key={e} sign={e === PARRY_POWER ? undefined : signImg(e)} name={name} color={color} pips={pips} className={`${cur ? 'cur' : ''}${low ? ' low' : ''}`} title={`${name} (${pips} / 4)`} />
      })}
    </div>
  )
})

/** Dec 18: a familiar that's out takes over its chip. Its face replaces the hand sign, the ring drains with its
 *  life, a slow glow says it's on, and a small cue says what it does next (Slay the Spire intents): the Wolf's
 *  bite count, the Dragon's breath filling the chip, the Raven's eye flashing when its strike is ready, the
 *  Golem's stone up, the Fairy's sparkle. Nothing grows past the chip. */
function FamChip({ f }: { f: FamiliarView }) {
  const color = SUMMON_CHARGES[f.id].color
  const life = Math.max(0, Math.min(1, f.life))
  const cls = `pchip fam fam-${f.id}${f.strike ? ' ready' : ''}${f.breath >= 0.9 ? ' hot' : ''}${life < 0.25 ? ' fading' : ''}`
  return (
    <span className={cls} title={`${SUMMON_CHARGES[f.id].name} (${Math.round(life * 100)}% life)`} style={{ '--el': color, '--breath': f.breath } as React.CSSProperties}>
      <svg className="pchip-ring" viewBox="0 0 48 48" aria-hidden="true">
        <path d={CHIP_PATH} fill={`color-mix(in srgb, ${color} 22%, #110e1d)`} stroke="none" />
        <path d={CHIP_PATH} pathLength={100} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={4.2} />
        {life > 0 && <path d={CHIP_PATH} pathLength={100} fill="none" stroke={color} strokeWidth={4.6} strokeDasharray={`${life * 100} 100`} />}
      </svg>
      <span className="pchip-in pchip-face">
        {f.id === 'dragon' && !f.b && <i className="fam-breath" />}
        <FamiliarFace id={f.id} />
      </span>
      {f.id === 'wolf' && !f.b && <span className="fam-step" aria-hidden="true">{[0, 1, 2].map((k) => <i key={k} className={k <= f.step ? 'on' : ''} />)}</span>}
      {f.id === 'golem' && f.stone && <span className="fam-stone" aria-hidden="true" />}
      {f.id === 'fairy' && <span className="fam-spark" aria-hidden="true" />}
    </span>
  )
}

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
  let body: ReactNode = null
  switch (lobby.phase) {
    case 'reconnecting':
      body = <span className="sub-line">Reconnecting…</span>
      break
    case 'offline':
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
        <b className="lobby-title">{lobby.ranked ? 'Ranked match' : lobby.quick ? 'Casual match' : 'Custom game'}</b>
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

/** During an online match: transient disconnect / pause / forfeit-vote toast. */
export function OnlineNotice({ lobby, clock }: { lobby: LobbyInfo; clock: number }) {
  const f = lobby.forfeit
  const kind = f && !f.mine ? 'forfeit' : lobby.awayUntil !== null ? 'away' : lobby.paused ? 'paused' : lobby.note ? `note:${lobby.note}` : ''
  const seen = useRef({ kind: '', at: 0 })
  if (seen.current.kind !== kind) seen.current = { kind, at: clock }
  const fresh = kind === 'forfeit' || kind === 'paused' || clock - seen.current.at < TOAST_MS
  const notice = !fresh
    ? null
    : kind === 'forfeit'
      ? `Your teammate wants to forfeit. Press the flag to agree.`
      : kind === 'away'
        ? 'A player disconnected'
        : kind === 'paused'
          ? 'Paused while a player reconnects'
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
    <button className="small icon-btn forfeit-btn" onClick={() => (f ? arena?.forfeit() : onForfeit())} title="Forfeit" aria-label="Forfeit">
      <FlagIcon />
    </button>
  )
}
