// Arenas: what the Spells page fights in. The training dummy here and the bots (bots.ts) run in the browser; online
// is a real opponent through the server (online.ts). All give the page the same Snapshot to draw.
import { hideShrouded } from './teamView'
import { Combat, LOB_PULL_MS, LOB_MIN_MS, canLob, type CombatView, type Fid } from './combat'
import { chargeInfo, signsFor, spellName } from './spells'
import { samplePath } from './shapePaths'
import { ENCH, PACK, SUMMON_SHAPE, isFamiliar, isSigilId, type ClassId, type FamiliarView } from './classes'
import type { HandCmd } from './protocol'
import { spiralPoints } from './shapes'

export type { Side } from './combat'

export interface Pt01 {
  x: number
  y: number
}

/** The opponent's spell in progress, as you see it. */
export interface OppCast {
  el: string
  name: string | null // known once their spell is ready
  color: string
  phase: 'charge' | 'draw' | 'ready'
  shape?: string // the readied spell's shape (online), for short labels
  points: Pt01[] // their drawing so far, as fractions of `view`
  // The box the points are in (width / height): a player's visible camera view, or the AI's square. Shown whole.
  view: { aspect: number }
  progress: number | null // 0..1 through the cast (AI only: a real player has no fixed timing)
  pullAt?: number // online: when they started a Lob's pull back (local time)
  pull?: number // 0..1 through a Lob's pull back (training dummies only: online doesn't send it yet)
}

export interface Snapshot extends CombatView {
  enemyCast: OppCast | null
  running: boolean
  conn?: Record<Fid, 'away' | 'left'> // online: fighters whose player is disconnected (seat held) or gone
  awayEnds?: Record<Fid, number> // online: when a disconnected fighter is out for good (performance.now() time)
  names?: Record<Fid, string> // online: each player's name (Nov 28: shown instead of "You" / "Opponent")
}
export interface Arena {
  update(now: number): Snapshot
  /** Everyone else's spell in progress right now, by id. The canvas asks every screen frame (update() runs on a
   *  slower timer), so a drawing shows the frame after its points arrive. Must stay cheap and change nothing. */
  liveCasts(now: number): Record<Fid, OppCast | null>
  /** What your browser recognized. The fight's rules (combat.ts) decide what it does; online,
   *  that happens on the server only. */
  sign(el: string): void // a held letter that is an element
  stroke(points: Pt01[], aspect: number): void // points added since the last call: fractions of your visible (mirrored) view, which is `aspect` wide / tall
  drew(shape: string | null): void // a finished stroke, as recognized (null = not a spell shape)
  cleared(): void // a stroke too short to count
  push(heldMs?: number, snap?: boolean, arc?: boolean): void // a push toward the camera (heldMs: Lob; snap: hand dropped, fast; arc: hand lifted, slow)
  cmd(cmd: HandCmd): void // a class's own hand move: Pack's commands, Enchanter push/pull/drop, a familiar's pulled call, and who it replaces
  pull?(): void // a Lob's pull back started (online: the server times it and shows the opponent)
  pullStart?(): number | null // online: when the server confirmed your pull (your hold ring starts then; null = not yet)
  parry(): void // both hands pushed at once
  uncharge(): void // an open hand held while charged, nothing drawn: drop the charge
  reset?(): void // training dummy: start over
  aim?(target: string | null): void // team fights: who your next throw goes to (null = your default target)
}

