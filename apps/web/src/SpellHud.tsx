// Fight HUD pieces & online match overlays extracted from SpellPage.tsx.
import { memo, useCallback, useRef, useState, type ReactNode } from 'react'
import { ENCHANTER_CHARGES, SUMMON_CHARGES, signImg, type ClassId, type FamiliarView } from './classes'
import { LOB_PULL_MS, PARRY_POWER } from './combat'
import { HomeButton } from './HomeCorner'
import { OnlineArena, type LobbyInfo } from './online'
import { PlayMenu } from './PlayMenu'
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

// Rounded-square perimeter (clockwise from top-center 24,4; 40x40 with r=9), pathLength=100 -> 4 quarters of 25 units.
const SQUIRCLE_D = 'M 24 4 L 35 4 A 9 9 0 0 1 44 13 L 44 35 A 9 9 0 0 1 35 44 L 13 44 A 9 9 0 0 1 4 35 L 4 13 A 9 9 0 0 1 13 4 Z'
const PIP_GAP = 3.2
const PIP_SEG = 25 - PIP_GAP

/** 4-pip power bar: rounded-square chips with 4 clockwise quarter-pips (half-quarter = 0.5 pip) around each sign. */
export const PowerChips = memo(function PowerChips({ cls, out, power, charging }: { cls: ClassId; out: FamiliarView[]; power: Record<string, number> | undefined; charging: string | null; shape: string | null }) {
  if (!power) return null
  return (
    <div className="power-bar3d" aria-label="Element power">
      {POWER_ORDERS[cls].map((e) => {
        const v = power[e] ?? 100
        const pips = Math.min(4, Math.max(0, Math.floor((v + 0.5) / 12.5) * 0.5))
        const cur = e === charging
        const fam = out?.find((f) => f.id === e)
        if (fam) return <FamChip key={e} f={fam} />
        const low = pips < 1
        const color = e === PARRY_POWER ? '#e8f2ff' : chargeInfo(e).color
        const bgFill = 'rgba(15, 13, 26, 0.9)'
        return (
          <span
            key={e}
            className={`pchip${cur ? ' cur' : ''}${low ? ' low' : ''}`}
            title={`${e === PARRY_POWER ? 'Parry' : chargeInfo(e).name} (${pips} / 4)`}
            style={{ '--el': color } as React.CSSProperties}
          >
            <svg className="pchip-ring" viewBox="0 0 48 48" aria-hidden="true">
              <path d={SQUIRCLE_D} fill={bgFill} stroke="none" />
              {[0, 1, 2, 3].map((i) => {
                const start = i * 25 + PIP_GAP / 2
                const rem = Math.max(0, Math.min(1, pips - i))
                const fillLen = rem >= 1 ? PIP_SEG : rem >= 0.5 ? PIP_SEG * 0.5 : 0
                return (
                  <g key={i}>
                    <path d={SQUIRCLE_D} pathLength={100} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={4.2} strokeDasharray={`${PIP_SEG} ${100 - PIP_SEG}`} strokeDashoffset={-start} />
                    {fillLen > 0 && <path d={SQUIRCLE_D} pathLength={100} fill="none" stroke={color} strokeWidth={4.6} strokeDasharray={`${fillLen} ${100 - fillLen}`} strokeDashoffset={-start} />}
                  </g>
                )
              })}
            </svg>
            {e === PARRY_POWER ? (
              <span className="pchip-in pchip-shield">
                <svg className="power-shield" viewBox="0 0 24 24" aria-label="Parry">
                  <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z" />
                </svg>
              </span>
            ) : (
              <span className="pchip-in">
                <img className="power-sign" src={signImg(e)} alt={chargeInfo(e).name} />
              </span>
            )}
          </span>
        )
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
        <path d={SQUIRCLE_D} fill={`color-mix(in srgb, ${color} 22%, #110e1d)`} stroke="none" />
        <path d={SQUIRCLE_D} pathLength={100} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={4.2} />
        {life > 0 && <path d={SQUIRCLE_D} pathLength={100} fill="none" stroke={color} strokeWidth={4.6} strokeDasharray={`${life * 100} 100`} />}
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
export const FoeFamiliars = memo(function FoeFamiliars({ out }: { out: FamiliarView[] | undefined }) {
  if (!out?.length) return null
  return (
    <div className="power-dock foe-fams">
      <div className="power-bar3d" aria-label="Their familiars">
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
