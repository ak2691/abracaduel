// Class sim (Dec 14): two classes at matched skill levels, to check neither is favored.
// Run: npm run sim:classes -- [skill: beginner|average|skilled|expert|all] [rounds, default 4] [final duels, default 400]
// A=enchanter B=summoner picks the classes (default Summoner vs Elementalist).
//
// It's the real Combat. Both players get the same hands (SKILLS): how fast they sign and draw, how often they parry,
// misdraw and react, and how well they choose. What they choose is a set of weights per class. Since a class could look
// weak just because its script plays badly, each side keeps a pool of plans and adds one per round that beats the other's
// best mix. The win rate is the best mix of one pool against the best mix of the other, in fights neither has seen.
//
// Limits: plans are weights, not a person: no bluffing, no reading habits. Win rates are about the numbers and timings.
// Tuning aids: set TWEAK='{"hit":{"dragon":0.6}}' etc. (see tweak()) to try numbers without editing the game.
import { Combat } from '../src/combat'
import { BITE, INTERCEPT_CAP, CADENCE_MS, ENCH, ENCHANTER_SHAPE, STANCE, FADE, HIT_LOSS, LINK, STONE_THROW, SUMMON_SHAPE, type FamiliarId } from '../src/classes'
import { castSteps } from '../src/combatTypes'
import { COMBO_MIX, COMBO_SHAPE, SIGNATURE, signsFor } from '../src/spells'

/* eslint-disable @typescript-eslint/no-explicit-any -- reads the fight's private state: a view per step would be far slower */
type C = any
type W = Record<string, number>
export interface Skill { speed: number; gap: number; react: number; parry: [number, number, number]; aim: number; fizzle: number; wit: number; combo: number }
/** speed: share of the base cast times. gap: rest between casts. react: ms to notice something. parry: chance of going for
 *  a light / heavy / signature or combo. aim: chance that push is on time. fizzle: misdraws. wit: 0..1, how well it chooses.
 *  combo: share of a newcomer's time that practice leaves on the long combo drawings (the top bots need about 3 s). */
export const SKILLS: Record<string, Skill> = {
  beginner: { speed: 1.1, gap: 800, react: 900, parry: [0.05, 0.15, 0.2], aim: 0.4, fizzle: 0.12, wit: 0.4, combo: 1 },
  average: { speed: 0.8, gap: 450, react: 600, parry: [0.12, 0.35, 0.42], aim: 0.6, fizzle: 0.07, wit: 0.65, combo: 0.9 },
  skilled: { speed: 0.6, gap: 280, react: 420, parry: [0.22, 0.55, 0.62], aim: 0.75, fizzle: 0.04, wit: 0.85, combo: 0.8 },
  expert: { speed: 0.47, gap: 180, react: 320, parry: [0.38, 0.7, 0.75], aim: 0.87, fizzle: 0.02, wit: 1, combo: 0.7 },
}
const SIGN = 700, MIX_SIGN = 400, PUSH = 500
// Base drawing times: battle.ts DRAW_MS for the Elementalist; the Summoner's go by the same pace per line and corner.
// h is by the same pace as the rest (Dec 21): battle.ts's 2400 is slowed down so beginners can read the dummy's heavy.
const DRAW: W = { line: 800, h: 1700, flame: 2500, cage: 2000, zigzag7: 2200, battlements: 2400, spiral: 2200, volcano: 5200, cloud: 5200, iceberg: 5200, puff: 5600, thermo: 5300, plasma: 6800, fangs: 1600, wings: 1600, diamond: 1600, bowtie: 1700, zed: 1400, star: 2000, aegis: 1800, hourglass: 2000, veil: 1600, blade: 1400, tri_down: 1500, arch: 1400, fig8: 1800, spike_bolt: 1800, closed_moon: 1600, pierced_diamond: 2000, ember: 1100, thorn: 1500, vein: 1200, bulwark: 1600, uruz: 1500 }
// A spell with no time here never finishes its cast, and the sim player freezes on it (Dec 16 and Dec 21, both after a new drawing).
for (const shape of [...Object.values(SIGNATURE), ...Object.values(COMBO_SHAPE), ...Object.values(SUMMON_SHAPE), ...Object.values(ENCHANTER_SHAPE)]) if (!DRAW[shape]) throw new Error(`class-sim: no drawing time for ${shape}`)
const ELS = ['F', 'I', 'W', 'E', 'L']
const BAN = (process.env.BAN ?? '').split(',') // leave these spells out, e.g. BAN=glacier,wolf
const FAMS = (['wolf', 'dragon', 'golem', 'fairy', 'raven'] as FamiliarId[]).filter((f) => !BAN.includes(f))
const COMBOS = Object.keys(COMBO_SHAPE).filter((c) => !BAN.includes(c))