const ENEMY_JITTER = 0.2 // +/- share of the gap between casts
const CHARGE_MS = 700
const READY_MS = 500
const LETTER_GAP_MS = 100 // between a combo's letters (C, then its two)
// How long the AI takes to draw each shape: longer shapes take longer, so they're easier to counter.
const DRAW_MS: Record<string, number> = {
  line: 800, // Nov 24: was 600
  h: 2400, // Nov 24: was 1800 (a beginner needs time to read and counter a heavy)
  star: 1800,
  hourglass: 1800,
  flame: 2500,
  cage: 2000,
  zigzag7: 2200,
  battlements: 2400,
  spiral: 2200,
  circle: 900, // Nov 26: was 700 (now a circle plus a diagonal line)
  aegis: 2000,
  mirror: 1800,
  scythe: 1800,
  veil: 2000,
  blade: 2400,
  // Combos, by how much drawing each one is. Nov 24: about twice a signature. A hand in the air, drawing
  // something unfamiliar to a camera, is far slower than a pencil; Sunfire and Plasma are the slowest by far.
  tomb: 5000, // 9 straight lines
  iceberg: 5200, // 10 straight lines
  volcano: 5200, // 9 lines and a small arc
  cloud: 5200, // four arcs, then the bolt: a simple drawing, as quick as Magma (Nov 25: 5600 with three bumps, briefly 6100)
  thermo: 5300, // tube, bulb, then a 4-line crack (Nov 26: was 6000; easier than it looked, just above Magma)
  puff: 5600, // 8 humps, each a careful arc (Nov 26: was 6200; a bit harder than Thermal, easier than Twilight)
  yinyang: 6200, // circle, the S, both dots
  plasma: 6800, // 3 curved petals, then the ball around them (Nov 26: was 7500)
  sun: 7200, // 16 lines, exactly 8 points (Nov 26: was 8000)
  // Summoner and Enchanter drawings (the same times as scripts/class-sim.ts)
  fangs: 1600,
  wings: 1600,
  diamond: 1600,
  bowtie: 1700,
  uruz: 1500,
  zed: 1400,
  tri_down: 1500,
  arch: 1400,
  fig8: 1800,
  spike_bolt: 1800,
  closed_moon: 1600,
  pierced_diamond: 2000,
  ember: 1100,
  thorn: 1500,
  vein: 1200,
  bulwark: 1600,
}
/** Corner points (any box; fitted to 0..1 later) for the straight-line shapes, in drawing order. */
const SHAPE_CORNERS: Record<string, [number, number][]> = {
  line: [[0.15, 0.85], [0.85, 0.15]],
  h: [[0.2, 0.12], [0.2, 0.88], [0.2, 0.5], [0.8, 0.5], [0.8, 0.12], [0.8, 0.88]],
  hourglass: [[0.2, 0.12], [0.8, 0.12], [0.2, 0.88], [0.8, 0.88], [0.2, 0.12]],
  star: Array.from({ length: 6 }, (_, k): [number, number] => {
    const a = -Math.PI / 2 + (k * 4 * Math.PI) / 5
    return [0.5 + 0.4 * Math.cos(a), 0.52 + 0.4 * Math.sin(a)]
  }),
  cage: [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0], [1, 1], [1, 0], [0, 1]],
  zigzag7: [0, 1, 0.25, 1, 0.25, 1, 0.25, 1].map((y, i): [number, number] => [i / 7, y]),
  battlements: [[0, 1], [0, 0.45], [0.2, 0.45], [0.2, 1], [0.4, 1], [0.4, 0.45], [0.6, 0.45], [0.6, 1], [0.8, 1], [0.8, 0.45], [1, 0.45], [1, 1]],
}

/** The shape's path in drawing order, fitted into the 0..1 box (keeping its proportions). */
function rawShape(shape: string): Pt01[] {
  if (shape === 'spiral') return spiralPoints()
  if (shape === 'circle') {
    const pts: Pt01[] = []
    // Null sign: round from the upper right, then the diagonal line through to the lower left.
    for (let i = 0; i <= 48; i++) pts.push({ x: Math.cos(-Math.PI / 4 + (2 * Math.PI * i) / 48), y: Math.sin(-Math.PI / 4 + (2 * Math.PI * i) / 48) })
    for (let i = 1; i <= 16; i++) pts.push({ x: Math.SQRT1_2 - (i / 16) * 2.3 * Math.SQRT1_2, y: -Math.SQRT1_2 + (i / 16) * 2.3 * Math.SQRT1_2 })
    return pts
  }
  const c = SHAPE_CORNERS[shape]
  if (!c) return samplePath(shape) // Angelic, Unholy and combo shapes: along their guide path
  const pts: Pt01[] = []
  for (let i = 1; i < c.length; i++)
    for (let k = 0; k < 16; k++) {
      const t = k / 16
      pts.push({ x: c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), y: c[i - 1][1] + t * (c[i][1] - c[i - 1][1]) })
    }
  const [x, y] = c[c.length - 1]
  pts.push({ x, y })
  return pts
}

export function shapePoints(shape: string): Pt01[] {
  const raw = rawShape(shape)
  const xs = raw.map((p) => p.x)
  const ys = raw.map((p) => p.y)
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const size = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1
  const [ox, oy] = [(1 - (Math.max(...xs) - x0) / size) / 2, (1 - (Math.max(...ys) - y0) / size) / 2]
  // A little hand wobble, so it looks drawn rather than printed.
  let dx = 0
  let dy = 0
  return raw.map((p) => {
    dx = 0.8 * dx + (Math.random() - 0.5) * 0.012
    dy = 0.8 * dy + (Math.random() - 0.5) * 0.012
    return { x: 0.1 + 0.8 * ((p.x - x0) / size + ox) + dx, y: 0.1 + 0.8 * ((p.y - y0) / size + oy) + dy }
  })
}

