import { memo, useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Hand } from './recognition'
import './fightStyles'
import type { Mode, SpellPage as SpellPageType } from './SpellPage'
import { Crashed, CrashGuard } from './CrashGuard'
import { getOnlineFlag } from './online'
import { Spellbook } from './Spellbook'
import { PrivacyPage } from './PrivacyPage'
import { browserProblem } from './camera'
import { SettingsPage } from './SettingsPage'
import { GEAR, Icon } from './HomeCorner'
import { Avatar } from './Avatar'
import { BackdropDots } from './HomeBackdrop'
import { PLACEMENTS, rankOf } from './ranks'
import { HomeBackdrop } from './HomeBackdrop'
import { AccountPage } from './AccountPage'
import { loadMe, useMe } from './account'
import { FriendsPage } from './FriendsPage'
import { dismissInvite, setFriendsOn, useFriends, waitingCount } from './friends'
import { focusPage } from './useMenuFocus'
import { GpuNotice } from './GpuNotice'
import { HOME_KEY } from './gpu'
import { loadGuideDone } from './settings'
import './App.css'

// The letter model was trained on mirrored copies, so either hand works; we normalize to right.
const HAND: Hand = 'right'
const SLIDE_OUT_MS = 180 // matches page-slide-out in App.css

/** The fight page is most of the code, so it loads on its own: once Home is idle, or when a page that needs it opens. */
const loadFight = () => import('./SpellPage').then((m) => m.SpellPage)
const NOT_FIGHT = ['guide', 'privacy', 'settings', 'friends', 'account']
const isFight = (m: Page | null): m is Mode => m !== null && !NOT_FIGHT.includes(m)
/** Its file is gone after an update (the new one has another name): a reload gets the new version. Once only, so a server
 *  that's down can't loop it. */
const reloadedOnce = () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload'

export default function App() {
  // A refresh goes back home, except mid online room (the server puts you back in your seat).
  // Back from a failed sign-in (?signin=failed): the account page says so. A link to #privacy opens the policy.
  const [mode, setMode] = useState<Page | null>(() => getOnlineFlag() ?? (new URLSearchParams(location.search).has('signin') ? 'account' : location.hash === '#privacy' ? 'privacy' : null))
  const [Fight, setFight] = useState<typeof SpellPageType | null>(null)
  const [fightError, setFightError] = useState<Error | null>(null)
  const needFight = useCallback(async () => {
    try {
      const page = await loadFight()
      setFight(() => page)
    } catch (err) {
      if (reloadedOnce()) setFightError(err as Error)
      else location.reload()
    }
  }, [])
  // Refreshed in the middle of a match: straight away. Otherwise when the browser has nothing better to do; if that
  // fails, it's tried again when a page needs it.
  const [startsInFight] = useState(() => isFight(mode))
  useEffect(() => {
    if (startsInFight) return void needFight()
    const get = () => void loadFight().then((page) => setFight(() => page), () => {})
    if (!('requestIdleCallback' in window)) {
      const t = setTimeout(get, 1000)
      return () => clearTimeout(t)
    }
    const id = requestIdleCallback(get, { timeout: 2000 })
    return () => cancelIdleCallback(id)
  }, [startsInFight, needFight])
  // Every page change: the old screen slides out first, then the new one slides in (TETR.IO-style); the
  // background stays put.
  const slideTo = (m: Page | null) => {
    if (document.body.classList.contains('page-leaving')) return
    if (location.hash) history.replaceState(null, '', location.pathname + location.search)
    document.body.classList.add('page-leaving')
    const slid = new Promise((done) => setTimeout(done, SLIDE_OUT_MS))
    void Promise.all([slid, isFight(m) && !Fight ? needFight() : null]).then(() => {
      // Swap the page first, then drop the class: the other order shows the old page again for a frame (its
      // slide-out ends and nothing covers it yet).
      flushSync(() => setMode(m))
      document.body.classList.remove('page-leaving')
      focusPage()
    })
  }
  useEffect(() => {
    document.title = mode ? `${TITLE[mode]} | Abracaduel` : 'Abracaduel: cast spells with your hands'
  }, [mode])
  // Who's signed in. A new account (no name yet) goes straight to "Make your wizard".
  const me = useMe()
  useEffect(() => void loadMe(), [])
  const needsName = !!me?.account && !me.account.username
  // Friends (Nov 27): their socket is open whenever you're signed in with a name.
  const named = !!me?.account?.username
  useEffect(() => setFriendsOn(named), [named])
  useEffect(() => {
    if (needsName) setMode((m) => (m === null ? 'account' : m))
  }, [needsName])
  // One backdrop behind every page, kept mounted across page changes so a transition never shows the bare page
  // background. Game screens hide it (CSS), except while one is sliding out.
  return (
    <CrashGuard>
      <HomeBackdrop />
      {mode === 'guide' ? (
        <Spellbook onHome={() => slideTo(null)} />
      ) : mode === 'privacy' ? (
        <PrivacyPage onHome={() => slideTo(null)} />
      ) : mode === 'settings' ? (
        <SettingsPage onHome={() => slideTo(null)} />
      ) : mode === 'friends' ? (
        <FriendsPage onHome={() => slideTo(null)} onPlay={() => slideTo('online')} />
      ) : mode === 'account' ? (
        <AccountPage onHome={() => slideTo(null)} />
      ) : mode ? (
        Fight ? <Fight key={mode} hand={HAND} mode={mode} onHome={() => slideTo(null)} onAccount={() => slideTo('account')} /> : fightError && <Crashed />
      ) : (
        <Home slideTo={slideTo} />
      )}
    </CrashGuard>
  )
}

