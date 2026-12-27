// Match found, and how it turns into the fight. Styles: "Match found" in redesign-play.css.
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Motes } from './Motes'
import type { OnlineArena, OnlinePhase, Queue } from './online'
import { Avatar } from './Avatar'
import { Eye } from './arena25/Eye'
import { useBlink } from './arena25/useBlink'
import { frameStyle } from './arena25/faces'
import './arena25/duel25.css'
import { CLASS_META, type ClassId } from './classes'
import { loadOnlineClass } from './settings'
import { useMenuFocus } from './useMenuFocus'

type Found = Extract<Queue, { state: 'found' }>

/** The fight's own classes for who stands where (layout25 in SpellPage.tsx). */
function layoutOf({ others, first }: Found) {
  const allies = others.filter((o) => o.ally).length
  return others.length > 1 ? ` duo a${allies} f${others.length - allies}${allies && first !== false ? ' left' : ''}` : ''
}

/** The same match with everybody in. */
const allIn = (q: Found): Found => ({ ...q, you: true, others: q.others.map((o) => ({ ...o, accepted: true })) })
let greenAt = -Infinity // when Match found last showed everyone in, so MatchOut doesn't open the same eyes twice

/** One player's window on Match found: the fight's own frame and eyes. Shut and grey until they accept, then open and green.
 *  Yours is always awake, in your class's colours. `now`: they accepted this moment, as this was drawn. */
function MatchWindow({ at, cls, ok, now, label, children }: { at: string; cls?: ClassId; ok: boolean; now?: boolean; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const awake = ok || !!cls
  useBlink(ref, awake)
  const face = cls ?? 'elementalist' // theirs is drawn in grey: which class it is stays hidden
  return (
    <section className={`duel-side ${at}${cls ? '' : ' un'}${ok ? ' ok' : ''}${now ? ' now' : ''}`} aria-label={label}>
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
export function MatchFound({ queue: found, starting, missed, arena, cls, onAccept }: { queue: Found; starting: boolean; missed?: string; arena: OnlineArena | null; cls: ClassId; onAccept: () => void }) {
  const queue = starting ? allIn(found) : found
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
  useMenuFocus('.mf')
  const everyone = queue.you && queue.others.every((o) => o.accepted)
  useEffect(() => {
    if (everyone) greenAt = performance.now()
  }, [everyone])
  return (
    <div className={`mf ${missed ? 'missed' : ''}`} role="alertdialog" tabIndex={-1} aria-modal="true" aria-label={missed ?? 'Match found'}>
      <div className={`duel fx2d d25${layoutOf(queue)}`}>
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
                {everyone ? null : queue.you ? (
                  <span className="mf-wait">Waiting for {queue.others.length > 1 ? 'the others' : 'your opponent'}</span>
                ) : (
                  <>
                    <button
                      className="mf-go"
                      autoFocus
                      onClick={(e) => {
                        // The button goes away: the focus stays in the window, not back on the page behind.
                        e.currentTarget.closest<HTMLElement>('.mf')?.focus({ preventScroll: true })
                        onAccept()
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

/** It's gone when its fade ends (mf-out in redesign-play.css: a beat with every frame green, then the fade). This is only in
 *  case that never comes, like in a hidden tab. */
const OUT_MS = 2500

/** Everyone accepted: Match found stays a moment over the arena, all green, and fades. The fight's windows stand exactly
 *  under these, so they hold still while everything else changes. Nothing waits for it, and clicks go through it. */
export const MatchOut = memo(function MatchOut({ queue, phase, quick }: { queue?: Queue; phase?: OnlinePhase; quick?: boolean }) {
  const last = useRef<Found | null>(null)
  const [out, setOut] = useState<Found | null>(null)
  // Layout effects: it has to be there in the first frame that shows the arena.
  useLayoutEffect(() => {
    if (queue?.state === 'found') last.current = queue
    else if (queue?.state === 'searching' || queue?.note) last.current = null
  }, [queue])
  useLayoutEffect(() => {
    const found = last.current
    if (phase !== 'countdown' || !quick || !found) return
    last.current = null
    setOut(performance.now() - greenAt < 5000 ? allIn(found) : found)
    const t = setTimeout(() => setOut(null), OUT_MS)
    return () => {
      clearTimeout(t)
      setOut(null)
    }
  }, [phase, quick])
  if (!out) return null
  const cls = loadOnlineClass()
  let foe = 0
  return (
    <div className="mf out" aria-hidden="true" onAnimationEnd={(e) => e.target === e.currentTarget && setOut(null)}>
      <div className={`duel fx2d d25${layoutOf(out)}`}>
        {out.others.map((o, i) => (
          <MatchWindow key={i} at={o.ally ? 'ally' : `opp foe${++foe}`} ok now={!o.accepted} label="">
            {o.name ? <Avatar name={o.name} portrait={o.portrait} /> : <b className="mf-q">?</b>}
            <span className="mf-name">{o.ally ? (o.name ?? 'Teammate') : 'Opponent'}</span>
            <span className="mf-state">Accepted</span>
          </MatchWindow>
        ))}
        <MatchWindow at="you" cls={cls} ok now={!out.you} label="">
          <h2>Match found</h2>
          <span className="mf-cls">
            <i />
            {CLASS_META[cls].name}
          </span>
          <div className="mf-act" />
        </MatchWindow>
      </div>
    </div>
  )
})
