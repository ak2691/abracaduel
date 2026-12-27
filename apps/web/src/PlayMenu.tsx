// Play (was Duel): Casual, Ranked, Custom. Custom is the room codes as before; Casual and Ranked are the queues
// (plans/accounts.md "Matchmaking", mockup 4). Memoized: the page behind redraws every UI tick.
import { Motes } from './Motes'
import { memo, useEffect, useRef, useState } from 'react'
import type { OnlineArena, Queue } from './online'
import { CLASS_IDS, type PartyInfo } from './protocol'
import { Peek } from './arena25/Peek'
import { Eye } from './arena25/Eye'
import { useBlink } from './arena25/useBlink'
import { frameStyle, windowOf } from './arena25/faces'
import './arena25/duel25.css'
import { CLASS_META, type ClassId } from './classes'
import { loadOnlineClass } from './settings'
import { dismissInvite, useFriends } from './friends'
import { loadProfile, useMe } from './account'
import { Avatar } from './Avatar'
import { useMenuFocus } from './useMenuFocus'
import { PageTop } from './HomeCorner'

export type PlayTab = 'casual' | 'ranked' | 'custom'
/** Ranked is off for now (Nov 30): the rules are still changing. The server refuses Ranked queues too. */
export const RANKED_ON = false

/** Play v3 (approved mockup-play3, Dec 4): three mode tiles (Casual and Ranked show your record), then a page
 *  per mode: Casual's Queue 1v1 / Queue 2v2, Custom's Join a room / Create a room. The party lives in the top
 *  bar. Memoized: the page behind redraws every UI tick; props are stable or change only on input. */
