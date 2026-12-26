// Training dummy with a second enemy (Overview.md, "Team modes"): you against two dummies, each with
// its own spells. Nobody can be hurt. The fight engine supports teams; this is the first use of it.
import { hideShrouded } from './teamView'
import { signsFor } from './spells'
import type { ClassId } from './classes'
import type { HandCmd } from './protocol'
import type { DummyPace } from './settings'
import { LOB_MIN_MS, LOB_PULL_MS, Combat, canLob, type Fid, type FighterSpec } from './combat'
import { DUMMY_EVERY_MS, dummyMove, dummyParry, dummySpell, signTimes, type Arena, type Cast, type OppCast, type Snapshot } from './battle'

export const FOES: Fid[] = ['enemy', 'enemy2'] // left, right
const JITTER = 0.2
const GUARD_EVERY_MS = 1700 // the teammate lesson: the dummies take turns, so a rock always comes while Intercept is up (INTERCEPT_MS)
const PACE: DummyPace = { castPct: 100, gapMs: DUMMY_EVERY_MS, parryPct: 0, spellPct: {} }

const SPECS: FighterSpec[] = [
  { id: 'player', team: 'player', maxHp: Infinity },
  { id: 'enemy', team: 'enemy', maxHp: Infinity },
  { id: 'enemy2', team: 'enemy', maxHp: Infinity },
]
/** Dec 16: a teammate dummy on your side (Training "Teammate"), so 2v2 can be tried alone. */
const ALLY: FighterSpec = { id: 'ally', team: 'player', maxHp: Infinity }

type BotCast = ReturnType<typeof dummySpell> & { start: number; ends: number; signs?: { at: number; el: string }[]; pulled?: number; how?: Cast['how'] }

export interface TeamSnapshot extends Snapshot {
  casts: Record<Fid, OppCast | null> // each dummy's spell in progress
}

export class TeamArena implements Arena {
  cls: ClassId = 'elementalist' // your class (takes effect on reset)
  classes: Record<Fid, ClassId> = {} // each bot's class (takes effect on reset)
  ally = false // a teammate on your side (takes effect on reset): it casts at the dummies
  /** The tutorial's teammate step (takes effect on reset): the dummies throw rocks at your teammate, who stands still, and
   *  your familiars are already out and never tire. */
  guardLesson = false
  private guardAt = 0 // ...when the next one may start its rock
  private combat = new Combat({ fighters: SPECS })
  attacking = false
  pools: Record<Fid, string[]> = {} // moves each bot may use (dummyKits.ts)
  paces: Record<Fid, DummyPace> = {} // each bot's speed, rest, parries and Supers
  private parrySeen = new Set<number>()
  private casts: Record<Fid, BotCast | null> = {}
  private nextAt: Record<Fid, number> = {}
  private knockedSeen: Record<Fid, number> = {}

