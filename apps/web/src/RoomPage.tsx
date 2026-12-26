// A room: team against team, a fighter card for each player, an open card for each free seat, and your class on tiles.
import { memo, useEffect, useRef, useState } from 'react'
import { PageTop } from './HomeCorner'
import { RatedCard } from './RankBadge'
import { CLASS_META, type ClassId } from './classes'
import { CLASS_IDS, HP_MAX, HP_MIN, TEAM_MAX, type SeatInfo } from './protocol'
import type { LobbyInfo, OnlineArena } from './online'
import { Avatar } from './Avatar'
import { Peek } from './arena25/Peek'
import { windowOf } from './arena25/faces'
import './room.css'

/** A class's colour and hand sign, for room.css. */
const look = (cls: ClassId) => ({ '--c': CLASS_META[cls].color, '--sign': `url(${CLASS_META[cls].sign})` }) as React.CSSProperties

/** About how many ems wide a name is, so room.css can size it to fit its card (WWWWWWWWWWWWWWWW included). */
const emsWide = (name: string) => [...name].reduce((w, ch) => w + (/[WMwm@]/.test(ch) ? 0.71 : /[A-Z0-9_]/.test(ch) ? 0.53 : 0.47), 0.3)

const HP_STEP = 50
const SETTLE_MS = 700

/** The host's HP control: minus and plus, or type any whole number from HP_MIN to HP_MAX (set on Enter or leaving the box). */
function HpBox({ hp, who, onSet }: { hp: number; who: string; onSet: (v: number) => void }) {
  const [text, setText] = useState(String(hp))
  // The last value asked for. The server's answers to quick taps come one by one, so the buttons count from here and an
  // answer to an earlier tap doesn't put the number back; once the taps settle, the server's value is what counts.
  const want = useRef({ hp, at: -Infinity })
  useEffect(() => {
    const show = () => {
      want.current.hp = hp
      setText(String(hp))
    }
    if (hp === want.current.hp) return show()
    const wait = want.current.at + SETTLE_MS - performance.now()
    if (wait <= 0) return show()
    const t = setTimeout(show, wait)
    return () => clearTimeout(t)
  }, [hp])
  const set = (v: number) => {
    const c = Math.min(HP_MAX, Math.max(HP_MIN, v))
    setText(String(c))
    if (c === want.current.hp) return
    want.current = { hp: c, at: performance.now() }
    onSet(c)
  }
  const commit = () => {
    const v = Math.round(Number(text))
    if (!Number.isFinite(v) || !text.trim()) return setText(String(hp))
    set(v)
  }
  return (
    <div className="rm-hp edit">
      <button onClick={() => set(want.current.hp - HP_STEP)} disabled={hp <= HP_MIN} aria-label={`Less HP for ${who}`}>−</button>
      <label title={`${HP_MIN} to ${HP_MAX}`}>
        <input type="number" inputMode="numeric" min={HP_MIN} max={HP_MAX} step={1} value={text} aria-label={`HP for ${who}`} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        HP
      </label>
      <button onClick={() => set(want.current.hp + HP_STEP)} disabled={hp >= HP_MAX} aria-label={`More HP for ${who}`}>+</button>
    </div>
  )
}

/** The room code as a ticket: click anywhere on it to copy. */
function Ticket({ code }: { code: string }) {
  const [copied, setCopied] = useState(0)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(0), 1400)
    return () => clearTimeout(t)
  }, [copied])
  return (
    <button className="rm-ticket" onClick={() => void navigator.clipboard?.writeText(code).then(() => setCopied(Date.now()))} aria-label={`Copy room code ${code}`}>
      <span className="rm-ticket-what">Room code</span>
      <b>{code}</b>
      <span className="rm-ticket-do" role="status">{copied ? 'Copied!' : 'Copy'}</span>
    </button>
  )
}

function Seat({ s, i, lobby, arena }: { s: SeatInfo; i: number; lobby: LobbyInfo; arena: OnlineArena | null }) {
  const name = s.name ?? `Player ${i + 1}`
  const mine = i === lobby.you
  const cls: ClassId = s.cls ?? 'elementalist'
  const wide = emsWide(name)
  return (
    <div className={`rm-card win25 ${mine ? 'mine' : ''} ${s.ready ? 'ready' : ''} ${s.here ? '' : 'away'}`} style={{ ...look(cls), ...windowOf(cls) }}>
      <Peek cls={cls} mood={!s.here ? 'out' : s.ready ? 'cast' : 'calm'} />
      <div className="rm-art">
        <i key={cls} className="rm-sign" aria-hidden="true" />
        <Avatar name={s.name} portrait={s.portrait} />
        <span className="rm-marks">
          {mine && <b>You</b>}
          {i === lobby.host && !lobby.quick && (
            <b className="host">
              <svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2 16V3l6 5 4-7 4 7 6-5v13z" /></svg>
              Host
            </b>
          )}
        </span>
      </div>
      <b className={`rm-name ${wide > 9 ? 'long' : ''}`} title={name} style={{ '--w': wide } as React.CSSProperties}>{name}</b>
      <span className="rm-cls-name">{CLASS_META[cls].name}</span>
      {lobby.you === lobby.host && !lobby.quick ? <HpBox hp={s.hp} who={mine ? 'you' : name} onSet={(v) => arena?.setHp(i, v)} /> : <span className="rm-hp"><b>{s.hp}</b> HP</span>}
      <span className="rm-state">{s.ready ? 'READY' : s.here ? 'Not ready' : 'Away'}</span>
    </div>
  )
}