/** A spell's timing (ms) at a share of its default time (1 = default). A combo's letters come LETTER_GAP_MS apart. */
export function dummyTimes(el: string, shape: string, pct: number) {
  const letters = signsFor(el).length
  const signGap = Math.max(LETTER_GAP_MS, LETTER_GAP_MS * pct)
  return { chargeMs: letters > 1 ? signGap * (letters - 1) : CHARGE_MS * pct, drawMs: DRAW_MS[shape] * pct, readyMs: READY_MS * pct, signGap }
}
/** The whole spell: its timing, name, color and drawing. */
export function dummySpell(el: string, shape: string, pct: number) {
  // Placed like a player's drawing on a 16:9 camera frame: centered, kept square, 75% of the height.
  const points = shapePoints(shape).map((p) => ({ x: 0.5 + (p.x - 0.5) * 0.75 * (9 / 16), y: 0.5 + (p.y - 0.5) * 0.75 }))
  return { el, shape, name: spellName(el, shape), color: chargeInfo(el).color, points, ...dummyTimes(el, shape, pct) }
}
/** When each letter after the first is signed. */
export const signTimes = (sp: { signGap: number }, signs: string[], now: number) => signs.slice(1).map((el, i) => ({ at: now + sp.signGap * (i + 1), el }))

type EnemyCast = ReturnType<typeof dummySpell> & {
  start: number
  ends: number
  pulled?: number // a Lob: how long it pulls back (ms) before the push
  signs?: { at: number; el: string }[] // a combo's mix, signed one letter at a time while charging
}

// ---- Training dummy: infinite health. Attacks on: it throws random spells at you (you can't be hurt
// either), so you can practice parries and counters without a real fight. ------------------------
export const DUMMY_EVERY_MS = 2600 // default time between its casts
/** A dummy's next spell from its pool. While Shrouded it attacks (no second Shroud), if it has anything else. */
/** Training dummy parry: a spell about to hit a dummy is parried back (always on time) at this % chance.
 *  Rolled once per spell, so a back-and-forth chain goes on while each roll succeeds. */
export function dummyParry(combat: Combat, ids: Fid[], pct: number, seen: Set<number>, now: number) {
  if (pct <= 0) return
  for (const b of combat.view(now).bolts) {
    if (!ids.includes(b.to) || !b.parryable || b.parried || b.landed || seen.has(b.id) || b.t + b.fly - now > 60) continue
    seen.add(b.id)
    if (Math.random() * 100 < pct) combat.parry(b.to, now)
  }
}
export function dummyPick(pool: string[], shrouded: boolean): [string, string] {
  const attacks = shrouded ? pool.filter((k) => !k.endsWith(':veil')) : pool
  const from = attacks.length ? attacks : pool
  return from[Math.floor(Math.random() * from.length)].split(':') as [string, string]
}
/** A spell to cast, and the hand move that throws it (missing = a push). `key`: the dummy move it is (its own speed). */
export type Cast = { el: string; shape: string; how?: 'push' | 'pull' | 'drop' | 'up' | 'intercept'; key?: string }

/** An order that will do something: the familiar isn't about to leave, and a Dragon has some breath to use. */
export const orderWorks = (f: FamiliarView) => f.life > 0.1 && (f.id !== 'dragon' || !!f.b || f.breath > 0.3)

const moveOf = (key: string): Cast => {
  const [el, shape, how] = key.split(':')
  return { el, shape, how: how as Cast['how'], key }
}
const anyOf = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]

/** A training dummy's next move, of any class, from the ones it's allowed (dummyKits.ts). Null = it waits. A move that
 *  needs something first (an order needs its familiar, a Fuse needs a rune) makes the dummy do that first. */
