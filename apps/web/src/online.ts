// Online play: one WebSocket to the game server. The server runs the fight; this mirrors its
// state for the page, relays your casting steps, and builds the opponent's cast from theirs.
import { MAX_HP, POWER_DECAY_MS, POWER_FLOOR, POWER_STEP, LOB_PULL_MS, type CombatView, type Fid, type HexView } from './combat'
import { type Arena, type OppCast, type Pt01 } from './battle'
import type { ClassId } from './classes'
import { loadOnlineClass, saveOnlineClass, loadMyLook } from './settings'
import { COUNTDOWNS, HEX_COUNTDOWNS, type ClientMsg, type HandCmd, type MapId, type OppEvent, type PartyInfo, type QueueInfo, type SeatInfo, type ServerMsg, type StateFields } from './protocol'
import type { TeamSnapshot } from './team'
import { chargeInfo, spellName } from './spells'
import { loadMe } from './account'

export type OnlinePhase = 'connecting' | 'reconnecting' | 'menu' | 'lobby' | 'countdown' | 'fighting' | 'over' | 'offline'

export interface LobbyInfo {
  phase: OnlinePhase
  code: string | null
  seats: SeatInfo[] // everyone in the room (team, ready, HP, connected)
  you: number // your seat
  host: number // the seat that sets HP
  countdownEnds: number | null // performance.now() time
  paused: boolean // fight paused: a whole team is reconnecting
  awayUntil: number | null // performance.now() time a disconnected player's seat is held until
  note: string | null // errors, "a player left"
  forfeit: { votes: number; needed: number; mine: boolean } | null // your team's forfeit vote, if one is going
  quick: boolean // this room was made by quick match
  ranked: boolean // ...for Ranked (rated, no rematch)
  map: MapId | null // the host's map for the next match (null = random)
  field: MapId // the map this match is played on (the server picks, so everyone's is the same)
  rated: { before: number; after: number; games: number; won: boolean } | null // your rating change from the last Ranked match
  name: string | null // what others see you as (your wizard name, or "Guest48213")
  guest: boolean
  queue: Queue // quick match: off, searching, or a match found
  party: PartyInfo | null // your party (2 players), or none
  chat: ChatLine[] // recent quick chat lines in your room, oldest first (the last few)
}
/** A quick chat line someone in your room sent. at = performance.now() when it came. */
export interface ChatLine {
  n: number
  from: Fid | null
  name: string
  line: number
  you: boolean
  at: number
}
/** Quick match on this side: times are performance.now(). */
export type Queue =
  | { state: 'off'; note?: string }
  | { state: 'searching'; since: number; mode: 'casual' | 'ranked'; size: '1v1' | '2v2' }
  | { state: 'found'; endsAt: number; others: Extract<QueueInfo, { state: 'found' }>['others']; you: boolean }

function localQueue(q: QueueInfo): Queue {
  if (q.state === 'searching') return { state: 'searching', since: performance.now(), mode: q.mode, size: q.size }
  if (q.state === 'found') return { state: 'found', endsAt: performance.now() + q.ms, others: q.others, you: q.you }
  return q
}

const EMPTY_VIEW: CombatView = {
  fighters: [
    { id: 'player', team: 'player', maxHp: MAX_HP },
    { id: 'enemy', team: 'enemy', maxHp: MAX_HP },
  ],
  aim: { player: null, enemy: null },
  hp: { player: MAX_HP, enemy: MAX_HP },
  maxHp: { player: MAX_HP, enemy: MAX_HP },
  silenced: { player: 0, enemy: 0 },
  static: { player: null, enemy: null },
  chill: { player: 0, enemy: 0 },
  chillMs: { player: 0, enemy: 0 },
  burning: { player: false, enemy: false },
  regen: { player: false, enemy: false },
  knocked: { player: 0, enemy: 0 },
  charge: { player: null, enemy: null },
  mix: { player: [], enemy: [] },
  shield: { player: 0, enemy: 0 },
  aegisStored: { player: 0, enemy: 0 },
  aegisMs: { player: 0, enemy: 0 },
  doom: { player: 0, enemy: 0 },
  shroud: { player: 0, enemy: 0 },
  shroudHp: { player: 0, enemy: 0 },
  guard: { player: 0, enemy: 0 },
  exposed: { player: 0, enemy: 0 },
  soaked: { player: 0, enemy: 0 },
  grounded: { player: 0, enemy: 0 },
  blessed: { player: 0, enemy: 0 },
  boost: { player: {}, enemy: {} },
  fog: { player: 0, enemy: 0 },
  fogShots: { player: 0, enemy: 0 },
  noHeal: { player: 0, enemy: 0 },
  power: { player: {}, enemy: {} },
  glacier: { player: 0, enemy: 0 },
  familiars: { player: [], enemy: [] },
  dust: { player: 0, enemy: 0 },
  storm: { player: false, enemy: false },
  ready: { player: null, enemy: null },
  fizzled: { player: 0, enemy: 0 },
  staggered: { player: 0, enemy: 0 },
  locked: { player: 0, enemy: 0 },
  recover: { player: 0, enemy: 0 },
  notes: [],
  dealt: { player: 0, enemy: 0 },
  floats: [],
  bolts: [],
  over: null,
}

const wsUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
const RETRY_MS = 1500
const RETRY_FOR_MS = 20000 // the server holds your seat 15 s; keep trying a little longer
const STROKE_HZ = 60 // stroke messages a second at most (the server allows 90 messages a second in all)

/** Who you are to the server. Per tab, kept across refreshes, so a refresh rejoins your room. */
function sessionToken() {
  try {
    let t = sessionStorage.getItem('spells-token')
    if (!t) sessionStorage.setItem('spells-token', (t = crypto.randomUUID()))
    return t
  } catch {
    return crypto.randomUUID()
  }
}
/** Remember that this tab is in an online room, so a refresh reopens online mode. */
export function setOnlineFlag(on: boolean) {
  try {
    if (on) sessionStorage.setItem('spells-online', 'online')
    else sessionStorage.removeItem('spells-online')
  } catch {
    /* ignore */
  }
}
/** 'online' if this tab is in an online room, or null. */
export function getOnlineFlag(): 'online' | null {
  try {
    const v = sessionStorage.getItem('spells-online')
    return v ? 'online' : null
  } catch {
    return null
  }
}

export class OnlineArena implements Arena {
  private ws!: WebSocket
  private token = sessionToken()
  private closed = false
  private droppedAt: number | null = null
  private view: CombatView = EMPTY_VIEW // the countdowns in it are filled in from `ends` when read
  private ends: Partial<Record<(typeof COUNTDOWNS)[number], Record<Fid, number>>> = {} // performance.now() end times (0 = none)
  private powerEnds: Record<Fid, Record<string, number>> | null = null // performance.now() time each weakened element is back to full
  private hexEnds: Record<Fid, HexView> | null = null // the Enchanter's clocks, as end times on our clock
  private frozenAt: number | null = null // paused: countdowns hold at this time
  private boltT = new Map<number, number>() // when each spell in flight was thrown, on our clock (performance.now())
  private conn: Record<Fid, 'away' | 'left'> = {}
  private myPullAt: number | null = null // your Lob's pull, as confirmed by the server (performance.now())
  private names: Record<Fid, string> = {} // players' names by fighter id (online)
  private casts: Record<Fid, OppCast | null> = {} // everyone else's spell in progress, by their id as you see them
  private sentAim: Fid | null | undefined = undefined
  private outbox: Pt01[] = [] // your stroke points not sent yet
  private sentAt = 0 // when the last stroke message went
  private sendTimer = 0 // a send waiting out the 60/s cap
  private outAspect = 16 / 9 // your visible view's width / height
  info: LobbyInfo = {
    phase: 'connecting',
    code: null,
    seats: [],
    you: 0,
    host: 0,
    countdownEnds: null,
    paused: false,
    awayUntil: null,
    note: null,
    forfeit: null,
    quick: false,
    ranked: false,
    map: null,
    field: 'tower',
    rated: null,
    queue: { state: 'off' },
    party: null,
    chat: [],
    name: null,
    guest: true,
  }

  constructor() {
    this.connect()
  }