interface Act { el: string; shape: string; hold?: number; snap?: boolean; cmd?: 'rally' | 'intercept' | 'pull'; dir?: 'push' | 'pull' | 'drop' | 'up'; name?: string; w: number }
const castMs = (a: Act, k: Skill) => {
  const n = signsFor(a.el).length
  return (n > 1 ? n * MIX_SIGN * (0.5 + k.speed / 2) : SIGN * k.speed) + DRAW[a.shape] * k.speed * (n > 1 ? k.combo : 1) + PUSH * k.speed * (a.snap ? 0.6 : 1) + (a.hold ?? 0)
}

// ---- What each class weighs up ------------------------------------------------------------------
export const ELEM: W = { light: 1, heavy: 1.6, snap: 0.4, super: 1, ...Object.fromEntries(ELS.map((e) => [`sig${e}`, 2])), ...Object.fromEntries(COMBOS.map((c) => [`c_${c}`, 2])), setup: 0.4, stop: 0.6, heal: 0.8, time: 0.8, rush: 0.3, wait: 0.2 }
export const SUMM: W = { ...Object.fromEntries(FAMS.flatMap((f) => [[`call_${f}`, 3], [`ord_${f}`, 1.5], [`pull_${f}`, 1.5]])), minCall: 0.6, replace: 0.15, breath: 0.6, anger: 0.5, dust: 0.5, rally: 1.5, intercept: 0.5, time: 0.5, orderLife: 0.25, wait: 0.2 }

