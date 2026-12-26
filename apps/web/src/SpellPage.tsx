// Spellcasting prototype: sign an element letter to charge, then pinch (or point) and draw a shape.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { allowCamera, browserProblem, camAllowed, openCamera, type CameraInfo } from './camera'
import { classify, loadEnchanterRecognizer, loadRecognizer, loadSummonRecognizer, trueShape, type Hand } from './recognition'
import { directionLetter, passesGate } from './rules'
import { getTracker } from './trackers'
import { BadFrameGuard, LandmarkSmoother } from './smoothing'
import { Spellbook } from './Spellbook'
import { SettingsSections } from './SettingRows'
import { loadEnchanterShapeModel, loadShapeModel, loadSummonShapeModel, readStroke, shapeFeatures, type Pt } from './shapes'
import { BEATS, COMBO, COMBOS_ON, COUNTER, COUNTERS_ON, ELEMENTS, elementOn, chargeInfo, QUICK, isValidSpell, shapesFor, signsFor, COMBO_SHAPE, COMBO_MIX, elementOfSign, isMixCounter } from './spells'
import { BotsPage } from './BotsPage'
import { BotArena, LEVELS, LEVEL_NAME, botId, botName, type Bot } from './bots'
/** The lobby until the server answers. Stable, so the memoized Play page doesn't redraw every tick. */
const CONNECTING: LobbyInfo = {
  phase: 'connecting', code: null, seats: [], you: 0, host: 0, countdownEnds: null, awayUntil: null, note: null, forfeit: null, quick: false, ranked: false, arena: 0,
  rated: null, name: null, guest: true, queue: { state: 'off' }, party: null, chat: [],
}
import { Results } from './Results'
import { markBeaten } from './account'
import { DummyArena, shapePoints, type Arena, type Snapshot } from './battle'
import { HAND_ICONS, HAND_WORDS } from './statusIcons'
import { canActState, useShake } from './effects'
import { LOB_PULL_MS, lobDmg, LOB_MIN_MS, lobK, INTERRUPT_LOCK_MS, PARRY_WINDOW_MS, canLob, canSnap, type Fid } from './combat'
import { TeamArena, type TeamSnapshot } from './team'
import { ENCHANTER_CHARGES, ENCHANTER_SHAPE, PACK, SUMMON_CHARGES, SUMMON_SHAPE, isEnchanterCharge, isFamiliar, runeCast, type ClassId } from './classes'
import { pencil, play, useFightSfx } from './sfx'
import { ALL_DUMMY_SPELLS, DRAW_HAND_KEY, GAP_MS, getPushGrowth, getSignDelay, loadDrawHand, loadDummyPool, saveDummyPool, loadOnlineClass, saveOnlineClass, BOT_POOL_KEYS, loadDummyTwo, saveDummyTwo, loadDummyAlly, saveDummyAlly, loadDummyPace, saveDummyPace, loadDummyClass, saveDummyClass, loadDummyAids, saveDummyAids, loadFoeClasses, saveFoeClasses, type DummyAids, type DummyClasses, type DummyPace as Pace } from './settings'
import { PERF_FULL, PERF_ON, addPerf, perf, resetPerf } from './perfStats'
import { drawArena2D } from './arena2d'
import { BoltLayer, Impacts, ParryRings, PreBake, StatusFx, setLocalBoltClock } from './effects2d'
import './fx2d.css'
import './castFx.css'
import { FIZZLE_FADE_MS, PARRY_GLOW_MS, PULL_IN_MS, READY_WAIT_MS, drawKi, drawParryGlow, drawPullIn, drawReadyRing, setHandSpot } from './castFx'
import { FINISH_MS, Finish, finishOf, type FinishInfo } from './Finish'
import { QUICK_CHAT, type HandCmd } from './protocol'
import { flick, growth, handOpen, isDropDown, isLiftUp, isFist, isOpen, isPull, isPush, isUpPush, palmSample, splitHands, type PalmSample, type Wrist } from './handInput'
import { BOOK, GEAR, Icon } from './HomeCorner'
import { DummyMenu } from './DummyMenu'
import { ArmorBar, CoverPack, FoeFamiliars, ForfeitButton, LobbyScreen, OnlineNotice, PowerChips, QuickChat, SigilChain, SlowFill, StandingPack, SuperAura, TargetRim } from './SpellHud'

const RESET = 'M3 12a9 9 0 1 0 3-6.7 M3 4v5h5'
import { OnlineArena, setOnlineFlag, type LobbyInfo } from './online'
import { Tutorial, type TryKind } from './Tutorial'
import { GpuNotice } from './GpuNotice'
import { Backdrop25, Fade25, FoeInk, Frame25 } from './arena25/Stage'
import { ARENAS } from './arena25/arenas'
import { Peek } from './arena25/Peek'
import { useMenuFocus } from './useMenuFocus'
import { CAST_LOOK, windowOf } from './arena25/faces'
import './arena25/duel25.css'
import { FIGHT_KEY } from './gpu'

// ?debug: cast with buttons, no camera needed. Local dev server only (npm run dev): the deployed build
// drops it, since its cast buttons skip signing.
const DEBUG = import.meta.env.DEV && new URLSearchParams(location.search).has('debug')

// ?debug: every finished stroke is kept (points + what it was read as), to download and tune
// the recognizer on real finger strokes. Points are fingertip pixels; no video, nothing uploaded.
interface StrokeRecord {
  t: string
  charge: string | null
  points: [number, number][]
  read: string
  score: number
  rejected: string | null
  corners: number
  turns: number
}
const strokeLog: StrokeRecord[] = []
const NO_BOLTS: Snapshot['bolts'] = [] // stable empty list: no shakes once a fight stops
const HAND_ICON_PATHS: Partial<Record<keyof typeof HAND_ICONS, Path2D>> = {}
function handIconPath(k: keyof typeof HAND_ICONS): Path2D {
  return (HAND_ICON_PATHS[k] ??= new Path2D(HAND_ICONS[k]))
}

