// A room (Dec 12, "Face-off"): everyone in it stands in the arena, team against team, with empty rings for open seats.
// Nothing here is live 3D: the arena is a saved image and each wizard a picture drawn once (wizardStill.ts).
import { memo, useEffect, useRef, useState } from 'react'
import { Chevron, PageTop } from './HomeCorner'
import { RatedCard } from './PlayMenu'
import { CLASS_META, type ClassId } from './classes'
import { CLASS_IDS, HP_MAX, HP_MIN, MAP_IDS, TEAM_MAX, type MapId, type SeatInfo } from './protocol'
import type { LobbyInfo, OnlineArena } from './online'
import { Still } from './Still'
import { PRESETS, unpackLook } from './arena3d/wizardLooks'
import { ELEMS, type Look } from './arena3d/wizardModel'
import { MAPS } from './arena3d/arenaMaps'

/** The host's HP box: type any whole number from HP_MIN to HP_MAX (kept in range); set on Enter or leaving the box. */
function HpBox({ hp, who, onSet }: { hp: number; who: string; onSet: (v: number) => void }) {
  const [text, setText] = useState(String(hp))
  useEffect(() => setText(String(hp)), [hp])
  const commit = () => {
    const v = Math.round(Number(text))
    if (!Number.isFinite(v) || !text.trim()) return setText(String(hp))
    const c = Math.min(HP_MAX, Math.max(HP_MIN, v))
    setText(String(c))
    if (c !== hp) onSet(c)
  }
  return (
    <label className="fo-hp edit" title={`${HP_MIN} to ${HP_MAX}`}>
      <input type="number" inputMode="numeric" min={HP_MIN} max={HP_MAX} step={1} value={text} aria-label={`HP for ${who}`} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      HP
    </label>
  )
}

/** Copy the room code; "Code copied!" pops up for a moment. */
function CopyCode({ code }: { code: string }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!shown) return
    const t = setTimeout(() => setShown(0), 1400)
    return () => clearTimeout(t)
  }, [shown])
  return (
    <div className="rr-copy-wrap">
      {shown > 0 && <span key={shown} className="rr-copied" role="status">Code copied!</span>}
      <button className="rd-btn" onClick={() => void navigator.clipboard?.writeText(code).then(() => setShown(Date.now()))}>Copy</button>
    </div>
  )
}

/** The next match's map: the host steps through them (Random first), and the room moves there. Everyone else just sees it. */
const CHOICES: (MapId | null)[] = [null, ...MAP_IDS]
function MapPick({ map, onPick }: { map: MapId | null; onPick: ((m: MapId | null) => void) | null }) {
  const step = (d: number) => onPick?.(CHOICES[(CHOICES.indexOf(map) + d + CHOICES.length) % CHOICES.length])
  const name = MAPS.find((m) => m.id === map)?.name ?? 'Random map'
  return (
    <div className={`fo-map ${onPick ? 'pick' : ''}`} role="group" aria-label="Map">
      {onPick && <button className="rd-btn" aria-label="Previous map" onClick={() => step(-1)}><Chevron dir="left" /></button>}
      <span aria-live="polite">{name}</span>
      {onPick && <button className="rd-btn" aria-label="Next map" onClick={() => step(1)}><Chevron dir="right" /></button>}
    </div>
  )
}

const CLASS_BLURB: Record<ClassId, string> = {
  elementalist: 'Direct hits, fast combos, and supers',
  summoner: 'Call a pack of familiars and command them',
  enchanter: 'Stack curses, buffs, and big detonations',
}

/** Guests with an older game send no look: one of the presets, by seat. */
const lookOf = (s: SeatInfo, i: number): Look => unpackLook(s.look) ?? PRESETS[ELEMS[i % ELEMS.length]]

function Seat({ s, i, lobby, arena, onPickClass }: { s: SeatInfo; i: number; lobby: LobbyInfo; arena: OnlineArena | null; onPickClass: () => void }) {
  // Keyed by the look's numbers: every lobby message brings new arrays. Someone who drops out keeps their look.
  const code = s.look?.join() ?? ''
  const kept = useRef<{ code: string; look: Look } | null>(null)
  if (!kept.current || (code && kept.current.code !== code)) kept.current = { code, look: lookOf(s, i) }
  const name = s.name ?? `Player ${i + 1}`
  const mine = i === lobby.you
  const cls: ClassId = s.cls ?? 'elementalist'
  const state = s.ready ? 'Ready' : s.here ? 'Not ready' : 'Away'
  return (
    <div className={`fo-seat ${mine ? 'mine' : ''} ${s.here ? '' : 'away'}`}>
      <div className="fo-wiz">
        <i className="fo-ring" />
        <Still who={kept.current.look} side={s.team === 'player' ? 'left' : 'right'} />
      </div>
      <div className="fo-plate">
        <b className="fo-name" title={name}>{name}</b>
        {mine && !lobby.quick ? (
          <button className="rd-btn fo-cls" onClick={onPickClass} aria-label={`Class: ${CLASS_META[cls].name}. Change class`}>
            {CLASS_META[cls].name} ▾
          </button>
        ) : (
          <span className="fo-cls-tag">{CLASS_META[cls].name}</span>
        )}
        <span className={`fo-state ${s.ready ? 'on' : ''}`}>{state}</span>
        {lobby.you === lobby.host && !lobby.quick ? <HpBox hp={s.hp} who={mine ? 'you' : name} onSet={(v) => arena?.setHp(i, v)} /> : <span className="fo-hp">{s.hp} HP</span>}
      </div>
    </div>
  )
}