const SIGS = ['fury', 'blight', 'time', 'veil'] as const
export const ENCHW: W = { s_fury: 2.2, s_blight: 2, s_time: 1.6, s_veil: 2, fuse: 0.7, aegis: 1.2, fortify: 0.8, det: 2.2, snap: 0.8, snapNew: 0.2, over: 0.5, time: 0.8, wait: 0.2 }
function enchActs(c: C, me: string, foe: string, now: number, w: W): Act[] {
  const p = (e: string) => c.powerOf(me, e, now)
  const board = (c.sigils[me] ?? []) as { id: string; hp: number; hpMax: number; fuses: unknown[] }[]
  const cap = c.fortified[me] ? ENCH.SIGIL_MAX_FORTIFY : ENCH.SIGIL_MAX
  const hurt = 1 - c.hp[me] / 350
  const busy = c.strokeStart[foe] !== null || !!c.ready[foe]
  const out: Act[] = []
  for (const e of SIGS) {
    const sh = ENCHANTER_SHAPE[e]
    const has = board.some((s) => s.id === e)
    const mult = e === 'time' ? 0.6 + hurt * 1.4 : 1
    // Dec 22: planting attacks too, so it's worth doing on a full chain (the oldest rune drops off).
    out.push({ el: e, shape: sh, dir: 'push', name: `plant ${e}`, w: w[`s_${e}`] * p(e) * mult * (has ? 0.45 : 1) * (board.length < cap ? 1 : w.over) })
    if (board.length > 0 && board.some((s) => s.fuses.length < ENCH.FUSE_MAX)) {
      out.push({ el: e, shape: sh, dir: 'pull', name: `fuse ${e}`, w: w.fuse * w[`s_${e}`] * p(e) * mult })
    }
  }
  const hasShield = !!c.shield[me] && c.shield[me].until > now
  if (!hasShield) out.push({ el: 'ward', shape: ENCHANTER_SHAPE.ward, dir: 'push', name: 'aegis', w: w.aegis * p('ward') * (board.length ? 0.8 + board.length * 0.4 : 0.4) * (busy ? 1.4 : 0.7) })
  if (board.length >= 2 && !c.fortified[me]) out.push({ el: 'ward', shape: ENCHANTER_SHAPE.ward, dir: 'pull', name: 'fortify', w: w.fortify * p('ward') * (board.length * 0.6) })
  if (board.length > 0) {
    const scale = board.length === 1 ? 0.3 : board.length === 2 ? 1.3 : board.length === 3 ? 3.2 : 5
    out.push({ el: 'verdict', shape: 'line', dir: 'push', name: 'detonate', w: w.det * p('verdict') * scale * (busy ? 1.3 : 1) })
    const bonus = ENCH.CHAIN_MULT[board.length - 1]
    // chipWise: a Chip only for a rune that's about to go anyway (one more hit breaks it, or the next plant pushes it off).
    const frontHurt = w.chipWise ? (board[0].hp <= 26 || board.length >= cap ? 4 : 0.05) : board[0].hp < board[0].hpMax ? 1.6 : 0.7
    out.push({ el: 'verdict', shape: 'line', dir: 'drop', name: 'snap-pop', w: w.snap * p('verdict') * frontHurt * (board[0].fuses.length ? 1.5 : 0.8) * bonus })
    // Chip the newest: worth it for what it does (Ember to finish), and it costs the chain's strongest rune.
    const last = board[board.length - 1]
    if (board.length > 1) out.push({ el: 'verdict', shape: 'line', dir: 'up', name: 'chip newest', w: (w.snapNew ?? 0) * p('verdict') * (last.fuses.length ? 1.5 : 0.8) * (c.hp[foe] < 90 && last.id === 'fury' ? 3 : 1) * bonus })
  } else {
    out.push({ el: 'verdict', shape: 'line', dir: 'push', name: 'spark', w: 0.2 * p('verdict') })
  }
  return out
}
function elemActs(c: C, me: string, foe: string, now: number, w: W): Act[] {
  const p = (e: string) => c.powerOf(me, e, now)
  const hurt = 1 - c.hp[me] / 350
  const chill = c.chill[foe]?.until > now, wet = c.soakedUntil[foe] > now
  const burning = c.ticking.some((t: any) => t.side === foe && t.left > 0 && t.amount < 0)
  const busy = c.strokeStart[foe] !== null || !!c.ready[foe]
  const pack = c.pack[foe].length
  const out: Act[] = []
  for (const e of ELS) {
    const into = 1 + w.setup * ((wet && e === 'L' ? 1 : 0) + (burning && e === 'E' ? 1 : 0))
    const big = into + (chill ? w.setup : 0)
    out.push({ el: e, shape: 'line', w: w.light * p(e) * into * (1 + w.rush * pack) })
    out.push({ el: e, shape: 'h', w: w.heavy * p(e) * big })
    out.push({ el: e, shape: 'h', snap: true, w: w.snap * p(e) * big })
    out.push({ el: e, shape: 'h', hold: 1000, w: w.super * p(e) * big })
    out.push({ el: e, shape: SIGNATURE[e], w: (p(e) < castSteps(e, SIGNATURE[e]) * 0.25 ? 0 : 1) * w[`sig${e}`] * p(e) * big * (1 + ('IEL'.includes(e) ? w.stop * (busy || pack ? 1 : 0) : 0) + (e === 'W' ? w.heal * hurt : 0)) })
  }
  for (const m of COMBOS) out.push({ el: m, shape: COMBO_SHAPE[m], w: w[`c_${m}`] * ((p(COMBO_MIX[m][0]) + p(COMBO_MIX[m][1])) / 2) * (1 + (chill ? w.setup : 0)) })
  return out
}
function summActs(c: C, me: string, foe: string, now: number, w: W): Act[] {
  const pack = c.pack[me] as any[]
  const low = [...pack].sort((a, b) => a.life - b.life)[0]
  const dust = c.dust[foe]?.until > now ? c.dust[foe].n : 0
  const out: Act[] = []
  for (const f of FAMS) {
    const it = pack.find((x) => x.id === f)
    const p = c.powerOf(me, f, now)
    if (!it) {
      if (p >= w.minCall && (pack.length < 2 || low.life < w.replace)) out.push({ el: f, shape: SUMMON_SHAPE[f], w: w[`call_${f}`] * p }, { el: f, shape: SUMMON_SHAPE[f], cmd: 'pull', name: `pull ${f}`, w: w[`pull_${f}`] * p * (NO_PULL ? 0 : 1) })
      continue
    }
    if (it.life < 0.06) continue
    const breath = Math.min(1, (now - it.breath) / 8000)
    const dying = it.life < 0.22
    const pop = 1 + w.dust * dust
    const angry = Math.min(STANCE.rampartMax, STANCE.rampartThrow + it.anger * STANCE.rampartAnger) // what the angry Golem would throw for
    const tired = it.life < w.orderLife && f !== 'dragon' ? 0.4 : 1
    const s =
      f === 'wolf' ? (it.stance === 'b' ? 0.7 : 0.6 + it.step * 0.35) * pop
      : f === 'dragon' ? (it.stance === 'b' ? 1.1 * pop : breath >= w.breath || (dying && breath > 0.3) ? 3 * breath ** 1.5 * pop : 0)
      : f === 'golem' ? (it.stance === 'b' ? (angry >= w.anger * STANCE.rampartMax || it.life < 0.35 ? (1.6 * angry * pop) / STONE_THROW : 0) : it.stone ? 1.6 * pop : 0.5)
      : f === 'fairy' ? (it.stance === 'b' ? (FAMS.some((x) => c.powerOf(me, x, now) < 1.2 && !pack.some((y) => y.id === x)) ? 0.7 : 0) : dust < 3 ? 0.9 : 0)
      : now + 600 >= it.strikeAt ? 1.3 : 0.3 * pop
    if (s) out.push({ el: f, shape: 'line', w: w[`ord_${f}`] * s * it.power * tired })
  }
  const v = c.powerOf(me, 'pack', now)
  const drake = pack.find((x) => x.id === 'dragon')
  out.push({ el: 'pack', shape: 'line', cmd: 'rally', w: w.rally * v * (0.35 + 0.5 * pack.filter((x) => x.life > 0.2 && (x.id !== 'dragon' || (now - x.breath) / 8000 >= w.breath)).length) * (1 + w.dust * dust) * (drake && (now - drake.breath) / 8000 < w.breath ? 0.3 : 1) })
  if (pack.length) {
    const alive = pack.reduce((s, x) => s + x.life, 0)
    out.push({ el: 'pack', shape: 'line', cmd: 'intercept', w: w.intercept * v * alive })
  }
  return out
}