export const PlayMenu = memo(function PlayMenu(props: {
  arena: OnlineArena | null
  joinCode: string
  setJoinCode: (c: string) => void
  onSignIn?: () => void
  queue: Queue // changes only when the server says so
  onFind: (mode: 'casual' | 'ranked', size: '1v1' | '2v2') => void
  party: PartyInfo | null // changes only when the server says so
  onHome: () => void
}) {
  const { arena, joinCode, setJoinCode, queue, onFind, party, onHome } = props
  const [cls, setCls] = useState(loadOnlineClass)
  const [, tick] = useState(0)
  // A match that fell through says why on the Match found screen itself, for a moment, then closes.
  const lastFound = useRef<Extract<Queue, { state: 'found' }> | null>(null)
  const told = useRef<Queue | null>(null) // a note shown there isn't repeated on the page
  if (queue.state === 'found') lastFound.current = queue
  else if (queue.state === 'searching' || !queue.note) lastFound.current = null
  const missed = queue.state === 'off' && lastFound.current ? queue.note : undefined
  if (missed) told.current = queue
  useEffect(() => {
    if (!missed) return
    const t = setTimeout(() => {
      lastFound.current = null
      tick((n) => n + 1)
    }, MISSED_MS)
    return () => clearTimeout(t)
  }, [missed])
  // Any other queue note ("You missed two matches...") shows under the tiles for a few seconds (p3-note's fade).
  useEffect(() => {
    if (queue.state !== 'off' || !queue.note || told.current === queue) return
    const t = setTimeout(() => {
      told.current = queue
      tick((n) => n + 1)
    }, NOTE_MS)
    return () => clearTimeout(t)
  }, [queue])
  // While searching or answering a match: its own timer (the page behind doesn't redraw this).
  useEffect(() => {
    if (queue.state === 'off') return
    const id = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [queue.state])
  const [view, setView] = useState<'modes' | PlayTab>(queue.state === 'searching' ? queue.mode : queue.state === 'found' ? 'casual' : 'modes')
  // Queued from outside these pages (Play again on the results, or your party's leader): over to that queue's page, where
  // the timer and Cancel are. Going back from it stays back: `queue` only changes when the server says so.
  useEffect(() => {
    if (queue.state === 'searching') setView((v) => (v === 'modes' ? queue.mode : v))
  }, [queue])
  // Casual and Custom are pages of their own to a keyboard: it starts again at the top.
  const shown = useRef(view)
  useEffect(() => {
    if (shown.current === view) return
    shown.current = view
    const main = document.querySelector<HTMLElement>('main')
    if (main) main.tabIndex = -1
    main?.focus({ preventScroll: true })
  }, [view])
  const rec = useRecord()
  const duo = !!party && party.members.length > 1
  const follower = duo && !party.members.find((m) => m.you)?.leader
  const crumb = view === 'casual' ? 'Casual' : view === 'ranked' ? 'Ranked' : view === 'custom' ? 'Custom' : 'Play'
  const color = view === 'custom' ? '#8fd8ff' : view === 'ranked' ? '#ffe14d' : '#ff8a4a'
  const back = () => {
    if (view === 'modes') return onHome()
    if (queue.state === 'searching') arena?.cancelMatch()
    setView('modes')
  }
  const recLine = (r: { wins: number; losses: number } | null) => (
    <div className="pm-facts">
      {r && (
        <div className="pm-fact">
          Your record <b>{r.wins} W</b> <b className="l">{r.losses} L</b>
        </div>
      )}
    </div>
  )
  return (
    <div className="play2 play3">
      <PageTop crumb={crumb} color={color} onBack={back} onHome={onHome} extra={<PartyBar party={party} arena={arena} />} />
      <div className="p3-pg">
        {view === 'modes' && (
          <div className="p3-tiles three">
            <button className="p3-tile win25" style={{ '--c': '#ff8a4a', ...windowOf('elementalist') } as React.CSSProperties} onClick={() => setView('casual')}>
              <Peek cls="elementalist" />
              <PlayArt kind="casual" />
              <h2>Casual</h2>
              <div className="what">Queue 1v1 or 2v2. No rating.</div>
              {recLine(rec?.casual ?? null)}
            </button>
            <button className={`p3-tile win25 ${RANKED_ON ? '' : 'off'}`} disabled={!RANKED_ON} style={{ '--c': '#ffe14d', ...windowOf('enchanter') } as React.CSSProperties} onClick={() => setView('ranked')}>
              <Peek cls="enchanter" asleep={!RANKED_ON} />
              <PlayArt kind="ranked" />
              <h2>Ranked</h2>
              <div className="what">Climb the ranks.</div>
              {recLine(rec?.ranked ?? null)}
              {!RANKED_ON && <span className="pm-soon">Coming soon</span>}
            </button>
            <button className="p3-tile win25" style={{ '--c': '#8fd8ff', ...windowOf('summoner') } as React.CSSProperties} onClick={() => setView('custom')}>
              <Peek cls="summoner" />
              <PlayArt kind="custom" />
              <h2>Custom</h2>
              <div className="what">Play friends with a room code. Up to 4, you set the HP.</div>
            </button>
          </div>
        )}
        {(view === 'casual' || view === 'ranked') && (
          <div className="p3-cls" role="group" aria-label="Your class">
            {CLASS_IDS.map((id) => (
              <button
                key={id}
                className={cls === id ? 'on' : ''}
                aria-pressed={cls === id}
                style={{ '--c': CLASS_META[id].color, '--sign': `url(${CLASS_META[id].sign})` } as React.CSSProperties}
                onClick={() => {
                  setCls(id)
                  arena?.setClass(id)
                }}
              >
                <i aria-hidden="true" />
                {CLASS_META[id].name}
              </button>
            ))}
          </div>
        )}
        {(view === 'casual' || view === 'ranked') && (
          <div className="p3-tiles two">
            {(['1v1', '2v2'] as const).map((size) => {
              const mode = view === 'ranked' ? 'ranked' : 'casual'
              const mine = queue.state === 'searching' && queue.size === size
              const cant = (duo && size === '1v1') || follower
              return (
                <div key={size} className={`p3-tile win25 ${cant ? 'off' : ''}`} style={{ ...windowOf(cls), '--c': view === 'ranked' ? '#ffe14d' : '#ff8a4a', '--sign': `url(/hands/asl-${size === '1v1' ? 'one' : 'two'}.png)` } as React.CSSProperties}>
                  <Peek cls={cls} mood={mine ? 'cast' : 'calm'} asleep={cant} />
                  <PlayArt kind={size} />
                  <h2>{size}</h2>
                  <div className="what">{size === '1v1' ? 'You against one wizard.' : 'You and a teammate against two. Your party plays together.'}</div>
                  <div className="pm-facts">
                    {mine ? (
                      <div className="pm-queue">
                        <b>{clockText(performance.now() - queue.since)}</b>
                        <span>In queue</span>
                        <button className="rd-btn" onClick={() => arena?.cancelMatch()}>Cancel</button>
                      </div>
                    ) : (
                      <button className="rd-btn pm-go" disabled={cant || queue.state === 'searching'} onClick={() => onFind(mode, size)}>
                        Queue {size}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {(view === 'casual' || view === 'ranked') && (follower || (queue.state === 'off' && queue.note && told.current !== queue)) && (
          <p className={`p3-note ${follower ? '' : 'brief'}`} role="status">{follower ? 'Your party leader queues.' : queue.state === 'off' ? queue.note : ''}</p>
        )}
        {view === 'custom' && (
          <div className="p3-tiles two">
            <div className="p3-tile win25" style={{ '--c': '#8fd8ff', ...windowOf('elementalist') } as React.CSSProperties}>
              <Peek cls="elementalist" />
              <PlayArt kind="join" />
              <h2>Join a room</h2>
              <div className="what">Type the 4-letter code a friend sent you.</div>
              <form
                className="pm-facts pm-code"
                onSubmit={(e) => {
                  e.preventDefault()
                  arena?.join(joinCode)
                }}
              >
                <input value={joinCode} maxLength={4} placeholder="Room code" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" aria-label="Room code" onChange={(e) => setJoinCode(e.target.value.toUpperCase())} />
                <button className="rd-btn pm-go" type="submit" disabled={joinCode.length !== 4}>Join</button>
              </form>
            </div>
            <div className="p3-tile win25" style={{ '--c': '#8fd8ff', ...windowOf('summoner') } as React.CSSProperties}>
              <Peek cls="summoner" />
              <PlayArt kind="create" />
              <h2>Create a room</h2>
              <div className="what">Get a code to share. Up to 4 players. You set the HP.</div>
              <div className="pm-facts">
                <button className="rd-btn pm-go" onClick={() => arena?.create()}>Create room</button>
              </div>
            </div>
          </div>
        )}
      </div>
      {(queue.state === 'found' || missed) && lastFound.current && <MatchFound queue={lastFound.current} missed={missed} arena={arena} cls={cls} />}
    </div>
  )
})

/** Your Casual and Ranked record (wins and losses), from your own profile; null while loading or signed out. */
function useRecord() {
  const me = useMe()
  const name = me?.account?.username ?? null
  const [rec, setRec] = useState<{ casual: { wins: number; losses: number }; ranked: { wins: number; losses: number } } | null>(null)
  useEffect(() => {
    if (!name) return setRec(null)
    let live = true
    void loadProfile(name).then((p) => {
      if (live && typeof p !== 'string') setRec({ casual: p.record.casual, ranked: p.record.ranked })
    })
    return () => void (live = false)
  }, [name])
  return rec
}

const clockText = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** How long "You didn't accept in time" stays up (the fade in redesign-play.css ends with it). */
const MISSED_MS = 3200
/** How long other queue notes stay on the page. */
const NOTE_MS = 5000

/** One player's window on Match found: the fight's own frame and eyes. Shut and grey until they accept, then open and green.
 *  Yours is always awake, in your class's colours. */
function MatchWindow({ at, cls, ok, label, children }: { at: string; cls?: ClassId; ok: boolean; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const awake = ok || !!cls
  useBlink(ref, awake)
  const face = cls ?? 'elementalist' // theirs is drawn in grey: which class it is stays hidden
  return (
    <section className={`duel-side ${at}${cls ? '' : ' un'}${ok ? ' ok' : ''}`} aria-label={label}>
      <div ref={ref} className={`frame25 cls-${face} mood-calm${awake ? '' : ' asleep'}`} style={cls && frameStyle(cls)} aria-hidden="true">
        <div className="card25-frame" />
        <Eye cls={face} mood="calm" />
        <Eye cls={face} mood="calm" right />
      </div>
      <div className="mf-in" style={cls && ({ '--c': CLASS_META[cls].color, '--sign': `url(${CLASS_META[cls].sign})` } as React.CSSProperties)}>
        {children}
      </div>
    </section>
  )
}

/** Match found (Dec 26, owner's pick "Fight places"): everyone's window already stands where it will in the fight (the same
 *  rules, arena25/duel25.css), with Accept in yours. Only your own party is named; everyone else is a ? until the match
 *  starts (the server doesn't send their names either), so nobody can dodge. The Accept button drains as the time runs out. */
function MatchFound({ queue, missed, arena, cls }: { queue: Extract<Queue, { state: 'found' }>; missed?: string; arena: OnlineArena | null; cls: ClassId }) {
  const left = Math.max(0, queue.endsAt - performance.now())
  const [ms] = useState(left) // the bar runs on its own from here
  const allies = queue.others.filter((o) => o.ally)
  const foes = queue.others.filter((o) => !o.ally)
  const them = (at: string, name: string, o: (typeof foes)[number]) => (
    <MatchWindow key={at} at={at} ok={o.accepted} label={name}>
      {o.name ? <Avatar name={o.name} portrait={o.portrait} /> : <b className="mf-q">?</b>}
      <span className="mf-name">{name}</span>
      <span className="mf-state">{o.accepted ? 'Accepted' : missed ? 'Not accepted' : ''}</span>
    </MatchWindow>
  )
  const layout = queue.others.length > 1 ? ` duo a${allies.length} f${foes.length}${allies.length && queue.first !== false ? ' left' : ''}` : ''
  useMenuFocus('.mf')
  return (
    <div className={`mf ${missed ? 'missed' : ''}`} role="alertdialog" tabIndex={-1} aria-modal="true" aria-label={missed ?? 'Match found'}>
      <div className={`duel fx2d d25${layout}`}>
        {foes.map((o, i) => them(`opp foe${i + 1}`, 'Opponent', o))}
        {allies.map((o) => them('ally', o.name ?? 'Teammate', o))}
        <MatchWindow at="you" cls={cls} ok={queue.you && !missed} label="You">
          <h2 key={missed}>{missed ?? 'Match found'}</h2>
          {!missed && (
            <>
              <span className="mf-cls">
                <i aria-hidden="true" />
                {CLASS_META[cls].name}
              </span>
              <div className="mf-act">
                {queue.you ? (
                  <span className="mf-wait">Waiting for {queue.others.length > 1 ? 'the others' : 'your opponent'}</span>
                ) : (
                  <>
                    <button
                      className="mf-go"
                      autoFocus
                      onClick={(e) => {
                        // The button goes away: the focus stays in the window, not back on the page behind.
                        e.currentTarget.closest<HTMLElement>('.mf')?.focus({ preventScroll: true })
                        arena?.acceptMatch()
                      }}
                    >
                      <i style={{ animationDuration: `${ms}ms` }} />
                      <span>Accept</span>
                      <span className="s">{Math.ceil(left / 1000)}</span>
                    </button>
                    <button className="mf-no" onClick={() => arena?.declineMatch()}>Decline</button>
                  </>
                )}
              </div>
            </>
          )}
        </MatchWindow>
      </div>
      <Motes />
    </div>
  )
}

/** The party, in the top bar (Dec 4): your square, then your partner or a + that opens a small box: your code
 *  to share, or a friend's code to join. A party invite from a friend shows in the same box. */
export function PartyBar({ party, arena }: { party: PartyInfo | null; arena: OnlineArena | null }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const { invite } = useFriends()
  const me = useMe()
  const box = useRef<HTMLDivElement>(null)
  const invited = !!invite && invite.code !== party?.code
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    addEventListener('pointerdown', away)
    addEventListener('keydown', esc)
    return () => {
      removeEventListener('pointerdown', away)
      removeEventListener('keydown', esc)
    }
  }, [open])
  useMenuFocus(open ? '.pb-pop' : null, false)
  const others = party?.members.filter((m) => !m.you) ?? []
  const toggle = () => {
    if (!open && !party) arena?.makeParty()
    setOpen(!open)
  }
  return (
    <div className="pbar" ref={box}>
      <small>Party</small>
      <span className="pb-sq" title="You">
        <Avatar name={me?.account?.username ?? null} portrait={me?.account?.portrait} />
      </span>
      {others.map((m, i) => (
        <span key={i} className={`pb-sq ${m.here ? '' : 'away'}`} title={m.name}>
          <Avatar name={m.name} />
        </span>
      ))}
      <button className={`pb-add ${invited ? 'ping' : ''} ${others.length ? 'more' : ''}`} aria-label="Party" aria-expanded={open} onClick={toggle}>
        {others.length ? '⋯' : '+'}
      </button>
      {open && (
        <div className="pb-pop" role="dialog" aria-label="Party">
          {invited && (
            <div className="pb-inv">
              <span>
                <b>{invite!.from}</b> invited you.
              </span>
              <button
                className="rd-btn"
                onClick={() => {
                  arena?.joinParty(invite!.code)
                  dismissInvite()
                  setOpen(false)
                }}
              >
                Join
              </button>
            </div>
          )}
          {others.length === 0 ? (
            <>
              <h2>Invite to your party</h2>
              <div className="pb-note">Share this code</div>
              <span className="pb-code">{party?.code ?? '····'}</span>
              <div className="pb-note">Or join a friend's party</div>
              <form
                className="pb-join"
                onSubmit={(e) => {
                  e.preventDefault()
                  arena?.joinParty(code)
                  setOpen(false)
                }}
              >
                <input value={code} maxLength={4} placeholder="Party code" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="Party code" onChange={(e) => setCode(e.target.value.toUpperCase())} />
                <button className="rd-btn" type="submit" disabled={code.length !== 4}>Join</button>
              </form>
            </>
          ) : (
            <button
              className="rd-btn pb-leave"
              onClick={() => {
                arena?.leaveParty()
                setOpen(false)
              }}
            >
              Leave party
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Dec 16: each Play tile's hand sign, picked from all three classes for its mood. Casual: V (easy-going).
 *  Ranked: the Golem's fist (serious). Custom: Horns (party). 1v1, 2v2: one and two fingers.
 *  Join: an open hand, hello. Create: C. */
type ArtKind = 'casual' | 'ranked' | 'custom' | '1v1' | '2v2' | 'join' | 'create'
const SIGN: Record<ArtKind, string> = {
  casual: '/hands/sign-v.png', ranked: '/hands/sign-fist.png', custom: '/hands/sign-horns.png',
  '1v1': '/hands/asl-one.png', '2v2': '/hands/asl-two.png', join: '/hands/asl-five.png', create: '/asl/C.png',
}
const PlayArt = memo(function PlayArt({ kind }: { kind: ArtKind }) {
  return <i className="big" aria-hidden="true" style={{ '--sign': `url(${SIGN[kind]})` } as React.CSSProperties} />
})
