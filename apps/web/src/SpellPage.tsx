// Spellcasting prototype: sign an element letter to charge, then pinch (or point) and draw a shape.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { allowCamera, browserProblem, camAllowed, openCamera, type CameraInfo } from './camera'
import { classify, loadRecognizer, loadSummonRecognizer, trueShape, type Hand } from './recognition'
import { directionLetter, passesGate } from './rules'
import { getTracker } from './trackers'
import { BadFrameGuard, LandmarkSmoother } from './smoothing'
import { Spellbook } from './Spellbook'
import { PaintPortrait } from './paintPortraits'
import { GpuTipSlab, PushSlab, SignDelaySlab, SlabChoice, SlabSection, HintLine, SpellTrailsSlab, VolumeSlab } from './SettingRows'
import { loadShapeModel, loadSummonShapeModel, readStroke, shapeFeatures, type Pt } from './shapes'
import { BEATS, COMBO, COMBOS_ON, COUNTER, COUNTERS_ON, ELEMENTS, elementOn, chargeInfo, QUICK, isValidSpell, shapesFor, signsFor, COMBO_SHAPE, COMBO_MIX, isMixCounter, mixCounter, elementOfSign } from './spells'
import { Tower, chatLine } from './Ladder'
import { PlayMenu } from './PlayMenu'
import { RoomPage } from './RoomPage'
import type { Queue } from './online'
const QUEUE_OFF: Queue = { state: 'off' } // stable, so the memoized Play page doesn't redraw every tick
import { Results } from './Results'
import { markBeaten } from './account'
import { DummyArena, LADDER, PracticeArena, beaterOf, dummyTimes, wizardCastMs, shapePoints, type Arena, type Difficulty, type Snapshot } from './battle'
import { HAND_ICONS, HAND_WORDS } from './statusIcons'
import { StatusRow, canActState, useShake } from './effects'
import { LOB_PULL_MS, lobDmg, LOB_MIN_MS, lobK, INTERRUPT_LOCK_MS, canLob, canSnap, PARRY_POWER, type Fid } from './combat'
import { TeamArena, type TeamSnapshot } from './team'
import { ENCHANTER_CHARGES, PACK, SUMMON_CHARGES, isEnchanterCharge, signImg, type ClassId, type FamiliarView } from './classes'
import { QUICK_CHAT } from './protocol'
import { pencil, play, useFightSfx } from './sfx'
import { ALL_DUMMY_SPELLS, DRAW_HAND_KEY, getPushGrowth, getSignDelay, loadDrawHand, loadDummyPool, saveDummyPool, DUMMY_POOL2_KEY, loadDummyTwo, saveDummyTwo, loadDummyPace, saveDummyPace, loadDummyClass, saveDummyClass, CAST_PCT, SPELL_PCT, GAP_MS, type DummyPace, loadDummyAids, saveDummyAids, type DummyAids, loadChatter, saveChatter } from './settings'
import { DummySpells } from './DummySpells'
import { PERF_ON, addPerf } from './perfStats'
import { Arena3DView } from './arena3d/Arena3DView'
import { MAP_IDS, type MapId } from './protocol'
import type { Podium, Standing } from './ResultStage'
import { PRESETS, loadMyLook, unpackLook } from './arena3d/wizardLooks'
import { ELEMS, type Look } from './arena3d/wizardModel'
import { effectCut } from './arena3d/view'
import type { MyInk } from './arena3d/view'
import { growth, handOpen, isDropDown, isLiftUp, isOpen, isPull, isPush, isUpPush, palmSample, splitHands, type PalmSample, type Wrist } from './handInput'
import { BOOK, GEAR, HomeButton, Icon } from './HomeCorner'

const RESET = 'M3 12a9 9 0 1 0 3-6.7 M3 4v5h5'
import { OnlineArena, setOnlineFlag, type LobbyInfo } from './online'
import { Tutorial, type TryKind } from './Tutorial'
import { GpuNotice } from './GpuNotice'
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
const PUSH_WINDOW_MS = 300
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