function Team({ t, lobby, arena }: { t: 'player' | 'enemy'; lobby: LobbyInfo; arena: OnlineArena | null }) {
  const seats = lobby.seats.map((s, i) => ({ s, i })).filter((x) => x.s.team === t)
  const open = lobby.quick ? 0 : TEAM_MAX - seats.length
  const canJoin = lobby.seats[lobby.you]?.team !== t
  const title = t === 'player' ? 'Team 1' : 'Team 2'
  return (
    <div className={`rm-team ${t === 'player' ? 'one' : 'two'}`} role="group" aria-label={title}>
      <b className="rm-title">{title}</b>
      <div className="rm-seats">
        {seats.map(({ s, i }) => (
          <Seat key={i} s={s} i={i} lobby={lobby} arena={arena} />
        ))}
        {Array.from({ length: open }, (_, k) =>
          canJoin ? (
            <button key={`open${k}`} className="rm-card open" onClick={() => arena?.switchTeam()}>
              <i className="rm-plus" aria-hidden="true" />
              <b>Move here</b>
            </button>
          ) : (
            <div key={`open${k}`} className="rm-card open">
              <i className="rm-sign" aria-hidden="true" />
              <b>Open slot</b>
            </div>
          ),
        )}
      </div>
    </div>
  )
}

/** Fighter select: your class changes on your card at once. */
function ClassStrip({ mine, arena }: { mine: ClassId; arena: OnlineArena | null }) {
  return (
    <div className="rm-classes" role="group" aria-label="Your class">
      {CLASS_IDS.map((id) => (
        <button key={id} className={`rm-class ${mine === id ? 'on' : ''}`} style={look(id)} aria-pressed={mine === id} onClick={() => mine !== id && arena?.setClass(id)}>
          <i className="rm-sign" aria-hidden="true" />
          <b>{CLASS_META[id].name}</b>
          <svg className="rm-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 6.5" /></svg>
        </button>
      ))}
    </div>
  )
}

/** Memoized: the fight page behind it redraws all the time, this only when the room changes. */
export const RoomPage = memo(function RoomPage({ lobby, arena, onHome }: { lobby: LobbyInfo; arena: OnlineArena | null; onHome: () => void }) {
  const me = lobby.seats[lobby.you]
  const ready = lobby.seats.filter((x) => x.ready).length
  return (
    <section className="lobby-screen rd-room">
      <PageTop crumb={lobby.ranked ? 'Ranked match' : lobby.quick ? 'Casual match' : 'Custom room'} color="#8fd8ff" onBack={() => arena?.leave()} back="Leave" onHome={onHome} />
      <div className="rm">
        <div className="rm-head">
          {!lobby.quick && <Ticket code={lobby.code ?? ''} />}
          {lobby.rated && <RatedCard rated={lobby.rated} />}
        </div>
        <Team t="player" lobby={lobby} arena={arena} />
        <b className="rm-vs" aria-hidden="true">VS</b>
        <Team t="enemy" lobby={lobby} arena={arena} />
        {!lobby.quick && <ClassStrip mine={me?.cls ?? 'elementalist'} arena={arena} />}
        <div className="rm-go">
          {lobby.awayUntil !== null && <span>A player disconnected. Their seat is held 15 s.</span>}
          {lobby.note && <span>{lobby.note}</span>}
          {lobby.ranked ? (
            <span>Ranked matches don't rematch. Find another from Play.</span>
          ) : lobby.quick && lobby.seats.length < 2 ? (
            <>
              <span>Your opponent left</span>
              <button className="rm-start" onClick={() => arena?.leave()}>Back to Play</button>
            </>
          ) : lobby.seats.length < 2 ? (
            <span className="rm-wait">Send the code to a friend</span>
          ) : (
            <>
              <span>{lobby.seats.every((x) => x.team === me?.team) ? 'Each team needs a player' : `${ready} of ${lobby.seats.length} ready`}</span>
              <button className={`rm-start ${me?.ready ? 'undo' : ''}`} onClick={() => (me?.ready ? arena?.unready() : arena?.ready())}>
                {me?.ready ? 'Unready' : lobby.phase === 'over' ? 'Rematch' : 'Ready'}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )
})