export function dummyMove(combat: Combat, id: Fid, cls: ClassId, pool: string[], now: number): Cast | null {
  if (!pool.length) return null
  const view = combat.view(now)
  if (cls === 'elementalist') {
    const [el, shape] = dummyPick(pool, view.shroud[id] > 0)
    return { el, shape }
  }
  combat.refillPower(id) // it casts what you picked, at the speed you set: never too tired to
  const moves = pool.map(moveOf)
  if (cls === 'summoner') {
    const out = view.familiars[id] ?? []
    const isOut = (el: string) => out.some((f) => f.id === el)
    const call = (el: string): Cast[] => (isFamiliar(el) ? [{ el, shape: SUMMON_SHAPE[el], how: 'push', key: `${el}:${SUMMON_SHAPE[el]}:push` }] : [])
    const calls = moves.filter((m) => isFamiliar(m.el) && m.shape !== 'line')
    const orders = moves.filter((m) => isFamiliar(m.el) && m.shape === 'line')
    const pack = moves.filter((m) => m.el === PACK)
    // Familiars it may order but not call come out on their own; with only Pack picked, any of them does.
    const extra = orders.filter((o) => !calls.some((c) => c.el === o.el)).flatMap((o) => call(o.el))
    const callable = (calls.length || extra.length ? [...calls, ...extra] : Object.keys(SUMMON_SHAPE).flatMap(call)).filter((c) => !isOut(c.el))
    const ready = [...orders.filter((o) => out.some((f) => f.id === o.el && orderWorks(f))), ...(out.length ? pack : [])]
    if (callable.length && out.length < 2 && (!ready.length || Math.random() < 0.5)) return anyOf(callable)
    return ready.length ? anyOf(ready) : null // its familiars go on attacking by themselves
  }
  const runes = view.sigils?.[id]?.length ?? 0
  const tempered = !!view.fortified?.[id]
  const full = runes >= (tempered ? ENCH.SIGIL_MAX_FORTIFY : ENCH.SIGIL_MAX)
  const plants = moves.filter((m) => isSigilId(m.el) && m.how === 'push')
  const fuses = moves.filter((m) => isSigilId(m.el) && m.how === 'pull')
  const ward = moves.filter((m) => m.el === 'ward' && (m.how === 'push' || (runes > 0 && !tempered)))
  const spark = runes ? moves.filter((m) => m.el === 'verdict') : []
  const build = [...plants, ...(runes ? fuses : []), ...ward]
  if (!runes && !plants.length && moves.some((m) => m.el !== 'ward' || m.how === 'pull')) {
    const { el, shape } = moveOf(fuses.length ? anyOf(fuses).key! : 'fury:ember')
    build.push({ el, shape, how: 'push', key: `${el}:${shape}:push` })
  }
  if (spark.length && (full || !build.length || (runes >= 2 && Math.random() < 0.35))) return anyOf(spark)
  return build.length ? anyOf(build) : null
}
/** You against one opponent that casts whatever pick() says, at a set pace: the training dummy and the bots (bots.ts). */
export abstract class SoloArena implements Arena {
  protected combat = new Combat()
  castPct = 100 // cast time, as a share of the default (charge + draw + ready); 50 = twice as fast
  spellPct: Record<string, number> = {} // each spell's own speed % ("el:shape", missing = 100); castPct scales on top
  gapMs = DUMMY_EVERY_MS // time between casts
  pullPct = 0 // chance it pulls back a heavy or bigger (a Lob: pulls back pullMs, then throws)
  pullMs = 0 // how long a Lob's pull lasts (0 = random, LOB_MIN_MS..LOB_PULL_MS)
  protected enemy: (EnemyCast & { how?: Cast['how'] }) | null = null
  protected nextEnemyAt = 0
  /** Its next spell (null = nothing to cast). */
  protected abstract pick(now: number): Cast | null
  abstract update(now: number): Snapshot
  liveCasts(now: number): Record<Fid, OppCast | null> {
    return { enemy: this.enemyView(now) }
  }

