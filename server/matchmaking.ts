// Quick match's team picking, with no server state: who in a line plays whom (plans/accounts.md "Matchmaking").
// The queue itself (lines, proposals, misses) is in index.ts.
import type { WebSocket } from 'ws'

export type Size = '1v1' | '2v2'
export type Mode = 'casual' | 'ranked'
export interface Member {
  ws: WebSocket
  token: string
  rating: number // Ranked: this queue's rating; Casual: unused
}
export interface Entry {
  members: Member[] // 1, or a party of 2
  since: number
  guest: boolean // guests only meet guests; signed-in players only meet signed-in players
  mode: Mode
  size: Size
}

const avg = (ms: Member[]) => ms.reduce((n, m) => n + m.rating, 0) / ms.length
export const playersOf = (es: Entry[]) => es.flatMap((e) => e.members)

/** Ranked: how far apart two ratings may be after waiting `ms`. Starts at ±WINDOW_START, grows WINDOW_STEP every
 *  WINDOW_EVERY_MS, and stops at ±WINDOW_MAX (no anyone-goes: you keep waiting rather than get a mismatch). The
 *  closest rating inside the window is always picked first. */
const WINDOW_START = 50
const WINDOW_STEP = 50
const WINDOW_EVERY_MS = 10_000
const WINDOW_MAX = 400 // reached after 70 s
const window = (ms: number) => Math.min(WINDOW_MAX, WINDOW_START + WINDOW_STEP * Math.floor(ms / WINDOW_EVERY_MS))
/** Casual: the same idea, much looser and faster (speed first): ±200, +100 every 5 s, anyone after 20 s. */
const CASUAL_START = 200
const CASUAL_STEP = 100
const CASUAL_EVERY_MS = 5_000
const CASUAL_ANYONE_MS = 20_000
const casualWindow = (ms: number) => (ms >= CASUAL_ANYONE_MS ? Infinity : CASUAL_START + CASUAL_STEP * Math.floor(ms / CASUAL_EVERY_MS))

/** Ranked 2v2: the most two teammates' ratings may differ (a party, or two solos put together). Nov 27: 400, was 300. */
export const TEAM_GAP = 400
const NEAREST = 7 // 2v2: rating neighbours tried around each anchor (C(7,3) = 35 tries, not every 4 of the line)
const ANCHORS = 10 // 2v2: oldest entries tried as anchors per pass

/** The k entries nearest `rating` in a rating-sorted array (binary search, then outwards). */
function nearest(sorted: Entry[], rating: number, k: number, skip: Set<Entry>) {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (avg(sorted[mid].members) < rating) lo = mid + 1
    else hi = mid
  }
  const out: Entry[] = []
  let l = lo - 1
  let r = lo
  while (out.length < k && (l >= 0 || r < sorted.length)) {
    const gl = l >= 0 ? rating - avg(sorted[l].members) : Infinity
    const gr = r < sorted.length ? avg(sorted[r].members) - rating : Infinity
    const e = gl <= gr ? sorted[l--] : sorted[r++]
    if (!skip.has(e)) out.push(e)
  }
  return out
}

/** Two teams from one line (oldest first), or null. Casual: the oldest who fit. Ranked: team averages inside
 *  everyone's window, searched by rating (sorted + nearest neighbours) instead of trying every pair. */
export function makeTeams(line: Entry[], size: Size, ranked: boolean): [Entry[], Entry[]] | null {
  const now = Date.now()
  const win = (e: Entry) => (ranked ? window : casualWindow)(now - e.since)
  const teamOk = (t: Entry[]) => {
    if (!ranked) return true
    const rs = playersOf(t).map((m) => m.rating)
    return Math.max(...rs) - Math.min(...rs) <= TEAM_GAP
  }
  const fits = (a: Entry[], b: Entry[]) => teamOk(a) && teamOk(b) && Math.abs(avg(playersOf(a)) - avg(playersOf(b))) <= Math.min(...[...a, ...b].map(win))
  const byRating = (es: Entry[]) => [...es].sort((x, y) => avg(x.members) - avg(y.members))
  if (size === '1v1') {
    if (line.length < 2) return null
    // Oldest first: their closest rating neighbour inside both windows (walk out from them; stop past their window).
    const sorted = byRating(line)
    const at = new Map(sorted.map((e, i) => [e, i]))
    for (const a of line) {
      const i = at.get(a)!
      const ra = avg(a.members)
      let best: Entry | null = null
      let gap = Infinity
      for (const dir of [-1, 1]) {
        for (let j = i + dir; j >= 0 && j < sorted.length; j += dir) {
          const g = Math.abs(avg(sorted[j].members) - ra)
          if (g > win(a) || g >= gap) break
          if (g <= win(sorted[j])) {
            best = sorted[j]
            gap = g
            break
          }
        }
      }
      if (best) return [[a], [best]]
    }
    return null
  }
  const parties = line.filter((e) => e.members.length === 2)
  const solos = line.filter((e) => e.members.length === 1)
  // Party vs party: each party (oldest first) against its nearest-rated parties.
  const partiesSorted = byRating(parties)
  for (const p of parties.slice(0, ANCHORS)) for (const q of nearest(partiesSorted, avg(p.members), NEAREST, new Set([p]))) if (fits([p], [q])) return [[p], [q]]
  // A party vs two solos near its rating.
  const solosSorted = byRating(solos)
  for (const p of parties.slice(0, ANCHORS)) {
    const near = nearest(solosSorted, avg(p.members), NEAREST, new Set())
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) if (fits([p], [near[i], near[j]])) return [[p], [near[i], near[j]]]
  }
  // Four solos: an anchor (oldest first) and three of its nearest, split the fairest way that keeps teammates close.
  for (const a of solos.slice(0, ANCHORS)) {
    const near = nearest(solosSorted, avg(a.members), NEAREST, new Set([a]))
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++)
        for (let k = j + 1; k < near.length; k++) {
          const q = byRating([a, near[i], near[j], near[k]])
          const splits: [Entry[], Entry[]][] = [
            [[q[0], q[3]], [q[1], q[2]]],
            [[q[0], q[2]], [q[1], q[3]]],
            [[q[0], q[1]], [q[2], q[3]]],
          ]
          const gap = ([x, y]: [Entry[], Entry[]]) => Math.abs(avg(playersOf(x)) - avg(playersOf(y)))
          const best = splits.filter(([x, y]) => fits(x, y)).sort((p, r) => gap(p) - gap(r))[0]
          if (best) return best
        }
  }
  return null
}