  reset() {
    const specs = (this.ally ? [...SPECS, ALLY] : SPECS).map((f) => ({ ...f, cls: this.clsOf(f.id) }))
    this.combat = new Combat({ fighters: specs })
    if (this.guardLesson) {
      this.combat.ageless = true
      this.combat.lessonPack('player', ['wolf', 'golem'], performance.now())
    }
    this.restartCasts()
  }
  private clsOf(id: Fid): ClassId {
    return id === 'player' ? this.cls : (this.classes[id] ?? 'elementalist')
  }
  /** Who casts on their own: the two dummies, and the teammate when there is one. */
  private get bots(): Fid[] {
    return this.ally ? [...FOES, 'ally'] : FOES
  }
  setAttacking(on: boolean) {
    this.attacking = on
    this.bots.forEach((id) => this.combat.clearCast(id)) // stopped mid-cast: their charges and drawings go too
    this.restartCasts()
  }
  private restartCasts() {
    const now = performance.now()
    this.casts = {}
    this.knockedSeen = {}
    this.bots.forEach((id, k) => (this.nextAt[id] = now + 1000 + 1300 * k)) // staggered, so they don't cast in sync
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
  /** Your aim (null = your default target). */
  aim(target: Fid | null) {
    this.combat.aim('player', target)
  }
  /** Who your spell would go to right now (for the highlight). */
  targetFor(el: string, shape: string) {
    return this.combat.targetOf('player', el, shape)
  }

  private bot(id: Fid, now: number) {
    if (this.guardLesson && id === 'ally') return
    const { castPct, gapMs, spellPct, pullPct = 0, pullMs = 0 } = this.guardLesson ? { ...PACE, gapMs: 0 } : (this.paces[id] ?? PACE)
    // Interrupted or knocked down: its spell is gone; it starts over a bit later.
    const knocked = this.combat.view(now).knocked[id]
    if (this.casts[id] && (this.combat.isSilenced(id, now) || !this.combat.chargeOf(id) || knocked !== (this.knockedSeen[id] ?? 0))) {
      this.casts[id] = null
      this.nextAt[id] = now + gapMs / 2
    }
    this.knockedSeen[id] = knocked
    const pool = this.guardLesson ? ['E:h'] : (this.pools[id] ?? [])
    const next = !this.casts[id] && (!this.guardLesson || now >= this.guardAt) && now >= (this.nextAt[id] ?? 0) && !this.combat.isSilenced(id, now) ? dummyMove(this.combat, id, this.clsOf(id), pool, now) : null
    if (next) {
      this.guardAt = now + GUARD_EVERY_MS
      const { el, shape, how } = next
      const sp = dummySpell(el, shape, ((spellPct[next.key ?? `${el}:${shape}`] ?? 100) * castPct) / 10000)
      const signs = signsFor(el) // a combo: C, then its two letters right after, then it draws
      const pulled = !how && canLob(el, shape) && Math.random() * 100 < pullPct ? pullMs || LOB_MIN_MS + Math.random() * (LOB_PULL_MS - LOB_MIN_MS) : 0
      this.casts[id] = { ...sp, start: now, ends: now + sp.chargeMs + sp.drawMs + sp.readyMs + pulled, signs: signTimes(sp, signs, now), pulled, how }
      // Aimed as it starts, so you can see it's coming at you (or at your teammate). The teammate picks a dummy.
      const mates: Fid[] = this.guardLesson ? ['ally'] : this.ally ? ['player', 'ally'] : ['player']
      const at = id === 'ally' ? FOES[Math.floor(Math.random() * 2)] : mates[Math.floor(Math.random() * mates.length)]
      this.combat.aim(id, el === 'A' ? null : at)
      this.combat.sign(id, signs[0], now)
    }
    const c = this.casts[id]
    while (c?.signs?.length && now >= c.signs[0].at) this.combat.sign(id, c.signs.shift()!.el, now)
    if (c) this.combat.drawing(id, now)
    if (c && now >= c.ends) {
      this.casts[id] = null
      this.nextAt[id] = now + gapMs * (1 + (Math.random() * 2 - 1) * JITTER)
      this.combat.drew(id, c.shape, now)
      if (c.how && c.how !== 'push') this.combat.handCommand(id, c.how, now)
      else this.combat.push(id, now, c.pulled ?? 0)
    }
  }

  private castView(id: Fid, now: number): OppCast | null {
    const e = this.casts[id]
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

  liveCasts(now: number): Record<Fid, OppCast | null> {
    const casts: Record<Fid, OppCast | null> = {}
    for (const id of this.bots) casts[id] = this.attacking ? this.castView(id, now) : null
    return casts
  }

  update(now: number): TeamSnapshot {
    if (this.guardLesson) for (const id of ['player', ...FOES]) this.combat.refillPower(id)
    this.combat.update(now)
    for (const id of this.bots) dummyParry(this.combat, [id], this.paces[id]?.parryPct ?? 0, this.parrySeen, now)
    if (this.attacking) for (const id of this.bots) this.bot(id, now)
    const casts = this.liveCasts(now)
    return { ...hideShrouded(this.combat.view(now)), casts, enemyCast: casts.enemy ?? null, running: true }
  }
}
