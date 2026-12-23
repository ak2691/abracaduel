// Geometric stroke helpers and exact feature-counting validators shared by shapes.ts.
export interface Pt {
  x: number
  y: number
}

export const DOOM_CURVE = 74 // degrees the scythe blade must turn smoothly
const CURVE_STEP = 6
const CURVE_QUIET = 1.5
const CURVE_FLAT = 4
export const TIP_SHARP = 95 // degrees the blade turns over 2 steps at its far end
const TIP_ARRIVE = 20

/** Wrap an angle delta into [-PI, PI]. */
export const wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d))

/** Evenly spaced along the path (linear interpolation on arc length). */
export function resample(p: Pt[], n: number): Pt[] {
  const cum = [0]
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y))
  const L = cum[cum.length - 1]
  const out: Pt[] = []
  let j = 0
  for (let k = 0; k < n; k++) {
    const t = (L * k) / (n - 1)
    while (j < p.length - 2 && cum[j + 1] < t) j++
    const seg = cum[j + 1] - cum[j]
    const f = seg > 0 ? Math.min(1, Math.max(0, (t - cum[j]) / seg)) : 0
    out.push({ x: p[j].x + f * (p[j + 1].x - p[j].x), y: p[j].y + f * (p[j + 1].y - p[j].y) })
  }
  return out
}

export function pathLength(pts: Pt[]) {
  let d = 0
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  return d
}

/** A straight stroke: endpoints nearly as far apart as the path is long (ends ignored: finger hooks). */
export function isLine(points: Pt[]) {
  const even = resample(points, 64)
  const core = even.slice(10, 54)
  let len = 0
  for (let i = 1; i < core.length; i++) len += Math.hypot(core[i].x - core[i - 1].x, core[i].y - core[i - 1].y)
  const a = core[0]
  const b = core[core.length - 1]
  return Math.hypot(b.x - a.x, b.y - a.y) / (len || 1) > 0.9
}

/** Counterspell: a null sign (circle with a straight diagonal line through it). */
export function nullSign(points: Pt[]) {
  const N = 96
  const p = resample(points, N)
  const total = pathLength(p) || 1
  const straight = (s: Pt[]) => {
    const a = s[0]
    const b = s[s.length - 1]
    return Math.hypot(b.x - a.x, b.y - a.y) / (pathLength(s) || 1)
  }
  for (const full of [p, [...p].reverse()]) {
    const q = full.slice(0, N - 5)
    let k = q.length - 8
    if (straight(q.slice(k)) < 0.8) continue
    while (k > 0 && straight(q.slice(k - 1)) >= 0.87) k--
    const line = q.slice(k)
    const hook = full.slice(q.length - 1)
    const head = q.slice(0, k + 1)
    if (head.length < 24 || pathLength(line) < 0.12 * total) continue
    const cx = head.reduce((s, t) => s + t.x, 0) / head.length
    const cy = head.reduce((s, t) => s + t.y, 0) / head.length
    const d = head.map((t) => Math.hypot(t.x - cx, t.y - cy))
    const r = d.reduce((s, v) => s + v, 0) / d.length
    if (r <= 0) continue
    const sd = Math.sqrt(d.reduce((s, v) => s + (v - r) ** 2, 0) / d.length)
    if (sd / r > 0.3) continue
    if (Math.min(...d) < 0.45 * r) continue
    let turn = 0
    for (let i = 1; i < head.length; i++) turn += wrap(Math.atan2(head[i].y - cy, head[i].x - cx) - Math.atan2(head[i - 1].y - cy, head[i - 1].x - cx))
    if (Math.abs(turn) < 1.6 * Math.PI) continue
    const a = line[0]
    const b = line[line.length - 1]
    const m = line[Math.floor(line.length * 0.35)]
    const ang = (Math.atan2(Math.abs(b.y - m.y), Math.abs(b.x - m.x)) * 180) / Math.PI
    if (ang < 15 || ang > 75) continue
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const off = Math.abs((b.x - a.x) * (cy - a.y) - (b.y - a.y) * (cx - a.x)) / len
    if (off > 0.55 * r) continue
    const da = Math.hypot(a.x - cx, a.y - cy)
    const db = Math.max(...hook.map((t) => Math.hypot(t.x - cx, t.y - cy)))
    if ((a.x - cx) * (b.x - cx) + (a.y - cy) * (b.y - cy) >= 0) continue
    if (Math.min(da, db) < 0.6 * r || Math.max(da, db) > 2.2 * r) continue
    return true
  }
  return false
}