function Team({ t, lobby, arena, onPickClass }: { t: 'player' | 'enemy'; lobby: LobbyInfo; arena: OnlineArena | null; onPickClass: () => void }) {
  const seats = lobby.seats.map((s, i) => ({ s, i })).filter((x) => x.s.team === t)
  const open = lobby.quick ? 0 : TEAM_MAX - seats.length
  const canJoin = lobby.seats[lobby.you]?.team !== t
  return (
    <div className={`fo-team ${t === 'player' ? 'one' : 'two'}`} role="group" aria-label={t === 'player' ? 'Team 1' : 'Team 2'}>
      <b className="fo-title">{t === 'player' ? 'Team 1' : 'Team 2'}</b>
      {seats.map(({ s, i }) => (
        <Seat key={i} s={s} i={i} lobby={lobby} arena={arena} onPickClass={onPickClass} />
      ))}
      {Array.from({ length: open }, (_, k) => (
        <div key={`open${k}`} className="fo-seat open">
          <div className="fo-wiz">
            <i className="fo-ring" />
          </div>
          <div className="fo-plate">
            <span className="fo-state">Open seat</span>
            {canJoin && k === 0 && <button className="rd-btn" onClick={() => arena?.switchTeam()}>Move here</button>}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Memoized: the fight page behind it redraws all the time, this only when the room changes. */
export const RoomPage = memo(function RoomPage({ lobby, arena, onHome }: { lobby: LobbyInfo; arena: OnlineArena | null; onHome: () => void }) {
  const [pickingClass, setPickingClass] = useState(false)
  const me = lobby.seats[lobby.you]
  const myClass: ClassId = me?.cls ?? 'elementalist'
  const ready = lobby.seats.filter((x) => x.ready).length
  // The room stands on the picked map. Random shows the tower: the real one is a surprise.
  const at = lobby.quick ? lobby.field : lobby.map ?? 'tower'
  useEffect(() => {
    if (lobby.quick) return
    // Every map's picture up front (about 25 KB each), so stepping through them never blinks.
    const tall = matchMedia('(max-width: 640px) and (orientation: portrait)').matches
    for (const id of MAP_IDS) new Image().src = `/backdrops/room-${id}${tall ? '-tall' : ''}.webp`
  }, [lobby.quick])
  return (
    <section className="lobby-screen rd-room" style={{ '--room': `url(/backdrops/room-${at}.webp)`, '--room-tall': `url(/backdrops/room-${at}-tall.webp)` } as React.CSSProperties}>
      <PageTop crumb={lobby.ranked ? 'Ranked match' : lobby.quick ? 'Casual match' : 'Custom room'} color="#8fd8ff" onBack={() => arena?.leave()} back="Leave" onHome={onHome} />
      <div className="fo">
        {!lobby.quick && (
          <div className="fo-head">
            <div className="fo-code">
              <span>Room code</span>
              <b>{lobby.code}</b>
              <CopyCode code={lobby.code ?? ''} />
            </div>
            <MapPick map={lobby.map} onPick={lobby.you === lobby.host ? (m) => arena?.setMap(m) : null} />
          </div>
        )}
        {lobby.rated && <RatedCard rated={lobby.rated} />}
        <div className="fo-stage">
          <Team t="player" lobby={lobby} arena={arena} onPickClass={() => setPickingClass(true)} />
          <Team t="enemy" lobby={lobby} arena={arena} onPickClass={() => setPickingClass(true)} />
        </div>
        <div className="fo-go">
          {lobby.awayUntil !== null && <span>A player disconnected. Their seat is held 15 s.</span>}
          {lobby.note && <span>{lobby.note}</span>}
          {lobby.ranked ? (
            <span>Ranked matches don't rematch. Find another from Play.</span>
          ) : lobby.seats.length < 2 ? (
            <span className="fo-wait">Send the code to a friend</span>
          ) : (
            <>
              <span>{lobby.seats.every((x) => x.team === me?.team) ? 'Each team needs a player' : `${ready} of ${lobby.seats.length} ready`}</span>
              <button className={`rd-btn go ${me?.ready ? 'is-ready' : ''}`} onClick={() => (me?.ready ? arena?.unready() : arena?.ready())}>
                {me?.ready ? 'Not ready' : lobby.phase === 'over' ? 'Rematch' : 'Ready'}
              </button>
            </>
          )}
        </div>
      </div>
      {pickingClass && (
        <div className="fo-modal-bg" onClick={() => setPickingClass(false)}>
          <div className="fo-modal" role="dialog" aria-modal="true" aria-label="Choose class" onClick={(e) => e.stopPropagation()}>
            <div className="fo-modal-head">
              <b>Choose class</b>
              <button className="rd-btn fo-modal-x" onClick={() => setPickingClass(false)} aria-label="Close">×</button>
            </div>
            <div className="fo-cls-list">
              {CLASS_IDS.map((id) => (
                <button
                  key={id}
                  className={`fo-cls-opt ${myClass === id ? 'on' : ''}`}
                  onClick={() => {
                    arena?.setClass(id)
                    setPickingClass(false)
                  }}
                >
                  <b>{CLASS_META[id].name}</b>
                  <span>{CLASS_BLURB[id]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
})