  sign(el: string) {
    this.combat.sign('player', el, performance.now())
  }
  stroke() {
    this.combat.drawing('player', performance.now())
  }
  drew(shape: string | null) {
    this.combat.drew('player', shape, performance.now())
  }
  cleared() {
    this.combat.strokeCancelled('player')
  }
  uncharge() {
    this.combat.uncharge('player')
  }
  cmd(cmd: HandCmd) {
    this.combat.handCommand('player', cmd, performance.now())
  }
  push(heldMs = 0, snap = false, arc = false) {
    this.combat.push('player', performance.now(), heldMs, snap, arc)
  }
  parry() {
    this.combat.parry('player', performance.now())
  }
  /** One tick of its casting: starts the next spell, signs, draws and throws it. */
  protected castNext(now: number) {
    // Interrupted (or knocked down): its spell is gone; it starts over after the silence.
    if (this.enemy && (this.combat.isSilenced('enemy', now) || !this.combat.chargeOf('enemy'))) {
      this.enemy = null
      this.nextEnemyAt = now + this.gapMs / 2
    }
    if (!this.enemy && now >= this.nextEnemyAt && !this.combat.isSilenced('enemy', now)) {
      const c = this.pick(now)
      if (!c) return
      const { el, shape, how } = c
      const sp = dummySpell(el, shape, ((this.spellPct[c.key ?? `${el}:${shape}`] ?? 100) * this.castPct) / 10000)
      const signs = signsFor(el) // a combo: C, then its two letters right after, then it draws
      const pulled = !how && canLob(el, shape) && Math.random() * 100 < this.pullPct ? this.pullMs || LOB_MIN_MS + Math.random() * (LOB_PULL_MS - LOB_MIN_MS) : 0
      this.enemy = { ...sp, start: now, ends: now + sp.chargeMs + sp.drawMs + sp.readyMs + pulled, signs: signTimes(sp, signs, now), pulled, how }
      this.combat.sign('enemy', signs[0], now)
    }
    const e = this.enemy
    while (e?.signs?.length && now >= e.signs[0].at) this.combat.sign('enemy', e.signs.shift()!.el, now)
    if (e) this.combat.drawing('enemy', now)
    if (e && now >= e.ends) {
      this.enemy = null
      this.nextEnemyAt = now + this.gapMs * (1 + (Math.random() * 2 - 1) * ENEMY_JITTER)
      this.combat.drew('enemy', e.shape, now)
      if (e.how && e.how !== 'push') this.combat.handCommand('enemy', e.how, now)
      else this.combat.push('enemy', now, e.pulled ?? 0)
    }
  }
  protected enemyView(now: number): OppCast | null {
    const e = this.enemy
    if (!e) return null
    const t = now - e.start
    const phase = t < e.chargeMs ? 'charge' : t < e.chargeMs + e.drawMs ? 'draw' : 'ready'
    const drawn = e.drawMs ? Math.max(0, Math.min(1, (t - e.chargeMs) / e.drawMs)) : 1
    return {
      el: e.el,
      name: phase === 'ready' ? e.name : null,
      color: e.color,
      phase,
      points: e.points.slice(0, Math.max(0, Math.ceil(drawn * e.points.length))),
      view: { aspect: 1 },
      progress: t / (e.ends - e.start),
      pull: e.pulled && now > e.ends - e.pulled ? Math.min(1, (now - (e.ends - e.pulled)) / LOB_PULL_MS) : undefined,
    }
  }
}
export class DummyArena extends SoloArena {
  cls: ClassId = 'elementalist' // your class (takes effect on reset)
  foeCls: ClassId = 'elementalist' // the dummy's class (takes effect on reset)
  lesson = false // the Summoner lesson: familiars don't tire (takes effect on reset)
  /** Lessons and the tutorial: familiars don't tire or die, starting now. */
  setLesson(on: boolean) {
    this.lesson = on
    this.combat.ageless = on
  }
  protected combat = new Combat({ dummy: true, trainee: true })
  attacking = false
  pool: string[] = [] // moves it may use (dummyKits.ts; set by the page)
  parryPct = 0 // chance it parries a spell thrown at it (always on time)
  private parrySeen = new Set<number>()

  protected pick(now: number): Cast | null {
    if (this.lesson) this.combat.refillPower('enemy') // lesson familiars never leave, so a Raven would keep the dummy too drained to throw
    return dummyMove(this.combat, 'enemy', this.foeCls, this.pool, now)
  }
  reset() {
    this.combat = new Combat({ dummy: true, trainee: true, cls: this.cls, foeCls: this.foeCls })
    this.combat.ageless = this.lesson
    this.enemy = null
    this.nextEnemyAt = performance.now() + 1000
  }
  setAttacking(on: boolean) {
    this.attacking = on
    this.enemy = null
    this.combat.clearCast('enemy') // stopped mid-cast: its charge and drawing go too (they used to stay up)
    this.nextEnemyAt = performance.now() + 1000
  }
  poison = false // Dec 16: the tutorial's Hasten step keeps the dummy poisoned
  bomb = false // ...and its Verdict steps keep a Hex Bomb on it
  /** Dec 16, the tutorial: `on` = power and familiar life really drain (steps about them); off = they hold, refilled. */
  drain(on: boolean) {
    this.combat.ageless = !on && this.lesson
    if (!on) this.combat.refill('player')
  }
  update(now: number): Snapshot {
    if (this.poison) this.combat.lessonPoison('enemy', 'player', now)
    if (this.bomb) this.combat.lessonBomb('enemy', 'player', now)
    this.combat.update(now)
    dummyParry(this.combat, ['enemy'], this.parryPct, this.parrySeen, now)
    if (this.attacking) this.castNext(now)
    return { ...hideShrouded(this.combat.view(now)), enemyCast: this.enemyView(now), running: true }
  }

}
