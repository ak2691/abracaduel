// Player settings saved between visits (home Settings panel and the in-game Esc menu).
import type { ClassId } from './classes'
import { DUMMY_MOVES } from './dummyKits'
import type { Hand } from './recognition'
import { SIGNATURE } from './spells'

export const DRAW_HAND_KEY = 'spells-draw-hand'
export function loadDrawHand(): Hand {
  try {
    const v = localStorage.getItem(DRAW_HAND_KEY)
    if (v === 'left' || v === 'right') return v
  } catch {
    /* fall through */
  }
  return 'right' // most players are right-handed: the right hand draws, the left signs
}

// Sign delay: how long a letter (or open hand) must be held before it counts. 0 = instant; players who
// get misreads while moving between letters can add up to 100 ms. Read live every frame.
export const SIGN_DELAY_KEY = 'spells-sign-delay'
export const SIGN_DELAY_MAX = 100
const clampDelay = (v: number) => Math.min(SIGN_DELAY_MAX, Math.max(0, Math.round(v / 10) * 10))
let signDelay = (() => {
  try {
    return clampDelay(Number(localStorage.getItem(SIGN_DELAY_KEY)) || 0)
  } catch {
    return 0
  }
})()
export const getSignDelay = () => signDelay
export function setSignDelay(v: number) {
  signDelay = clampDelay(v)
  try {
    localStorage.setItem(SIGN_DELAY_KEY, String(signDelay))
  } catch {
    /* not saved */
  }
}

// Push sensitivity: how much the hand must grow on screen (move toward the camera) to throw or parry.
// Lower = a smaller push counts (less effort, but leaning in can set it off). Read live every frame.
export const PUSH_KEY = 'spells-push'
// Stored as a growth ratio (1.2 = the hand looks 20% bigger). Players set it as a whole percent, 1 to 100.
export const PUSH_MIN = 1
export const PUSH_MAX = 100
export const PUSH_DEFAULT = 1.2
const clampPush = (g: number) => 1 + Math.min(PUSH_MAX, Math.max(PUSH_MIN, Math.round((g - 1) * 100))) / 100
let push = (() => {
  try {
    const v = Number(localStorage.getItem(PUSH_KEY))
    return v > 1 ? clampPush(v) : PUSH_DEFAULT
  } catch {
    return PUSH_DEFAULT
  }
})()
export const getPushGrowth = () => push
export function setPushGrowth(v: number) {
  push = clampPush(v)
  try {
    localStorage.setItem(PUSH_KEY, String(push))
  } catch {
    /* not saved */
  }
}


// Dec 17: an on-screen frame counter in fights. 'fps': just the frame rate; 'full': where the time goes
// (page, hand tracking). ?fps in the address still forces 'full' (perfStats.ts).
export type FpsSetting = 'off' | 'fps' | 'full'
export const FPS_KEY = 'spells-fps'
export function loadFpsSetting(): FpsSetting {
  try {
    const v = localStorage.getItem(FPS_KEY)
    return v === 'fps' || v === 'full' ? v : 'off'
  } catch {
    return 'off'
  }
}
export function saveFpsSetting(v: FpsSetting) {
  try {
    localStorage.setItem(FPS_KEY, v)
  } catch {
    /* not saved */
  }
}