export function SpellPage({ hand, mode, onHome, onAccount }: { hand: Hand; mode: Mode; onHome: () => void; onAccount?: () => void }) {
  const net = mode === 'online' // the fight runs on the game server
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState('Loading hand tracking and letter model…')
  // The camera never opens by itself (Nov 24): you turn it on from a card that says why, or by starting play
  // (Start battle, Ready). Once allowed it stays allowed for this browser session. A Duel's lobby never uses it.
  const [camOn, setCamOn] = useState(() => mode !== 'online' && camAllowed())
  // Dec 5: the camera is released while it isn't on screen (the results page), so its light never stays on unseen.
  const [camPaused, setCamPaused] = useState(false)
  const turnOnCamera = () => {
    allowCamera()
    setCamOn(true)
  }
  // Start battle sits in the Bots card (Dec 4); a stable callback keeps that memoized list from redrawing every tick.
  const startRef = useRef<() => void>(() => {})
  const onStartBattle = useCallback(() => startRef.current(), [])
  const [menu, setMenu] = useState<null | 'main' | 'help' | 'leave' | 'dummy' | 'forfeit' | 'chat'>(null)
  const [dockOpen, setDockOpen] = useState(false)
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
      if (e.key === 'Escape') setMenu((m) => (m ? null : 'main'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // The fight: practice (AI enemy) or online (server). Polled on its own timer, separate from the camera loop.
  const dummy = useRef(new DummyArena())
  const [dummyAttacks, setDummyAttacksState] = useState(false)
  // The tutorial has its own plain dummy: defaults only, never the training dummy's saved settings.
  const tut = mode === 'tutorial'
  const [dummyPool, setDummyPoolState] = useState(() => (dummy.current.pool = tut ? ALL_DUMMY_SPELLS : loadDummyPool()))
  // A second enemy: the dummy fight becomes you against two dummies, each with its own spells.
  const team = useState(() => new TeamArena())[0]
  const [twoFoes, setTwoFoesState] = useState(() => mode === 'dummy' && loadDummyTwo())
  // Your class: Training only, for now (plans/classes.md).
  const [cls, setClsState] = useState<ClassId>(() => {
    const c = mode === 'dummy' ? loadDummyClass() : 'elementalist'
    dummy.current.cls = team.cls = c
    dummy.current.reset()
    team.reset()
    return c
  })
  const clsRef = useRef(cls) // read by the camera loop
  const aimOnRef = useRef(false) // two foes to aim between (read by the camera loop)
  const [dummyPool2, setDummyPool2State] = useState(() => (tut ? ALL_DUMMY_SPELLS : loadDummyPool(DUMMY_POOL2_KEY)))
  team.pools = { enemy: dummyPool, enemy2: dummyPool2 }
  // Dummy pace (both dummies): cast time as a % of the default, and the time between casts.
  const [pace, setPaceState] = useState(() => (tut ? { castPct: 100, gapMs: GAP_MS.def, parryPct: 0, spellPct: {}, template: null } : loadDummyPace()))
  const [lesson, setLesson] = useState(false) // the Summoner lesson, over Training
  const counterTry = useRef(false) // the Tutorial's counterspell try: a slow Meteor (castPct 300)
  dummy.current.castPct = team.castPct = counterTry.current ? 300 : pace.castPct
  dummy.current.gapMs = team.gapMs = pace.gapMs
  dummy.current.parryPct = team.parryPct = lesson ? 0 : pace.parryPct // nothing is parried while you learn
  dummy.current.pullPct = team.pullPct = pace.pullPct ?? 0
  dummy.current.pullMs = team.pullMs = pace.pullMs ?? 0
  dummy.current.spellPct = team.spellPct = pace.spellPct
  const setPace = (p: Pace) => {
    if (!tut) saveDummyPace(p)
    setPaceState(p)
  }
  // Dummy aids: the counter hint and the parry timing rings (the tutorial always shows the rings).
  const [aids, setAidsState] = useState(() => (tut ? { hint: false, parryTimer: true } : loadDummyAids()))
  const setAids = (a: DummyAids) => {
    if (!tut) saveDummyAids(a)
    setAidsState(a)
  }
  const setDummyPool = (pool: string[], second = false) => {
    if (second) {
      if (!tut) saveDummyPool(pool, DUMMY_POOL2_KEY)
      setDummyPool2State(pool)
    } else {
      dummy.current.pool = pool
      if (!tut) saveDummyPool(pool)
      setDummyPoolState(pool)
    }
  }
  const setDummyAttacks = (on: boolean) => {
    dummy.current.setAttacking(on)
    team.setAttacking(on)
    setDummyAttacksState(on)
  }
  const practice = useRef(new PracticeArena())
  const online = useRef<OnlineArena | null>(null)
  const [aimZone, setAimZone] = useState<Zone>('left')
  const arena = useRef<Arena>(mode === 'practice' ? practice.current : twoFoes ? team : dummy.current)
  const setTwoFoes = (on: boolean, save = true) => {
    if (save) saveDummyTwo(on)
    setTwoFoesState(on)
    const a = on ? team : dummy.current
    a.reset()
    a.setAttacking(dummyAttacks)
    arena.current = a
  }
  const setCls = (c: ClassId) => {
    if (lesson) endLesson()
    saveDummyClass(c)
    clsRef.current = c
    dummy.current.cls = team.cls = c
    setClsState(c)
    arena.current.reset?.()
  }
  // The Training dummy menu (Nov 26): the page re-renders every frame (the fight clock), so the menu is memoized
  // and gets stable callbacks that call the latest setters; otherwise scrolling it lagged.
  const menuLatest = useRef({ startLesson: () => setLesson(true), setTwoFoes, setCls, setPool: setDummyPool, setPace, setAids })
  menuLatest.current = { startLesson: () => setLesson(true), setTwoFoes, setCls, setPool: setDummyPool, setPace, setAids }
  const menuApi = useMemo(
    () => ({
      setTwoFoes: (on: boolean) => menuLatest.current.setTwoFoes(on),
      setCls: (c: ClassId) => menuLatest.current.setCls(c),
      setPool: (pool: string[], second: boolean) => menuLatest.current.setPool(pool, second),
      setPace: (p: Pace) => menuLatest.current.setPace(p),
      setAids: (a: DummyAids) => menuLatest.current.setAids(a),
      onLearn: () => {
        menuLatest.current.startLesson()
        setMenu(null)
      },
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
  const dummyPools = useMemo((): [string[], string[]] => [dummyPool, dummyPool2], [dummyPool, dummyPool2])
  // Tutorial steps: the dummy throws heavy Earth for you to parry, a slow Meteor to counter, or two dummies to aim at.
  // Nothing here is saved: leaving the try puts the dummy back the way it was.
  const handsSeen = useRef(false) // both hands in the camera's view right now (the tutorial's first step)
  const tutorialTry = (kind: TryKind | null) => {
    if (kind === 'watch') return setDummyAttacks(false) // a try passed: the dummy stops, the last spell still lands
    setTwoFoes(kind === 'two', false)
    dummy.current.pool = kind === 'parry' ? ['E:h'] : kind === 'counter' ? ['F:flame'] : dummyPool
    // Counterspell try: a slow Meteor, so there's time to sign W and draw the counter while it holds Fire.
    counterTry.current = kind === 'counter'
    dummy.current.castPct = kind === 'counter' ? 300 : pace.castPct
    setDummyAttacks(kind === 'parry' || kind === 'counter')
  }
  // The Summoner lesson's steps: your pack carries over from one to the next, so only 'fresh' clears the arena.
  const lessonTry = (kind: TryKind | null) => {
    if (kind === 'fresh') {
      dummy.current.lesson = true
      setTwoFoes(false, false)
    }
    const cancel = kind === 'cancel'
    if (cancel) dummy.current.pool = ['F:flame']
    if (kind !== 'watch') counterTry.current = cancel // a slow Meteor, so there's time to cancel it
    setDummyAttacks(cancel)
  }
  /** Back to your own dummy settings. */
  const endLesson = () => {
    setLesson(false)
    counterTry.current = false
    dummy.current.lesson = false
    dummy.current.pool = dummyPool
    setTwoFoes(loadDummyTwo(), false)
    setDummyAttacks(false)
  }
  const [fight, setFight] = useState<Snapshot>(() => arena.current.update(0))
  useEffect(() => {
    const say = fight.say
    if (!say || say.n === saidN.current || mode !== 'practice') return
    saidN.current = say.n
    if (!chatter || !fought.current) return
    setBubble({ text: chatLine(fought.current, say.key), n: say.n })
    play('ui_click', { vol: 0.35, pitch: 1.7 })
    const t = setTimeout(() => setBubble((b) => (b?.n === say.n ? null : b)), say.key === 'win' || say.key === 'lose' ? 5000 : 3500)
    return () => clearTimeout(t)
  }, [fight.say?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  const fightRef = useRef(fight) // read by the camera loop (e.g. "am I silenced?")
  // Dev / ?fps: one tick's whole cost (advance the fight, render, commit), for the 3D readout.
  const renderStart = useRef(0)
  useLayoutEffect(() => {
    if (!PERF_ON || !renderStart.current) return
    addPerf('page', performance.now() - renderStart.current)
    renderStart.current = 0
  })
  const aim3d = useRef<Fid | null>(null) // who your readied spell would go to, for the arena
  const ink3d = useRef<MyInk | null>(null) // your stroke, for the 3D view
  const kick3d = useRef<(() => void) | null>(null) // sends the latest ink and fight to the 3D view now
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
  const parryFlash = useRef<{ text: string; t: number } | null>(null) // your last landed parry, shown on your hand
  const parryMiss = useRef<string | null>(null) // your last missed parry's "Too early" / "Too late" (parry timer on), shown under the stagger ring
  const parryTimerRef = useRef(false)
  // Shake the health bar of whoever a spell lands on (see effects.tsx).
  const youRef = useRef<HTMLDivElement>(null)
  const oppRef = useRef<HTMLDivElement>(null)
  const sideRefs = useRef({ player: youRef, enemy: oppRef }).current
  useShake(fight.running && !fight.over ? fight.bolts : NO_BOLTS, sideRefs, !net)
  useFightSfx(fight, 'player', mode === 'practice' || net)
  const [lobby, setLobby] = useState<LobbyInfo | null>(null)
  const [clock, setClock] = useState(0)
  const charge = shownCharge(clock, fight.charge.player)
  const [joinCode, setJoinCode] = useState('')
  // The fight is advanced and redrawn every UI_TICK_MS (same as the online server's tick).
  useEffect(() => {
    // The enemy's drawing is heard too (quieter, on their side): while its points keep growing.
    let enemyPts = 0
    let enemyDrewAt = -1e9
    let drawnAt = -1e9
    let wasOver = false
    let lastLobby: LobbyInfo | null = null
    const id = setInterval(() => {
      const t = performance.now()
      if (PERF_ON) renderStart.current = t
      const snap = arena.current.update(t)
      fightRef.current = snap
      kick3d.current?.()
      // A menu covers the arena (Nov 26): the fight goes on, but the page redraws only MENU_REDRAW_MS apart, so
      // scrolling the menu isn't interrupted by a whole-page re-render every tick.
      const redraw = !menuRef.current || t - drawnAt >= MENU_REDRAW_MS
      if (redraw) drawnAt = t
      if (redraw) setFight(snap)
      // Practice: the result screen turns on in the same render that ends the fight (a render later, the
      // tower would flash in between).
      if (snap.over && !wasOver && mode === 'practice') setReview(true)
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
      if (caught.length && redraw) parryFlash.current = { text: caught.length > 1 ? (caught.length === 2 ? 'Double parry' : `${caught.length}× parry`) : caught[0].name.slice(0, -1), t }
      const pm = fresh.find((n) => n.name === 'Parry missed')
      if (pm && redraw) parryMiss.current = pm.detail.startsWith('Too ') ? pm.detail.split(',')[0] : null
      if (!redraw) return
      const nextLobby = online.current ? online.current.info : null
      if (nextLobby !== lastLobby) {
        lastLobby = nextLobby
        setLobby(nextLobby)
      }
      setClock(t)
    }, UI_TICK_MS)
    return () => {
      clearInterval(id)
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
  const [difficulty, setDifficulty] = useState<Difficulty>('pebble')
  const fought = useRef<Difficulty | null>(null) // the floor of the last practice fight (for its loss tip)
  // Practice opponents talk (text only): a bubble by their name, a soft blip, gone after a few seconds.
  const [chatter, setChatter] = useState(loadChatter)
  const [bubble, setBubble] = useState<{ text: string; n: number } | null>(null)
  const saidN = useRef(0)
  // Practice starts after a short 3-2-1 (the gong plays when the fight begins).
  const [countdownEnds, setCountdownEnds] = useState<number | null>(null)
  // Practice (Nov 26): a finished fight stays on screen with its result until you pick what's next.
  const [review, setReview] = useState(false)
  // The Tower is offline, so nothing is in a hurry (Nov 28): the 3-2-1 waits for your camera, however long it takes.
  const [waitCam, setWaitCam] = useState(false)
  startRef.current = () => startPractice()
  const startPractice = () => {
    turnOnCamera()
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
      fought.current = difficulty
      practice.current.start(performance.now(), difficulty)
      setFight(practice.current.update(performance.now())) // running at once: no frame where the tower comes back
    }
  }, [clock]) // eslint-disable-line react-hooks/exhaustive-deps
  const inPracticeMatch = mode === 'practice' && fight.running
  useEffect(() => {
    if (net) goOnline()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- once, on open (mode never changes: the page is keyed by it)
  // Aiming with the zone your signing hand is in. Two enemies: left zone the left one, right zone the right one.
  // With a teammate, heals, buffs and Shroud: your signing hand's own side is you, the other side your teammate.
  // (Read from a ref: the camera loop keeps the closure of an earlier render.)
  const sidesRef = useRef<{ foes: Fid[]; allies: Fid[] }>({ foes: [], allies: [] })
  const zoneTarget = (z: Zone, el: string | null, shape: string): Fid | null => {
    if (!el) return null
    const { foes: fs, allies: al } = sidesRef.current
    if ((el === 'A' && shape !== COUNTER) || shape === 'veil') {
      if (!al.length) return null // no teammate: on you
      const own: Zone = drawHandRef.current === 'right' ? 'left' : 'right'
      return z === own ? 'player' : al[0]
    }
    if (fs.length < 2) return null
    return z === 'left' ? 'enemy' : 'enemy2'
  }
  // ?debug: cast a spell without the camera (for testing online play with two tabs).
  const debugCast = (el: string, shape: string) => {
    const a = arena.current
    for (const l of signsFor(el)) a.sign(l)
    if (shape !== QUICK) {
      a.stroke(shapePoints(shape), 1)
      setTimeout(() => a.drew(shape), 300)
    }
    setTimeout(() => a.push(), 700)
  }

  useEffect(() => {
    let stopped = false
    let stopOverlay = () => {}
    let stream: MediaStream | null = null

    async function start() {
      if (!camOn || camPaused) return
      try {
        const [rec, tracker2, shapeModel, summonRec, summonShapeModel] = await Promise.all([loadRecognizer(), getTracker(2), loadShapeModel(), loadSummonRecognizer(), loadSummonShapeModel()])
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
        let fade: { pts: Pt[]; color: string; t: number } | null = null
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
          const { shape, m } = readStroke(clsRef.current === 'summoner' ? summonShapeModel : shapeModel, pts, el)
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
          fade = { pts, color: fits ? chargeInfo(el).color : '#888', t: now }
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
            if (PERF_ON) addPerf('skip', 0)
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
          const pred = letterLm ? classify(isSum ? summonRec : rec, letterLm, signHand) : null
          const summon = pred && isSum ? { letter: SUMMON_CHARGES[pred.letter]?.letter ?? '', confidence: SUMMON_CHARGES[pred.letter] ? pred.confidence : 0 } : null // '' = no sign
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
            else ctx.stroke()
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
          if (lm && pred) {
            // Fizzle lockout: the hand goes dim and grey until you can throw again.
            const staggered = (view.staggered?.player ?? 0) > 0
            const locked = (view.locked?.player ?? 0) > 0 // interrupted or whiffed
            const dim = view.fizzled.player > 0 || staggered || locked || view.silenced.player > 0
            if (dim) ctx.globalAlpha = 0.3
            drawHand(lm, dim ? '#888' : myCharge ? chargeInfo(myCharge).color : '#e2b714', 3, W, H)
            ctx.globalAlpha = 1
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
            // A parry just landed: "Parried", "Double parry" or "Destroyed" on the hand, where you're looking.
            const pf = parryFlash.current
            const flash = !dim && pf && now - pf.t < PARRY_FLASH_MS ? pf.text : null
            if (flash) {
              // "Fizzled" over the palm. The canvas is mirrored on screen, so flip the text back.
              const cx = ((lm[0].x + lm[9].x) / 2) * W
              const cy = ((lm[0].y + lm[9].y) / 2) * H
              ctx.save()
              ctx.translate(cx, cy)
              ctx.scale(-1, 1)
              ctx.font = `bold ${Math.round(0.04 * W)}px sans-serif`
              ctx.textAlign = 'center'
              ctx.textBaseline = 'middle'
              ctx.fillStyle = '#ffffff'
              ctx.shadowColor = '#000'
              ctx.shadowBlur = 8 * overlayK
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
              if (letter && !passesGate(letter, letterLm)) letter = '' // e.g. an open palm read as F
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
            // Flash both palms while the parry shows.
            if (now - parryAt < 300) {
              ctx.lineWidth = 6
              ctx.strokeStyle = '#ffffff'; ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 18 * overlayK
              for (const [h, sp] of [
                [lm, signPalm],
                [dLm, drawPalm],
              ] as const) {
                if (!h) continue
                const s = sp ? sp.s : palmSample(h, W, H, now).s
                ctx.beginPath()
                ctx.arc(h[9].x * W, h[9].y * H, s * 1.2, 0, 2 * Math.PI)
                ctx.stroke()
              }
              ctx.shadowBlur = 0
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
          // Pack (Summoner): its line is drawn and the hand is open, so one hand move now picks the command.
          if (!parried && myReady?.el === PACK && sizes.length > 1 && !committed) {
            const cmd = isPull(sizes) ? 'intercept' : isPush(sizes) ? 'rally' : null
            if (cmd) {
              arena.current.packCmd?.(cmd)
              release = { el: PACK, since: null, thrown: now }
              predicted.current = null
              holdLetter = null
              sizes = []
            }
          }
          // Enchanter: Push = Curse / Light Hex, Pull = Offensive Buff / Blood Rage, Drop (Verdict) = Detonate.
          if (!parried && myReady && isEnchanterCharge(myReady.el) && sizes.length > 1 && !committed) {
            const sinking = myReady.el === 'verdict' && sizes[sizes.length - 1].y - sizes[0].y >= 0.25 * sizes[0].l
            const dir = myReady.el === 'verdict' && isDropDown(sizes) ? 'drop' : sinking ? null : isPull(sizes) ? 'pull' : isPush(sizes) ? 'push' : null
            if (dir) {
              dropDot()
              arena.current.enchCmd?.(dir)
              release = { el: myReady.el, since: null, thrown: now }
              predicted.current = null
              holdLetter = null
              sizes = []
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
          // Your stroke and readied spell show only in the arena, not on your camera (Dec 7: one place to look): it reads this on its own frame.
          // How big the camera frame shows on screen (object-fit: cover): your 3D drawing is drawn at this size, 1:1.
          const camPx = Math.max(W, H) * boxK
          // The part of the frame your camera box shows (frame pixels): the 3D frame shows exactly this, at this size.
          const box = { w: boxW, h: boxH, vw: boxVw, vh: boxVh }
          if (stroke.length || !fade) ink3d.current = { camPx, box, pts: stroke, W, H, color: myCharge ? chargeInfo(myCharge).color : '#ffffff', power: myCharge ? (view.power.player?.[myCharge] ?? 100) / 100 : 1, pen, down: pointing, pull: Math.min(1, ringHeld / LOB_PULL_MS) }
          else ink3d.current = { camPx, box, pts: fade.pts, W, H, color: fade.color, power: 1, pen, down: false, pull: Math.min(1, ringHeld / LOB_PULL_MS) }
          kick3d.current?.() // straight to the 3D worker
          if (PERF_ON) addPerf('lag', performance.now() - now)
          if (fade && now - fade.t >= 1200) fade = null
        }
        loop()
      } catch (err) {
        setStatus(`Couldn't start: ${(err as Error).message}`)
      }
    }
    start()
    return () => {
      stopped = true
      stopOverlay()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [hand, camOn, camPaused])

  const oppName = net ? 'Opponent' : mode === 'dummy' || mode === 'tutorial' ? 'Training dummy' : LADDER.find((b) => b.id === difficulty)?.name ?? 'Enemy'
  const teamOf = (id: Fid) => fight.fighters.find((f) => f.id === id)?.team ?? id
  // A stopped or finished fight shows no effects (statuses, armor, spells in flight): ending a match clears them at once.
  const fxOn = fight.running && !fight.over
  // Every fight shows the 3D arena (plans/3d-arena.md). A bot fight's arena
  // is up from the countdown, so it's built (and the bot seen) before the fight starts; between fights it's the tower.
  const botFight = mode === 'practice' && (fight.running || review || !!countdownEnds)
  // Online: from the setup countdown to the result; the lobby screens cover everything else. Before the first word
  // from the server there's no lobby info yet: still the lobby screen (never the arena).
  const showLobby = mode === 'online' && (!lobby || (lobby.phase === 'over' ? goneAt === overAt.current : lobby.phase !== 'countdown' && lobby.phase !== 'fighting'))
  const netFight = mode === 'online' && !showLobby
  // Who the online arena is built for, one per match: taken from the room's seats as the countdown starts, since the
  // fight itself is blank for a moment at each countdown (and rebuilding the arena is slow). Rejoining mid-fight
  // (a refresh) skips the countdown, so then it's read from the fight.
  const match = useRef({ n: 0, live: false, seated: false, foes: 1, ally: false, map: 'tower' as MapId, looks: {} as Partial<Record<Fid, Look>> })
  {
    const m = match.current
    const set = (foes: number, ally: boolean, seatOf: [Fid, { look?: unknown } | undefined][]) => {
      m.n++
      m.foes = foes
      m.ally = ally
      // Everyone in their own Wardrobe look; the arena picks one for players who never chose.
      m.looks = {}
      for (const [id, seat] of seatOf) {
        const look = unpackLook(seat?.look)
        if (look) m.looks[id] = look
      }
      m.map = lobby?.field ?? 'tower' // the server's pick, the same for everyone in the room
    }
    if (!netFight) m.live = false
    else if (!m.live) {
      m.live = true
      m.seated = lobby?.phase === 'countdown'
      const mine = lobby?.seats[lobby.you]?.team
      const seats = lobby?.seats ?? []
      if (m.seated) {
        // The same order the server gives out ids in (teamView.ts idsFor).
        const foes = seats.filter((s) => s.team !== mine)
        const mate = seats.find((s, i) => s.team === mine && i !== lobby?.you)
        set(foes.length, !!mate, [['ally', mate], ['enemy', foes[0]], ['enemy2', foes[1]]])
      }
    }
    if (m.live && !m.seated && fight.running && arena.current === online.current) {
      const foes = fight.fighters.filter((f) => f.team === 'enemy').length
      const ally = fight.fighters.length - foes > 1
      if (!m.n || foes !== m.foes || ally !== m.ally) set(foes, ally, fight.fighters.filter((f) => f.id !== 'player').map((f) => [f.id, lobby?.seats.find((s) => !!s.name && s.name === fight.names?.[f.id])]))
    }
  }
  // A bot fight's map: a new random one each time you come from the Bots page (the results show it too).
  const solo = useRef<{ on: boolean; map: MapId }>({ on: false, map: 'tower' })
  if (botFight !== solo.current.on) solo.current = { on: botFight, map: botFight ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : solo.current.map }
  const three = mode === 'dummy' || mode === 'tutorial' || botFight || netFight
  const armorOf = (side: Fid) => (fxOn ? fight.shield[side] : 0)
  /** What a fighter has charged, for the badge and the glow on their bar: '?' while Shrouded (yours always shows). */
  const chargeOf = (side: Fid): { el: string | null; mix: string[] } => {
    if (side === 'player') return { el: charge, mix: fight.mix.player }
    if (!fight.running) return { el: null, mix: [] }
    if (fight.shroud[side] > 0 && !(fight.silenced[side] > 0)) return { el: '?', mix: [] }
    const c = side === 'enemy' && !isTeam ? fight.enemyCast : tf.casts?.[side] ?? null
    return { el: fight.charge[side] ?? (c && c.el !== '?' ? c.el : null), mix: fight.mix[side] ?? [] }
  }
  // The fighter's frame (Nov 26): the name and status icons on one row, then the health bar. The charge is
  // written inside the bar (a word, so it reads without telling colors apart) and the bar glows its color.
  /** Written in a team fighter's empty HP bar: OUT (knocked out, or gone for good after a drop), or the
   *  seat countdown while their player is reconnecting. */
  const barTag = (side: Fid) => {
    if (fight.conn?.[side] === 'away') return lobby?.awayUntil != null ? `Reconnecting ${Math.max(0, Math.ceil((lobby.awayUntil - clock) / 1000))} s` : 'Reconnecting'
    return isTeam && fight.hp[side] <= 0 ? 'OUT' : null
  }
  /** A small picture left of the name (Dec 5): a bot's portrait, a hand sign for players. Same height as the name
   *  row, so nothing moves. Training dummies have none. */
  const nameIcon = (side: Fid) => {
    if (mode === 'practice' && side === 'enemy') return <span className="name-ico bot"><PaintPortrait id={difficulty} /></span>
    if (side === 'enemy' && (mode === 'dummy' || mode === 'tutorial')) return null
    return <span className="name-ico hand"><img src="/hands/asl-five.png" alt="" /></span>
  }
  const fighterHead = (side: Fid, name?: string) => {
    const ch = chargeOf(side)
    const glow = ch.el === '?' ? ELEMENTS.U.color : ch.el ? chargeInfo(ch.el).color : undefined
    const words = chargeWords(ch.el, ch.mix)
    // A foe pulling back for a super (Dec 4): "Super" with a fill under its bar, not a ring on the drawing.
    const pull = !fight.running ? undefined : side === 'player' ? ink3d.current?.pull || undefined : isTeam ? (fight as TeamSnapshot).casts?.[side]?.pull : side === 'enemy' ? fight.enemyCast?.pull : undefined
    const hpNums = (
      <>
        {fight.maxHp[side] === Infinity ? (
          <b className="hpn">∞</b>
        ) : (
          <>
            <b className="hpn">{Math.ceil(fight.hp[side])}</b>
            <small>/ {fight.maxHp[side]}</small>
          </>
        )}
        {armorOf(side) > 0 && <b className="armor-text">+{armorOf(side)}</b>}
      </>
    )
    const chargeEl =
      pull !== undefined ? (
        <span className={`hp-charge slowing ${pull >= 1 ? 'full' : pull * LOB_PULL_MS >= LOB_MIN_MS ? 'on' : ''}`} style={{ '--c': glow, '--pull': pull } as React.CSSProperties}>
          {/* What the hold is worth so far (combat.ts lobDmg), once it's long enough to count. */}
          <span className="w-full">{pull * LOB_PULL_MS >= LOB_MIN_MS ? `${lobDmg(lobK(pull * LOB_PULL_MS)).toFixed(1)}× damage` : 'Super'}</span>
          <span className="w-slow">{pull * LOB_PULL_MS >= LOB_MIN_MS ? `${lobDmg(lobK(pull * LOB_PULL_MS)).toFixed(1)}×` : 'Super'}</span>
          <SlowFill pull={pull} />
        </span>
      ) : words ? (
        // At the bar's right end (the part that empties first). Three lengths; the bar's width picks one.
        <span className={`hp-charge ${words.len}`} style={{ '--c': glow } as React.CSSProperties}>
          <span className="lab">Charge</span>
          <span className="w-full">{words.full}</span>
          <span className="w-short">{words.short}</span>
          <span className="w-tiny">{words.tiny}</span>
        </span>
      ) : null
    return (
    <div className="fighter">
      {/* Name left, HP number right (Nov 26: out of the bar, so the bar shows only health and the charge). */}
      {chatOf(side) && (
        <p className="chat-bubble quick-chat" key={chatOf(side)!.n}>
          {QUICK_CHAT[chatOf(side)!.line]}
        </p>
      )}
      <div className="fighter-name">
        {/* Dec 4: status icons ride the name row, right-aligned to the bar's end; a long name gives way.
            Name + active charge on this row; HP sits inside the bar; status icons sit directly under the bar. */}
        <span className="name-row">
          {nameIcon(side)}
          <span className="fighter-label" title={name ?? fight.names?.[side]}>{name ?? fight.names?.[side] ?? (side === 'player' ? 'You' : oppName)}</span>
          {chargeEl && <span className="charge3d">{chargeEl}</span>}
        </span>
      </div>
      <div className={`hp-bar ${glow ? 'charged' : ''}`} style={{ '--charge': glow } as React.CSSProperties}>
        <div
          className="hp-fill"
          style={{ width: `${fight.maxHp[side] === Infinity ? 100 : (100 * fight.hp[side]) / fight.maxHp[side]}%`, background: armorOf(side) > 0 ? 'var(--armor-hp)' : teamOf(side) === 'player' ? 'var(--you)' : 'var(--foe)' }}
        />
        <ArmorBar hp={fight.hp[side]} max={fight.maxHp[side]} armor={armorOf(side)} />
        <span className="hp-in">{hpNums}</span>
        {barTag(side) && <span className="hp-out">{barTag(side)}</span>}
        {fight.floats
          .filter((f) => f.side === side)
          .map((f) => (
            <span key={f.id} className={/^[-+]\d/.test(f.text) ? 'float hp-num' : 'float'} style={{ color: f.color }}>
              {f.text}
            </span>
          ))}
      </div>
      <div className="status-slot3d">{fxOn && <StatusRow view={fight} side={side} hand={side === 'player'} max={99} />}</div>
    </div>
    )
  }
  // Team modes.
  const tf = fight as TeamSnapshot
  // The setup countdown before an online fight (Nov 28): shown on your side, with your camera's state.
  const setupOn = net && !fight.running && lobby?.phase === 'countdown'
  const camBlocked = status.startsWith("Couldn't") && !DEBUG
  const camReady = status === '' || DEBUG // ?debug (dev only): play without a camera
  const online2 = net && fight.fighters.length > 2 // an online team match (1v2, 2v1, 2v2)
  const isTeam = ((mode === 'dummy' || mode === 'tutorial') && twoFoes) || online2
  // The counter hint goes over each dummy's head. Keyed by its text, so the arena only hears about changes.
  const hintList = (isTeam ? ['enemy', 'enemy2'] : ['enemy']).map((id) => [id, counterHint(fight, id, isTeam ? tf.casts?.[id] ?? null : fight.enemyCast, mode === 'dummy' && aids.hint)] as const)
  const hintKey = hintList.map(([id, h]) => `${id}:${h?.text ?? ''}`).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hints3d = useMemo(() => Object.fromEntries(hintList.filter(([, h]) => h)) as Record<Fid, { text: string; color: string }>, [hintKey])
  const parryTimer = mode === 'dummy' ? aids.parryTimer : mode === 'tutorial' || isTeam // the parry rings (and Too early / Too late on a miss)
  parryTimerRef.current = parryTimer
  const foes = isTeam ? fight.fighters.filter((f) => f.team === 'enemy').map((f) => f.id) : []
  const allies = isTeam ? fight.fighters.filter((f) => f.team === 'player' && f.id !== 'player').map((f) => f.id) : []
  sidesRef.current = { foes, allies }
  aimOnRef.current = foes.length >= 2 || allies.length > 0
  const nameOf = (id: Fid) => {
    const real = fight.names?.[id]
    if (real) return real // online: their actual name (Nov 28), yours too
    if (id === 'player') return 'You'
    if (id.startsWith('ally')) return 'Teammate'
    if (!online2) return id === 'enemy' ? 'Left dummy' : 'Right dummy'
    return foes.length < 2 ? 'Opponent' : id === 'enemy' ? 'Left foe' : 'Right foe'
  }
  const myR = fight.ready.player
  /** Where your ready spell would go. Online, worked out here the same way the server does (minus "who
   *  hit you last"): your zone's foe, else the foe with the least HP; heals go by zone (you or your teammate). */
  const targetFor = (el: string, shape: string): Fid | null => {
    if (!online2) return team.targetFor(el, shape)
    const alive = (id: Fid) => fight.hp[id] > 0
    if (el === 'A' && shape !== COUNTER) {
      const zt = zoneTarget(aimZone, el, shape) // with a teammate: your side you, the other side them
      if (zt && alive(zt)) return zt
      const share = (id: Fid) => (fight.maxHp[id] === Infinity ? 1 : fight.hp[id] / fight.maxHp[id])
      return ['player', ...allies].filter(alive).sort((a, b) => share(a) - share(b))[0] ?? 'player'
    }
    const z = foes.length >= 2 ? zoneTarget(aimZone, el, shape) : null
    if (z && alive(z)) return z
    return foes.filter(alive).sort((a, b) => fight.hp[a] - fight.hp[b])[0] ?? null
  }
  const myTarget = isTeam && myR ? targetFor(myR.el, myR.shape) : null
  aim3d.current = myTarget
  // What each aim zone does right now (shown on your camera while a spell is ready).
  const zoneLabel = (z: Zone) => {
    if (!myR) return ''
    const t = zoneTarget(z, myR.el, myR.shape)
    return t ? nameOf(t) : nameOf(myTarget ?? 'player')
  }
  const signLeft = drawHand === 'right'
  // Where your signing hand picks who a spell goes to (over your camera box).
  const aimZones =
    isTeam && myR && fight.running && zoneTarget('left', myR.el, myR.shape) !== null ? (
      <div className="aim-zones" style={{ '--aim': chargeInfo(myR.el).color, gridTemplateColumns: signLeft ? '1fr 2fr' : '2fr 1fr' } as React.CSSProperties}>
        {(['left', 'right'] as Zone[]).map((z) => (
          <div key={z} className={z === aimZone ? 'on' : ''}>
            {/* "Left dummy" is just "Left" where the side is too narrow for both words. */}
            <span>
              {zoneLabel(z).replace(/ (dummy|foe)$/, '')}
              {/ (dummy|foe)$/.test(zoneLabel(z)) && <em> {zoneLabel(z).split(' ').pop()}</em>}
            </span>
          </div>
        ))}
      </div>
    ) : null
  const result = fight.over ? (fight.over === 'player' ? 'Victory' : 'Defeat') : null
  // The result goes across the middle of the arena (it's about you, not the enemy's half).
  // Practice: the result shows for a moment, then you're back in the tower (it doesn't linger over the floors).
  if ((fight.over ?? null) !== lastOver.current) {
    if (fight.over) practiceOverAt.current = clock
    if (fight.over && mode === 'practice') queueMicrotask(() => setReview(true))
    // A Tower wizard beaten: saved (your account, or this browser), and their portrait unlocks.
    if (fight.over === 'player' && mode === 'practice') queueMicrotask(() => void markBeaten(difficulty))
    lastOver.current = fight.over ?? null
  }
  const floorIdx = LADDER.findIndex((b) => b.id === difficulty)
  const nextFloor = fight.over === 'player' && floorIdx >= 0 && floorIdx < LADDER.length - 1 ? LADDER[floorIdx + 1].id : null
  const showResult = !!result && (mode === 'practice' ? review && !countdownEnds && !waitCam : net && lobby?.phase === 'over' && goneAt !== overAt.current)
  useEffect(() => {
    setCamPaused(showResult)
    if (showResult) setStatus('Starting camera…') // not ready again until it reopens
  }, [showResult])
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
  // The result's picture, taken once as it comes up: who fought, in what they wore, on the map they fought on.
  const podium = useRef<Podium | null>(null)
  if (!showResult) podium.current = null
  else if (!podium.current) {
    const looks = match.current.looks
    const stand = (id: Fid, i: number): Standing => ({
      id,
      name: mode === 'practice' && id === 'enemy' ? oppName : nameOf(id),
      who: id === 'player' ? loadMyLook() : mode === 'practice' ? difficulty : looks[id] ?? PRESETS[ELEMS[(i + 2) % ELEMS.length]],
    })
    const ids: Fid[] = fight.fighters.map((f) => f.id)
    const mine = (id: Fid) => id === 'player' || id.startsWith('ally')
    podium.current = { map: net ? match.current.map : solo.current.map, won: fight.over === 'player', you: ids.filter(mine).map(stand), foes: ids.filter((id) => !mine(id)).map(stand) }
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

  return (
    <main className="page duel-page">
      {!three && (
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

      {showLobby &&
        (lobby ? (
          <LobbyScreen lobby={lobby} joinCode={joinCode} setJoinCode={setJoinCode} arena={online.current} onReconnect={goOnline} onHome={goHome} onSignIn={onAccount ? signIn : undefined} onFind={findMatch} />
        ) : (
          // Dec 5: no loader and no arena while it connects: the Play page itself shows at once.
          <PlayMenu arena={online.current} joinCode={joinCode} setJoinCode={setJoinCode} onSignIn={onAccount ? signIn : undefined} queue={QUEUE_OFF} onFind={findMatch} party={null} onHome={goHome} />
        ))}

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
        </section>
      )}

      <section className="duel three">
        <GpuNotice storeKey={FIGHT_KEY} className="gpu-fight" />
        {netFight && lobby && <OnlineNotice lobby={lobby} clock={clock} />}
        {three && <Arena3DView fightRef={fightRef} inkRef={ink3d} kickRef={kick3d} aimRef={aim3d} key={netFight ? `net${match.current.n}` : 'solo'} team={netFight ? match.current.foes > 1 : isTeam} ally={netFight && match.current.ally} map={netFight ? match.current.map : mode === 'practice' ? solo.current.map : undefined} asleep={covered} looks={netFight ? match.current.looks : undefined} bot={mode === 'practice' ? difficulty : mode === 'dummy' || mode === 'tutorial' ? 'dummy' : undefined} parryCue={parryTimer} hints={hints3d} />}
        <div className="duel-side you" ref={youRef} data-fid="player">
          <div className="camera">
            <video ref={videoRef} playsInline muted />
            {/* Dec 4: while the camera starts, a dark filler with the L sign (no flash of the old background). */}
            {camOn && !camReady && <div className="cam-loading" aria-hidden="true"><i className="cam-sign" /></div>}
            <canvas ref={canvasRef} />
            {aimZones}
          </div>
          {/* Your teammate's frame under yours, like the foes' stack across from it. */}
          {allies.length > 0 && (
            <div className="foes3d allies3d">
              {allies.map((id) => (
                <div key={id} className="side-hud" data-fid={id}>
                  {fighterHead(id, nameOf(id))}
                </div>
              ))}
            </div>
          )}
          <div className="side-hud">
            {fighterHead('player')}
          </div>
          {!camOn && mode !== 'online' ? (
            <div className="cam-gate">
              {/* Dec 4: the L hand sign in place of a camera icon */}
              <i className="cam-sign" aria-hidden="true" />
              <b>Turn on your camera</b>
              <p>You cast spells with your hands, so this needs your camera. Your video stays on your device. It's never saved or shown to anyone.</p>
              <button onClick={turnOnCamera}>Turn on camera</button>
            </div>
          ) : setupOn ? null : (
            status && <p className="status side-status">{status}</p>
          )}
          {/* Every online match (Nov 27, Custom too Nov 28): a 20 s setup, on your own side (it's your camera it
              waits for, and its problems show here). Try a sign or a line meanwhile (white, counts for nothing);
              Ready (once the camera runs) cuts it to 3 s when everyone has pressed it. */}
          {setupOn && (
            <div className="setup-overlay">
              <div className="setup-card">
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
                    {camBlocked && <small className="setup-help">{browserProblem() ?? 'Allow the camera for this site in your browser, then reload.'}</small>}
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
          {/* 3D power bar: compact single row docked at the bottom, away from the health bars so both sides stay consistent. */}
          {three && fxOn && (
            <div className="power-dock">
              {mode === 'dummy' && (
                <span className="dealt-line dealt3d-mob" title="Total damage you've dealt since the last reset">
                  Your damage <b>{fight.dealt.player}</b>
                </span>
              )}
              <PowerChips cls={cls} out={fight.familiars.player} power={fight.power?.player ?? {}} charging={fight.ready.player?.el ?? fight.charge.player ?? null} shape={fight.ready.player?.shape ?? null} />
            </div>
          )}
          {/* 3D controls: all buttons grouped in the bottom-right corner with Your damage on top; folds behind
              one button when narrow, which stays in the corner and opens the list above it. */}
          {three && (
            <div className={`controls3d${dockOpen ? ' open' : ''}${mode === 'dummy' ? '' : ' solo'}`}>
              {mode === 'dummy' && (
                <span className="dealt-line dealt3d" title="Total damage you've dealt since the last reset">
                  Your damage <b>{fight.dealt.player}</b>
                </span>
              )}
              <div className="controls3d-row">
                <div className="controls3d-btns">
                  {mode === 'dummy' && (
                    <>
                      <button className={`small icon-btn ${dummyAttacks ? 'btn-stop' : 'btn-go'}`} aria-label={dummyAttacks ? 'Pause attacks' : 'Start attacks'} title={dummyAttacks ? 'Pause the dummy' : 'Dummy attacks'} onClick={() => setDummyAttacks(!dummyAttacks)} disabled={!dummyPool.length && !(twoFoes && dummyPool2.length) && !dummyAttacks}>
                        <Icon d={dummyAttacks ? 'M7 5h3v14H7z M14 5h3v14h-3z' : 'M8 5v14l11-7z'} />
                      </button>
                      <button className="small icon-btn btn-reset" onClick={() => arena.current.reset?.()} aria-label="Reset" title="Reset">
                        <Icon d={RESET} />
                      </button>
                      <button className="small icon-btn" onClick={() => { setDockOpen(false); setMenu('dummy') }} aria-label="Dummy settings" title="Dummy settings">
                        <Icon d={GEAR} />
                      </button>
                    </>
                  )}
                  {netFight && lobby && <ForfeitButton lobby={lobby} arena={online.current} onForfeit={askForfeit} />}
                  {/* Bot and online fights: only the menu, which holds Home (leaving mid-fight asks first). */}
                  {mode !== 'practice' && !netFight && <button className="small icon-btn home-btn" onClick={goHome} title="Home" aria-label="Home">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 11.5 12 5l8 6.5M6.5 10v9h4v-5h3v5h4v-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>}
                  <button className="small icon-btn menu-btn" onClick={() => { setDockOpen(false); setMenu('main') }} title="Menu (Esc)" aria-label="Menu">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
                <button
                  className="small icon-btn controls3d-toggle"
                  onClick={() => setDockOpen((o) => !o)}
                  aria-expanded={dockOpen}
                  aria-label={dockOpen ? 'Close controls' : 'Controls'}
                  title={dockOpen ? 'Close controls' : 'Controls'}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {/* One arrow, flipped while open (CSS): the same button opens and closes the list. */}
                    <path d="M5.5 15 12 8.5l6.5 6.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="duel-side opp" ref={oppRef}>
          {/* 3D team fights (Dec 12): every foe's frame stacked top-right, matching your frame's layout. */}
          {isTeam && (
            <div className="foes3d">
              {foes.map((id) => (
                <div key={id} className="side-hud" data-fid={id}>
                  {fighterHead(id, nameOf(id))}
                </div>
              ))}
            </div>
          )}
          {!isTeam && <div className="side-hud">
            {fighterHead('enemy')}
            {mode === 'practice' && bubble && (
              <p className="chat-bubble" key={bubble.n}>
                {bubble.text}
              </p>
            )}
          </div>}
        </div>

        {/* The tutorial's card, above your camera; it waits for the camera, which every step uses. */}
        {mode === 'tutorial' && camOn && <Tutorial fight={fight} drawHand={drawHand} onTry={tutorialTry} handsRef={handsSeen} />}
        {lesson && camOn && <Tutorial lesson={cls} summoner={cls === 'summoner'} fight={fight} drawHand={drawHand} onTry={lessonTry} handsRef={handsSeen} onClose={endLesson} />}
        {/* Between bot fights: the Bots page over the whole screen (your camera warms up behind it). */}
        {mode === 'practice' && !botFight && (
          <Tower
            value={difficulty}
            onPick={setDifficulty}
            start={waitCam ? (camBlocked ? 'blocked' : 'cam') : 'go'}
            onStart={onStartBattle}
            help={waitCam && camBlocked ? browserProblem() ?? 'Allow the camera for this site in your browser, then reload.' : undefined}
          />
        )}
        {showResult && (
          <Results
            podium={podium.current!}
            rated={net && lobby?.rated ? lobby.rated : null}
            stats={{ cast: matchStats.current.cast, parries: matchStats.current.parries, damage: fight.dealt.player }}
            left={{ label: 'Home', onClick: goHome }}
            main={
              mode === 'practice'
                ? nextFloor
                  ? { label: 'Next floor', onClick: () => { setDifficulty(nextFloor); startPractice() } }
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
          <div className="menu-card pause-menu dm" onClick={(e) => e.stopPropagation()} ref={keepMenuScroll} onScroll={(e) => (menuScroll.current = e.currentTarget.scrollTop)}>
            <b className="leave-title pm-title">Menu</b>
            {/* Equal tiles, icon over a word (Nov 25): Resume first and green; leaving ones red. Up top (Nov 26),
                so a phone never has to scroll to reach them; the settings below scroll. */}
            <div className="pm-tiles">
              <button className="pm-tile go" onClick={() => setMenu(null)}>
                <Icon d="M8 5v14l11-7z" />
                Resume
              </button>
              {mode !== 'tutorial' && (
                <button className="pm-tile" onClick={() => setMenu('help')}>
                  <Icon d={BOOK} />
                  Spellbook
                </button>
              )}
              {mode === 'practice' && fight.running && (
                <button
                  className="pm-tile stop"
                  onClick={() => {
                    practice.current.stop()
                    setMenu(null)
                  }}
                >
                  <Icon d="M6 6h12v12H6z" />
                  End match
                </button>
              )}
              {net && lobby?.code && (
                <button className="pm-tile" onClick={() => setMenu('chat')}>
                  <Icon d="M4 5h16v11H9l-5 4z" />
                  Quick chat
                </button>
              )}
              <button className="pm-tile stop" onClick={() => (inRoom || inPracticeMatch ? setMenu('leave') : goHome())}>
                <Icon d="M3 11l9-8 9 8 M5 9v12h5v-6h4v6h5V9" />
                Home
              </button>
            </div>
            <HintLine />
            <SlabSection title="Controls" startOpen>
              <SlabChoice label="Draw with" value={drawHand} options={[{ v: 'left', name: 'Left' }, { v: 'right', name: 'Right' }]} onChange={(h) => (h !== drawHand ? swapDrawHand() : undefined)} />
              <PushSlab />
              <SignDelaySlab />
            </SlabSection>
            <SlabSection title="Display">
              <SpellTrailsSlab />
              <GpuTipSlab />
            </SlabSection>
            <SlabSection title="Sound">
              <VolumeSlab />
              {mode === 'practice' && (
                <SlabChoice
                  label="Chatter"
                  value={chatter ? 'on' : 'off'}
                  options={[{ v: 'off', name: 'Off' }, { v: 'on', name: 'On' }]}
                  onChange={(v) => {
                    const on = v === 'on'
                    saveChatter(on)
                    setChatter(on)
                    if (!on) setBubble(null)
                  }}
                />
              )}
            </SlabSection>
          </div>
        </div>
      )}
      {menu === 'dummy' && (
        <div className="menu-overlay" onClick={() => setMenu(null)}>
          <div className="menu-card dm-card" onClick={(e) => e.stopPropagation()}>
            <DummyMenu cls={cls} twoFoes={twoFoes} pools={dummyPools} pace={pace} aids={aids} {...menuApi} />
          </div>
        </div>
      )}
      {menu === 'leave' && (
        <div className="menu-overlay" onClick={() => setMenu(null)}>
          <div className="menu-card pause-menu" onClick={(e) => e.stopPropagation()}>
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
          <div className="menu-card pause-menu" onClick={(e) => e.stopPropagation()}>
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
          <div className="menu-card pause-menu" onClick={(e) => e.stopPropagation()}>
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

const CHAT_SHOW_MS = 4000
const CHAT_MUTE_KEY = 'quick-chat-muted'

/** Quick chat lines to pick from (memoized: the fight keeps redrawing the page behind it). */
const QuickChat = memo(function QuickChat({ muted, say, setMuted, onBack }: { muted: boolean; say: (line: number) => void; setMuted: (on: boolean) => void; onBack: () => void }) {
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

/** The Slowing fill (Dec 5): a CSS animation from where the hold was when it showed, so it grows every screen
 *  frame instead of in 25 ms steps. Mounted once per hold. */
function SlowFill({ pull }: { pull: number }) {
  const [at] = useState(pull)
  return <i className="slow-fill" style={{ '--dur': `${LOB_PULL_MS}ms`, '--at': `${-at * LOB_PULL_MS}ms` } as React.CSSProperties} />
}

/** Aegis armor on the health bar: blue after your health; whatever doesn't fit wraps back in from the left. */
function ArmorBar({ hp, max, armor }: { hp: number; max: number; armor: number }) {
  if (armor <= 0) return null
  const m = max === Infinity ? 100 : max
  const start = max === Infinity ? 0 : Math.min(hp, m)
  const end = Math.min(m, start + armor)
  const over = start + armor - m // overflow, wrapped from the left
  return (
    <>
      <div className="armor-fill" style={{ left: `${(100 * start) / m}%`, width: `${(100 * (end - start)) / m}%` }} />
      {over > 0 && <div className="armor-fill over" style={{ left: 0, width: `${(100 * Math.min(over, m)) / m}%` }} />}
    </>
  )
}

/** Your charge's power when below full (an element, or a combo: the average of its two), else null. */

/** Notes for "can't act" moments: the symbol on your hand says it, not the message line. (A fizzle keeps its
 *  line: it says why the drawing failed.) */
const MENU_REDRAW_MS = 250 // while a menu is open, the page behind it redraws at most this often

const SUMMON_ORDER = [...Object.keys(SUMMON_CHARGES), PARRY_POWER]
const POWER_ORDER = [...['F', 'I', 'W', 'E', 'L', 'A', 'U'].filter(elementOn), PARRY_POWER]
/** 3D power bar: compact single row of pills (element letter or shield + number), with three white sparks
 *  when an element is over its effect cutoff. The charging element is outlined and judged against its spell's
 *  cutoff (70% until its shape is known); others spark at 100%. */
function PowerChips({ cls, out, power, charging, shape }: { cls: ClassId; out: FamiliarView[]; power: Record<string, number> | undefined; charging: string | null; shape: string | null }) {
  if (!power) return null
  return (
    <div className="power-bar3d" aria-label="Element power">
      {(cls === 'summoner' ? SUMMON_ORDER : cls === 'enchanter' ? [...Object.keys(ENCHANTER_CHARGES), PARRY_POWER] : POWER_ORDER).map((e) => {
        const v = Math.round(power[e] ?? 100)
        const cur = e === charging
        const cut = cur ? (shape ? effectCut(e, shape) : 0.7) * 100 : 100
        return (
          <span key={e} className={`${cur ? 'cur' : ''} ${out?.some((f) => f.id === e) ? 'out' : ''}`} title={e === PARRY_POWER ? 'Parry' : chargeInfo(e).name} style={{ '--el': e === PARRY_POWER ? '#e8f2ff' : chargeInfo(e).color } as React.CSSProperties}>
            {e === PARRY_POWER ? (
              <svg className="power-shield" viewBox="0 0 24 24" aria-label="Parry">
                <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z" />
              </svg>
            ) : (
              <img className="power-sign" src={signImg(e)} alt={chargeInfo(e).name} />
            )}
            <i className="pv">{v}</i>
            {v >= cut - 0.5 && (
              <em aria-label="Full effect">
                <q />
                <q />
                <q />
              </em>
            )}
          </span>
        )
      })}
    </div>
  )
}

/** A fighter's charge as words for their health bar, in three lengths (the bar's width picks one):
 *  an element is its name; a combo always shows its elements: "Sunfire: Angelic + Fire", then
 *  "Sunfire: A + F", then "Sunfire: A+F" (a long name cut to its first word). While mixing: just the elements. */
function chargeWords(el: string | null, mix: string[]): { full: string; short: string; tiny: string; len: string } | null {
  if (!el) return null
  const one = (w: string) => ({ full: w, short: w, tiny: w, len: '' })
  if (el === '?') return one('Hidden')
  const parts = el === COMBO ? mix : COMBO_MIX[el]
  if (!parts) return one(chargeInfo(el).name)
  if (!parts.length) return one('Combo')
  const name = el === COMBO ? '' : `${chargeInfo(el).name}: `
  const full = name + parts.map((e) => ELEMENTS[e].name).join(' + ')
  const short = name + parts.join(' + ')
  // The narrowest bars (Nov 28: the compact frame, 2v2 cards): one word for the two-word combos.
  const TINY: Record<string, string> = { glacier: 'Glacier', thermal: 'Thermal' }
  const tiny = (el === COMBO ? '' : `${TINY[el] ?? chargeInfo(el).name}: `) + parts.join('+')
  const len = full.length >= 24 ? 'len-l' : full.length >= 20 ? 'len-m' : full.length >= 15 ? 'len-s' : ''
  return { full, short, tiny, len: `combo ${len}` }
}

/** What beats what a fighter is charging or casting (Training's counter hint, or a practice bot's intro hint).
 *  Hidden while they're silenced or shrouded. Shown over the fighter's head. */
function counterHint(fight: Snapshot, id: Fid, c: Snapshot['enemyCast'] | null | undefined, show: boolean): { text: string; color: string } | null {
  const silenced = fight.running && fight.silenced[id] > 0
  if (!COUNTERS_ON || silenced || fight.shroud[id] > 0) return null
  const el = fight.charge[id] ?? (c && c.el !== '?' ? c.el : null)
  // An element: the one that beats it. A locked combo: C + the two that beat its mix.
  const dummyHint = !show ? null : el && el in COMBO_MIX ? mixCounter(COMBO_MIX[el].map(beaterOf)) : c && c.el in BEATS ? beaterOf(c.el) : null
  const hint = dummyHint ?? (id === 'enemy' ? fight.hint ?? null : null)
  if (!hint) return null
  return {
    text: isMixCounter(hint) ? `Counter with C, ${ELEMENTS[hint[1]].name}, ${ELEMENTS[hint[2]].name}` : `Counter with ${ELEMENTS[hint].name}`,
    color: chargeInfo(hint).color,
  }
}


/** Online lobby: a page of its own. Enter or create a room code; in a room, the two teams, HP (the host
 *  sets it) and Ready. Covers the arena until the countdown starts. */
function LobbyScreen(props: {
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
  const homeRef = useRef(onHome) // a steady callback, so the memoized room doesn't redraw with the page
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
    case 'connecting': // Dec 4: the Play page shows at once while it connects (no flash of the old card)
    case 'menu':
      // Play: Casual, Ranked, Custom (Duel's join/create lives in Custom).
      // The Play menu is its own full page (Dec 4 redesign); notices show under it.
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
        {<b className="lobby-title">{lobby.ranked ? 'Ranked match' : lobby.quick ? 'Casual match' : 'Custom game'}</b>}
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

const TOAST_MS = 4000 // an online notice shows this long

/** During a match: the room code and Forfeit in the corner by Esc, and notices as a small toast. */
function OnlineNotice({ lobby, clock }: { lobby: LobbyInfo; clock: number }) {
  const f = lobby.forfeit
  // The card of whoever dropped shows the countdown, so this is a heads-up that fades. A teammate's forfeit
  // vote and a paused fight stay up: they need you or explain a frozen screen.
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

const CLASS_TILES: { id: ClassId; name: string; icon: ReactNode }[] = [
  { id: 'elementalist', name: 'Elementalist', icon: <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" /> },
  { id: 'summoner', name: 'Summoner', icon: <g><circle cx="6" cy="9" r="2.2" /><circle cx="10" cy="5" r="2.2" /><circle cx="14" cy="5" r="2.2" /><circle cx="18" cy="9" r="2.2" /><path d="M12 10c3 0 6 4 6 7 0 2-2 3-3.5 3-1.2 0-1.6-.8-2.5-.8s-1.3.8-2.5.8C8 20 6 19 6 17c0-3 3-7 6-7z" /></g> },
  { id: 'enchanter', name: 'Enchanter', icon: <path d="M12 2l2.6 6.6L21 9.5l-5 4.5 1.5 7L12 17.3 6.5 21 8 14 3 9.5l6.4-.9z" /> },
]

/** Forfeit, during an online fight (team fights vote: yours shows the count, and takes it back). */
function ForfeitButton({ lobby, arena, onForfeit }: { lobby: LobbyInfo; arena: OnlineArena | null; onForfeit: () => void }) {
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
/** Training dummy settings: a second enemy on or off, and the spells each enemy casts. */
type Pace = DummyPace
const DummyMenu = memo(function DummyMenu(props: { onLearn: () => void; cls: ClassId; setCls: (c: ClassId) => void; twoFoes: boolean; setTwoFoes: (on: boolean) => void; pools: [string[], string[]]; setPool: (pool: string[], second: boolean) => void; pace: Pace; setPace: (p: Pace) => void; aids: DummyAids; setAids: (a: DummyAids) => void; onDone: () => void }) {
  const { onLearn, cls, setCls, twoFoes, setTwoFoes, pools, setPool, pace, setPace, aids, setAids, onDone } = props
  // What the cast time % means: the default times (charge + draw + ready) for a light, heavy and signature spell.
  const total = (el: string, shape: string, pct = pace.castPct) => {
    const sp = dummyTimes(el, shape, pct / 100)
    return (sp.chargeMs + sp.drawMs + sp.readyMs) / 1000
  }
  // Match a wizard: every spell set to that wizard's cast time (an estimate for spells it never uses); '' = default.
  const applyWizard = (id: string) => {
    if (!id) return setPace({ ...pace, spellPct: {}, template: null, castPct: 100 })
    const spellPct = Object.fromEntries(
      ALL_DUMMY_SPELLS.map((k) => {
        const [el, sh] = k.split(':')
        const pct = (wizardCastMs(id as Difficulty, el, sh) / (total(el, sh, 100) * 1000)) * 100
        return [k, Math.min(SPELL_PCT.max, Math.max(SPELL_PCT.min, Math.round(pct)))]
      }),
    )
    setPace({ ...pace, spellPct, template: id, castPct: 100 })
  }
  // One spell's own speed (from the edit button on its card); null = back to default.
  const setSpellPct = (k: string, pct: number | null) => {
    const spellPct = { ...pace.spellPct }
    if (pct === null) delete spellPct[k]
    else spellPct[k] = Math.min(SPELL_PCT.max, Math.max(SPELL_PCT.min, Math.round(pct * 10) / 10))
    setPace({ ...pace, spellPct, template: null })
  }
  const [which, setWhich] = useState(0)
  const second = twoFoes && which === 1
  const pool = pools[second ? 1 : 0]
  const gap = (ms: number) => `${(ms / 1000).toFixed(ms % 1000 ? 2 : 0).replace(/0$/, '')} s`
  // Cast speed as a multiplier (0.5× to 2× in 0.25 steps); castPct stays the share of the default cast time.
  const speedPct = Math.round(10000 / pace.castPct / 25) * 25
  return (
    <div className="dm dz">
      <header className="dm-head">
        <b className="leave-title">Dummy settings</b>
      </header>
      <div className="dm-body">
        <h3 className="dz-h">You</h3>
        <div className="dz-rows">
          <div className="dz-cls">
            {CLASS_TILES.map(t => (
              <button key={t.id} className={cls === t.id ? 'on' : ''} onClick={() => setCls(t.id)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{t.icon}</svg>
                <span>{t.name}</span>
              </button>
            ))}
          </div>
          <div className="dz-r">
            <span className="dz-n">{cls === 'summoner' ? 'Learn the Summoner' : cls === 'enchanter' ? 'Learn the Enchanter' : 'Learn Elementalist moves'}</span>
            <span className="dz-seg">
              <button className="on" onClick={onLearn}>Start</button>
            </span>
          </div>
        </div>
        <h3 className="dz-h">Behavior</h3>
        <div className="dz-rows">
          <label className="dz-r">
            <span className="dz-n">Match a wizard</span>
            <select className="dz-v dz-pick" value={pace.template ?? ''} onChange={(e) => applyWizard(e.target.value)}>
              <option value="">{Object.keys(pace.spellPct).length ? 'Custom' : 'Default speeds'}</option>
              {LADDER.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <StepRow label="Cast time" value={speedPct} min={CAST_PCT.min} max={CAST_PCT.max} step={25} show={`${speedPct / 100}×`} lo="Slow" hi="Fast" onChange={(v) => setPace({ ...pace, castPct: 10000 / v })} />
          <StepRow label="Rest" value={pace.gapMs} min={GAP_MS.min} max={GAP_MS.max} step={250} show={gap(pace.gapMs)} lo="Relentless" hi="Relaxed" onChange={(v) => setPace({ ...pace, gapMs: v })} />
          <StepRow label="Parry chance" value={pace.parryPct} min={0} max={100} step={5} show={`${pace.parryPct}%`} lo="Never" hi="Always" onChange={(v) => setPace({ ...pace, parryPct: v })} />
          <StepRow label="Supers" value={pace.pullPct ?? 0} min={0} max={100} step={5} show={`${pace.pullPct ?? 0}%`} lo="Never" hi="Always" onChange={(v) => setPace({ ...pace, pullPct: v })} />
          {(pace.pullPct ?? 0) > 0 && (
            // Lob hold: Random (the far left) or a fixed hold for every Lob, to drill one speed.
            <StepRow label="Super hold" value={pace.pullMs || LOB_MIN_MS - 50} min={LOB_MIN_MS - 50} max={LOB_PULL_MS} step={50} show={pace.pullMs ? `${pace.pullMs / 1000} s` : 'Random'} lo="Random" hi={`${LOB_PULL_MS / 1000} s`} onChange={(v) => setPace({ ...pace, pullMs: v < LOB_MIN_MS ? 0 : v })} />
          )}
        </div>
        <h3 className="dz-h">Help</h3>
        <div className="dz-rows">
          {COUNTERS_ON && <SwitchRow label="Counter hint" on={aids.hint} onChange={(on) => setAids({ ...aids, hint: on })} />}
          <SwitchRow label="Parry timer" on={aids.parryTimer} onChange={(on) => setAids({ ...aids, parryTimer: on })} />
        </div>
        <h3 className="dz-h">Dummies</h3>
        <div className="dz-rows">
          <SwitchRow label="How many" on={twoFoes} onChange={setTwoFoes} off="One" onLabel="Two" />
          {twoFoes && <SwitchRow label="Editing spells of" on={which === 1} onChange={(on) => setWhich(on ? 1 : 0)} off="Left" onLabel="Right" />}
        </div>
        <h3 className="dz-h">
          Spells{twoFoes ? ` (${which ? 'right' : 'left'} dummy)` : ''}
        </h3>
        <DummySpells key={second ? 2 : 1} pool={pool} onChange={(p) => setPool(p, second)} spellPct={pace.spellPct} allPct={pace.castPct} onSpellPct={setSpellPct} />
      </div>
      <footer className="dm-foot">
        <span className="dm-count">
          <b>{pool.length}</b> of {ALL_DUMMY_SPELLS.length} spells on
        </span>
        <span className="dm-seg" role="group" aria-label="Select spells">
          <button onClick={() => setPool(ALL_DUMMY_SPELLS, second)}>All</button>
          <button onClick={() => setPool([], second)}>None</button>
        </span>
        <button className="dm-done" onClick={onDone}>
          Done
        </button>
      </footer>
    </div>
  )
})

/** A dummy setting on one line (Dec 4 mockup): name, a thin slider, the value in a box. The end words show on hover. */
function StepRow(props: { label: string; value: number; min: number; max: number; step: number; show: string; lo: string; hi: string; onChange: (v: number) => void }) {
  const { label, value, min, max, step, show, lo, hi, onChange } = props
  return (
    <label className="dz-r" title={`${lo} to ${hi}`}>
      <span className="dz-n">{label}</span>
      <input className="dz-range" type="range" min={min} max={max} step={step} value={value} style={{ '--f': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value))))} />
      <span className="dz-v">{show}</span>
    </label>
  )
}

/** An Off / On (or any two-choice) switch on one line, the choices small on the right. */
function SwitchRow({ label, on, onChange, off = 'Off', onLabel = 'On' }: { label: string; on: boolean; onChange: (on: boolean) => void; off?: string; onLabel?: string }) {
  return (
    <div className="dz-r">
      <span className="dz-n">{label}</span>
      <span className="dz-seg" role="group" aria-label={label}>
        <button className={on ? '' : 'on'} aria-pressed={!on} onClick={() => onChange(false)}>{off}</button>
        <button className={on ? 'on' : ''} aria-pressed={on} onClick={() => onChange(true)}>{onLabel}</button>
      </span>
    </div>
  )
}