// Dec 22: a player's push lands around the right moment, off by some spread. `aim` is their chance on a heavy's 150 ms, so a
// light or combo (100) is harder to parry and a signature (200) easier. Before this, combos looked much weaker than they are.
const erf = (x: number) => { const t = 1 / (1 + 0.3275911 * x); return 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x) }
const spread: Record<number, number> = {}
const onTime = (aim: number, ms: number) => {
  if (!spread[aim]) {
    let lo = 5, hi = 1000
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (erf(75 / m / Math.SQRT2) > aim) lo = m; else hi = m }
    spread[aim] = lo
  }
  return erf(ms / 2 / spread[aim] / Math.SQRT2)
}
// ---- A duel ---------------------------------------------------------------------------------------
const NO_PULL = !!process.env.NO_PULL // NO_PULL=1: first modes only, to see what the second modes change
const SALT = Number(process.env.SEED ?? 0) // SEED=1, 2...: the same search on other random fights
let seed = 1
const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const gauss = () => R() + R() + R() - 1.5
interface Pl { id: string; foe: string; cls: string; k: Skill; w: W; cast: Act | null; signs: string[]; signAt: number; gapS: number; drawAt: number; end: number; next: number; drawing: boolean; held: number; seen: Set<number>; plan: { id: number; at: number } | null }
export const tally: Record<string, Record<string, number>> = {}
/** How each familiar's life went in the final duels: seconds out, what took its life, and how often it did its job. */
interface Life { calls: number; out: number; jobs: number; ended: number; lost: Record<string, number> }
export const lives: Record<string, Life> = {}
function watch(c: C) {
  let src = 'time'
  const born = new Map<any, number>()
  const of = (f: any) => (lives[f.id] ??= { calls: 0, out: 0, jobs: 0, ended: 0, lost: { time: 0, damage: 0, burns: 0, orders: 0, replaced: 0 } })
  const during = (fn: string, as: string) => {
    const was = c[fn].bind(c)
    c[fn] = (...args: any[]) => { const keep = src; src = as; try { return was(...args) } finally { src = keep } }
  }
  during('hit', 'damage'); during('hurt', 'burns'); during('command', 'orders'); during('cast', 'orders')
  const spend = c.spend.bind(c), dismiss = c.dismiss.bind(c), act = c.act.bind(c)
  c.spend = (side: string, f: any, life: number, now: number) => { of(f).lost[src] += Math.min(life, Math.max(0, f.life)); spend(side, f, life, now) }
  c.dismiss = (side: string, f: any, now: number) => { const l = of(f); l.ended++; l.out += (now - born.get(f)!) / 1000; l.lost.replaced += Math.max(0, f.life); dismiss(side, f, now) }
  c.act = (side: string, f: any, ordered: boolean, now: number) => { of(f).jobs++; act(side, f, ordered, now) }
  return (now: number) => { for (const id of ['player', 'enemy']) for (const f of c.pack[id]) if (!born.has(f)) { born.set(f, now); of(f).calls++ } }
}
export interface Res { won: 0 | 0.5 | 1; ms: number; left: number }
export const player = (id: string, foe: string, x: { cls: string; w: W; k: Skill }): Pl => ({ id, foe, ...x, cast: null, signs: [], signAt: 0, gapS: 0, drawAt: 0, end: 0, next: 1000 + R() * 600, drawing: false, held: 0, seen: new Set(), plan: null })
/** One fight; `a`'s result. */
export function duel(a: { cls: string; w: W; k: Skill }, b: { cls: string; w: W; k: Skill }, s: number, count = false): Res {
  seed = ((s + SALT * 7777777) * 7919) % 2147483647 || 1
  for (let i = 0; i < 5; i++) R()
  const c: C = new Combat({ fighters: [{ id: 'player', team: 'player', maxHp: 350, cls: a.cls }, { id: 'enemy', team: 'enemy', maxHp: 350, cls: b.cls }] } as any)
  const P = [player('player', 'enemy', a), player('enemy', 'player', b)]
  let now = 1000
  const seeNew = count ? watch(c) : null
  while (!c.winner && now < 300000) {
    now += 33
    seeNew?.(now)
    c.update(now)
    for (const p of R() < 0.5 ? P : [P[1], P[0]]) step(c, p, now, count)
  }
  return { won: c.winner === 'player' ? 1 : c.winner ? 0 : 0.5, ms: now, left: Math.max(0, c.hp.player) - Math.max(0, c.hp.enemy) }
}
export function step(c: C, p: Pl, now: number, count: boolean) {
  if (c.winner) return
  const { id, foe, k, w } = p
  // Parrying: decided once per spell. It costs whatever is being cast, so a nearly finished spell is kept more often.
  for (const b of c.bolts) {
    if (b.to !== id || b.by === id || !b.parryable || b.parried || b.landed || p.seen.has(b.id)) continue
    p.seen.add(b.id)
    const tier = b.tier === 'light' || b.shape === 'line' ? 0 : b.tier === 'heavy' ? 1 : 2
    const busy = p.cast ? Math.min(1, (now - p.signAt) / Math.max(1, p.end - p.signAt)) : 0
    if (!p.plan && R() < k.parry[tier] * (busy > 0.6 && tier < 2 ? 0.35 : 1)) p.plan = { id: b.id, at: b.t + b.fly - (R() < onTime(k.aim, b.parryMs ?? 100) ? 50 : (b.parryMs ?? 100) + 60) }
  }
  if (p.plan && now >= p.plan.at) {
    p.plan = null
    c.parry(id, now)
    p.cast = null
    p.next = Math.max(p.next, now + k.react * 0.5)
    return
  }
  // Knocked off the cast: notice, then start over.
  if (p.cast && !c.chargeOf(id) && !c.ready[id]) {
    p.cast = null
    p.next = now + k.react
  }
  if (!p.cast) {
    if (now < p.next || c.isSilenced(id, now) || c.isLocked(id, now) || c.parryLockUntil[id] > now || c.fizzledUntil[id] > now) return
    const acts = p.cls === 'summoner' ? summActs(c, id, foe, now, w) : p.cls === 'enchanter' ? enchActs(c, id, foe, now, w) : elemActs(c, id, foe, now, w)
    acts.push({ el: '', shape: '', w: w.wait }) // hold still for a moment: nothing to lose to a stun, and a parry costs nothing
    let best = acts[0], top = -1
    const wild = R() < (1 - k.wit) * 0.3
    for (const a of acts) {
      const v = wild ? R() : (a.w / (a.el ? castMs(a, k) / 2000 : 0.5) ** w.time) * Math.exp(gauss() * (0.25 + (1 - k.wit) * 0.8))
      if (v > top) { top = v; best = a }
    }
    if (!best.el) { p.next = now + 250; return }
    const signs = signsFor(best.el)
    if (!c.sign(id, signs[0], now) && c.chargeOf(id) !== signs[0]) return
    const total = castMs(best, k) * (0.9 + R() * 0.2)
    p.cast = best
    p.signs = signs.slice(1)
    p.gapS = MIX_SIGN * (0.5 + k.speed / 2)
    p.signAt = now
    p.drawAt = now + (signs.length > 1 ? signs.length * p.gapS : SIGN * k.speed)
    p.end = now + total - (best.hold ?? 0)
    p.drawing = false
    p.held = 0
    if (count) { const t = (tally[p.cls] ??= {}); const n = best.name ?? best.cmd ?? (p.cls === 'summoner' ? `${best.shape === 'line' ? 'order' : 'call'} ${best.el}` : best.el.length > 1 ? best.el : best.snap ? 'fast heavy' : best.hold ? 'super' : best.shape === 'line' ? 'light' : best.shape === 'h' ? 'heavy' : `sig ${best.el}`); t[n] = (t[n] ?? 0) + 1 }
    return
  }
  const a = p.cast
  while (p.signs.length && now >= p.signAt + p.gapS * (signsFor(a.el).length - p.signs.length)) c.sign(id, p.signs.shift()!, now)
  if (!p.drawing && now >= p.drawAt) { p.drawing = true; c.drawing(id, now) }
  const pushMs = PUSH * k.speed * (a.snap ? 0.6 : 1)
  if (p.drawing && !p.held && now >= p.end - pushMs) {
    const ok = c.drew(id, R() < k.fizzle * (a.shape === 'line' ? 0.5 : a.el.length > 1 && a.el in COMBO_MIX ? 1.5 : 1) ? null : a.shape, now)
    if (!ok) { p.cast = null; p.next = now + 500 + k.react * 0.5; return }
    p.held = now
  }
  if (!p.held || now < p.end + (a.hold ?? 0)) return
  // Some things are worth holding for: the Raven's cancel for a drawing, Intercept for something to take.
  const wait = now - p.end
  if (a.el === 'raven' && a.shape === 'line' && wait < 2500) {
    const f = c.pack[id].find((x: any) => x.id === 'raven')
    const s = c.strokeStart[foe]
    if (f && (now < f.strikeAt || (f.stance === 'a' && !((s !== null && now - s > k.react) || c.ready[foe])))) return // Drain needs no cast to catch
  }
  if ((a.cmd === 'intercept' || (a.name === 'aegis' && w.facetHold)) && wait < 1800 && !c.bolts.some((b: any) => b.to === id && b.by === foe && !b.landed && !b.parried && now - b.t > k.react * 0.6 && b.tier !== 'light')) return
  if (c.staticAt(id, now) === 'on' && R() < k.wit) return
  const r = a.dir || a.cmd ? c.handCommand(id, a.dir ?? a.cmd, now) : c.push(id, now, a.hold ?? 0, a.snap ?? false)
  void r
  p.cast = null
  p.next = now + k.gap * (0.8 + R() * 0.4)
}

