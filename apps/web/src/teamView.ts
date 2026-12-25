// Online team fights: the server runs one Combat with its own fighter ids. Each player is sent it from
// their own point of view: they're 'player', a teammate is 'ally', foes are 'enemy' and 'enemy2', and
// their team is 'player'. (1v1 is the same thing with two fighters.)
import { other, type CombatView, type Fid, type FighterSpec, type Side } from './combat'

/** Server fighter id -> the id `me` sees it as. */
export function idsFor(fighters: readonly FighterSpec[], me: Fid): Record<Fid, Fid> {
  const mine = fighters.find((f) => f.id === me)?.team ?? 'player'
  const map: Record<Fid, Fid> = { [me]: 'player' }
  fighters.filter((f) => f.team === mine && f.id !== me).forEach((f, i) => (map[f.id] = i ? `ally${i + 1}` : 'ally'))
  fighters.filter((f) => f.team !== mine).forEach((f, i) => (map[f.id] = i ? `enemy${i + 1}` : 'enemy'))
  return map
}

const ORDER: Record<string, number> = { player: 0, ally: 1, ally2: 2, enemy: 3, enemy2: 4, enemy3: 5 }

/** The fight with its fighter ids renamed by `map` (and the teams swapped if `flip`). */
export function viewMapped(v: CombatView, map: Record<Fid, Fid>, flip: boolean): CombatView {
  const id = (x: Fid) => map[x] ?? x
  const team = (t: Side): Side => (flip ? other(t) : t)
  const out: Record<string, unknown> = {}
  // Every per-fighter record (hp, charge, shroud, ...) gets its keys renamed, whatever fields the fight adds later.
  for (const k in v) {
    const val = (v as unknown as Record<string, unknown>)[k]
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const rec = val as Record<string, unknown>
      let hasAny = false
      let allMapped = true
      for (const x in rec) {
        hasAny = true
        if (!(x in map)) {
          allMapped = false
          break
        }
      }
      if (hasAny && allMapped) {
        const mapped: Record<string, unknown> = {}
        for (const x in rec) mapped[map[x]] = rec[x]
        out[k] = mapped
      } else {
        out[k] = val
      }
    } else {
      out[k] = val
    }
  }
  const aim: Record<Fid, Fid | null> = {}
  for (const x in v.aim) {
    const y = v.aim[x]
    aim[id(x)] = y ? id(y) : y
  }
  const covering: Record<Fid, Fid | null> = {}
  for (const x in v.covering) {
    const y = v.covering[x]
    covering[id(x)] = y ? id(y) : y
  }
  return {
    ...(out as unknown as CombatView),
    fighters: v.fighters.map((f, seat) => ({ ...f, id: id(f.id), team: team(f.team), seat })).sort((a, b) => (ORDER[a.id] ?? 99) - (ORDER[b.id] ?? 99)),
    aim,
    ...(v.covering && { covering }),
    familiars: Object.fromEntries(Object.entries(v.familiars).map(([x, pack]) => [id(x), pack.map((f) => (f.to ? { ...f, to: id(f.to) } : f))])),
    marks: v.marks?.map((m) => ({ ...m, on: id(m.on), by: id(m.by) })),
    notes: v.notes.length ? v.notes.map((n) => ({ ...n, side: id(n.side) })) : v.notes,
    floats: v.floats.length ? v.floats.map((f) => ({ ...f, side: id(f.side) })) : v.floats,
    bolts: v.bolts.length ? v.bolts.map((b) => ({ ...b, from: team(b.from), by: id(b.by), to: id(b.to) })) : v.bolts,
    over: v.over && team(v.over),
  }
}

// Shroud keeps these about a Shrouded foe: that they're Shrouded, and what they've dealt. Their spells still
// show once thrown (bolts and the cast log). Their HP stays where it was when they went hidden, until 0.
const SHROUD_SHOWS = new Set(['hp', 'maxHp', 'shroud', 'shroudHp', 'dealt', 'aim', 'knocked'])
// Per-element maps empty out; anything else that's an object (a readied spell) becomes null.
const blank = (k: string, x: unknown) => (typeof x === 'number' ? 0 : typeof x === 'boolean' ? false : Array.isArray(x) ? [] : k === 'power' || k === 'boost' ? {} : null)

/** Shroud: nothing about a Shrouded foe is sent beyond SHROUD_SHOWS: no charge, mix or readied spell, no
 *  status (Aegis, burns, curses, countdowns, power), no floating numbers, no HP changes. Their icons are empty. */
export function hideShrouded(v: CombatView): CombatView {
  let hidden: Set<Fid> | null = null
  for (let i = 0; i < v.fighters.length; i++) {
    const f = v.fighters[i]
    if (f.team !== 'player' && v.shroud[f.id] > 0) {
      if (!hidden) hidden = new Set()
      hidden.add(f.id)
    }
  }
  if (!hidden) return v
  const out: Record<string, unknown> = { ...v }
  for (const k in v) {
    if (SHROUD_SHOWS.has(k)) continue
    const val = (v as unknown as Record<string, unknown>)[k]
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue
    const rec = val as Record<string, unknown>
    let hasHidden = false
    for (const h of hidden) {
      if (h in rec) {
        hasHidden = true
        break
      }
    }
    if (!hasHidden) continue
    const copy = { ...rec }
    for (const h of hidden) if (h in copy) copy[h] = blank(k, copy[h])
    out[k] = copy
  }
  const hp = { ...v.hp }
  for (const h of hidden) if (hp[h] > 0) hp[h] = v.shroudHp[h]
  return { ...(out as unknown as CombatView), hp, floats: v.floats.length ? v.floats.filter((f) => !hidden!.has(f.side)) : v.floats }
}