function downloadStrokes() {
  const blob = new Blob([JSON.stringify(strokeLog)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `strokes-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

const CHARGE_PROB = 0.75 // letter model confidence needed to charge an element...
// A hand lost on a fast move never ends the drawing; when it's back, the line joins up from
// where it was last seen. Only a hand gone this long (out of frame, put down) ends it.
const TWO_LOST_MS = 3000
// Push to throw: a readied spell is thrown when the hand grows this much on screen within the window.
const FLICK_GAP_MS = 700 // after a flick picks who leaves, the hand coming back doesn't pick again
const PUSH_WINDOW_MS = 300
const REAL_HIT = 8 // damage at once that shakes a window (a burn's ticks don't)
const UI_TICK_MS = 25 // how often the fight is advanced and redrawn
const PENCIL_FAST = 0.2 // drawing sound: this much fingertip travel per frame (palm units) is full volume
// Parry (prototype, plans/parry.md): both hands push at once. The drawing hand must reach the same growth,
// at most PARRY_SYNC_MS before or after the signing hand. Shape is never read, only size on screen.
const PARRY_SYNC_MS = 100
const PARRY_COOLDOWN_MS = 500
// Drawing hand halfway into a push (of the push size you picked): the throw waits for it.
const parryPendingGrowth = () => 1 + (getPushGrowth() - 1) / 2
const MIN_STROKE_PALMS = 0.8 // shorter strokes fizzle (too short to be a shape). Was 1.2: lines (one segment) had to be far bigger than a W
const NOISE_STROKE_PALMS = 0.5 // shorter still = just settling the hand, ignored (no fizzle)
const PARRY_FLASH_MS = 800 // "Parried" / "Double parry" / "Destroyed" stays on your hand this long
const DROPOUT_MS = 150
const REHOLD_MS = 100 // ...or keep holding it this long after the throw (charges again without letting go). Was 400; a whiffed interrupt now carries the spam cost
const PREDICT_MS = 400 // how long a just-signed charge shows before the fight must confirm it

export type Mode = 'dummy' | 'practice' | 'online' | 'tutorial'

/** Two enemies (training dummy): where the throwing hand is on screen picks the target (Overview.md, "Team modes"). */
type Zone = 'left' | 'right'
/** Two zones, sized for comfort: the third of the screen on your signing hand's side aims that way,
 *  the rest aims the other way (screen x, as you see it: 0 = left). */
const SIDE_ZONE = 1 / 3
const MAJORITY_SWITCH = 0.6 // share of the hand that must be on the other side to switch zones
/** A team card's spells: what it threw or what hit it (heals only on whoever they healed). */

/** Dec 16: over a health bar, only numbers and what you can't see any other way (a parry, a counter, a miss). Effect
 *  words (Poisoned!, Grounded, Shrouded...) are gone: their visuals already show them, and the words
 *  covered the damage numbers. */
const FLOAT_KEEP = /^[-+]\d|parry|Parried|Counter|Cancelled|Destroyed|Fast!|Slow!|missed|Missed|Blocked|not ready|still up|Too weak|No clocks|No timers|Out!|Executed|Intercepted/
const showFloat = (text: string) => FLOAT_KEEP.test(text)

export function SpellPage({ hand, mode, onHome, onAccount }: { hand: Hand; mode: Mode; onHome: () => void; onAccount?: () => void }) {
  const net = mode === 'online' // the fight runs on the game server
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState('Loading hand tracking and letter model…')
  // The camera never opens by itself (Nov 24): you turn it on from a card that says why, or by starting play
  // (Start battle, Ready). Once allowed it stays allowed for this browser session. A Duel's lobby never uses it.
  const [camOn, setCamOn] = useState(() => mode !== 'online' && camAllowed())
  // Dec 5: the camera is released while it isn't on screen (the results and Bots pages), so its light never stays on unseen.
  const [camPaused, setCamPaused] = useState(mode === 'practice')
  const [camTry, setCamTry] = useState(0) // goes up on Try again
  const [camErr, setCamErr] = useState('') // the browser's name for what went wrong
  const turnOnCamera = () => {
    allowCamera()
    setCamOn(true)
  }
  // Start battle sits in the Bots card (Dec 4); a stable callback keeps that memoized list from redrawing every tick.
  const startRef = useRef<() => void>(() => {})
  const onStartBattle = useCallback(() => startRef.current(), [])
  const [menu, setMenu] = useState<null | 'main' | 'help' | 'leave' | 'dummy' | 'forfeit' | 'chat'>(null)
  const menuRef = useRef(menu)
  menuRef.current = menu
  const [camInfo, setCamInfo] = useState<CameraInfo | null>(null)
  // Two hands: which hand draws (the other one signs). Defaults to the hand you didn't pick to sign with.
  const [drawHand, setDrawHand] = useState<Hand>(() => loadDrawHand())
  const drawHandRef = useRef(drawHand)
  const swapDrawHand = () => {
    const next: Hand = drawHandRef.current === 'right' ? 'left' : 'right'
    drawHandRef.current = next
    setDrawHand(next)
    try {
      localStorage.setItem(DRAW_HAND_KEY, next)
    } catch {
      /* not saved: fine */
    }
  }
  const [strokeCount, setStrokeCount] = useState(0)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Play and a room have no menu of their own (Back is always on screen), and neither do the results.
      if (e.key === 'Escape') setMenu((m) => (m || document.querySelector('.play2, .lobby-screen, .res') ? null : 'main'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // The fight: practice (AI enemy) or online (server). Polled on its own timer, separate from the camera loop.
  // Dec 16: in the tutorial familiars never fade or die, so new players have time to try every order.
  const dummy = useRef(new DummyArena())
  if (mode === 'tutorial' && !dummy.current.lesson) dummy.current.setLesson(true)
  const [dummyAttacks, setDummyAttacksState] = useState(false)
  // The tutorial has its own plain dummy: defaults only, never the training dummy's saved settings.
  const tut = mode === 'tutorial'
  // Training's bots (Dec 24), each with its own class, spells and pace: dummy 1, dummy 2, your teammate.
  const [foeCls, setFoeClsState] = useState<DummyClasses>(() => {
    const c: DummyClasses = tut ? ['elementalist', 'elementalist', 'elementalist'] : loadFoeClasses()
    dummy.current.foeCls = c[0]
    return c
  })
  const [dummyPools, setDummyPools] = useState(() => {
    const all = BOT_POOL_KEYS.map((key, i) => (tut ? ALL_DUMMY_SPELLS : loadDummyPool(key, foeCls[i])))
    dummy.current.pool = all[0]
    return all
  })
  const dummyPool = dummyPools[0]
  // A second enemy: the dummy fight becomes you against two dummies, each with its own spells.
  const team = useState(() => new TeamArena())[0]
  team.classes = { enemy: foeCls[0], enemy2: foeCls[1], ally: foeCls[2] }
  team.pools = { enemy: dummyPools[0], enemy2: dummyPools[1], ally: dummyPools[2] }
  const [twoFoes, setTwoFoesState] = useState(() => mode === 'dummy' && loadDummyTwo())
  // Dec 16: a teammate dummy on your side (needs the two-dummy fight: it makes a 2v2).
  const [allyOn, setAllyState] = useState(() => (team.ally = mode === 'dummy' && loadDummyTwo() && loadDummyAlly()))
  // Your class: Training only, for now (plans/classes.md).
  const [cls, setClsState] = useState<ClassId>(() => {
    const c = mode === 'dummy' ? loadDummyClass() : mode === 'practice' ? loadOnlineClass() : 'elementalist'
    dummy.current.cls = team.cls = c
    dummy.current.reset()
    team.reset()
    return c
  })
  const clsRef = useRef(cls) // read by the camera loop
  const aimOnRef = useRef(false) // two foes to aim between (read by the camera loop)
  // Pace: cast time as a % of the default, the time between casts, parries and Supers.
  const [paces, setPaces] = useState(() => BOT_POOL_KEYS.map((_, i): Pace => (tut ? { castPct: 100, gapMs: GAP_MS.def, parryPct: 0, spellPct: {} } : loadDummyPace(i))))
  const pace = paces[0]
  team.paces = { enemy: paces[0], enemy2: paces[1], ally: paces[2] }
  const counterTry = useRef(false) // the Tutorial's counterspell try: a slow Meteor (castPct 300)
  dummy.current.castPct = counterTry.current ? 300 : pace.castPct
  dummy.current.gapMs = pace.gapMs
  dummy.current.parryPct = pace.parryPct
  dummy.current.pullPct = pace.pullPct ?? 0
  dummy.current.pullMs = pace.pullMs ?? 0
  dummy.current.spellPct = pace.spellPct
  const setPace = (p: Pace, bot: number) => {
    const next = paces.map((x, i) => (i === bot ? p : x))
    if (!tut) next.forEach(saveDummyPace) // all three, so one never set doesn't pick up another's later
    setPaces(next)
  }
  // Dummy aid: the parry timing rings (the tutorial always shows them).
  const [aids, setAidsState] = useState(() => (tut ? { parryTimer: true } : loadDummyAids()))
  const setAids = (a: DummyAids) => {
    if (!tut) saveDummyAids(a)
    setAidsState(a)
  }
  const setDummyPool = (pool: string[], bot: number) => {
    if (!bot) dummy.current.pool = pool
    if (!tut) saveDummyPool(pool, BOT_POOL_KEYS[bot], foeCls[bot])
    setDummyPools((all) => all.map((x, i) => (i === bot ? pool : x)))
  }
  const setDummyAttacks = (on: boolean) => {
    dummy.current.setAttacking(on)
    team.setAttacking(on)
    setDummyAttacksState(on)
  }
  const practice = useRef(new BotArena())
  const online = useRef<OnlineArena | null>(null)
  const [aimZone, setAimZone] = useState<Zone>('left')
  const arena = useRef<Arena>(mode === 'practice' ? practice.current : twoFoes ? team : dummy.current)
  const setTwoFoes = (on: boolean, save = true) => {
    if (save) saveDummyTwo(on)
    setTwoFoesState(on)
    if (!on && team.ally) {
      team.ally = false
      setAllyState(false)
      if (save) saveDummyAlly(false)
    }
    const a = on ? team : dummy.current
    a.reset()
    a.setAttacking(dummyAttacks)
    arena.current = a
  }
  const setAlly = (on: boolean) => {
    saveDummyAlly(on)
    team.ally = on
    setAllyState(on)
    if (on && !twoFoes) saveDummyTwo(true)
    setTwoFoes(true, false)
  }
  const setCls = (c: ClassId) => {
    if (mode === 'practice') saveOnlineClass(c)
    else saveDummyClass(c)
    clsRef.current = c
    dummy.current.cls = team.cls = c
    setClsState(c)
    arena.current.reset?.()
  }
  const setFoeCls = (c: ClassId, bot: number) => {
    const next: DummyClasses = foeCls.map((x, i) => (i === bot ? c : x))
    saveFoeClasses(next)
    setFoeClsState(next)
    team.classes = { enemy: next[0], enemy2: next[1], ally: next[2] }
    dummy.current.foeCls = next[0]
    const pool = loadDummyPool(BOT_POOL_KEYS[bot], c)
    if (!bot) dummy.current.pool = pool
    setDummyPools((all) => all.map((x, i) => (i === bot ? pool : x)))
    arena.current.reset?.()
  }
  // The Training dummy menu (Nov 26): the page re-renders every frame (the fight clock), so the menu is memoized
  // and gets stable callbacks that call the latest setters; otherwise scrolling it lagged.
  const menuLatest = useRef({ setTwoFoes, setAlly, setCls, setFoeCls, setPool: setDummyPool, setPace, setAids })
  menuLatest.current = { setTwoFoes, setAlly, setCls, setFoeCls, setPool: setDummyPool, setPace, setAids }
  const menuApi = useMemo(
    () => ({
      setTwoFoes: (on: boolean) => menuLatest.current.setTwoFoes(on),
      setAlly: (on: boolean) => menuLatest.current.setAlly(on),
      setCls: (c: ClassId) => menuLatest.current.setCls(c),
      setFoeCls: (c: ClassId, bot: number) => menuLatest.current.setFoeCls(c, bot),
      setPool: (pool: string[], bot: number) => menuLatest.current.setPool(pool, bot),
      setPace: (p: Pace, bot: number) => menuLatest.current.setPace(p, bot),
      setAids: (a: DummyAids) => menuLatest.current.setAids(a),
      onDone: () => setMenu(null),
    }),
    [],
  )
  // Quick chat (Nov 27): preset lines from the menu; each shows for CHAT_SHOW_MS by the sender's name.
  // Muting hides other people's lines (yours still show to you).
  const [chatMuted, setChatMuted] = useState(() => localStorage.getItem(CHAT_MUTE_KEY) === '1')
  const chatApi = useMemo(
    () => ({
      say: (line: number) => (online.current?.say(line), setMenu(null)),
      setMuted: (on: boolean) => {
        setChatMuted(on)
        try {
          localStorage.setItem(CHAT_MUTE_KEY, on ? '1' : '0')
        } catch {
          /* fine */
        }
      },
      onBack: () => setMenu('main'),
    }),
    [],
  )
  /** The newest quick chat line from this fighter (as you see them), while it's showing. */
  const chatOf = (side: Fid) => {
    if (!net || !lobby) return null
    for (let i = lobby.chat.length - 1; i >= 0; i--) {
      const c = lobby.chat[i]
      if (c.from === side && clock - c.at < CHAT_SHOW_MS && (c.you || !chatMuted)) return c
    }
    return null
  }
  // Tutorial steps: the dummy throws heavy Earth for you to parry, a slow Meteor to counter, two dummies to aim at,
  // or rocks at your teammate to block.
  // Nothing here is saved: leaving the try puts the dummy back the way it was.
  const handsSeen = useRef(false) // both hands in the camera's view right now (the tutorial's first step)
  const fistsSeen = useRef(false) // both hands closed in fists (the tutorial's go-on move, Dec 16)
  const tutorialTry = (kind: TryKind | null) => {
    if (kind === 'watch') return setDummyAttacks(false) // a try passed: the dummy stops, the last spell still lands
    // Dec 16: Summoner steps keep your pack from one step to the next (resetting here wiped the Wolf every step).
    if (kind === 'drain' || kind === 'refill') return dummy.current.drain(kind === 'drain')
    team.guardLesson = team.ally = kind === 'mate'
    if (allyOn !== team.ally) setAllyState(team.ally)
    dummy.current.bomb = kind === 'bomb' // Shatter's step: a Hex Bomb to set off
    dummy.current.poison = kind === 'poison' // Hasten's step: the dummy stays poisoned, so there's a timer to speed up
    if (kind === 'summon' || kind === 'fresh' || kind === 'cancel' || kind === 'hit') {
      if (kind === 'fresh') {
        dummy.current.lesson = true
        setTwoFoes(false, false)
      } else if (twoFoes) setTwoFoes(false, false) // back from the teammate step
      const cancel = kind === 'cancel'
      const hit = kind === 'hit'
      if (cancel) dummy.current.pool = ['F:flame']
      else if (hit) dummy.current.pool = ['E:h']
      counterTry.current = cancel
      return setDummyAttacks(cancel || hit)
    }
    // Dec 16: a plain spell step keeps the fight as it is, so effects (Hasten, curses) carry into the next step.
    // Only a step that needs a different setup (two foes, parry, counter) or the first step resets it.
    const plain = (kind === 'spell' || kind === 'poison' || kind === 'bomb') && !twoFoes
    if (!plain) setTwoFoes(kind === 'two' || kind === 'mate', false)
    dummy.current.pool = kind === 'parry' ? ['E:h'] : kind === 'counter' ? ['F:flame'] : dummyPool
    // Counterspell try: a slow Meteor, so there's time to sign W and draw the counter while it holds Fire.
    counterTry.current = kind === 'counter'
    dummy.current.castPct = kind === 'counter' ? 300 : pace.castPct
    setDummyAttacks(kind === 'parry' || kind === 'counter' || kind === 'mate')
  }
  const [fight, setFight] = useState<Snapshot>(() => arena.current.update(0))
  const fightRef = useRef(fight) // read by the camera loop (e.g. "am I silenced?")
  // Dev / ?fps: one tick's whole cost (advance the fight, render, commit), for the frame counter.
  const renderStart = useRef(0)
  useLayoutEffect(() => {
    if (!PERF_ON || !renderStart.current) return
    addPerf('page', performance.now() - renderStart.current)
    renderStart.current = 0
  })
  const pullRef = useRef(0) // how far your pull back has filled (0..1), for your bar
  // Your charge and readied spell, as the fight decided them (online: the server).
  // A charge you just signed shows at once; the fight confirms it (online, a round trip later) or,
  // if it refused, it goes back after PREDICT_MS.
  const predicted = useRef<{ el: string; t: number } | null>(null)
  const knockedRef = useRef(0)
  const shownCharge = (now: number, real: string | null) => {
    const p = predicted.current
    return p && now - p.t < PREDICT_MS ? p.el : real
  }
  const seenNotes = useRef(new Set<number>())
  const parryFlash = useRef<{ text: string; t: number; color: string } | null>(null) // your last landed parry, shown on your hands
  const parryMiss = useRef<string | null>(null) // your last missed parry's "Too early" / "Too late" (parry timer on), shown under the stagger ring
  const parryTimerRef = useRef(false)
  // Shake the health bar of whoever a spell lands on (see effects.tsx).
  const youRef = useRef<HTMLDivElement>(null)
  const oppRef = useRef<HTMLDivElement>(null)
  const sideRefs = useRef({ player: youRef, enemy: oppRef }).current
  useShake(fight.running && !fight.over ? fight.bolts : NO_BOLTS, sideRefs, !net)
  setLocalBoltClock(!net)
  useFightSfx(fight, 'player', mode === 'practice' || net)
  const [lobby, setLobby] = useState<LobbyInfo | null>(null)
  const [clock, setClock] = useState(0)
  const [finish, setFinish] = useState<FinishInfo | null>(null) // the finishing blow, while it plays
  const charge = shownCharge(clock, fight.charge.player)
  const [joinCode, setJoinCode] = useState('')
  // The fight is advanced and redrawn every UI_TICK_MS (same as the online server's tick).
  useEffect(() => {
    // The enemy's drawing is heard too (quieter, on their side): while its points keep growing.
    let enemyPts = 0
    let enemyDrewAt = -1e9
    let drawnAt = -1e9
    let wasOver = false
    let finishTimer = 0
    let lastLobby: LobbyInfo | null = null
    const id = setInterval(() => {
      const t = performance.now()
      if (PERF_ON) renderStart.current = t
      const snap = arena.current.update(t)
      fightRef.current = snap
      // A menu covers the arena (Nov 26): redraw only MENU_REDRAW_MS apart. During a fight, throttle React HUD
      // redraws to ~80 ms (~12.5 Hz) while keeping arena updates at 25 ms, and flush immediately on end.
      const redrawMs = menuRef.current ? MENU_REDRAW_MS : 80
      const redraw = (snap.over && !wasOver) || t - drawnAt >= redrawMs
      if (redraw) drawnAt = t
      if (redraw) setFight(snap)
      // Practice: the result screen turns on in the same render that ends the fight (a render later, the
      // tower would flash in between).
      if (snap.over && !wasOver && mode === 'practice') setReview(true)
      // The last spell plays out in full before the results come up (none for a forfeit).
      if (snap.over && !wasOver) {
        const f = finishOf(snap)
        setFinish(f)
        if (f) finishTimer = window.setTimeout(() => setFinish(null), FINISH_MS)
      } else if (!snap.over && wasOver) {
        clearTimeout(finishTimer)
        setFinish(null)
      }
      wasOver = !!snap.over
      const ec = snap.running && !(snap.shroud.enemy > 0) ? snap.enemyCast : null
      const n = ec?.phase === 'draw' || ec?.phase === 'ready' ? ec.points.length : 0
      if (n > enemyPts) enemyDrewAt = t
      enemyPts = n
      pencil('enemy', n && t - enemyDrewAt < 120 ? 0.6 : 0) // strokes online arrive in bursts: bridge the gaps
      if (predicted.current && snap.charge.player === predicted.current.el) predicted.current = null // confirmed
      if (!snap.running) predicted.current = null // match over, or in a lobby: no guessed charge
      // Silenced or knocked off (the server says so): the guessed charge goes at once, no waiting.
      if (snap.silenced.player > 0 || snap.knocked.player !== knockedRef.current) predicted.current = null
      knockedRef.current = snap.knocked.player
      // What the fight says your casting did (parry results go on your hand).
      const fresh = snap.notes.filter((n) => n.side === 'player' && !seenNotes.current.has(n.id))
      if (redraw) seenNotes.current = new Set(snap.notes.map((n) => n.id)) // between menu redraws, notes wait
      const caught = fresh.filter((n) => n.name === 'Parried!' || n.name === 'Destroyed!')
      if (caught.length && redraw) {
        const spell = snap.bolts.filter((b) => b.parried && b.to === 'player').pop()
        parryFlash.current = { text: caught.length > 1 ? (caught.length === 2 ? 'Double parry' : `${caught.length}× parry`) : caught[0].name.slice(0, -1), t, color: spell?.color ?? '#cfd6e4' }
      }
      const pm = fresh.find((n) => n.name === 'Parry missed')
      if (pm && redraw) parryMiss.current = pm.detail.startsWith('Too ') ? pm.detail.split(',')[0] : null
      if (!redraw) return
      const nextLobby = online.current ? online.current.info : null
      if (nextLobby !== lastLobby) {
        lastLobby = nextLobby
        setLobby(nextLobby)
        const seatCls = nextLobby?.seats[nextLobby.you]?.cls
        if (seatCls && seatCls !== clsRef.current) menuLatest.current.setCls(seatCls)
      }
      setClock(t)
    }, UI_TICK_MS)
    return () => {
      clearInterval(id)
      clearTimeout(finishTimer)
      pencil('me', 0)
      pencil('enemy', 0)
      online.current?.close()
    }
  }, [])
  const leaveOnline = () => {
    online.current?.leave() // free the seat now (otherwise the server holds it 15 s)
    online.current?.close()
    setOnlineFlag(false)
    online.current = null
  }
  const goOnline = () => {
    online.current?.close()
    online.current = new OnlineArena()
    arena.current = online.current
  }
  const inRoom = net && !!lobby?.code
  // When the last match ended (the result shows a moment before the lobby comes back).
  const overAt = useRef(0)
  // Online: the results screen stays until you pick something (Dec 4); then the room shows.
  const [goneAt, setGoneAt] = useState(-1)
  // This fight's numbers for the results screen: your spells (not reflections), and parries (your reflections).
  const matchStats = useRef({ seen: new Set<number>(), cast: 0, parries: 0, wasOver: false })
  const lastOver = useRef<string | null>(null)
  const practiceOverAt = useRef(0)
  const lastPhase = useRef<string | null>(null)
  if (lobby?.phase !== lastPhase.current) {
    if (lobby?.phase === 'over') overAt.current = clock
    lastPhase.current = lobby?.phase ?? null
  }
  const goHome = () => {
    leaveOnline()
    onHome()
  }
  const [bot, setBot] = useState<Bot>({ cls: 'elementalist', level: 'easy' })
  // Practice starts after a short 3-2-1 (the gong plays when the fight begins).
  const [countdownEnds, setCountdownEnds] = useState<number | null>(null)
  // Practice (Nov 26): a finished fight stays on screen with its result until you pick what's next.
  const [review, setReview] = useState(false)
  // The Tower is offline, so nothing is in a hurry (Nov 28): the 3-2-1 waits for your camera, however long it takes.
  const [waitCam, setWaitCam] = useState(false)
  startRef.current = () => startPractice()
  // Dec 19: the fight screen comes up first. Your camera starts there, or its card asks you to turn it on.
  const startPractice = () => {
    practice.current.stop()
    setWaitCam(true)
  }
  // Quick match (Nov 27): queueing never touches the camera; it turns on in the 10 s countdown before the fight.
  const findMatch = useCallback((mode: 'casual' | 'ranked', size: '1v1' | '2v2') => online.current?.findMatch(mode, size), [])
  // Duel: the camera turns on only in the arena (countdown or fight), never in the lobby, Ready included
  useEffect(() => {
    if (net && !camOn && (lobby?.phase === 'countdown' || lobby?.phase === 'fighting')) turnOnCamera()
  }, [lobby?.phase]) // eslint-disable-line react-hooks/exhaustive-deps
  const lastTick = useRef(0)
  const secsLeft = (ends: number | null | undefined) => (ends ? Math.max(0, Math.ceil((ends - clock) / 1000)) : 0)
  const onlineEnds = net && lobby?.phase === 'countdown' ? lobby.countdownEnds : null
  useEffect(() => {
    const left = secsLeft(onlineEnds ?? countdownEnds) // online and bots both count 3-2-1 (Dec 5)
    if (left > 0 && left <= 3 && left !== lastTick.current) play('countdown_tick', { vol: 0.6 })
    lastTick.current = left
    if (waitCam && camReady) {
      setWaitCam(false)
      setCountdownEnds(performance.now() + 3000) // Dec 5: a 3-2-1 again (the bots page fades out in the first 0.6 s)
    }
    if (countdownEnds && clock >= countdownEnds) {
      setCountdownEnds(null)
      setReview(false)
      practice.current.start(performance.now(), bot, cls)
      setFight(practice.current.update(performance.now())) // running at once: no frame where the tower comes back
    }
  }, [clock]) // eslint-disable-line react-hooks/exhaustive-deps
  const inPracticeMatch = mode === 'practice' && fight.running
  useEffect(() => {
    if (net) goOnline()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- once, on open (mode never changes: the page is keyed by it)
  // Aiming with the zone your signing hand is in. Two enemies: left zone the left one, right zone the right one.
  // With a teammate, heals, buffs, Shroud and Intercept: the side you stand on is you, the other side your teammate.
  // (Read from a ref: the camera loop keeps the closure of an earlier render.)
  const sidesRef = useRef<{ foes: Fid[]; allies: Fid[]; youLeft: boolean }>({ foes: [], allies: [], youLeft: true })
  const zoneTarget = (z: Zone, el: string | null, shape: string): Fid | null => {
    if (!el) return null
    const { foes: fs, allies: al, youLeft } = sidesRef.current
    if ((el === 'A' && shape !== COUNTER) || shape === 'veil' || (el === PACK && shape === 'aegis')) {
      if (!al.length) return null // no teammate: on you
      return (z === 'left') === youLeft ? 'player' : al[0]
    }
    if (fs.length < 2) return null
    return z === 'left' ? 'enemy' : 'enemy2'
  }
  // ?debug: cast a spell without the camera (for testing online play with two tabs).
  const debugPick = useRef<'up' | 'down' | null>(null) // ?debug: flick this way before every call
  const debugCast = (el: string, shape: string, pull = false, move?: HandCmd) => {
    const a = arena.current
    const intercept = el === 'pack' && shape === 'aegis' // a line, then Pull
    for (const l of signsFor(el)) a.sign(l)
    if (shape !== QUICK) {
      a.stroke(shapePoints(shape), 1)
      setTimeout(() => a.drew(intercept ? 'line' : shape), 300)
    }
    const pick = debugPick.current
    if (pick) setTimeout(() => a.cmd(pick), 600)
    setTimeout(() => (intercept ? a.cmd('intercept') : move ? a.cmd(move) : pull ? a.cmd('pull') : a.push()), pick ? 2200 : 700)
  }

  useEffect(() => {
    let stopped = false
    let stopOverlay = () => {}
    let stream: MediaStream | null = null

    async function start() {
      if (!camOn || camPaused) return
      try {
        const [rec, tracker2, shapeModel, summonRec, summonShapeModel, enchRec, enchShapeModel] = await Promise.all([loadRecognizer(), getTracker(2), loadShapeModel(), loadSummonRecognizer(), loadSummonShapeModel(), loadEnchanterRecognizer(), loadEnchanterShapeModel()])
        if (stopped) return
        // Front camera, 60 fps where it offers it (see camera.ts).
        const cam = await openCamera()
        stream = cam.stream
        setCamInfo(cam.info())
        if (stopped) return stream.getTracks().forEach((t) => t.stop())
        const video = videoRef.current!
        video.srcObject = stream
        await video.play()
        const canvas = canvasRef.current!
        const ctx = canvas.getContext('2d')!
        // Dec 7: the overlay is drawn at the size it shows on screen, not the camera's full resolution (it was
        // clearing and redrawing 1280x720 every frame for a small box). All drawing code still works in camera
        // pixels (W, H); a transform scales it down.
        let overlayK = 0
        let cachedBoxW = 0
        let cachedBoxH = 0
        const titleFont = getComputedStyle(document.documentElement).getPropertyValue('--title').trim() || 'sans-serif'
        const fitOverlay = () => {
          const vw = video.videoWidth || 1
          const vh = video.videoHeight || 1
          cachedBoxW = video.clientWidth || vw
          cachedBoxH = video.clientHeight || vh
          const k = Math.min(1, Math.max(0.2, Math.max(canvas.clientWidth / vw, canvas.clientHeight / vh) * devicePixelRatio))
          const cw = Math.round(vw * k)
          const ch = Math.round(vh * k)
          if (canvas.width !== cw || canvas.height !== ch || k !== overlayK) {
            canvas.width = cw
            canvas.height = ch
            overlayK = k
            ctx.setTransform(cw / vw, 0, 0, ch / vh, 0, 0)
          }
        }
        let overlayDirty = true
        let flickAt = 0 // when you last picked who leaves
        const overlayRo = new ResizeObserver(() => (overlayDirty = true))
        overlayRo.observe(canvas)
        overlayRo.observe(video)
        stopOverlay = () => overlayRo.disconnect()
        /** A hand skeleton as one path (MediaPipe's helper stroked each bone separately). */
        const drawHand = (h: NormalizedLandmark[], color: string, width: number, W: number, H: number) => {
          ctx.beginPath()
          for (const c of HandLandmarker.HAND_CONNECTIONS) {
            ctx.moveTo(h[c.start].x * W, h[c.start].y * H)
            ctx.lineTo(h[c.end].x * W, h[c.end].y * H)
          }
          ctx.lineWidth = width
          ctx.strokeStyle = color
          ctx.stroke()
        }
        setStatus('')

        const smoother = new LandmarkSmoother()
        let last: { lm: NormalizedLandmark[]; t: number } | null = null
        let lastVideoTime = -1
        // Letter being held (to charge an element once held long enough)
        let holdLetter: string | null = null
        let holdSince = 0
        // Stroke state
        let stroke: Pt[] = []
        let strokeLen = 0
        let palmSum = 0
        let pencilSpeed = 0 // drawing sound: smoothed fingertip speed (palm units per frame)
        let lastPointT = 0
        // The drawing just finished. `el`: a real spell, whole until the fight readies it, then (`at`) pulled into your
        // palm. Without `el` it failed: it greys and fades where it is, and nothing else happens.
        let fade: { pts: Pt[]; color: string; t: number; el?: string; at?: number } | null = null
        let readyAt = -1e9 // when the drawing reached your palm (or the spell was ready, with no hand to go to)
        let palmAt: { x: number; y: number; r: number } | null = null // your casting palm, last seen
        let sizes: PalmSample[] = [] // recent palm measurements (push detection)
        let sizesOpen = false // whether those were taken with the hand open
        let handLock: { k: string; peak: number } | null = null // what's on your hand now, and its full length
        let lastLocked = 0
        let lockWhiff = false // the lockout's kind, decided when it starts (a whiff is the longer one)
        let wasSilenced = false
        let sentSign: { el: string; t: number } | null = null // last element sent, so it isn't resent every frame
        let lastCharge: string | null = null // to spot a new charge (see the push below)
        // After a throw your hand is often still in that letter's shape. It mustn't recharge you: the
        // letter has to be let go (another shape for a moment) before it can charge again.
        let release: { el: string; since: number | null; thrown: number } | null = null
        let penUpOpen = false // a stroke just ended with an open hand: it doesn't drop the charge until the hand changes
        let openHoldSince: number | null = null // open hand held while charged (drops the charge after CHARGE_MS)
        let sentUncharge = 0
        let knockedSeen = 0
        // Two hands: the drawing hand, tracked on its own.
        const drawSmoother = new LandmarkSmoother()
        let drawLast: { lm: NormalizedLandmark[]; t: number } | null = null
        const drawGuard = new BadFrameGuard()
        const roles: { sign: Wrist; draw: Wrist } = { sign: null, draw: null }
        let penDown = false // two hands: the pen, as the signing hand set it
        let penFlipSince: number | null = null // the signing hand has wanted the other pen state since then
        // Parry: each hand's recent sizes (never cleared by charges or strokes) and when it last pushed.
        let pSign: PalmSample[] = []
        let pDraw: PalmSample[] = []
        let signPushAt = -1e9
        let drawPushAt = -1e9
        let parryAt = -1e9
        // Lob: when the hand pulled back with a heavy or bigger ready.
        let pullAt: number | null = null
        // Two enemies: the aim zone (the highlight while you hold a spell).
        let zone: Zone = 'left'
        let lastAimZone: Zone | null = null

        const clearStroke = () => {
          stroke = []
          strokeLen = 0
          palmSum = 0
        }

        const finishStroke = (now: number) => {
          const pts = stroke
          const len = strokeLen
          const palm = palmSum / Math.max(pts.length, 1)
          clearStroke()
          // Very few points is noise, unless it covered real distance (a fast line at 60 fps can be ~5 frames).
          if (pts.length < 4) return arena.current.cleared()
          const palms = len / palm
          if (pts.length < 8 && palms < MIN_STROKE_PALMS) return arena.current.cleared()
          if (palms < NOISE_STROKE_PALMS) return arena.current.cleared() // just settling the hand: not a drawing
          if (palms < MIN_STROKE_PALMS) {
            // A real attempt that came out too short: a fizzle like any failed drawing (lockout, charge
            // lost), so a botched spell can't fall back to an instant quick interrupt.
            arena.current.drew(null)
            fade = { pts, color: '#888', t: now }
            return
          }
          const el = fightRef.current.charge.player
          const activeShapeModel = clsRef.current === 'summoner' ? summonShapeModel : clsRef.current === 'enchanter' ? enchShapeModel : shapeModel
          const { shape, m } = readStroke(activeShapeModel, pts, el)
          if (DEBUG) {
            const ft = shapeFeatures(pts)
            const o = ft.length - 8 // summary inputs: turns, …, corners (see shapes.ts)
            strokeLog.push({
              t: new Date().toISOString(),
              charge: el,
              points: pts.map((q) => [Math.round(q.x), Math.round(q.y)]),
              read: m.name,
              score: Math.round(m.score * 1000) / 1000,
              rejected: m.top.slice(0, 3).map((t) => `${t.name} ${Math.round(t.prob * 100)}%`).join(', '),
              corners: Math.round(ft[o + 5] * 10),
              turns: Math.round(ft[o] * 400) / 100,
            })
            if (strokeLog.length > 300) strokeLog.shift()
            setStrokeCount(strokeLog.length)
          }
          // Report what was drawn; the fight decides (ready it, or fizzle). Only what the browser alone
          // knows is logged here: why a stroke wasn't a spell shape.
          arena.current.drew(shape)
          const fits = shape && el && isValidSpell(el, shape)
          fade = fits ? { pts, color: chargeInfo(el).color, t: now, el } : { pts, color: '#888', t: now }
        }

        // Tracking runs in a worker, so a frame can arrive while the last one is still being read: skip it.
        let busy = false
        let trackMs = 0
        // When no hands are in view, MediaPipe runs its full-frame palm detector on every frame.
        // After a short stretch of empty frames, back off to ~10 Hz until a hand reappears.
        const IDLE_AFTER = 10
        const IDLE_DETECT_MS = 100
        let idleFrames = 0
        let lastDetectAt = 0
        const loop = async () => {
          if (busy) {
            if (!stopped) video.requestVideoFrameCallback(loop)
            return
          }
          busy = true
          try {
            const s0 = performance.now()
            await step()
            if (PERF_ON) addPerf('hands', performance.now() - s0 - trackMs) // main-thread work only
            trackMs = 0
          } finally {
            busy = false
          }
        }
        const step = async () => {
          if (stopped) return
          video.requestVideoFrameCallback(loop)
          if (video.currentTime === lastVideoTime) return
          lastVideoTime = video.currentTime
          const now = performance.now()
          if (idleFrames >= IDLE_AFTER && !fade && now - lastDetectAt < IDLE_DETECT_MS) return
          lastDetectAt = now
          // The signing hand is whichever one doesn't draw (the letter model reads it as that hand).
          const signHand: Hand = drawHandRef.current === 'right' ? 'left' : 'right'
          const t0 = performance.now()
          const all = await tracker2.detectAll(video, now)
          trackMs = performance.now() - t0
          if (PERF_ON) addPerf('track', trackMs)
          idleFrames = all.image.length === 0 ? idleFrames + 1 : 0
          const split = splitHands(all.image, all.handed, signHand, roles)
          const found = split.sign
          const drawFound = split.draw
          if (found) roles.sign = { x: found[0].x, y: found[0].y }
          if (drawFound) roles.draw = { x: drawFound[0].x, y: drawFound[0].y }
          if (stopped) return
          let dLm: NormalizedLandmark[] | null = null
          // A wrecked frame (motion blur) is treated like a brief dropout: the pen holds, and the next good
          // frame joins the stroke with a straight line.
          // Dec 4: the guard only keeps bad frames out of the stroke (and push reads); the hand itself always
          // follows the tracker. Freezing the whole hand on rejects made fast open/close stutter, then teleport.
          const drawOk = !!drawFound && drawGuard.ok(drawFound, now)
          if (drawFound) {
            dLm = drawSmoother.smooth(drawFound, now)
            drawLast = { lm: dLm, t: now }
          } else if (drawLast && now - drawLast.t < DROPOUT_MS) dLm = drawLast.lm
          else {
            drawLast = null
            drawSmoother.reset()
          }

          let lm: NormalizedLandmark[] | null = null
          if (found) {
            lm = smoother.smooth(found, now)
            last = { lm, t: now }
          } else if (last && now - last.t < DROPOUT_MS) lm = last.lm
          else {
            last = null
            smoother.reset()
          }

          // The phone was turned: the frames changed shape, so the overlay follows.
          if (overlayDirty || Math.round(video.videoWidth * overlayK) !== canvas.width) {
            overlayDirty = false
            fitOverlay()
          }
          const W = video.videoWidth
          const H = video.videoHeight
          ctx.clearRect(0, 0, W, H) // camera pixels, through the transform
          // Hand shape is read in true proportions, the same on any camera shape (see trueShape()).
          // Drawing on screen and stroke points keep the real frame.
          const shapeLm = lm && trueShape(lm, W, H)
          // Letters are read from the raw hand (Nov 30): smoothing made a fast sign land a few frames late, and the
          // confidence bar plus the two-frame confirm already stop flicker. Drawing and push/pull keep the smoothed hand.
          const letterLm = found ? trueShape(found, W, H) : shapeLm
          const view = fightRef.current
          const myCharge = shownCharge(now, view.charge.player)
          handsSeen.current = !!(lm && dLm)
          fistsSeen.current = !!(lm && dLm && isFist(lm) && isFist(dLm))
          // No match running (the tower before a fight, lobbies, after a match): free drawing. Any sign puts the pen
          // down, the line is white, an open hand wipes it, and nothing is charged, cast or sent to the fight (Nov 27).
          const idle = !view.running
          // A new charge: forget earlier hand movement, so raising your hand to sign isn't read as a
          // push. Only a push that starts after the charge throws (e.g. a quick interrupt).
          if (myCharge !== lastCharge) {
            lastCharge = myCharge
            sizes = []
          }
          const myReady = view.ready.player
          // Two hands: a stroke still under NOISE_STROKE_PALMS (a dot, a twitch) isn't a drawing yet. Until it
          // is, the signing hand can still switch element or open to drop the charge (the dot is thrown
          // away). Past that you're committed: only the open hand ends it (a spell or a fizzle).
          const committed = stroke.length > 1 && strokeLen / (palmSum / stroke.length || 1) >= NOISE_STROKE_PALMS
          const dropDot = () => {
            if (!stroke.length) return
            clearStroke()
            arena.current.cleared()
          }
          // Silenced (a counterspell landed on you): your charge, drawing and ready spell are gone,
          // and you can't charge or draw until it ends.
          const silenced = fightRef.current.running && fightRef.current.silenced.player > 0
          if (silenced && !wasSilenced) {
            if (stroke.length) clearStroke()
            holdLetter = null
          }
          wasSilenced = silenced
          // Earthquake knocked your charge off: your charge, drawing and ready spell are gone.
          const knocked = fightRef.current.knocked.player
          if (knocked > knockedSeen) {
            if (stroke.length) clearStroke()
          }
          knockedSeen = knocked

          // The letter model runs every frame: a confident L (index up, thumb out) is Lightning
          // being signed, never drawing, even if the geometry check alone would call it pointing.
          const isSum = clsRef.current === 'summoner'
          const isEnch = clsRef.current === 'enchanter'
          const pred = letterLm ? classify(isSum ? summonRec : isEnch ? enchRec : rec, letterLm, signHand) : null
          const summon = pred && isSum
            ? { letter: SUMMON_CHARGES[pred.letter]?.letter ?? '', confidence: SUMMON_CHARGES[pred.letter] ? pred.confidence : 0 }
            : pred && isEnch
              ? { letter: ENCHANTER_CHARGES[pred.letter as keyof typeof ENCHANTER_CHARGES]?.letter ?? '', confidence: pred.letter in ENCHANTER_CHARGES ? pred.confidence : 0 }
              : null // '' = no sign
          // Mixing a combo (fewer than 2 elements in): pointing between letters (W to L) isn't drawing.
          const mixing = myCharge === COMBO && view.mix.player.length < 2
          // The signing hand holding an element letter (or C) = pen down, open hand = pen up.
          // Only while charged with nothing readied, and both hands in view.
          {
            const can = idle || (!!myCharge && !myReady && !silenced && !mixing)
            const holdingType = summon ? summon.confidence >= CHARGE_PROB : pred !== null && pred.confidence >= CHARGE_PROB && (idle || !!elementOfSign(pred.letter, clsRef.current))
            const signOpen = !!shapeLm && isOpen(shapeLm, false)
            const want = can && (penDown ? !signOpen : holdingType && !signOpen)
            if (!can) {
              penDown = false
              penFlipSince = null
            } else if (!lm) penFlipSince = null // signing hand lost (fast move): the pen stays as it was
            else if (want === penDown) penFlipSince = null
            else if ((penFlipSince ??= now) && now - penFlipSince >= getSignDelay()) {
              penDown = want
              penFlipSince = null
            }
          }
          const pointing = silenced || mixing ? false : penDown
          // The pen, in pixels: the index tip.
          const penHand = dLm
          const pen: Pt | null = penHand ? { x: penHand[8].x * W, y: penHand[8].y * H } : null
          if (dLm && pen) {
            drawHand(dLm, 'rgba(255,255,255,0.5)', 2, W, H)
            // Pen cursor: hollow while hovering, filled while drawing.
            ctx.beginPath()
            ctx.arc(pen.x, pen.y, 0.012 * W, 0, 2 * Math.PI)
            ctx.lineWidth = 3
            ctx.strokeStyle = ctx.fillStyle = myCharge ? chargeInfo(myCharge).color : '#ffffff'
            if (pointing) ctx.fill()
            else if (!myReady) ctx.stroke() // readied: the circle is on the casting hand instead
          }
          {
            const lk = view.locked?.player ?? 0
            if (lk > lastLocked + 60) lockWhiff = lk > INTERRUPT_LOCK_MS
            lastLocked = lk
            const cs = view.over ? null : canActState(view, 'player', lockWhiff) // nothing on your hand once the match is over
            if (!cs) handLock = null
            else if (!handLock || handLock.k !== cs.k || cs.ms > handLock.peak) handLock = { k: cs.k, peak: Math.max(cs.ms, handLock?.k === cs.k ? handLock.peak : 0) }
          }
          let letter = ''
          if (lm) {
            palmAt = { x: lm[9].x * W, y: lm[9].y * H, r: palmSample(lm, W, H, now).s * 1.35 }
            const k = Math.max((cachedBoxW || W) / W, (cachedBoxH || H) / H) // object-fit: cover, mirrored
            const vw = (cachedBoxW || W) / k
            const vh = (cachedBoxH || H) / k
            setHandSpot((W - palmAt.x - (W - vw) / 2) / vw, (palmAt.y - (H - vh) / 2) / vh, now)
          }
          if (lm && pred) {
            // Fizzle lockout: the hand goes dim and grey until you can throw again.
            const staggered = (view.staggered?.player ?? 0) > 0
            const locked = (view.locked?.player ?? 0) > 0 // interrupted or whiffed
            const dim = view.fizzled.player > 0 || staggered || locked || view.silenced.player > 0
            if (dim) ctx.globalAlpha = 0.3
            drawHand(lm, dim ? '#888' : myCharge ? chargeInfo(myCharge).color : '#e2b714', 3, W, H)
            ctx.globalAlpha = 1
            // Dec 19: a spell is ready: a circle of its colour around the casting hand, until it's thrown.
            if (myReady && !dim && !view.over) {
              const pull = fade?.at ? Math.min(1, (now - fade.at) / PULL_IN_MS) : fade?.el ? 0 : 1
              drawReadyRing(ctx, palmAt!, palmAt!.r, chargeInfo(myReady.el).color, COMBO_MIX[myReady.el]?.map((e) => chargeInfo(e).color), pull, now - readyAt, W)
            }
            // Can't act (fizzled, staggered, interrupted, whiffed, silenced, recovering from a parry): a ring on
            // the palm drains as the timer, with the cause's symbol in the middle. The timer runs in the fight,
            // so if the hand leaves the frame it's still counting when it comes back.
            const cs = view.over ? null : canActState(view, 'player', lockWhiff) // nothing on your hand once the match is over
            if (cs) {
              const cx = ((lm[0].x + lm[9].x) / 2) * W
              const cy = ((lm[0].y + lm[9].y) / 2) * H
              const r = 0.065 * W
              ctx.save()
              ctx.translate(cx, cy)
              ctx.scale(-1, 1) // the canvas is mirrored on screen
              ctx.fillStyle = 'rgba(20, 16, 40, 0.72)'
              ctx.beginPath()
              ctx.arc(0, 0, r, 0, 2 * Math.PI)
              ctx.fill()
              ctx.lineWidth = Math.max(4, 0.012 * W)
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
              ctx.stroke()
              const f = Math.min(1, cs.ms / (handLock?.peak || cs.ms))
              ctx.strokeStyle = cs.k === 'recover' ? '#6be38a' : '#ff6b6b'
              ctx.lineCap = 'round'
              ctx.beginPath()
              ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + f * 2 * Math.PI)
              ctx.stroke()
              const k = (r * 1.15) / 24
              ctx.scale(k, k)
              ctx.translate(-12, -12)
              ctx.lineWidth = 2.4
              ctx.lineJoin = 'round'
              ctx.strokeStyle = '#fff'
              ctx.stroke(handIconPath(cs.k))
              ctx.restore()
              // The cause, in the theme's title font, under the ring.
              const word = cs.k === 'staggered' && parryTimerRef.current && parryMiss.current ? parryMiss.current : HAND_WORDS[cs.k]
              if (word) {
                ctx.save()
                ctx.translate(cx, cy + r + 0.03 * W)
                ctx.scale(-1, 1)
                ctx.font = `${Math.round(0.032 * W)}px ${titleFont}`
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.lineWidth = Math.max(3, 0.007 * W)
                ctx.lineJoin = 'round'
                ctx.strokeStyle = '#000'
                ctx.strokeText(word, 0, 0)
                ctx.fillStyle = '#fff'
                ctx.fillText(word, 0, 0)
                ctx.restore()
              }
            }
            // Dec 21: building a combo: "Combo" (then the combo's name) and two letter pips above the casting hand.
            if (!dim && !view.over && myCharge && (myCharge === COMBO || myCharge in COMBO_MIX || isMixCounter(myCharge))) {
              const mix = view.mix.player
              const word = myCharge === COMBO ? 'Combo' : chargeInfo(myCharge).name
              const fs = Math.round(Math.max(15, 0.03 * W))
              const pr = fs * 0.62
              ctx.save()
              ctx.font = `${fs}px ${titleFont}`
              const tw = ctx.measureText(word).width
              const gap = fs * 0.35
              const total = tw + gap + pr * 4 + gap * 0.6
              const top = Math.min(...lm.map((p) => p.y)) * H - fs * 1.1
              ctx.translate(((lm[0].x + lm[9].x) / 2) * W, Math.max(fs, top))
              ctx.scale(-1, 1) // the canvas is mirrored on screen
              ctx.textAlign = 'left'
              ctx.textBaseline = 'middle'
              ctx.lineJoin = 'round'
              ctx.lineWidth = Math.max(3, 0.006 * W)
              ctx.strokeStyle = '#000'
              ctx.strokeText(word, -total / 2, 0)
              ctx.fillStyle = myCharge === COMBO ? '#fff' : chargeInfo(myCharge).color
              ctx.fillText(word, -total / 2, 0)
              ctx.textAlign = 'center'
              ctx.font = `${Math.round(pr * 1.15)}px ${titleFont}`
              for (let i = 0; i < 2; i++) {
                const x = -total / 2 + tw + gap + pr + i * (pr * 2 + gap * 0.6)
                const e = mix[i]
                ctx.beginPath()
                ctx.arc(x, 0, pr, 0, 2 * Math.PI)
                if (e) {
                  ctx.fillStyle = chargeInfo(e).color
                  ctx.fill()
                  ctx.lineWidth = 2
                  ctx.strokeStyle = '#000'
                  ctx.stroke()
                  ctx.fillStyle = '#0d0b19'
                  ctx.fillText(e, x, pr * 0.08)
                } else {
                  ctx.setLineDash([4, 3])
                  ctx.lineWidth = 2
                  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
                  ctx.stroke()
                  ctx.setLineDash([])
                }
              }
              ctx.restore()
            }
            // A parry just landed: "Parried", "Double parry" or "Destroyed" on the hand, where you're looking.
            const pf = parryFlash.current
            const flash = !dim && pf && now - pf.t < PARRY_FLASH_MS ? pf.text : null
            if (flash) {
              // Over the palm. The canvas is mirrored on screen, so flip the text back.
              const cx = ((lm[0].x + lm[9].x) / 2) * W
              const cy = ((lm[0].y + lm[9].y) / 2) * H
              ctx.save()
              ctx.translate(cx, cy)
              ctx.scale(-1, 1)
              ctx.font = `${Math.round(0.045 * W)}px ${titleFont}`
              ctx.lineJoin = 'round'
              ctx.textAlign = 'center'
              ctx.textBaseline = 'middle'
              ctx.lineWidth = 4 * overlayK
              ctx.strokeStyle = '#000000'
              ctx.strokeText(flash, 0, 0)
              ctx.fillStyle = '#ffffff'
              ctx.fillText(flash, 0, 0)
              ctx.restore()
            }
            // Not while drawing, silenced or with a spell readied (the fight would refuse it anyway).
            // An open hand ("none") held CHARGE_MS while charged, nothing drawn: drop the charge. Not the
            // open hand that just ended a stroke (that one has to change shape first).
            const canSwitch = !committed
            const openHand = canSwitch && !!shapeLm && isOpen(shapeLm, false)
            if (!openHand) penUpOpen = false
            if (openHand && myCharge && !myReady && !penUpOpen && !silenced && view.running) {
              openHoldSince ??= now
              if (now - openHoldSince >= getSignDelay() && now - sentUncharge > 300) {
                dropDot()
                arena.current.uncharge()
                sentUncharge = now
                predicted.current = null
                holdLetter = null
              }
            } else openHoldSince = null
            if (canSwitch && !silenced && !myReady && !((view.locked?.player ?? 0) > 0)) {
              // Not drawing: read the handshape as a letter, to charge an element.
              letter = summon ? (summon.confidence >= CHARGE_PROB ? summon.letter : '') : pred.confidence >= CHARGE_PROB ? directionLetter(pred.letter, letterLm) : ''
              // e.g. an open palm read as F. Elementalist letters only: class signs use letters as codes
              // (Dec 16: Hex's W is coded F, so Fire's thumb-touch check threw every W away).
              if (letter && !summon && !passesGate(letter, letterLm)) letter = ''
              // An open "5" is no letter. Until the letter model has a "none" class it still picks its
              // closest letter (C, H, ...), so a full open hand never charges.
              if (letter && letterLm && isOpen(letterLm, false)) letter = ''
              let el = elementOfSign(letter, clsRef.current)
              if (release) {
                if (el === release.el) release.since = null
                else if ((release.since ??= now) && now - release.since >= getSignDelay()) release = null
                // Still holding the thrown letter: blocked for a moment (so the throw itself doesn't
                // recharge you), then holding it on charges it again.
                if (release && el === release.el && now - release.thrown >= REHOLD_MS) release = null
                if (release && el === release.el) el = null
              }
              if (el !== holdLetter) {
                holdLetter = el
                holdSince = now
              } else if (el && view.running && el !== myCharge && !(myCharge && COMBO_MIX[myCharge]?.includes(el)) && !view.mix.player.includes(el) && !(el === COMBO && view.mix.player.length === 2) && now - holdSince >= getSignDelay() && (sentSign?.el !== el || now - sentSign.t > 300)) {
                // Only in a fight (a running match, or the dummy): between matches and in lobbies
                // nothing can be cast, so nothing charges and no guessed charge flashes up.
                dropDot() // switching element: the dot drawn so far goes
                arena.current.sign(el) // the fight decides (e.g. not right after a throw)
                sentSign = { el, t: now }
                if (!silenced && myCharge !== COMBO) predicted.current = { el, t: now } // mixing a combo keeps the C charge
              }
            }
          }

          // Pen: the index fingertip, in pixels (so circles aren't squashed by the 16:9 frame).
          // Right after a parry the drawing hand is still moving: no new line until it settles.
          // Staggered from a missed parry: no drawing at all until it ends.
          const boxW = cachedBoxW || W
          const boxH = cachedBoxH || H
          const boxK = Math.max(boxW / W, boxH / H) // object-fit: cover
          const boxVw = boxW / boxK
          const boxVh = boxH / boxK
          if (penHand && pen && pointing && drawOk && now - parryAt >= PARRY_COOLDOWN_MS && !((view.staggered?.player ?? 0) > 0)) {
            release = null // pointing to draw is letting go of the thrown letter (else signing it again right after stays blocked)
            const prev = stroke.length ? stroke[stroke.length - 1] : null
            stroke.push(pen)
            const seg = prev ? Math.hypot(pen.x - prev.x, pen.y - prev.y) : 0
            strokeLen += seg
            // For the opponent: the fingertip as a fraction of what YOU see (your camera cropped to fill
            // your window, mirrored), plus that view's shape. Their panel shows the same view filling it
            // the same way, so a circle stays round and edge to edge stays edge to edge on any screen.
            if (!idle) arena.current.stroke([{ x: (W - pen.x - (W - boxVw) / 2) / boxVw, y: (pen.y - (H - boxVh) / 2) / boxVh }], boxVw / boxVh)
            const palmPx = Math.hypot((penHand[0].x - penHand[9].x) * W, (penHand[0].y - penHand[9].y) * H)
            palmSum += palmPx
            // Drawing sound: the pencil gets louder the faster the fingertip moves (a still finger is silent).
            const step = prev ? seg / (palmPx || 1) : 0
            pencilSpeed = 0.6 * pencilSpeed + 0.4 * step
            pencil('me', pencilSpeed < 0.01 ? 0 : pencilSpeed / PENCIL_FAST)
            lastPointT = now
          } else if (pencilSpeed > 0) {
            pencilSpeed = 0 // pen up: the pencil goes quiet
            pencil('me', 0)
          }
          // Charge gone (open palm, knocked off, silenced) = the drawing is dropped, no fizzle.
          if (stroke.length && !myCharge && !idle) {
            clearStroke()
            arena.current.cleared()
          }
          // The signing hand opened (pen up), or the drawing hand has been gone TWO_LOST_MS.
          if (stroke.length && idle && (!pointing || now - lastPointT > TWO_LOST_MS)) {
            // Free drawing: the open hand just wipes it.
            clearStroke()
          } else if (stroke.length && (!pointing || now - lastPointT > TWO_LOST_MS)) {
            finishStroke(now)
            // The open hand that ended the stroke doesn't drop the charge until it changes, unless the stroke
            // was only a dot.
            penUpOpen = committed
            sizes = []
          }
          // Compute palm sample once per visible hand per frame (reused for push, parry, and parry flash).
          const signPalm = lm && found ? palmSample(lm, W, H, now) : null
          const drawPalm = drawOk && dLm ? palmSample(dLm, W, H, now) : null
          // Recent hand sizes (for push detection), recorded every frame.
          if (lm && signPalm) {
            const open = handOpen(lm, W, H)
            if (open !== sizesOpen) sizes = [] // the hand changed shape: start over from this one
            sizesOpen = open
            sizes.push(signPalm)
            while (sizes.length && now - sizes[0].t > PUSH_WINDOW_MS) sizes.shift()
          } else sizes = []

          // Parry: track both hands (fresh detections only) and note when each crosses the push growth.
          let parried = false
          {
            const pushed = (buf: PalmSample[], sample: PalmSample | null) => {
              if (!sample) return false
              buf.push(sample)
              while (buf.length && now - buf[0].t > PUSH_WINDOW_MS) buf.shift()
              return isPush(buf)
            }
            if (pushed(pSign, signPalm)) {
              if (now - signPushAt > PUSH_WINDOW_MS) signPushAt = now
            } else if (!found) pSign = []
            if (pushed(pDraw, drawPalm)) {
              if (now - drawPushAt > PUSH_WINDOW_MS) drawPushAt = now
            } else if (!drawFound) pDraw = []
            // Signing hand pushed first, drawing hand already growing: hold the throw until it catches up
            // (or PARRY_SYNC_MS passes; then the throw goes as usual).
            let bothPushed = false
            const drawGrowth = growth(pDraw, 's')
            if (now - signPushAt <= PARRY_SYNC_MS && drawGrowth >= parryPendingGrowth()) parried = true
            if (Math.abs(signPushAt - drawPushAt) <= PARRY_SYNC_MS && now - Math.max(signPushAt, drawPushAt) < PUSH_WINDOW_MS) {
              parried = true // both pushing: never a throw
              bothPushed = true
            }
            // Staggered from a missed parry: the push does nothing (no rings, no dropped drawing).
            if (bothPushed && !(fightRef.current.staggered?.player > 0)) {
              // A parry drops any drawing in progress (no fizzle).
              if (stroke.length) {
                clearStroke()
                if (!idle) arena.current.cleared()
              }
              if (now - parryAt > PARRY_COOLDOWN_MS) {
                parryAt = now
                arena.current.parry() // the fight logs what it did (reflected, missed, or nothing while staggered)
              }
            }
            // It landed: both palms glow softly in the caught spell's colour.
            const pf = parryFlash.current
            if (pf && now - pf.t < PARRY_GLOW_MS)
              for (const h of [lm, dLm]) if (h) drawParryGlow(ctx, { x: h[9].x * W, y: h[9].y * H }, palmSample(h, W, H, now).s * 1.2, pf.color, (now - pf.t) / PARRY_GLOW_MS, W)
            // A thin ring on both palms on every push, so you can see it was read.
            if (now - parryAt < 300) {
              for (const [h, sp] of [
                [lm, signPalm],
                [dLm, drawPalm],
              ] as const) {
                if (!h) continue
                const s = sp ? sp.s : palmSample(h, W, H, now).s
                ctx.beginPath()
                ctx.arc(h[9].x * W, h[9].y * H, s * 1.2, 0, 2 * Math.PI)
                ctx.lineWidth = 4
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'
                ctx.stroke()
              }
            }
          }

          // Two enemies: aim with the signing hand's position on screen. Signing with your left hand, the left
          // third aims left and the rest aims right (mirrored for the right hand). The side most of the hand
          // (its 21 points) is on wins, measured in the view you see (cropped to fill its panel, mirrored).
          const leftShare = (h: NormalizedLandmark[]) => {
            const edge = signHand === 'left' ? SIDE_ZONE : 1 - SIDE_ZONE
            let left = 0
            for (let i = 0; i < h.length; i++) {
              if ((W - h[i].x * W - (W - boxVw) / 2) / boxVw < edge) left++
            }
            return left / h.length
          }
          if (aimOnRef.current) {
            // The highlight while you hold the spell: a clear majority (MAJORITY_SWITCH) to switch, so it doesn't
            // flicker on the line. A lost hand keeps the last aim. The throw itself uses where the hand is then.
            if (lm && (myReady || myCharge)) {
              const ls = leftShare(lm)
              if (zone === 'left' && 1 - ls >= MAJORITY_SWITCH) zone = 'right'
              else if (zone === 'right' && ls >= MAJORITY_SWITCH) zone = 'left'
            }
            arena.current.aim?.(myReady ? zoneTarget(zone, myReady.el, myReady.shape) : null)
            if (zone !== lastAimZone) {
              lastAimZone = zone
              setAimZone(zone)
            }
          }
          // Push: the hand quickly grows on screen (moves toward the camera). Reported only with something
          // to throw (a readied spell, or a counter element for a quick interrupt) and no stroke in
          // progress, so drawing never throws by accident. The fight decides what it throws, if anything.
          // Two hands: holding the letter already puts the pen down, so a push still counts while the line is
          // only a dot (the dot is thrown away). That's the quick interrupt: sign, then push before you draw.
          // Lob: pull back, hold, then push. It scales with the hold (combat.ts lobK); under LOB_MIN_MS, a plain throw.
          // Getting hit doesn't stop it: the time itself is the cost.
          if (!myReady || !canLob(myReady.el, myReady.shape)) pullAt = null
          else if (pullAt === null && !committed && isPull(sizes)) {
            pullAt = now
            arena.current.pull?.() // online: the server times it and shows your opponent
          }
          const held = pullAt !== null ? now - pullAt : 0
          // Online (Dec 2): the hold shown starts when the server confirmed the pull, so it never shows more than the
          // server will count. Offline: from your own pull.
          const ringAt = pullAt === null ? null : arena.current.pullStart ? arena.current.pullStart() : pullAt
          const ringHeld = ringAt !== null ? now - ringAt : 0
          // A class's own hand move on what it readied. Pack: Push = Rally, Pull = Intercept. Enchanter: Push = Curse,
          // Pull = Buff, Drop and Lift (Spark) = Chip the oldest or newest rune. A familiar's call: Pull = its second mode (Push goes below).
          if (!parried && myReady && sizes.length > 1 && !committed) {
            const { el, shape } = myReady
            let cmd: HandCmd | null = null
            if (el === PACK) cmd = isPull(sizes) ? 'intercept' : isPush(sizes) ? 'rally' : null
            else if (isEnchanterCharge(el)) {
              const sinking = el === 'verdict' && sizes[sizes.length - 1].y - sizes[0].y >= 0.25 * sizes[0].l
              cmd = el === 'verdict' && isDropDown(sizes) ? 'drop' : el === 'verdict' && flick(sizes) === 'up' ? 'up' : sinking ? null : isPull(sizes) ? 'pull' : isPush(sizes) ? 'push' : null
            } else if (isFamiliar(el) && shape === SUMMON_SHAPE[el] && isPull(sizes)) cmd = 'pull'
            if (cmd) {
              dropDot()
              // Pack's line is aimed at a foe for Rally; an Intercept goes to you or your teammate, by where the hand is now.
              if (cmd === 'intercept' && aimOnRef.current) arena.current.aim?.(zoneTarget(lm ? (leftShare(lm) >= 0.5 ? 'left' : 'right') : zone, PACK, 'aegis'))
              arena.current.cmd(cmd)
              release = { el, since: null, thrown: now }
              predicted.current = null
              holdLetter = null
              sizes = []
            } else if (view.leaving?.player && now - flickAt > FLICK_GAP_MS && !isPush(sizes)) {
              const way = flick(sizes)
              if (way) {
                arena.current.cmd(way)
                flickAt = now
                sizes = []
              }
            }
          }
          // A push with nothing readied releases a stored Aegis (combat.ts release).
          const canRelease = !myReady && (view.aegisStored?.player ?? 0) > 0
          if (!parried && (myReady ? myReady.el !== PACK && !isEnchanterCharge(myReady.el) : canRelease) && sizes.length > 1 && !committed) {
            const arcLift = !!myReady && pullAt === null && canLob(myReady.el, myReady.shape) && isLiftUp(sizes)
            // Lift: a slow throw. Drop: a fast one. Both go at once, with no push, and not once you've pulled back for a super.
            const drop = !!myReady && pullAt === null && canSnap(myReady.el, myReady.shape) && isDropDown(sizes)
            if (isPush(sizes) || arcLift || drop) {
              dropDot()
              if (aimOnRef.current) {
                // The target is wherever the hand is the moment the throw goes: simple majority, no lag.
                const z0: Zone = lm ? (leftShare(lm) >= 0.5 ? 'left' : 'right') : zone
                zone = z0
                arena.current.aim?.(zoneTarget(z0, myReady?.el ?? myCharge, myReady?.shape ?? QUICK))
              }
              arena.current.push(held, drop, arcLift || isUpPush(sizes))
              pullAt = null
              if (myCharge) release = { el: myCharge, since: null, thrown: now }
              predicted.current = null
              holdLetter = null
              sizes = []
            }
          }
          // A super: ki gathers at the hand for as long as you hold it back.
          if (ringHeld > 0 && myReady && palmAt && lm) drawKi(ctx, palmAt, palmAt.r, chargeInfo(myReady.el).color, Math.min(1, ringHeld / LOB_PULL_MS), now, W)
          // The drawing you just finished. The fight readied it: into your palm it goes. It didn't: grey, right where it is.
          if (fade?.el) {
            if (fade.at === undefined) {
              if (fightRef.current.ready.player && palmAt) fade.at = readyAt = now
              else if (fightRef.current.fizzled.player > 0 || now - fade.t > READY_WAIT_MS) fade = { pts: fade.pts, color: '#888', t: now }
            } else if (!fightRef.current.ready.player) fade = null // already thrown (or lost)
            else if (now - fade.at >= PULL_IN_MS) {
              fade = null
              readyAt = now
            }
          }
          if (fade?.at !== undefined && palmAt && !stroke.length) drawPullIn(ctx, fade.pts, COMBO_MIX[fade.el!]?.map((e) => chargeInfo(e).color) ?? [fade.color], (now - fade.at) / PULL_IN_MS, palmAt, W)
          // Your stroke, and its fade once cast, right on the camera.
          const drawPts = stroke.length ? stroke : fade && fade.at === undefined ? fade.pts : null
          if (drawPts && drawPts.length > 1) {
            const col = stroke.length ? (myCharge ? chargeInfo(myCharge).color : '#ffffff') : fade!.color
            const alpha = stroke.length || fade!.el ? 1 : Math.max(0, 1 - (now - fade!.t) / FIZZLE_FADE_MS)
            ctx.save()
            ctx.globalAlpha = alpha
            ctx.lineCap = 'round'
            ctx.lineJoin = 'round'
            ctx.beginPath()
            ctx.moveTo(drawPts[0].x, drawPts[0].y)
            for (let i = 1; i < drawPts.length; i++) ctx.lineTo(drawPts[i].x, drawPts[i].y)
            ctx.lineWidth = Math.max(10, 0.022 * W)
            ctx.strokeStyle = col
            ctx.globalAlpha = alpha * 0.35
            ctx.stroke()
            ctx.lineWidth = Math.max(4, 0.009 * W)
            ctx.strokeStyle = '#ffffff'
            ctx.globalAlpha = alpha
            ctx.stroke()
            ctx.restore()
          }
          pullRef.current = Math.min(1, ringHeld / LOB_PULL_MS)
          if (PERF_ON) addPerf('lag', performance.now() - now)
          if (fade && !fade.el && now - fade.t >= FIZZLE_FADE_MS) fade = null
        }
        loop()
      } catch (err) {
        setCamErr((err as Error).name)
        setStatus(`Couldn't start: ${(err as Error).message}`)
      }
    }
    start()
    return () => {
      stopped = true
      stopOverlay()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [hand, camOn, camPaused, camTry])

  // Each match is fought in one of the arenas; online the server picks, so both players see the same one.
  const [ownArena, setOwnArena] = useState(() => Math.floor(Math.random() * ARENAS.length))
  useEffect(() => {
    if (waitCam) setOwnArena((n) => (n + 1 + Math.floor(Math.random() * (ARENAS.length - 1))) % ARENAS.length)
  }, [waitCam])
  const oppName = net ? 'Opponent' : mode === 'dummy' || mode === 'tutorial' ? 'Training dummy' : botName(bot)
  const teamOf = (id: Fid) => fight.fighters.find((f) => f.id === id)?.team ?? id
  // A stopped or finished fight shows no effects (statuses, armor, spells in flight): ending a match clears them at once.
  const fxOn = fight.running && !fight.over
  // A bot fight's arena is up from the countdown; between fights it's the Bots page.
  const botFight = mode === 'practice' && (fight.running || review || waitCam || !!countdownEnds)
  // Online: from the setup countdown to the result; the lobby screens cover everything else. Before the first word
  // from the server there's no lobby info yet: still the lobby screen (never the arena).
  const showLobby = mode === 'online' && (!lobby || (lobby.phase === 'over' ? goneAt === overAt.current : lobby.phase !== 'countdown' && lobby.phase !== 'fighting'))
  const netFight = mode === 'online' && !showLobby
  const inFight = mode === 'dummy' || mode === 'tutorial' || botFight || netFight
  const armorOf = (side: Fid) => (fxOn ? fight.shield[side] : 0)
  /** What a fighter has charged, for the badge and the glow on their bar: '?' while Shrouded (yours always shows). */
  const chargeOf = (side: Fid): { el: string | null; mix: string[] } => {
    if (side === 'player') return { el: charge, mix: fight.mix.player }
    if (!fight.running) return { el: null, mix: [] }
    if (fight.shroud[side] > 0 && !(fight.silenced[side] > 0)) return { el: '?', mix: [] }
    const c = side === 'enemy' && !isTeam ? fight.enemyCast : tf.casts?.[side] ?? null
    return { el: fight.charge[side] ?? (c && c.el !== '?' ? c.el : null), mix: fight.mix[side] ?? [] }
  }
  // The fighter's frame (Nov 26): the name, then the health bar. The charge is
  // written inside the bar (a word, so it reads without telling colors apart) and the bar glows its color.
  /** Written in a team fighter's empty HP bar: OUT (knocked out, or gone for good after a drop), or the
   *  time a disconnected player has left to come back (the fight goes on meanwhile). */
  const barTag = (side: Fid) => {
    if (isTeam && fight.hp[side] <= 0) return 'OUT'
    if (fight.conn?.[side] !== 'away') return null
    const ends = fight.awayEnds?.[side]
    return ends === undefined ? 'Disconnected' : `Disconnected ${Math.max(0, Math.ceil((ends - clock) / 1000))} s`
  }
  const fighterHead = (side: Fid, name?: string) => {
    const ch = chargeOf(side)
    const glow = ch.el === '?' ? ELEMENTS.U.color : ch.el ? chargeInfo(ch.el).color : undefined
    // A foe pulling back for a super (Dec 4): "Super" with a fill under its bar, not a ring on the drawing.
    const pull = !fight.running ? undefined : side === 'player' ? pullRef.current || undefined : isTeam ? (fight as TeamSnapshot).casts?.[side]?.pull : side === 'enemy' ? fight.enemyCast?.pull : undefined
    const chargeEl =
      pull !== undefined ? (
        <span className={`hp-charge slowing ${pull >= 1 ? 'full' : pull * LOB_PULL_MS >= LOB_MIN_MS ? 'on' : ''}`} style={{ '--c': glow, '--pull': pull } as React.CSSProperties}>
          {/* What the hold is worth so far (combat.ts lobDmg), once it's long enough to count. */}
          <span className="w-full">{pull * LOB_PULL_MS >= LOB_MIN_MS ? `${lobDmg(lobK(pull * LOB_PULL_MS)).toFixed(1)}× damage` : 'Super'}</span>
          <span className="w-slow">{pull * LOB_PULL_MS >= LOB_MIN_MS ? `${lobDmg(lobK(pull * LOB_PULL_MS)).toFixed(1)}×` : 'Super'}</span>
          <SlowFill pull={pull} />
        </span>
      ) : null // Dec 16: no charge words; the hand glow and spell visuals show it
    return (
    <div className="fighter">
      {/* Name left, HP number right (Nov 26: out of the bar, so the bar shows only health and the charge). */}
      {chatOf(side) && (
        <p className="chat-bubble quick-chat" key={chatOf(side)!.n}>
          {QUICK_CHAT[chatOf(side)!.line]}
        </p>
      )}
      <div className="fighter-name">
        {/* Only the name (and its charge) on this row: statuses have no icons, they show on the window (StatusFx). */}
        <span className="name-row">
          <span className="fighter-label" title={name ?? fight.names?.[side]}>{name ?? fight.names?.[side] ?? (side === 'player' ? 'You' : oppName)}</span>
          {chargeEl && <span className="charge-tag">{chargeEl}</span>}
        </span>
      </div>
      <div className={`hp-bar ${glow ? 'charged' : ''}`} style={{ '--charge': glow } as React.CSSProperties}>
        <div
          className="hp-fill"
          style={{ width: `${fight.maxHp[side] === Infinity ? 100 : (100 * fight.hp[side]) / fight.maxHp[side]}%`, background: armorOf(side) > 0 ? 'var(--armor-hp)' : teamOf(side) === 'player' ? 'var(--you)' : 'var(--foe)' }}
        />
        <ArmorBar hp={fight.hp[side]} max={fight.maxHp[side]} armor={armorOf(side)} />
        {barTag(side) && <span className="hp-out">{barTag(side)}</span>}
        {fight.floats
          .filter((f) => f.side === side && showFloat(f.text))
          .map((f, i) => (
            <span key={f.id} className={/^[-+]\d/.test(f.text) ? 'float hp-num' : 'float'} style={{ color: f.color, '--i': i } as React.CSSProperties}>
              {f.text}
            </span>
          ))}
      </div>
      {/* Dec 21: the Runesmith's rune strip sits right under the bar. */}
      {fxOn && !deep && <SigilChain sigils={fight.sigils?.[side]} fortified={fight.fortified?.[side]} shielded={(fight.aegisMs?.[side] ?? 0) > 0} side={teamOf(side) === 'player' ? 'you' : 'opp'} />}
    </div>
    )
  }
  /** Someone else holding a super back: how far along, and its colour. */
  const foePull = (id: Fid) => {
    const c = isTeam ? (fight as TeamSnapshot).casts?.[id] : fight.enemyCast
    return c?.pull !== undefined ? { pull: c.pull, color: c.color } : null
  }
  /** What a fighter is casting, for their frame and eyes: an element, familiar or rune, two for a combo, or none (also when it's hidden). */
  const elOf = (id: Fid) => {
    const { el, mix } = chargeOf(id)
    return (el && el in CAST_LOOK ? [el] : (el && COMBO_MIX[el]) || mix).filter((x) => x in CAST_LOOK).join(' ')
  }
  /** The colours of foes' spells still flying at `fid` (TargetRim), as one stable string. */
  const incoming = (fid: string) => [...new Set(fight.bolts.filter((b) => b.to === fid && b.kind === 'hit' && !b.landed && !b.parried && !b.ice && teamOf(b.by) !== teamOf(fid)).map((b) => b.color))].join(',')
  // Team modes.
  const tf = fight as TeamSnapshot
  // The setup countdown before an online fight (Nov 28): shown on your side, with your camera's state.
  const setupOn = net && !fight.running && lobby?.phase === 'countdown'
  const camBlocked = status.startsWith("Couldn't") && !DEBUG
  const camHelp =
    browserProblem() ??
    (camErr === 'NotFoundError' ? 'No camera found. Plug one in, then try again.'
      : camErr === 'NotReadableError' ? 'Another app may be using your camera. Close it, then try again.'
        : camErr === 'NotAllowedError' ? 'Allow the camera for this site in your browser, then try again.'
          : 'Try again, or reload the page.')
  const camReady = status === '' || DEBUG // ?debug (dev only): play without a camera
  const online2 = net && fight.fighters.length > 2 // an online team match (1v2, 2v1, 2v2)
  const isTeam = ((mode === 'dummy' || mode === 'tutorial') && twoFoes) || online2
  const parryTimer = mode === 'dummy' ? aids.parryTimer : mode === 'tutorial' || isTeam // the parry rings (and Too early / Too late on a miss)
  parryTimerRef.current = parryTimer
  // 2.5D (this branch): every fight, the tutorial too.
  const deep = inFight
  const clsOf = (id: Fid): ClassId => fight.fighters.find((f) => f.id === id)?.cls ?? (id === 'player' ? cls : mode === 'practice' ? bot.cls : 'elementalist')
  const share = (id: Fid) => (fight.maxHp[id] === Infinity ? 1 : Math.max(0, fight.hp[id] / (fight.maxHp[id] || 1)))
  /** Fizzled, stunned, staggered and so on: can't act just now. Recovering from a good parry doesn't count. */
  const dizzyOf = (id: Fid) => {
    const can = fxOn ? canActState(fight, id) : null
    return !!can && can.k !== 'recover'
  }
  /** The last real hit on `id`, as "id:damage" (Frame25). From the damage numbers, so a dummy that can't be hurt shows it too. */
  const hitOf = (id: Fid) => {
    const f = fight.floats.filter((x) => x.side === id && Number(x.text) <= -REAL_HIT).pop()
    return f ? `${f.id}:${-Number(f.text)}` : ''
  }
  /** Whose window a fighter's eyes are on: whoever their spell goes to, else whoever has one flying at them. Yours show it as
   *  soon as it's ready to push; everyone else's only once it's thrown, so eyes never give an aim away early. */
  const lookOf = (id: Fid): Fid | '' => {
    if (!fxOn) return ''
    if (id === 'player' && myR) return isTeam ? myTarget ?? '' : myR.el === 'A' && myR.shape !== COUNTER ? '' : 'enemy'
    const flying = fight.bolts.filter((b) => !b.landed && !b.parried && (b.kind === 'hit' || b.kind === 'heal') && b.by !== b.to)
    return flying.filter((b) => b.by === id).pop()?.to ?? flying.find((b) => b.to === id)?.by ?? ''
  }
  const lastRune = (id: Fid) => {
    for (let i = fight.floats.length - 1; i >= 0; i--) {
      const f = fight.floats[i]
      const r = f.side === id ? runeCast(f.text) : null
      if (r) return `${f.id}|${r.id}|${r.fuse ? 'fuse' : 'plant'}`
    }
  }
  // Familiars and runes stand beside their owner's window (duel25.css says where, per screen).
  const beside = (id: Fid) => (
    <>
      <StandingPack out={fight.familiars[id]} guarding={fight.covering?.[id] === id} leaving={id === 'player' ? fight.leaving?.player : null} mine={id === 'player'} away={!!fight.covering?.[id] && fight.covering[id] !== id} />
      {clsOf(id) === 'enchanter' && <div className="beside25"><SigilChain sigils={fight.sigils?.[id]} fortified={fight.fortified?.[id]} shielded={(fight.aegisMs?.[id] ?? 0) > 0} side={id === 'player' ? 'you' : 'opp'} cast={lastRune(id)} /></div>}
    </>
  )
  const foes = isTeam ? fight.fighters.filter((f) => f.team === 'enemy').map((f) => f.id) : []
  const allies = isTeam ? fight.fighters.filter((f) => f.team === 'player' && f.id !== 'player').map((f) => f.id) : []
  // Left and right are the same for everyone: the lower lobby seat stands on the left, on your screen and on your
  // opponents'. Without seats (Training) you're on the left.
  const seatOf = (id: Fid) => fight.fighters.find((f) => f.id === id)?.seat ?? 0
  const youLeft = !allies.length || seatOf('player') <= seatOf(allies[0])
  /** 2.5D team fights: who stands where (duel25.css). `a`: teammates, `f`: foes, `left`: you stand left of your teammate. */
  const layout25 = deep && isTeam ? ` duo a${allies.length} f${foes.length}${allies.length && youLeft ? ' left' : ''}` : ''
  sidesRef.current = { foes, allies, youLeft }
  aimOnRef.current = foes.length >= 2 || allies.length > 0
  const nameOf = (id: Fid) => {
    const real = fight.names?.[id]
    if (real) return real // online: their actual name (Nov 28), yours too
    if (id === 'player') return 'You'
    if (id.startsWith('ally')) return 'Teammate'
    const n = foes.indexOf(id) + 1
    if (!online2) return `Dummy ${n}`
    return foes.length < 2 ? 'Opponent' : `Foe ${n}`
  }
  const myR = fight.ready.player
  /** Where your ready spell would go. Online, worked out here the same way the server does (minus "who
   *  hit you last"): your zone's foe, else the foe with the least HP; heals go by zone (you or your teammate). */
  const targetFor = (el: string, shape: string): Fid | null => {
    if (!online2) return team.targetFor(el, shape)
    const alive = (id: Fid) => fight.hp[id] > 0
    if (el === 'A' && shape !== COUNTER) {
      const zt = zoneTarget(aimZone, el, shape) // with a teammate: the side you stand on is you, the other side them
      if (zt && alive(zt)) return zt
      const share = (id: Fid) => (fight.maxHp[id] === Infinity ? 1 : fight.hp[id] / fight.maxHp[id])
      return ['player', ...allies].filter(alive).sort((a, b) => share(a) - share(b))[0] ?? 'player'
    }
    const z = foes.length >= 2 ? zoneTarget(aimZone, el, shape) : null
    if (z && alive(z)) return z
    return foes.filter(alive).sort((a, b) => fight.hp[a] - fight.hp[b])[0] ?? null
  }
  const myTarget = isTeam && myR ? targetFor(myR.el, myR.shape) : null
  // Pack does two things from one drawing: a push attacks a foe, a pull protects you or your teammate. Both light up.
  const mySafe = isTeam && myR?.el === PACK ? zoneTarget(aimZone, PACK, 'aegis') : null
  const signLeft = drawHand === 'right'
  /** A teammate's pack protecting `id` (Intercept). Their own pack moves out of its own row instead. */
  const coverOf = (id: Fid) => {
    const by = isTeam && fight.fighters.find((f) => f.id !== id && fight.covering?.[f.id] === id && fight.familiars[f.id]?.length)
    return by ? <CoverPack out={fight.familiars[by.id]} from={deep ? by.id : undefined} /> : null
  }
  // Where your signing hand picks who a spell goes to (over your camera box).
  const aimZones =
    isTeam && myR && fight.running && (zoneTarget('left', myR.el, myR.shape) !== null || (myR.el === PACK && allies.length > 0)) ? (
      <div className="aim-zones" style={{ '--aim': chargeInfo(myR.el).color, gridTemplateColumns: signLeft ? '1fr 2fr' : '2fr 1fr' } as React.CSSProperties}>
        {(['left', 'right'] as Zone[]).map((z) => (
          <div key={z} className={z === aimZone ? 'on' : ''} />
        ))}
      </div>
    ) : null
  // Split screen (Dec 19): each team has half the window, cut into equal rows, one per player. Alone on a side: all of it.
  // You're always the bottom row of your half. `--r` / `--s`: first row and rows spanned within the half (App.css).
  const mine = [...allies, 'player']
  const rows = foes.length * mine.length // divides evenly for both sides, whatever their sizes
  const paneStyle = (id: Fid) => {
    if (!isTeam) return undefined
    const side = teamOf(id) === 'player' ? mine : foes
    const s = rows / side.length
    return { '--r': side.indexOf(id) * s + 1, '--s': s, '--aim': myR ? chargeInfo(myR.el).color : undefined } as React.CSSProperties
  }
  const paneClass = (id: Fid) => (isTeam ? `${fight.running && (myTarget === id || mySafe === id) ? ' aimed' : ''}${fight.hp[id] <= 0 ? ' down' : ''}` : '')
  const result = fight.over ? (fight.over === 'player' ? 'Victory' : 'Defeat') : null
  // The result goes across the middle of the arena (it's about you, not the enemy's half).
  // Practice: the result shows for a moment, then you're back in the tower (it doesn't linger over the floors).
  if ((fight.over ?? null) !== lastOver.current) {
    if (fight.over) practiceOverAt.current = clock
    if (fight.over && mode === 'practice') queueMicrotask(() => setReview(true))
    // A bot beaten: saved (your account, or this browser).
    if (fight.over === 'player' && mode === 'practice') queueMicrotask(() => void markBeaten(botId(bot)))
    lastOver.current = fight.over ?? null
  }
  const nextLevel = fight.over === 'player' ? LEVELS[LEVELS.indexOf(bot.level) + 1] : undefined
  // Camera and Ready cards: over your half, or over the whole window in a split fight (a row is too small for them).
  const startCards = (
    <>
      {!camOn && mode !== 'online' ? (
        <div className="cam-gate">
          <div className="win25" style={windowOf(cls)}>
            <Peek cls={cls} />
            {/* Dec 4: the L hand sign in place of a camera icon */}
            <i className="cam-sign" aria-hidden="true" />
            <b>Turn on your camera</b>
            <p>You cast spells with your hands, so this needs your camera. Your video stays on your device. It's never saved or shown to anyone.</p>
            <button onClick={turnOnCamera}>Turn on camera</button>
          </div>
        </div>
      ) : setupOn ? null : camBlocked ? (
        <div className="cam-gate">
          <div className="win25" style={windowOf(cls)}>
            <Peek cls={cls} mood="low" />
            <b>{camErr === 'NotAllowedError' ? 'Camera blocked' : "Your camera didn't start"}</b>
            <p>{camHelp}</p>
            <button onClick={() => { setStatus('Starting camera…'); setCamTry((n) => n + 1) }}>Try again</button>
          </div>
        </div>
      ) : (
        status && !fight.over && <p className="status side-status">{status}</p>
      )}
      {/* Every online match (Nov 27, Custom too Nov 28): a 20 s setup, on your own side (it's your camera it
          waits for, and its problems show here). Try a sign or a line meanwhile (white, counts for nothing);
          Ready (once the camera runs) cuts it to 3 s when everyone has pressed it. */}
      {setupOn && (
        <div className="setup-overlay">
          <div className={`setup-card${(lobby!.countdownEnds ?? 0) - clock > 3500 ? '' : ' bare'}`}>
            <b className="countdown setup-count">{Math.max(1, Math.ceil(((lobby!.countdownEnds ?? clock) - clock) / 1000))}</b>
            {(lobby!.countdownEnds ?? 0) - clock > 3500 && (
              <>
                {lobby!.seats[lobby!.you]?.ready ? (
                  <b className="setup-line">You're ready</b>
                ) : (
                  <button className="setup-btn" disabled={!camReady} onClick={() => online.current?.ready()}>
                    {camReady ? 'Ready' : camBlocked ? 'Camera blocked' : 'Starting camera'}
                  </button>
                )}
                {camBlocked && <small className="setup-help">{camHelp}</small>}
                {/* Who you're waiting for: each player, Ready (camera on and pressed) or still setting up. */}
                <ul className="setup-who">
                  {lobby!.seats.map((s, i) => (
                    <li key={i} className={s.ready ? 'ok' : ''}>
                      <span>{s.name ?? (i === lobby!.you ? 'You' : 'Opponent')}</span>
                      <b>{s.ready ? 'Ready' : s.here ? 'Setting up' : 'Reconnecting'}</b>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
  const showResult = !!result && !finish && (mode === 'practice' ? review && !countdownEnds && !waitCam : net && lobby?.phase === 'over' && goneAt !== overAt.current)
  useEffect(() => {
    const hidden = showResult || (mode === 'practice' && !botFight)
    setCamPaused(hidden)
    if (hidden) setStatus('Starting camera…') // not ready again until it reopens
  }, [showResult, botFight, mode])
  {
    const st = matchStats.current
    if (!fight.over && st.wasOver) {
      st.seen.clear()
      st.cast = 0
      st.parries = 0
    }
    st.wasOver = !!fight.over
    for (const b of fight.bolts)
      if (!st.seen.has(b.id)) {
        st.seen.add(b.id)
        if (b.by === 'player') {
          if (b.reflected) st.parries++
          else if (b.kind !== 'fizzle') st.cast++
        }
      }
  }
  // Once the results have faded in, the arena under them stops drawing.
  const [covered, setCovered] = useState(false)
  useEffect(() => {
    if (!showResult) return setCovered(false)
    const t = setTimeout(() => setCovered(true), 1800)
    return () => clearTimeout(t)
  }, [showResult])
  const askForfeit = useCallback(() => setMenu('forfeit'), [])
  // Play's Ranked tab: "Sign in" goes to the account page (stable, so the memoized Play menu never redraws for it).
  const accountRef = useRef(onAccount)
  accountRef.current = onAccount
  const signIn = useCallback(() => accountRef.current?.(), [])
  // The pause menu opens where you left it (also after a trip to the Spellbook).
  const menuScroll = useRef(0)
  const keepMenuScroll = useCallback((el: HTMLDivElement | null) => {
    if (el) el.scrollTop = menuScroll.current
  }, [])

  useMenuFocus(menu && MENU_BOX[menu], menu !== 'dummy', menu)

  return (
    <main className="page duel-page">
      {!showLobby && <h1 className="sr-only">{PAGE_NAME[mode]}</h1>}
      {!inFight && (
        <div className="corner-bar">
          {/* Home in plain sight whenever leaving costs nothing (between bot fights), so a first-time
              player never has to guess that the menu is the way out. Mid-fight it stays inside the menu. */}
          {!net && !fight.running && (
            <button className="small icon-btn home-btn" onClick={goHome} title="Home" aria-label="Home">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 11.5 12 5l8 6.5M6.5 10v9h4v-5h3v5h4v-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          {/* The menu (Esc): settings, spellbook, and Home. Not over the Play/lobby screens: they have their own Home in that corner. */}
          {!showLobby && (
            <button className="small icon-btn menu-btn" onClick={() => setMenu('main')} title="Menu (Esc)" aria-label="Menu">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Dec 5: no loader and no arena while it connects: the Play page itself shows at once. It's the same page once the server
          answers, so Casual or Custom picked meanwhile stays picked. */}
      {showLobby && (
        <LobbyScreen lobby={lobby ?? CONNECTING} joinCode={joinCode} setJoinCode={setJoinCode} arena={online.current} onReconnect={goOnline} onHome={goHome} onSignIn={onAccount ? signIn : undefined} onFind={findMatch} />
      )}

      {DEBUG && (
        <section className="debug-casts">
          <button className="small" onClick={downloadStrokes} title="Your recent strokes (fingertip points + how each was read), for tuning">
            Download strokes ({strokeCount})
          </button>
          {camInfo && <span>camera {camInfo.width}×{camInfo.height} @ {camInfo.fps} fps</span>}
          debug cast:
          {(cls === 'summoner' ? Object.keys(SUMMON_CHARGES) : cls === 'enchanter' ? Object.keys(ENCHANTER_CHARGES) : ['F', 'I', 'L', 'E', 'W', ...['A', 'U'].filter(elementOn), ...(COMBOS_ON ? Object.keys(COMBO_SHAPE) : [])]).map((el) =>
            [...shapesFor(el), ...(COUNTERS_ON && el in BEATS ? [COUNTER] : [])].map((shape) => (
              <button key={el + shape} className="small" onClick={() => debugCast(el, shape)}>
                {el} {shape}
              </button>
            )),
          )}
          {cls === 'summoner' && (['up', 'down', null] as const).map((p) => (
            <button key={`pick ${p}`} className="small" onClick={() => (debugPick.current = p)}>
              pick {p ?? 'none'}
            </button>
          ))}
          {cls === 'enchanter' && (['drop', 'up'] as const).map((m) => (
            <button key={m} className="small" onClick={() => debugCast('verdict', 'line', false, m)}>
              chip {m === 'up' ? 'newest' : 'oldest'}
            </button>
          ))}
          {cls !== 'elementalist' && Object.entries(cls === 'summoner' ? SUMMON_SHAPE : ENCHANTER_SHAPE).map(([el, shape]) => (
            <button key={`${el} pull`} className="small" onClick={() => debugCast(el, shape, true)}>
              {el} pull
            </button>
          ))}
        </section>
      )}

      <section className={`duel fx2d${isTeam && !deep ? ' team' : ''}${deep ? ' d25' : ''}${layout25}`} style={isTeam ? ({ '--rows': rows, '--crowd': Math.max(foes.length, mine.length) } as React.CSSProperties) : undefined}>
        <GpuNotice storeKey={FIGHT_KEY} className="gpu-fight" />
        {netFight && lobby && <OnlineNotice lobby={lobby} clock={clock} />}
        {PERF_ON && <Fps2D />}
        {deep && !covered && <Backdrop25 arena={net ? (lobby?.arena ?? 0) : ownArena} />}
        {inFight && !deep && !covered && <Arena2D arena={arena} />}
        <div className={`duel-side you${paneClass('player')}`} ref={youRef} data-fid="player" style={paneStyle('player')}>
          {deep && <Frame25 cls={clsOf('player')} hp={share('player')} hit={hitOf('player')} casting={!!fight.ready.player} dizzy={dizzyOf('player')} look={lookOf('player')} el={elOf('player')} />}
          {deep && <Fade25 out={share('player') <= 0} />}
          {deep && fxOn && beside('player')}
          {/* Spells, impacts and status glows: effects2d.tsx and classFx2d.tsx. */}
          {fxOn && <StatusFx side="player" view={fight} deep={deep} />}
          {fxOn && <Impacts side="player" bolts={isTeam ? fight.bolts.filter((b) => b.to === 'player') : fight.bolts} />}
          {fxOn && <TargetRim colors={incoming('player')} />}
          {coverOf('player')}
          {fxOn && parryTimer && <ParryRings side="player" bolts={isTeam ? fight.bolts.filter((b) => b.to === 'player') : fight.bolts} windowMs={PARRY_WINDOW_MS} />}
          <div className="camera">
            <video ref={videoRef} playsInline muted />
            {/* Dec 4: while the camera starts, a dark filler with the L sign (no flash of the old background). */}
            {camOn && !camReady && <div className="cam-loading" aria-hidden="true"><i className="cam-sign" /></div>}
            {fxOn && pullRef.current > 0 && fight.ready.player && <SuperAura pull={pullRef.current} color={chargeInfo(fight.ready.player.el).color} />}
            <canvas ref={canvasRef} />
            {aimZones}
          </div>
          <div className="side-hud">
            {fighterHead('player')}
          </div>
          {/* Power chips: bottom, left or right (Settings). */}
          {inFight && fxOn && (
            <div className="power-dock">
              {mode === 'dummy' && (
                <span className="dealt-line dealt-dock" title="Total damage you've dealt since the last reset">
                  Your damage <b>{fight.dealt.player}</b>
                </span>
              )}
              <PowerChips guarding={fight.covering?.player === 'player'} cls={cls} out={deep ? NO_PACK : fight.familiars.player} power={fight.power?.player ?? {}} over={fight.extra?.player} recharge={fight.marks?.filter((m) => m.kind === 'recharge' && m.on === 'player').pop()} leaving={fight.leaving?.player} charging={fight.ready.player?.el ?? fight.charge.player ?? null} mixing={fight.charge.player === COMBO && fight.mix.player.length === 1 ? fight.mix.player[0] : null} shape={fight.ready.player?.shape ?? null} />
            </div>
          )}
        </div>

        {/* Everyone else: their health, statuses, familiars and live drawing (arena2d.ts draws it in their window). */}
        {(isTeam ? [...allies, ...foes] : ['enemy']).map((id) => {
          const friend = allies.includes(id)
          return (
            <div key={id} className={`duel-side ${friend ? 'ally' : 'opp'}${deep && isTeam && !friend ? ` foe${foes.indexOf(id) + 1}` : ''}${paneClass(id)}`} ref={id === 'enemy' ? oppRef : undefined} data-fid={id} style={paneStyle(id)}>
              {deep && <Frame25 foe cls={clsOf(id)} hp={share(id)} hit={hitOf(id)} casting={!!(isTeam ? tf.casts?.[id] : fight.enemyCast)} dizzy={dizzyOf(id)} look={lookOf(id)} el={elOf(id)} />}
              {deep && !covered && <FoeInk arena={arena} id={id} />}
              {deep && <Fade25 out={share(id) <= 0} />}
              {deep && fxOn && beside(id)}
              {fxOn && <StatusFx side={id} view={fight} deep={deep} />}
              {fxOn && <Impacts side={friend ? 'player' : 'enemy'} bolts={isTeam ? fight.bolts.filter((b) => b.to === id) : fight.bolts} />}
              {fxOn && <TargetRim colors={incoming(id)} />}
              {fxOn && foePull(id) && <SuperAura pull={foePull(id)!.pull} color={foePull(id)!.color} />}
              {/* Dec 18: their familiars sit where your chips sit on yours. */}
              {fxOn && !deep && <FoeFamiliars out={fight.familiars[id]} guarding={fight.covering?.[id] === id} />}
              {coverOf(id)}
              <div className="side-hud">
                {fighterHead(id, isTeam ? nameOf(id) : undefined)}
              </div>
            </div>
          )
        })}
        {/* Dec 24, owner: small symbols, clear of everyone's window. The 2.5D arena leaves its top left corner empty; split
            screen has no empty ground, so there they take the far end of a foe's window. */}
        {inFight && (
          <div className={`corner-btns ${deep ? '' : 'split'}`}>
            {mode === 'dummy' && (
              <>
                <button className={dummyAttacks ? 'stop' : 'go'} aria-label={dummyAttacks ? 'Pause attacks' : 'Start attacks'} onClick={() => setDummyAttacks(!dummyAttacks)} disabled={!dummyAttacks && !dummyPools.some((p, i) => p.length && (!i || (i === 1 ? twoFoes : allyOn)))}>
                  <Icon d={dummyAttacks ? 'M8 5v14 M16 5v14' : 'M8 5v14l11-7z'} />
                </button>
                <button className={menu === 'dummy' ? 'on' : ''} aria-label="Training dummy" onClick={() => setMenu(menu === 'dummy' ? null : 'dummy')}>
                  <Icon d={GEAR} />
                </button>
                <button aria-label="Reset" onClick={() => arena.current.reset?.()}>
                  <Icon d={RESET} />
                </button>
              </>
            )}
            {netFight && lobby && <ForfeitButton lobby={lobby} arena={online.current} onForfeit={askForfeit} />}
            <button aria-label="Menu" onClick={() => setMenu('main')}>
              <Icon d="M5 7h14M5 12h14M5 17h14" />
            </button>
          </div>
        )}
        {inFight && mode === 'dummy' && (
          <span className={`dealt25 ${deep ? '' : 'split'}`}>
            Your damage <b>{fight.dealt.player}</b>
          </span>
        )}
        {/* Only in a fight: behind another page, a keyboard could still reach their buttons. */}
        {deep && startCards}

        {fxOn && <BoltLayer bolts={fight.bolts} team={isTeam} deep={deep} />}
        {finish && <Finish key={finish.id} info={finish} deep={deep} />}
        {inFight && <PreBake cls={cls} deep={deep} />}
        {/* The tutorial's words, in the dummy's window; it waits for the camera, which every step uses. */}
        {mode === 'tutorial' && camOn && <Tutorial fight={fight} drawHand={drawHand} onTry={tutorialTry} onClass={menuApi.setCls} handsRef={handsSeen} fistsRef={fistsSeen} />}
        {/* Between bot fights: the Bots page over the whole screen. */}
        {mode === 'practice' && !botFight && (
          <BotsPage
            value={bot}
            onPick={setBot}
            cls={cls}
            setCls={menuApi.setCls}
            onStart={onStartBattle}
          />
        )}
        {showResult && (
          <Results
            won={fight.over === 'player'}
            cls={cls}
            rated={net && lobby?.rated ? lobby.rated : null}
            stats={{ cast: matchStats.current.cast, parries: matchStats.current.parries, damage: fight.dealt.player }}
            left={{ label: 'Home', onClick: goHome }}
            main={
              mode === 'practice'
                ? nextLevel
                  ? { label: `Try ${LEVEL_NAME[nextLevel]}`, onClick: () => { setBot({ ...bot, level: nextLevel }); startPractice() } }
                  : { label: 'Play again', onClick: startPractice }
                : lobby?.quick
                  ? { label: 'Play again', onClick: () => { const size = (lobby?.seats.length ?? 2) > 2 ? '2v2' : '1v1'; const m = lobby?.ranked ? 'ranked' : 'casual'; online.current?.leave(); setTimeout(() => findMatch(m, size), 300) } }
                  : { label: 'Rematch', onClick: () => { online.current?.ready(); setGoneAt(overAt.current) } }
            }
            right={
              mode === 'practice'
                ? { label: 'Bots', onClick: () => setReview(false) }
                : lobby?.ranked
                  ? { label: 'Room', onClick: () => setGoneAt(overAt.current) }
                  : lobby?.quick
                    ? { label: 'Rematch', onClick: () => { online.current?.ready(); setGoneAt(overAt.current) } }
                    : { label: 'Room', onClick: () => setGoneAt(overAt.current) }
            }
          />
        )}
        {mode === 'practice' && countdownEnds && <b className="countdown result-countdown" key={`count${secsLeft(countdownEnds)}`}>{secsLeft(countdownEnds) || 1}</b>}
      </section>
      {menu === 'main' && (
        <div className="menu-overlay" onClick={() => setMenu(null)}>
          {/* The in-match menu (Nov 24): Resume up top, settings as rows with switches, the rest as small buttons. */}
          <div className="menu-card pause-menu dm" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()} ref={keepMenuScroll} onScroll={(e) => (menuScroll.current = e.currentTarget.scrollTop)}>
            {/* Symbols only (Dec 24, owner), beside the title: where they lead, then close. The settings are the rest. */}
            <header className="gm gm-head">
              <b className="leave-title pm-title">Menu</b>
              {mode !== 'tutorial' && (
                <button className="gm-x" aria-label="Spellbook" onClick={() => setMenu('help')}>
                  <Icon d={BOOK} />
                </button>
              )}
              {net && lobby?.code && (
                <button className="gm-x" aria-label="Quick chat" onClick={() => setMenu('chat')}>
                  <Icon d="M4 5h16v11H9l-5 4z" />
                </button>
              )}
              {mode === 'practice' && (fight.running || waitCam) && (
                <button
                  className="gm-x"
                  aria-label="End match"
                  onClick={() => {
                    practice.current.stop()
                    setWaitCam(false)
                    setReview(false)
                    setMenu(null)
                  }}
                >
                  <Icon d="M5 21V4 M5 4h13l-3 4.5 3 4.5H5" />
                </button>
              )}
              <button className="gm-x" aria-label="Home" onClick={() => (inRoom || inPracticeMatch ? setMenu('leave') : goHome())}>
                <Icon d="M3 11l9-8 9 8 M5 9v12h5v-6h4v6h5V9" />
              </button>
              <button className="gm-x" aria-label="Close" onClick={() => setMenu(null)}>
                <Icon d="M6 6l12 12 M18 6L6 18" />
              </button>
            </header>
            <SettingsSections
              drawHand={drawHand}
              onDrawHand={(h) => (h !== drawHand ? swapDrawHand() : undefined)}
            />
          </div>
        </div>
      )}
      {menu === 'dummy' && (
        <div className="gm-dock">
          <DummyMenu cls={cls} foeCls={foeCls} twoFoes={twoFoes} allyOn={allyOn} pools={dummyPools} paces={paces} aids={aids} {...menuApi} />
        </div>
      )}
      {menu === 'leave' && (
        <div className="menu-overlay" onClick={() => setMenu(null)}>
          <div className="menu-card pause-menu" role="dialog" aria-modal="true" aria-label="Leave the match?" onClick={(e) => e.stopPropagation()}>
            <b className="leave-title">Leave the match?</b>
            <p className="leave-text">
              {inPracticeMatch
                ? 'This will end the match.'
                : lobby?.phase === 'fighting'
                ? 'You’ll forfeit this fight and lose your spot in the room.'
                : `You’ll leave room ${lobby?.code ?? ''}. Rejoin with the code if you change your mind.`}
            </p>
            <div className="pm-tiles">
              <button className="pm-tile stop" onClick={goHome}>Leave</button>
              <button className="pm-tile" onClick={() => setMenu('main')}>Stay</button>
            </div>
          </div>
        </div>
      )}
      {menu === 'forfeit' && (
        <div className="menu-overlay" onClick={() => setMenu(null)}>
          <div className="menu-card pause-menu" role="dialog" aria-modal="true" aria-label="Forfeit the match?" onClick={(e) => e.stopPropagation()}>
            <b className="leave-title">Forfeit the match?</b>
            <p className="leave-text">
              {lobby && lobby.seats.filter((s) => s.team === lobby.seats[lobby.you]?.team).length > 1
                ? 'Your team forfeits once your teammate agrees too.'
                : 'Your team loses this fight.'}
            </p>
            <div className="pm-tiles">
              <button className="pm-tile stop" onClick={() => { online.current?.forfeit(); setMenu(null) }}>Forfeit</button>
              <button className="pm-tile" onClick={() => setMenu(null)}>Keep fighting</button>
            </div>
          </div>
        </div>
      )}
      {menu === 'chat' && (
        <div className="menu-overlay" onClick={() => setMenu(null)}>
          <div className="menu-card pause-menu" role="dialog" aria-modal="true" aria-label="Quick chat" onClick={(e) => e.stopPropagation()}>
            <QuickChat muted={chatMuted} {...chatApi} />
          </div>
        </div>
      )}
      {menu === 'help' && (
        <div className="book-overlay">
          <Spellbook inMatch onHome={() => setMenu('main')} />
        </div>
      )}
    </main>
  )
}

const PAGE_NAME: Record<Mode, string> = { practice: 'Bots', dummy: 'Training dummy', tutorial: 'Tutorial', online: 'Online match' }
/** Each menu's box, for the keyboard (useMenuFocus). */
const MENU_BOX = { main: '.menu-card', leave: '.menu-card', forfeit: '.menu-card', chat: '.menu-card', help: '.book-overlay', dummy: '.gm-panel' }
const CHAT_SHOW_MS = 4000
const NO_PACK: [] = [] // 2.5D: your familiars stand beside your window, so their chips go back to signs
const CHAT_MUTE_KEY = 'quick-chat-muted'

/** Quick chat lines to pick from (memoized: the fight keeps redrawing the page behind it). */
const MENU_REDRAW_MS = 250 // while a menu is open, the page behind it redraws at most this often

/** The frame counter (Settings, or ?fps). */
const Fps2D = memo(function Fps2D() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    let frames = 0
    let since = performance.now()
    resetPerf()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      frames++
      const span = now - since
      if (span < 500) return
      const fps = Math.round((frames * 1000) / span)
      const pct = (ms: number) => Math.round((ms / span) * 100)
      const reads = Math.round((perf.track.n * 1000) / span)
      const delay = perf.lag.n ? Math.round(perf.lag.ms / perf.lag.n) : 0
      if (ref.current) {
        ref.current.textContent = !PERF_FULL ? `${fps} fps` : `${fps} fps\npage ${pct(perf.page.ms)}%  worst ${perf.page.worst.toFixed(1)} ms\nhands ${pct(perf.hands.ms)}%  worst ${perf.hands.worst.toFixed(1)} ms\n  tracker ${pct(perf.track.ms)}%  worst ${perf.track.worst.toFixed(1)} ms\nhand reads ${reads}/s\nhand delay ${delay} ms  worst ${Math.round(perf.lag.worst)} ms`
      }
      frames = 0
      since = now
      resetPerf()
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <div ref={ref} className="fps-box" />
})

/** The opponent's live drawing (arena2d.ts), read straight from the arena every screen frame: not from the
 *  UI_TICK_MS snapshot, which would hold new points back and make the line grow unevenly. */
const Arena2D = memo(function Arena2D({ arena }: { arena: React.RefObject<Arena> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const c = ref.current
      if (!c) return
      const w = c.clientWidth
      const h = c.clientHeight
      if (!w || !h) return
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
      }
      const ctx = c.getContext('2d')
      if (!ctx) return
      drawArena2D(ctx, w, h, arena.current.liveCasts(performance.now()), c.parentElement!.querySelectorAll<HTMLElement>(':scope > .duel-side'))
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [arena])
  return <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 2 }} />
})