// ---- Searching for good plans -----------------------------------------------------------------------
type Side = { cls: string; w: W; k: Skill }
const rate = (me: Side, foes: Side[], mix: number[], n: number, s0: number, tie = true) => {
  let t = 0
  for (let i = 0; i < n; i++) {
    let x = ((i * 0.618034) % 1) // spread evenly over the foe's mix
    let f = 0
    while (f < mix.length - 1 && (x -= mix[f]) > 0) f++
    const r = duel(me, foes[f], s0 + i)
    t += r.won + (tie ? (r.left / 350) * 0.15 : 0) // how much HP was left helps tell close plans apart
  }
  return t / n
}
const SHARE = new Set(['minCall', 'replace', 'breath', 'anger', 'orderLife'])
function mutate(w: W, big: number): W {
  const out = { ...w }
  for (const key of Object.keys(w)) {
    if (R() > 0.35) continue
    out[key] = SHARE.has(key) ? Math.max(key === 'minCall' ? 0.3 : 0, Math.min(key === 'replace' ? 0.6 : 1, w[key] + gauss() * 0.4 * big)) : R() < 0.08 ? 0 : Math.max(0, (w[key] || 0.3) * Math.exp(gauss() * 1.6 * big))
  }
  return out
}
/** A plan that beats the foe's mix of plans, searched from several starting points. */
export function improve(cls: string, starts: W[], foes: Side[], mix: number[], k: Skill, tries: number, s0: number): W {
  let best = starts[0], score = -1
  for (const [n, start] of starts.entries()) {
    let mine = start, top = rate({ cls, w: mine, k }, foes, mix, 80, s0)
    for (let i = 0; i < tries; i++) {
      seed = (s0 * 31 + n * 50021 + i * 1009) % 2147483647 || 1
      for (let j = 0; j < 4; j++) R()
      const cand = mutate(mine, i < tries / 2 ? 1 : 0.5)
      if (rate({ cls, w: cand, k }, foes, mix, 24, s0 + 5000 + i * 40) < top - 0.08) continue
      const v = rate({ cls, w: cand, k }, foes, mix, 80, s0)
      if (v > top) { mine = cand; top = v }
    }
    const v = rate({ cls, w: mine, k }, foes, mix, 160, s0 + 20000) // fresh fights: the search's own score flatters it
    if (v > score) { best = mine; score = v }
  }
  return best
}
/** The best mix of plans for each side, given how often each Summoner plan beats each Elementalist plan. */
function solve(m: number[][]): [number[], number[], number] {
  const a = m.map(() => 0), b = m[0].map(() => 0), A = m.map(() => 0), B = m[0].map(() => 0)
  let i = 0, j = 0
  const N = 4000
  for (let t = 0; t < N; t++) {
    A[i]++
    B[j]++
    for (let y = 0; y < b.length; y++) b[y] += m[i][y]
    for (let x = 0; x < a.length; x++) a[x] += m[x][j]
    i = a.indexOf(Math.max(...a))
    j = b.indexOf(Math.min(...b))
  }
  const x = A.map((v) => v / N), y = B.map((v) => v / N)
  return [x, y, m.reduce((t, row, r) => t + x[r] * row.reduce((u, v, q) => u + v * y[q], 0), 0)]
}
const focus = (w: W, keys: string[]): W => Object.fromEntries(Object.entries(w).map(([n, v]) => [n, keys.some((q) => n.startsWith(q)) ? v * 5 : v]))
export const STARTS: Record<string, W[]> = {
  elementalist: [ELEM, focus(ELEM, ['sigI', 'sigE', 'sigL']), focus(ELEM, ['c_']), focus(ELEM, ['light', 'heavy']), focus(ELEM, ['c_glacier', 'sigL']), focus(ELEM, ['sigF', 'sigW', 'super'])],
  enchanter: [ENCHW, focus(ENCHW, ['s_', 'det']), focus(ENCHW, ['s_fury', 'snap']), focus(ENCHW, ['aegis', 'fortify', 's_time']), focus(ENCHW, ['fuse', 'snap']), focus(ENCHW, ['s_veil', 's_blight', 'det'])],
  summoner: [SUMM, focus(SUMM, ['pull_']), focus(SUMM, ['call_dragon', 'call_golem', 'ord_golem']), focus(SUMM, ['call_wolf', 'ord_wolf', 'call_raven']), focus(SUMM, ['call_fairy', 'call_dragon', 'rally']), focus(SUMM, ['call_raven', 'ord_raven', 'call_golem']), focus(SUMM, ['call_wolf', 'call_golem', 'intercept'])],
}
export function matchup(k: Skill, rounds: number, finals: number, tries = Number(process.env.TRIES ?? 12), a = 'summoner', b = 'elementalist') {
  const S = STARTS[a].map((w) => ({ cls: a, w, k })), E = STARTS[b].map((w) => ({ cls: b, w, k }))
  const m: number[][] = []
  const fill = () => S.forEach((x, i) => E.forEach((y, j) => ((m[i] ??= [])[j] ??= rate(x, [y], [1], 80, 300000000 + i * 9000 + j * 200, false))))
  const track: number[] = []
  let sx: number[] = [], ex: number[] = [], v = 0
  for (let r = 0; r <= rounds; r++) {
    fill()
    ;[sx, ex, v] = solve(m)
    track.push(v)
    if (r === rounds) break
    const top = (p: Side[], x: number[]) => p[x.indexOf(Math.max(...x))].w
    S.push({ cls: a, k, w: improve(a, [top(S, sx), STARTS[a][r % STARTS[a].length]], E, ex, k, tries, 100000 * (r + 1)) })
    E.push({ cls: b, k, w: improve(b, [top(E, ex), STARTS[b][r % STARTS[b].length]], S.slice(0, sx.length), sx, k, tries, 100000 * (r + 1) + 50000) })
  }
  // The final duels: both best mixes, on fights neither has seen.
  let wins = 0, ms = 0
  const draw = (x: number[]) => { let q = Math.random(), n = 0; while (n < x.length - 1 && (q -= x[n]) > 0) n++; return n }
  for (let i = 0; i < finals; i++) {
    const d = duel(S[draw(sx)], E[draw(ex)], 190000000 + i, true)
    wins += d.won
    ms += d.ms - 1000
  }
  return { rate: wins / finals, s: ms / finals / 1000, track, S, E, sx, ex }
}