  private connect() {
    const ws = (this.ws = new WebSocket(wsUrl()))
    ws.onopen = () => {
      this.droppedAt = null
      ws.send(JSON.stringify({ t: 'hello', token: this.token, look: loadMyLook(), cls: loadOnlineClass() } satisfies ClientMsg))
    }
    ws.onmessage = (e) => this.onMessage(JSON.parse(e.data) as ServerMsg)
    ws.onclose = () => {
      if (this.closed || ws !== this.ws) return
      // Lost the connection: keep retrying with the same token; the server holds our seat.
      this.droppedAt ??= performance.now()
      if (performance.now() - this.droppedAt > RETRY_FOR_MS) {
        this.info = { ...this.info, phase: 'offline', note: 'Disconnected from the server.' }
        return
      }
      this.info = { ...this.info, phase: 'reconnecting' }
      setTimeout(() => !this.closed && this.connect(), RETRY_MS)
    }
  }

  close() {
    this.closed = true
    if (this.sendTimer) {
      clearTimeout(this.sendTimer)
      this.sendTimer = 0
    }
    this.outbox.length = 0
    this.ws.close()
  }

  private send(msg: ClientMsg) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg))
  }

  // Lobby actions
  create() {
    this.info = { ...this.info, note: null }
    this.send({ t: 'create' })
  }
  join(code: string) {
    this.info = { ...this.info, note: null }
    this.send({ t: 'join', code })
  }
  ready() {
    this.send({ t: 'ready' })
  }
  unready() {
    this.send({ t: 'unready' })
  }
  forfeit() {
    this.send({ t: 'forfeit' })
  }
  switchTeam() {
    this.send({ t: 'team' })
  }
  // Quick match
  findMatch(mode: 'casual' | 'ranked' = 'casual', size: '1v1' | '2v2' = '1v1') {
    this.info = { ...this.info, note: null }
    this.send({ t: 'queue', mode, size })
  }
  // Parties (2 players; the leader queues 2v2 for both)
  makeParty() {
    this.info = { ...this.info, note: null }
    this.send({ t: 'party', op: 'create' })
  }
  joinParty(code: string) {
    this.info = { ...this.info, note: null }
    this.send({ t: 'party', op: 'join', code })
  }
  leaveParty() {
    this.send({ t: 'party', op: 'leave' })
  }
  /** Quick chat: a QUICK_CHAT line to everyone in your room. */
  say(line: number) {
    this.send({ t: 'chat', line })
  }
  private chatN = 0
  cancelMatch() {
    this.send({ t: 'unqueue' })
  }
  acceptMatch() {
    this.send({ t: 'accept' })
  }
  declineMatch() {
    this.send({ t: 'decline' })
  }
  /** Host: a player's max HP for the next match. */
  setHp(seat: number, hp: number) {
    this.send({ t: 'hp', seat, hp })
  }
  setMap(map: MapId | null) {
    this.send({ t: 'map', map })
  }
  /** Your class for queued matches and rooms; remembered on this device. */
  setClass(cls: ClassId) {
    saveOnlineClass(cls)
    this.send({ t: 'cls', cls })
  }
  leave() {
    this.send({ t: 'leave' })
    setOnlineFlag(false)
    if (this.sendTimer) {
      clearTimeout(this.sendTimer)
      this.sendTimer = 0
    }
    this.outbox.length = 0
    this.casts = {}
    this.resetView()
    this.info = { ...this.info, phase: 'menu', code: null, seats: [], paused: false, awayUntil: null, note: null }
  }

  private onMessage(m: ServerMsg) {
    switch (m.t) {
      case 'welcome':
        this.info = { ...this.info, name: m.name, guest: m.guest }
        // Not resumed = fresh start (or our seat expired): show the menu.
        if (!m.resumed) {
          // We were in a room and it's gone (server restarted, or the seat expired): say so instead of a silent menu.
          const lost = this.info.code !== null ? 'Lost connection to the match.' : this.info.note
          this.info = { ...this.info, phase: 'menu', code: null, seats: [], note: lost }
        }
        return
      case 'lobby': {
        setOnlineFlag(true)
        const was = this.info.phase
        // Mid-fight lobby updates (someone reconnecting) don't end the fight; the result arrives in 'state'.
        // After a fight, keep showing the result until someone readies up.
        // During the setup countdown, updates only say who's Ready: the countdown keeps going.
        const counting = !!m.counting && was === 'countdown'
        const phase = counting ? 'countdown' : was === 'fighting' ? 'fighting' : was === 'over' && !m.seats.some((s) => s.ready) ? 'over' : 'lobby'
        this.info = { ...this.info, chat: m.code === this.info.code ? this.info.chat : [], phase, code: m.code, seats: m.seats, you: m.you, host: m.host, countdownEnds: counting ? this.info.countdownEnds : null, quick: !!m.quick, ranked: !!m.ranked, map: m.map ?? null, field: m.field ?? 'tower' }
        if (!m.seats.some((s) => !s.here)) this.info.awayUntil = null
        return
      }
      case 'countdown':
        this.info = { ...this.info, rated: null }
        this.resetView()
        this.casts = {}
        this.sentAim = undefined
        this.info = { ...this.info, phase: 'countdown', countdownEnds: performance.now() + m.ms, note: null, forfeit: null }
        return
      case 'start':
        this.info = { ...this.info, phase: 'fighting', countdownEnds: null }
        return
      case 'state':
        this.onState(m.at, m.d)
        if (m.d.over) this.info = { ...this.info, phase: 'over' }
        return
      case 'pulled':
        this.myPullAt = performance.now()
        return
      case 'opp':
        return this.onOpp(m.from, m.ev)
      case 'away':
        this.info = { ...this.info, awayUntil: performance.now() + m.ms, note: null }
        return
      case 'back':
        this.info = { ...this.info, awayUntil: null, note: null }
        return
      case 'left':
        this.info = { ...this.info, awayUntil: null, note: m.forfeited ? 'A player left the match.' : 'A player left the room.' }
        return
      case 'forfeitVote':
        this.info = { ...this.info, forfeit: m.needed ? { votes: m.votes, needed: m.needed, mine: m.mine } : null }
        return
      case 'error':
        this.info = { ...this.info, note: m.msg }
        return
      case 'rated':
        this.info = { ...this.info, rated: { before: m.before, after: m.after, games: m.games, won: m.won } }
        void loadMe() // the Play menu and profile show the new standing
        return
      case 'queue': {
        // Keep the searching clock running when the server only repeats it (so the timer doesn't restart).
        const was = this.info.queue
        const queue = m.queue.state === 'searching' && was.state === 'searching' && was.mode === m.queue.mode && was.size === m.queue.size ? was : localQueue(m.queue)
        this.info = { ...this.info, queue }
        return
      }
      case 'party':
        this.info = { ...this.info, party: m.party }
        return
      case 'chat': {
        const line: ChatLine = { n: ++this.chatN, from: m.from, name: m.name, line: m.line, you: m.you, at: performance.now() }
        this.info = { ...this.info, chat: [...this.info.chat, line].slice(-4) }
        return
      }
    }
  }

  private resetView() {
    this.view = EMPTY_VIEW
    this.ends = {}
    this.powerEnds = null
    this.hexEnds = null
    this.boltT.clear()
    this.frozenAt = null
    this.conn = {}
    this.names = {}
  }

  /** The server sends only what changed. Countdowns come as end times on its clock (`at` = its now);
   *  they become end times on ours, so they run down here between updates and hold while paused. */
  private onState(at: number, d: Partial<StateFields>) {
    const now = performance.now()
    if (d.paused !== undefined) {
      if (d.paused && this.frozenAt === null) this.frozenAt = now
      else if (!d.paused && this.frozenAt !== null) {
        const held = now - this.frozenAt
        for (const r of [...Object.values(this.ends), ...Object.values(this.powerEnds ?? {})]) for (const id in r) if (r[id]) r[id] += held
        for (const h of Object.values(this.hexEnds ?? {})) for (const k of HEX_COUNTDOWNS) if (h[k]) h[k] += held
        for (const [id, t] of this.boltT) this.boltT.set(id, t + held)
        this.view = { ...this.view, bolts: this.view.bolts.map((b) => ({ ...b, t: b.t + held })) }
        this.frozenAt = null
      }
      this.info = { ...this.info, paused: d.paused }
    }
    const base = this.frozenAt ?? now
    const { conn, power, names, ...rest } = d
    delete rest.paused
    if (power) this.powerEnds = Object.fromEntries(Object.entries(power).map(([id, r]) => [id, Object.fromEntries(Object.entries(r).map(([el, end]) => [el, base + (end - at)]))]))
    for (const k of COUNTDOWNS) {
      const r = rest[k]
      if (!r) continue
      this.ends[k] = Object.fromEntries(Object.entries(r).map(([id, end]) => [id, end > 0 ? base + (end - at) : 0]))
      delete rest[k]
    }
    if (rest.hex) {
      this.hexEnds = Object.fromEntries(Object.entries(rest.hex).map(([id, h]) => {
        const e = { ...h }
        for (const k of HEX_COUNTDOWNS) e[k] = h[k] > 0 ? base + (h[k] - at) : 0
        return [id, e]
      }))
      delete rest.hex
    }
    if (rest.marks) rest.marks = rest.marks.map((m) => ({ ...m, t: base + (m.t - at) }))
    // Spells' throw times too: the arena draws them flying on our clock. Set once per spell, so an update that
    // arrives late doesn't make one jump.
    if (rest.bolts) {
      const was = this.boltT
      this.boltT = new Map(rest.bolts.map((b) => [b.id, was.get(b.id) ?? base + (b.t - at)]))
      rest.bolts = rest.bolts.map((b) => ({ ...b, t: this.boltT.get(b.id)! }))
    }
    if (rest.notes) rest.notes = rest.notes.map((n) => ({ ...n, t: base + (n.t - at) }))
    if (rest.floats) rest.floats = rest.floats.map((f) => ({ ...f, t: base + (f.t - at) }))
    this.view = { ...this.view, ...rest }
    if (conn) this.conn = conn
    if (names) this.names = names
  }

  /** The fight now, with each countdown's ms left worked out from its end time. */
  private viewNow(): CombatView {
    const t = this.frozenAt ?? performance.now()
    const out: CombatView = { ...this.view }
    // Paused: spells in flight hang where they are.
    const held = performance.now() - t
    if (held > 0 && out.bolts.length && this.frozenAt !== null) out.bolts = out.bolts.map((b) => ({ ...b, t: b.t + held }))
    for (const k in this.ends) {
      const r = this.ends[k as (typeof COUNTDOWNS)[number]]
      if (!r) continue
      const rec: Record<Fid, number> = {}
      for (const id in r) {
        const end = r[id]
        rec[id] = end ? Math.max(0, Math.round(end - t)) : 0
      }
      out[k as (typeof COUNTDOWNS)[number]] = rec
    }
    if (this.hexEnds) {
      out.hex = Object.fromEntries(Object.entries(this.hexEnds).map(([id, e]) => {
        const h = { ...e }
        for (const k of HEX_COUNTDOWNS) h[k] = e[k] ? Math.max(0, Math.round(e[k] - t)) : 0
        return [id, h]
      }))
    }
    // Weakened elements' power now, in % (as Combat.view gives it): it climbs back over time.
    if (this.powerEnds) {
      // Grounded: recovery is stopped until it ends, so the power holds still until then.
      const grounded = this.ends.grounded
      const power: Record<Fid, Record<string, number>> = {}
      for (const id in this.powerEnds) {
        const r = this.powerEnds[id]
        const base = Math.max(t, grounded?.[id] ?? 0)
        const rec: Record<string, number> = {}
        for (const el in r) {
          const left = r[el] - base
          const p = Math.floor(Math.max(POWER_FLOOR, 1 - (POWER_STEP * (left > 0 ? left : 0)) / POWER_DECAY_MS) * 100)
          if (p < 100) rec[el] = p
        }
        power[id] = rec
      }
      out.power = power
    }
    return out
  }

  private onOpp(from: Fid, ev: OppEvent) {
    const colorOf = (el: string | null) => (el ? chargeInfo(el).color : '#cccccc')
    const base = (el: string | null): OppCast => ({ el: el ?? '?', name: null, color: colorOf(el), phase: 'charge', points: [], view: { aspect: 16 / 9, fit: 'cover' }, progress: null })
    const cur = this.casts[from] ?? null
    const set = (c: OppCast | null) => (this.casts[from] = c)
    switch (ev.kind) {
      case 'charge':
        set(ev.el ? { ...(cur ?? base(ev.el)), el: ev.el, color: colorOf(ev.el) } : cur?.points.length ? cur : null)
        return
      case 'stroke': {
        const o = cur ?? base(null)
        // Fractions of what they saw in their window; shown filling this panel the same way.
        const pts = ev.pts.map(([x, y]) => ({ x, y }))
        set({ ...o, phase: 'draw', name: null, points: [...o.points, ...pts].slice(-600), view: { aspect: ev.a, fit: 'cover' } })
        return
      }
      case 'readied':
        set({ ...(cur ?? base(ev.el)), el: ev.el, color: colorOf(ev.el), phase: 'ready', name: spellName(ev.el, ev.shape), shape: ev.shape })
        return
      case 'cleared':
        set(cur && cur.el !== '?' ? { ...cur, phase: 'charge', points: [], name: null } : null)
        return
      case 'cast':
        set(null)
        return
      case 'pull':
        if (cur) set({ ...cur, pullAt: performance.now() })
        return
    }
  }

  // What you did → the server, which decides what it means (and tells the opponent)
  sign(el: string) {
    this.send({ t: 'sign', el })
  }
  /** Sent as drawn (Dec 5), so their screen gets your line in small, steady pieces: at most STROKE_HZ messages a
   *  second, whatever the camera's frame rate. Points that come in faster wait and go together. */
  stroke(points: Pt01[], aspect: number) {
    this.outbox.push(...points)
    this.outAspect = aspect
    if (this.sendTimer) return
    const wait = this.sentAt + 1000 / STROKE_HZ - performance.now()
    if (wait <= 0) this.flush()
    else
      this.sendTimer = window.setTimeout(() => {
        this.sendTimer = 0
        this.flush()
      }, wait)
  }
  drew(shape: string | null) {
    this.flush()
    this.send({ t: 'drew', shape })
  }
  cleared() {
    this.outbox = []
    this.send({ t: 'cleared' })
  }
  pull() {
    this.send({ t: 'pull' })
  }
  /** The hold isn't sent: the server times a Lob itself (from its 'pulled' reply). */
  push(heldMs = 0, snap = false, arc = false) {
    void heldMs // the server times the hold itself
    this.myPullAt = null
    this.send({ t: 'push', ...(snap && { snap }), ...(arc && { arc }) })
  }
  /** Dec 19: the class hand moves. Online never sent these, so the Enchanter couldn't cast and Pack did nothing. */
  enchCmd(dir: 'push' | 'pull' | 'drop') {
    this.cmd(dir)
  }
  packCmd(cmd: 'rally' | 'intercept') {
    this.cmd(cmd)
  }
  private cmd(cmd: HandCmd) {
    this.send({ t: 'cmd', cmd })
  }
  /** When your Lob's hold ring starts: once the server confirmed the pull (null = not pulling). */
  pullStart(): number | null {
    return this.myPullAt
  }
  /** Team fights: who your next throw goes to (sent only when it changes). */
  aim(target: Fid | null) {
    if (target === this.sentAim) return
    this.sentAim = target
    this.send({ t: 'aim', target })
  }
  parry() {
    this.send({ t: 'parry' })
  }
  uncharge() {
    this.send({ t: 'uncharge' })
  }

  private flush() {
    if (this.sendTimer) {
      clearTimeout(this.sendTimer)
      this.sendTimer = 0
    }
    if (!this.outbox.length) return
    this.sentAt = performance.now()
    this.send({ t: 'stroke', a: Math.round(this.outAspect * 1000) / 1000, pts: this.outbox.map((p) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4]) }) // 4 places: the server reads the drawing from these
    this.outbox = []
  }

  update(): TeamSnapshot {
    // The server's state wins: a readied spell that faded, or a charge that's gone (silenced, faded).
    for (const [id, o] of Object.entries(this.casts)) {
      if (o?.phase === 'ready' && !this.view.ready[id]) this.casts[id] = null
      else if (o?.phase === 'charge' && !this.view.charge[id]) this.casts[id] = null
    }
    if (!this.view.ready.player) this.myPullAt = null // the spell went (thrown, faded, knocked off): no hold
    // A Lob's pull back: how far along (their pull was timed from when the server relayed it).
    const now = performance.now()
    const live = Object.fromEntries(Object.entries(this.casts).map(([id, c]) => [id, c?.pullAt !== undefined ? { ...c, pull: Math.min(1, (now - c.pullAt) / LOB_PULL_MS) } : c]))
    return { ...this.viewNow(), casts: live, enemyCast: live.enemy ?? null, conn: this.conn, names: this.names, running: this.info.phase === 'fighting' }
  }
}