// Training dummy: which moves it may use when attacking (dummyKits.ts), saved for each class.
export const DUMMY_POOL_KEY = 'spells-dummy-pool'
export const ALL_DUMMY_SPELLS = DUMMY_MOVES.elementalist
/** The Elementalist's list keeps its old name, so saved choices carry over. */
const poolKey = (key: string, cls: ClassId) => (cls === 'elementalist' ? key : `${key}-${cls}`)
/** Training's bots, each with its own class, spells and pace: dummy 1, dummy 2, your teammate. */
export const BOT_POOL_KEYS = [DUMMY_POOL_KEY, 'spells-dummy-pool-2', 'spells-dummy-pool-ally']
export const DUMMY_TWO_KEY = 'spells-dummy-two' // '1' = a second enemy
export const DUMMY_ALLY_KEY = 'spells-dummy-ally' // '1' = a teammate dummy too (Dec 16)
export function loadDummyPool(key = DUMMY_POOL_KEY, cls: ClassId = 'elementalist'): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(poolKey(key, cls)) ?? 'null')
    if (Array.isArray(v) && cls !== 'elementalist') return DUMMY_MOVES[cls].filter((x) => v.includes(x))
    if (Array.isArray(v)) {
      // Older saves used "F:signature" (the element's signature shape) and had no Angelic or Unholy: those start on.
      const old = v.some((x) => typeof x === 'string' && x.endsWith(':signature'))
      // Angelic became Angelic (Nov 25): saved "H:star" is now "A:star".
      const pool = v.map((x) => (typeof x === 'string' && x.endsWith(':signature') ? `${x[0]}:${SIGNATURE[x[0]]}` : typeof x === 'string' && x.startsWith('H:') ? `A:${x.slice(2)}` : x))
      if (old) pool.push(...ALL_DUMMY_SPELLS.filter((k) => k[0] === 'A' || k[0] === 'U'))
      return pool.filter((x) => ALL_DUMMY_SPELLS.includes(x))
    }
  } catch {
    /* fall through */
  }
  return DUMMY_MOVES[cls]
}
export function saveDummyPool(pool: string[], key = DUMMY_POOL_KEY, cls: ClassId = 'elementalist') {
  try {
    localStorage.setItem(poolKey(key, cls), JSON.stringify(pool))
  } catch {
    /* not saved */
  }
}
export function loadDummyTwo() {
  try {
    return localStorage.getItem(DUMMY_TWO_KEY) === '1'
  } catch {
    return false
  }
}
export function saveDummyTwo(on: boolean) {
  try {
    localStorage.setItem(DUMMY_TWO_KEY, on ? '1' : '0')
  } catch {
    /* not saved */
  }
}

// Training dummy pace: cast time as a % of the default, and the time between casts (ms).
const DUMMY_CLASS_KEY = 'spells-dummy-class' // the class you play in Training
export function loadDummyClass(): ClassId {
  try {
    const v = localStorage.getItem(DUMMY_CLASS_KEY)
    return v === 'summoner' || v === 'enchanter' ? v : 'elementalist'
  } catch {
    return 'elementalist'
  }
}
export function saveDummyClass(cls: ClassId) {
  try {
    localStorage.setItem(DUMMY_CLASS_KEY, cls)
  } catch {
    /* not saved */
  }
}

const FOE_CLASS_KEY = 'spells-dummy-foe-class' // each bot's own class (Dec 24)
export type DummyClasses = readonly ClassId[] // in the order of BOT_POOL_KEYS
const asClass = (v: unknown): ClassId => (v === 'summoner' || v === 'enchanter' ? v : 'elementalist')
export function loadFoeClasses(): DummyClasses {
  try {
    const v = JSON.parse(localStorage.getItem(FOE_CLASS_KEY) ?? '[]')
    return [asClass(v?.[0]), asClass(v?.[1]), asClass(v?.[2] ?? v?.[0])] // the teammate used to copy dummy 1
  } catch {
    return ['elementalist', 'elementalist', 'elementalist']
  }
}
export function saveFoeClasses(c: DummyClasses) {
  try {
    localStorage.setItem(FOE_CLASS_KEY, JSON.stringify(c))
  } catch {
    /* not saved */
  }
}

const ONLINE_CLASS_KEY = 'spells-online-class' // the class you queue and join rooms with
export function loadOnlineClass(): ClassId {
  try {
    const v = localStorage.getItem(ONLINE_CLASS_KEY)
    return v === 'summoner' || v === 'enchanter' ? v : 'elementalist'
  } catch {
    return 'elementalist'
  }
}
export function saveOnlineClass(cls: ClassId) {
  try {
    localStorage.setItem(ONLINE_CLASS_KEY, cls)
  } catch {
    /* not saved */
  }
}