/** 3x3 linear solve (Cramer's rule); null if singular. */
function solve3(m: number[][], r: number[]): [number, number, number] | null {
  const det = (a: number[][]) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0])
  const d = det(m)
  if (Math.abs(d) < 1e-12) return null
  const col = (k: number) => m.map((row, i) => row.map((v, j) => (j === k ? r[i] : v)))
  return [det(col(0)) / d, det(col(1)) / d, det(col(2)) / d]
}

/** Meteor's spikes: sharp upward tips above the fitted lower-half circle (must be 4). */
export function spikeCount(points: Pt[]) {
  const N = 128
  const K = 2
  const q = resample(points, N)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const v of q) [x0, x1, y0, y1] = [Math.min(x0, v.x), Math.max(x1, v.x), Math.min(y0, v.y), Math.max(y1, v.y)]
  const s = Math.max(x1 - x0, y1 - y0) || 1
  const ys = q.map((v) => v.y).sort((m, n) => m - n)
  const med = ys[N >> 1]
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  const R = [0, 0, 0]
  for (const v of q) {
    if (v.y <= med) continue
    const row = [2 * v.x, 2 * v.y, 1]
    const t = v.x * v.x + v.y * v.y
    for (let i = 0; i < 3; i++) {
      R[i] += row[i] * t
      for (let j = 0; j < 3; j++) M[i][j] += row[i] * row[j]
    }
  }
  const sol = solve3(M, R)
  if (!sol) return 0
  const [cx, cy, c] = sol
  const r = Math.sqrt(Math.max(1e-9, c + cx * cx + cy * cy))
  let n = 0
  let last = -99
  for (let i = K; i < N - K; i++) {
    const y = q[i].y
    if (y > cy - 0.8 * r) continue
    let top = true
    for (let j = i - K; j <= i + K; j++) if (q[j].y < y - 1e-9) top = false
    if (!top || (q[i - K].y - y) / s < 0.01 || (q[i + K].y - y) / s < 0.01) continue
    const ax = q[i - K].x - q[i].x, ay = q[i - K].y - y, bx = q[i + K].x - q[i].x, by = q[i + K].y - y
    const ang = (Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1)))) * 180) / Math.PI
    if (ang < 135 && i - last > K) {
      n++
      last = i
    }
  }
  return n
}

/** Sunfire's points: corners turning sharply the loop's way (must be 8). */
export function sunTips(points: Pt[]) {
  const N = 160
  const K = 5
  const q = resample(points, N).slice(0, -1)
  const m = q.length
  const dir = (i: number, j: number) => {
    const a = q[((i % m) + m) % m], b = q[((j % m) + m) % m]
    return Math.atan2(b.y - a.y, b.x - a.x)
  }
  const turn = q.map((_, i) => wrap(dir(i, i + K) - dir(i - K, i)))
  const sgn = Math.sign(turn.reduce((a, b) => a + b, 0)) || 1
  const t = turn.map((x) => (x * sgn * 180) / Math.PI)
  let n = 0
  let last = -99
  for (let i = 0; i < m; i++)
    if (t[i] > 30 && t[i] >= t[(i - 1 + m) % m] && t[i] >= t[(i + 1) % m] && i - last > K) {
      n++
      last = i
    }
  return n
}

/** Plasma's petals: trips out from the middle that turn back before the ball (must be 3). Dec 21: hands rarely put the
 *  middle in the exact centre, so it looks for the petals from several spots near it and keeps the most it finds. */