// ---- Trying numbers ------------------------------------------------------------------------------------
export function tweak(t: any) {
  if (t.hit) Object.assign(HIT_LOSS, t.hit)
  if (t.fade) Object.assign(FADE, t.fade)
  if (t.cadence) Object.assign(CADENCE_MS, t.cadence)
  if (t.bite) BITE.splice(0, 3, ...t.bite)
  if (t.link) Object.assign(LINK, t.link)
  if (t.ench) Object.assign(ENCH, t.ench)
  if (t.stance) Object.assign(STANCE, t.stance)
  if (t.icap) INTERCEPT_CAP.v = t.icap
  if (t.ishare) INTERCEPT_CAP.share = t.ishare
}
if (process.env.TWEAK) tweak(JSON.parse(process.env.TWEAK))

if (!process.env.CLASS_SIM_LIB) {
  const [who = 'all', rounds = '4', finals = '400'] = process.argv.slice(2)
  for (const n of who === 'all' ? Object.keys(SKILLS) : [who]) {
    for (const o of [tally, lives]) for (const key of Object.keys(o)) delete o[key]
    const A = process.env.A ?? 'summoner', B = process.env.B ?? 'elementalist'
    const r = matchup(SKILLS[n], Number(rounds), Number(finals), undefined, A, B)
    const se = Math.round(196 * Math.sqrt((r.rate * (1 - r.rate)) / Number(finals)))
    console.log(`${n.padEnd(9)} ${A} beats ${B} ${Math.round(r.rate * 100)}% (+/-${se}), ${r.s.toFixed(0)} s a fight. By round: ${r.track.map((x) => Math.round(x * 100)).join(' ')}`)
    for (const [f, l] of Object.entries(lives)) {
      const all = Object.values(l.lost).reduce((x, y) => x + y, 0)
      console.log(`   ${f.padEnd(7)} called ${(l.calls / Number(finals)).toFixed(1)}x a fight, out ${(l.out / l.ended).toFixed(1)} s, does its job ${(l.jobs / l.calls).toFixed(1)}x. Life goes to: ${Object.entries(l.lost).map(([m, x]) => `${m} ${Math.round((x / all) * 100)}%`).join(', ')}`)
    }
    for (const [cls, t] of Object.entries(tally)) {
      const sum = Object.values(t).reduce((x, y) => x + y, 0)
      console.log(`   ${cls}: ${Object.entries(t).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([m, x]) => `${m} ${Math.round((x / sum) * 100)}%`).join(', ')}`)
      const pulls = Object.entries(t).filter(([m]) => m.startsWith('pull '))
      if (pulls.length) console.log(`   ${cls} pulled calls: ${pulls.sort((x, y) => y[1] - x[1]).map(([m, x]) => `${m.slice(5)} ${((x / sum) * 100).toFixed(1)}%`).join(', ')}`)
      if (cls === 'enchanter' && sum > 0) {
        const pct = (x: number) => Math.round((x / sum) * 100)
        const spam = Object.entries(t).filter(([, x]) => pct(x) > 30).map(([m, x]) => `${m} (${pct(x)}%)`)
        const dead = Object.entries(t).filter(([, x]) => pct(x) < 3).map(([m, x]) => `${m} (${pct(x)}%)`)
        const plants = (t['plant fury'] ?? 0) + (t['plant blight'] ?? 0) + (t['plant time'] ?? 0) + (t['plant veil'] ?? 0)
        const pops = (t.detonate ?? 0) + (t['snap-pop'] ?? 0)
        const conv = plants > 0 ? Math.round((pops / plants) * 100) : 0
        console.log(`   enchanter audit: det/plant ${conv}%${spam.length ? ` | >30% spam: ${spam.join(', ')}` : ''}${dead.length ? ` | <3% dead: ${dead.join(', ')}` : ''}`)
      }
    }
  }
}