const DUMMY_PACE_KEY = 'spells-dummy-pace'
const paceKey = (bot: number) => (bot ? `${DUMMY_PACE_KEY}-${bot + 1}` : DUMMY_PACE_KEY)
export const CAST_PCT = { min: 50, max: 200 }
export const GAP_MS = { min: 500, max: 8000, def: 2600 }
// spellPct (Nov 26): each spell's own speed, % of its default cast ("el:shape" keys; missing = 100). castPct then
// scales every spell on top.
export const SPELL_PCT = { min: 25, max: 300 }
export type DummyPace = { castPct: number; gapMs: number; parryPct: number; pullPct?: number; pullMs?: number; spellPct: Record<string, number> }
const cleanSpellPct = (v: unknown): Record<string, number> =>
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'number').map(([k, x]) => [k, Math.min(SPELL_PCT.max, Math.max(SPELL_PCT.min, x as number))])) : {}
/** `bot`: 0 dummy 1, 1 dummy 2, 2 your teammate. One never set starts with dummy 1's (they all shared it before). */
export function loadDummyPace(bot = 0): DummyPace {
  try {
    const v = JSON.parse(localStorage.getItem(paceKey(bot)) ?? localStorage.getItem(DUMMY_PACE_KEY) ?? 'null')
    if (v && typeof v.castPct === 'number' && typeof v.gapMs === 'number')
      return { castPct: Math.min(CAST_PCT.max, Math.max(CAST_PCT.min, v.castPct)), gapMs: Math.min(GAP_MS.max, Math.max(GAP_MS.min, v.gapMs)), parryPct: typeof v.parryPct === 'number' ? Math.min(100, Math.max(0, v.parryPct)) : 0, pullPct: typeof v.pullPct === 'number' ? Math.min(100, Math.max(0, v.pullPct)) : 0, pullMs: typeof v.pullMs === 'number' && v.pullMs >= 250 ? Math.min(1000, v.pullMs) : 0, spellPct: cleanSpellPct(v.spellPct) }
  } catch {
    /* fall through */
  }
  return { castPct: 100, gapMs: GAP_MS.def, parryPct: 0, spellPct: {} }
}
export function saveDummyPace(p: DummyPace, bot = 0) {
  try {
    localStorage.setItem(paceKey(bot), JSON.stringify(p))
  } catch {
    /* not saved */
  }
}

// Training dummy aid: the parry timing rings.
const DUMMY_AIDS_KEY = 'spells-dummy-aids'
export type DummyAids = { parryTimer: boolean }
export function loadDummyAids(): DummyAids {
  try {
    return { parryTimer: false, ...JSON.parse(localStorage.getItem(DUMMY_AIDS_KEY) ?? '{}') }
  } catch {
    return { parryTimer: false }
  }
}
export function saveDummyAids(a: DummyAids) {
  try {
    localStorage.setItem(DUMMY_AIDS_KEY, JSON.stringify(a))
  } catch {
    /* not saved */
  }
}

export function loadDummyAlly() {
  try {
    return localStorage.getItem(DUMMY_ALLY_KEY) === '1'
  } catch {
    return false
  }
}
export function saveDummyAlly(on: boolean) {
  try {
    localStorage.setItem(DUMMY_ALLY_KEY, on ? '1' : '0')
  } catch {
    /* not saved */
  }
}

const CHAT_MUTE_KEY = 'quick-chat-muted' // '1' = other people's quick chat lines are hidden
export function loadChatMuted() {
  try {
    return localStorage.getItem(CHAT_MUTE_KEY) === '1'
  } catch {
    return false
  }
}
export function saveChatMuted(on: boolean) {
  try {
    localStorage.setItem(CHAT_MUTE_KEY, on ? '1' : '0')
  } catch {
    /* not saved */
  }
}

// Dec 16: the guided basics are done, so the tutorial opens on the Spellbook.
const GUIDE_DONE_KEY = 'spells-guide-done'
export function loadGuideDone() {
  try {
    return localStorage.getItem(GUIDE_DONE_KEY) === '1'
  } catch {
    return false
  }
}
export function saveGuideDone() {
  try {
    localStorage.setItem(GUIDE_DONE_KEY, '1')
  } catch {
    /* not saved */
  }
}