export function plasmaPetals(points: Pt[]) {
  const q = resample(points, 200)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const v of q) [x0, x1, y0, y1] = [Math.min(x0, v.x), Math.max(x1, v.x), Math.min(y0, v.y), Math.max(y1, v.y)]
  const size = Math.max(x1 - x0, y1 - y0) / 2 || 1
  let best = 0
  for (const dx of [-0.2, -0.1, 0, 0.1, 0.2])
    for (const dy of [-0.2, -0.1, 0, 0.1, 0.2]) best = Math.max(best, petalsFrom(q, (x0 + x1) / 2 + dx * size, (y0 + y1) / 2 + dy * size))
  return best
}
const HUB = 0.17 // a petal is back at the middle inside this share of the ball's radius
function petalsFrom(q: Pt[], cx: number, cy: number) {
  const r = q.map((v) => Math.hypot(v.x - cx, v.y - cy))
  const max = Math.max(...r) || 1
  let n = 0
  let out = false
  let top = 0
  let len = 0
  for (let i = 0; i < r.length; i++) {
    const v = r[i] / max
    const step = i ? Math.hypot(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y) / max : 0
    if (!out) {
      if (v > HUB) [out, top, len] = [true, v, step]
    } else {
      top = Math.max(top, v)
      len += step
      if (v < HUB) {
        if (top > 0.25 && len < 3.5) n++
        out = false
      }
    }
  }
  return n
}

/** Steam's humps: the dents between them, all the way round the puff (must be 8: 3 on top, 1 each side, 3 below). */
export function puffHumps(points: Pt[]) {
  const M = 160
  const K = 4 // how far either side a turn is measured, and how far apart two dents must be
  let q = resample(points, M)
  const at = (i: number) => q[(i + M) % M]
  for (let s = 0; s < 4; s++) q = q.map((v, i) => ({ x: (at(i - 1).x + 2 * v.x + at(i + 1).x) / 4, y: (at(i - 1).y + 2 * v.y + at(i + 1).y) / 4 }))
  let area = 0
  for (let i = 0; i < M; i++) area += q[i].x * at(i + 1).y - at(i + 1).x * q[i].y
  // A dent turns against the way the loop goes.
  const dent = q.map((v, i) => {
    const a = at(i - K), b = at(i + K)
    return -Math.sign(area) * wrap(Math.atan2(b.y - v.y, b.x - v.x) - Math.atan2(v.y - a.y, v.x - a.x))
  })
  let n = 0
  for (let i = 0; i < M; i++) {
    let peak = dent[i] > -0.1
    for (let d = 1; peak && d <= K; d++) if (dent[(i + d) % M] > dent[i] || dent[(i - d + M) % M] >= dent[i]) peak = false
    if (peak) n++
  }
  return n
}

/** Ramer-Douglas-Peucker simplification. */
function simplify(p: Pt[], eps: number): Pt[] {
  if (p.length < 3) return p
  const [a, b] = [p[0], p[p.length - 1]]
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  let far = 0, at = 0
  for (let i = 1; i < p.length - 1; i++) {
    const d = Math.abs((b.x - a.x) * (a.y - p[i].y) - (a.x - p[i].x) * (b.y - a.y)) / len
    if (d > far) [far, at] = [d, i]
  }
  if (far <= eps) return [a, b]
  return [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)]
}

function stormParts(points: Pt[]) {
  const raw = resample(points, 200)
  const q = raw.map((_, i) => {
    let x = 0, y = 0, n = 0
    for (let j = Math.max(0, i - 2); j <= Math.min(raw.length - 1, i + 2); j++) [x, y, n] = [x + raw[j].x, y + raw[j].y, n + 1]
    return { x: x / n, y: y / n }
  })
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const v of q) [x0, x1, y0, y1] = [Math.min(x0, v.x), Math.max(x1, v.x), Math.min(y0, v.y), Math.max(y1, v.y)]
  const w = x1 - x0 || 1, h = y1 - y0 || 1
  const BINS = 24
  let bottom = y0
  for (let k = 0; k < BINS; k++) {
    const lo = y0 + (h * k) / BINS, hi = y0 + (h * (k + 1)) / BINS
    const xs = q.filter((v) => v.y >= lo && v.y <= hi).map((v) => v.x)
    if (xs.length && Math.max(...xs) - Math.min(...xs) >= 0.6 * w) bottom = hi
  }
  return { q, w, h, y0, bottom }
}