const TITLE: Record<Page, string> = { online: 'Play', practice: 'Bots', dummy: 'Training dummy', tutorial: 'Tutorial', guide: 'Spellbook', privacy: 'Privacy', account: 'Profile', friends: 'Friends', settings: 'Settings' }
type Page = Mode | 'guide' | 'privacy' | 'account' | 'friends' | 'settings'

function Home({ slideTo }: { slideTo: (m: Page) => void }) {
  const newHere = !loadGuideDone() // the Tutorial leads until its basics are finished
  const me = useMe()
  const name = me?.account?.username
  const ranked = me?.ranked
  const rating = ranked && ranked.games >= PLACEMENTS ? ranked.rating : null // like the profile: no tier before the placements
  return (
    <main className="home home2">
      <h1 className="sr-only">Abracaduel</h1>
      <header className="h2-top">
        {/* Clickable like on every other page; already home, so it does nothing. */}
        <button className="rd-home h2-home" onClick={() => {}} aria-label="Home">
          <img className="h2-logo" src="/logo-mark.svg?v=3" alt="" />
          <span className="h2-name">ABRACADUEL</span>
        </button>
        <div className="h2-right">
          <FriendsChip onOpen={() => slideTo('friends')} />
          <button className="h2-icon" onClick={() => slideTo('settings')} aria-label="Settings" title="Settings">
            <Icon d={GEAR} />
          </button>
          {me?.on && (
            <button className="h2-acct" onClick={() => slideTo('account')}>
              {name && <Avatar name={name} portrait={me.account?.portrait} />}
              <span>
                <b>{name ?? (me.account ? 'Make your wizard' : 'Sign in')}</b>
                {name && <small>{rating != null ? rankOf(rating).label : 'Unranked'}</small>}
              </span>
            </button>
          )}
        </div>
      </header>
      <InviteToast onJoin={() => slideTo('online')} />
      <BackdropDots />
      <nav className="h2-bands" aria-label="Game modes">
        {(newHere ? BANDS_NEW : BANDS).map((b) => (
          <button key={b.page} className={`band band-${b.cls}${b.soon ? ' band-soon' : ''}${newHere && b.cls === 'tut' ? ' band-first' : ''}`} disabled={b.soon} onClick={() => !b.soon && slideTo(b.page)}>
            <span className="txt">
              <b>{b.name}</b>
              {b.soon && <small>Coming soon</small>}
              {newHere && b.cls === 'tut' && <small>New here? Learn how to play first</small>}
            </span>
            <BandArt sign={b.sign} />
          </button>
        ))}
      </nav>
      {browserProblem() && <p className="home-browser">{browserProblem()}</p>}
      <GpuNotice storeKey={HOME_KEY} className="gpu-home" />
      <footer className="h2-bot">
        <span className="h2-hi">{name ? `Welcome, ${name}.` : 'Welcome, wizard.'}</span>
        <span className="h2-priv">
          Your video stays on your device: it's never saved or shown to anyone.{' '}
          <a href="#privacy" onClick={(e) => (e.preventDefault(), slideTo('privacy'))}>Privacy</a>
        </span>
      </footer>
    </main>
  )
}

/** The home bands, in order (Dec 16: Play biggest; Tutorial and Spellbook share the last row). Each shows a hand sign. */
const BANDS: { page: Page; cls: string; name: string; sign: string; soon?: boolean }[] = [
  { page: 'online', cls: 'play', name: 'PLAY', sign: '/hands/sign-claw.png' },
  { page: 'practice', cls: 'tower', name: 'BOTS', sign: '/asl/E.png' },
  { page: 'dummy', cls: 'dummy', name: 'TRAINING DUMMY', sign: '/asl/F.png' },
  { page: 'tutorial', cls: 'tut', name: 'TUTORIAL', sign: '/hands/sign-ily.png' },
  { page: 'guide', cls: 'book', name: 'SPELLBOOK', sign: '/hands/sign-tips.png' },
]

/** The same bands for a first-time player: the Tutorial on top, big and gold (Dec 29). */
const BANDS_NEW = [...BANDS.filter((b) => b.cls === 'tut'), ...BANDS.filter((b) => b.cls !== 'tut')]

/** Each band's hand sign (Dec 16: back to signs, mixed from all classes: Claw, E, F, I Love You, fingertips
 *  holding a page). Same size and spot on every band. */
const BandArt = memo(function BandArt({ sign }: { sign: string }) {
  return <span className="art art-sign" aria-hidden="true" style={{ '--sign': `url(${sign})` } as React.CSSProperties}><i /></span>
})

/** Home's Friends button (signed in): friend requests as a number; a party invite pops up by it. */
function FriendsChip({ onOpen }: { onOpen: () => void }) {
  const me = useMe()
  const f = useFriends()
  if (!me?.account?.username) return null
  const n = waitingCount(f)
  return (
      <button className="friends-chip" onClick={onOpen} aria-label={n ? `Friends, ${n} waiting` : 'Friends'}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c.8-3.8 3.4-6 6.5-6s5.7 2.2 6.5 6" />
          <circle cx="17" cy="9" r="2.8" />
          <path d="M17 14c2.4 0 4.1 1.7 4.6 4.5" />
        </svg>
        <span>Friends</span>
        {n > 0 && <i className="friend-unread">{n}</i>}
      </button>
  )
}

function InviteToast({ onJoin }: { onJoin: () => void }) {
  const me = useMe()
  const f = useFriends()
  if (!me?.account?.username) return null
  return (
    <>
      {f.invite && (
        <div className="invite-toast" role="alert">
          <span>
            <b>{f.invite.from}</b> invited you to their party.
          </span>
          <div className="account-row">
            <button className="friends-yes" onClick={onJoin}>
              Open Play
            </button>
            <button className="account-out" onClick={dismissInvite}>
              Not now
            </button>
          </div>
        </div>
      )}
    </>
  )
}