export function cloudBumps(points: Pt[]) {
  const { q, h, y0, bottom } = stormParts(points)
  if (bottom === y0 || bottom > y0 + 0.7 * h) return 0
  const prom = 0.12 * (bottom - y0)
  const below = bottom + 0.04 * h
  let bestStart = 0, bestLen = 0, curStart = -1
  for (let i = 0; i <= q.length; i++) {
    const inCloud = i < q.length && q[i].y <= below
    if (inCloud && curStart < 0) curStart = i
    else if (!inCloud && curStart >= 0) {
      if (i - curStart > bestLen) [bestStart, bestLen] = [curStart, i - curStart]
      curStart = -1
    }
  }
  let n = 0, seekTop = true, lo = Infinity, hi = -Infinity
  for (let i = bestStart; i < bestStart + bestLen; i++) {
    const v = q[i]
    if (seekTop) {
      lo = Math.min(lo, v.y)
      // A top has to stand clear of the cloud's flat bottom: a tilted bottom line isn't a bump (Dec 21).
      if (v.y > lo + prom) [n, seekTop, hi] = [n + (lo < bottom - 0.25 * (bottom - y0) ? 1 : 0), false, v.y]
    } else {
      hi = Math.max(hi, v.y)
      if (v.y < hi - prom) [seekTop, lo] = [true, v.y]
    }
  }
  return n
}

export function boltCorners(points: Pt[]) {
  const { q, w, h, y0, bottom } = stormParts(points)
  if (bottom === y0 || bottom > y0 + 0.7 * h) return -1
  const below = bottom + 0.04 * h
  const s = simplify(q, 0.055 * Math.max(w, h))
  // A little flick where the finger lands or lifts isn't a bolt line (Dec 21).
  const flick = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y) < 0.09 * Math.max(w, h)
  if (s.length > 3 && flick(s[0], s[1])) s.shift()
  if (s.length > 3 && flick(s[s.length - 1], s[s.length - 2])) s.pop()
  let n = 0
  for (let i = 1; i < s.length - 1; i++) {
    const t = Math.abs(wrap(Math.atan2(s[i + 1].y - s[i].y, s[i + 1].x - s[i].x) - Math.atan2(s[i].y - s[i - 1].y, s[i].x - s[i - 1].x)))
    if (t > 0.7 && s[i].y > below) n++
  }
  return n
}

/** Exactly 4 bumps and a 3-line bolt. Dec 21: also tried turned a little (7 degrees) either way, so a tilted Storm counts. */
export const stormShape = (points: Pt[]) =>
  [0, -0.12, 0.12].some((a) => {
    const p = a ? points.map((v) => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) })) : points
    return cloudBumps(p) === 4 && boltCorners(p) === 2
  })

/** Doom's curved blade detector. */
export function bladeCurve(points: Pt[]) {
  const N = 64
  const raw = resample(points, N)
  const q = raw.map((v, i) => {
    const a = raw[Math.max(0, i - 1)], b = raw[Math.min(N - 1, i + 1)]
    return { x: (a.x + 2 * v.x + b.x) / 4, y: (a.y + 2 * v.y + b.y) / 4 }
  })
  let best = 0, sum = 0, sign = 0, flat = 0
  for (let i = 1; i < N - 1; i++) {
    const a1 = Math.atan2(q[i].y - q[i - 1].y, q[i].x - q[i - 1].x)
    const a2 = Math.atan2(q[i + 1].y - q[i].y, q[i + 1].x - q[i].x)
    let d = ((a2 - a1) * 180) / Math.PI
    while (d > 180) d -= 360
    while (d < -180) d += 360
    if (Math.abs(d) < CURVE_QUIET) {
      if (++flat > CURVE_FLAT) sum = sign = 0
      continue
    }
    flat = 0
    if (sign && Math.sign(d) !== sign) sum = 0
    sign = Math.sign(d)
    sum += Math.min(Math.abs(d), CURVE_STEP)
    best = Math.max(best, sum)
  }
  return best
}

function scytheSide(points: Pt[], dir: 1 | -1): { sharp: number; arrive: number; reach: number } | null {
  const q = resample(points, 64).map((p) => ({ x: p.x * dir, y: p.y }))
  const xs = q.map((p) => p.x)
  const ys = q.map((p) => p.y)
  const w = Math.max(...xs) - Math.min(...xs) || 1
  const h = Math.max(...ys) - Math.min(...ys) || 1
  let iTop = 0
  for (let i = 1; i < 26; i++) if (q[i].y < q[iTop].y) iTop = i
  if (q[0].y - q[iTop].y < 0.4 * h) return null
  const hx = (y: number) => {
    const t = (y - q[0].y) / (q[iTop].y - q[0].y || 1)
    return q[0].x + Math.max(0, Math.min(1, t)) * (q[iTop].x - q[0].x)
  }
  let iTip = iTop
  for (let i = iTop; i < 64; i++) if (q[i].x - hx(q[i].y) > q[iTip].x - hx(q[iTip].y)) iTip = i
  if (q[iTip].x - hx(q[iTip].y) < 0.3 * w) return null
  let iLow = iTip
  for (let i = iTip; i < 64; i++) if (q[i].x - hx(q[i].y) < q[iLow].x - hx(q[iLow].y)) iLow = i
  if (q[iLow].x - hx(q[iLow].y) > 0.1 * w) return null
  const right = Math.max(...q.slice(iLow).map((p) => p.x - hx(p.y)))
  if (!(right - (q[iLow].x - hx(q[iLow].y)) >= 0.15 * w && right > 0.05 * w)) return null
  const ang = (i: number) => Math.atan2(q[i + 1].y - q[i].y, q[i + 1].x - q[i].x)
  let sharp = 0
  for (let j = Math.max(iTop + 3, iTip - 7); j < Math.min(61, iTip + 5); j++) {
    let d = ((ang(j + 2) - ang(j)) * 180) / Math.PI
    while (d > 180) d -= 360
    while (d < -180) d += 360
    sharp = Math.max(sharp, Math.abs(d))
  }
  const from = q[Math.max(0, iTip - 3)]
  const arrive = (Math.atan2(q[iTip].y - from.y, q[iTip].x - from.x) * 180) / Math.PI
  return { sharp, arrive, reach: q[iTip].x - hx(q[iTip].y) }
}

export function scytheTip(points: Pt[]) {
  const rev = [...points].reverse()
  const cands = [scytheSide(points, 1), scytheSide(points, -1), scytheSide(rev, 1), scytheSide(rev, -1)].filter((x): x is NonNullable<typeof x> => x !== null)
  return cands.sort((a, b) => b.reach - a.reach)[0] ?? null
}

export const scytheTipOk = (t: { sharp: number; arrive: number } | null) => !!t && t.sharp >= TIP_SHARP && t.arrive >= TIP_ARRIVE

/** A complete H: both posts reach top and bottom quarters with a crossbar between them. */
export function fullH(points: Pt[]) {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const w = x1 - x0 || 1
  const h = y1 - y0 || 1
  const at = (fx: (x: number) => boolean, fy: (y: number) => boolean) => points.some((p) => fx((p.x - x0) / w) && fy((p.y - y0) / h))
  const posts = at((x) => x < 0.38, (y) => y < 0.25) && at((x) => x < 0.38, (y) => y > 0.75) && at((x) => x > 0.62, (y) => y < 0.25) && at((x) => x > 0.62, (y) => y > 0.75)
  const bar = at((x) => x > 0.35 && x < 0.65, (y) => y > 0.25 && y < 0.75)
  return posts && bar
}

/** Tidal Wave: a 3-turn spiral, from the middle out. */
export function spiralPoints(): Pt[] {
  const pts: Pt[] = []
  const n = 150
  for (let i = 0; i <= n; i++) {
    const th = (i / n) * 3 * 2 * Math.PI
    const r = 0.08 + 0.92 * (i / n)
    pts.push({ x: r * Math.cos(th), y: r * Math.sin(th) })
  }
  return pts
}
