// The six arenas, drawn in code: sky, floor and props in perspective. Each is painted once per match onto one canvas
// (a few hundredths of a second), so it costs a fight nothing. Your camera covers most of the floor, so the detail goes
// behind the opponent and down both sides.
import type { ArenaName } from './arenas'

type Pt = [x: number, y: number]
type Paint = string | CanvasGradient
type Stops = [at: number, color: string][]
type Slabs = { to: number; from?: number; sx?: number; sz?: number; a: string; b: string; gap: string; edge: string; crack?: string; moss?: string; fog?: string }
type Stone = { dark: string; mid: string; lit: string; rune?: string; ivy?: string; broken?: boolean }

/** Always the same picture for the same arena: each one's random numbers start from its own seed. */
const SEED: Record<ArenaName, number> = { forge: 11, ruins: 7, isles: 23, grove: 5, cavern: 31, tower: 17 }
const TAU = Math.PI * 2

/** `hz`: how far down the horizon is. `pt`: an upright phone. */
export function paintArena(name: ArenaName, c: CanvasRenderingContext2D, { W, H, hz, pt, img }: { W: number; H: number; hz: number; pt: boolean; img?: HTMLImageElement }) {
  const S = Math.min(W * (pt ? 0.95 : 0.6), H * 0.75) // the size of things one step away
  let seed = SEED[name] * 7919
  const R = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  let hv = hz // where the floor would vanish; set by depth()
  /** A spot on the floor: x is -1 to 1 across the front edge, z is how many steps away. */
  const P = (x: number, z: number): Pt => [W / 2 + x * W * 0.5 / z, hv + (H - hv) / z]
  const lin = (x0: number, y0: number, x1: number, y1: number, st: Stops) => {
    const g = c.createLinearGradient(x0, y0, x1, y1)
    st.forEach(([o, k]) => g.addColorStop(o, k))
    return g
  }
  const rad = (x: number, y: number, r: number, st: Stops) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    st.forEach(([o, k]) => g.addColorStop(o, k))
    return g
  }
  /** The floor's back edge is `to` steps away and lands exactly on the horizon. */
  const depth = (to: number) => {
    hv = (hz * to - H) / (to - 1)
  }
  const poly = (pts: Pt[]) => {
    c.beginPath()
    pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
    c.closePath()
  }
  const fill = (f: Paint) => {
    c.fillStyle = f
    c.fill()
  }
  const rect = (x: number, y: number, w: number, h: number, f: Paint) => {
    c.fillStyle = f
    c.fillRect(x, y, w, h)
  }
  const glow = (x: number, y: number, r: number, col: string, a = 1) => {
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = a
    rect(x - r, y - r, r * 2, r * 2, rad(x, y, r, [[0, col], [1, 'transparent']]))
    c.restore()
  }
  const mix = (a: string, b: string, t: number) => {
    const h = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
    const p = h(a), q = h(b)
    return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')
  }
  /** Texture: short strokes inside the current path only, so its outline stays clean. */
  const grain = (x: number, y: number, w: number, h: number, n: number, dark: string, light: string, len = 14, ang = 0.2, k = 1) => {
    c.save()
    c.clip()
    for (let i = 0; i < n; i++) {
      const px = x + R() * w, py = y + R() * h, l = len * (0.4 + R()), t = ang + (R() - 0.5) * 0.7
      c.strokeStyle = R() < 0.55 ? dark : light
      c.globalAlpha = (0.1 + R() * 0.2) * k
      c.lineWidth = 1 + R() * 2
      c.beginPath()
      c.moveTo(px, py)
      c.lineTo(px + Math.cos(t) * l, py + Math.sin(t) * l)
      c.stroke()
    }
    c.restore()
  }
  const sky = (st: Stops) => rect(0, 0, W, H, lin(0, 0, 0, hz * 1.15, st))
  /** The photo as the sky. `at`: where its own horizon is (0 top, 1 bottom). */
  const photo = (at: number, dim: number) => {
    if (!img) return
    const s = Math.max(W / img.width, hz / (img.height * at))
    c.drawImage(img, (W - img.width * s) / 2, hz - img.height * s * at, img.width * s, img.height * s)
    rect(0, 0, W, H, `rgba(12,10,20,${dim})`)
  }
  const stars = (n: number, y1: number) => {
    for (let i = 0; i < n; i++) {
      c.globalAlpha = 0.25 + R() * 0.7
      const r = R() ** 4 * 2 + 0.6
      c.beginPath()
      c.arc(R() * W, R() * y1, r, 0, TAU)
      fill('#fff')
    }
    c.globalAlpha = 1
  }
  /** Mountains: a silhouette with a lit face on each peak. */
  const ridge = (y: number, amp: number, n: number, base: string, lit: string) => {
    const pts: Pt[] = []
    for (let i = 0; i <= n; i++) pts.push([i / n * W * 1.1 - W * 0.05, y - (i % 2 ? amp * (0.55 + R() * 0.6) : amp * R() * 0.35)])
    poly([[-W * 0.05, H], ...pts, [W * 1.05, H]])
    fill(base)
    for (let i = 1; i < pts.length - 1; i += 2) {
      const [x, py] = pts[i], [nx, ny] = pts[i + 1]
      poly([[x, py], [nx, ny], [x + (nx - x) * 0.25, y + 2], [x - (nx - x) * 0.12, py + (y - py) * 0.55]])
      fill(lit)
    }
  }
  const cloud = (x: number, y: number, w: number, top: string, bot: string, puffs = 9) => {
    c.beginPath()
    for (let i = 0; i < puffs; i++) {
      const t = (i + 0.5) / puffs, r = w * (0.07 + 0.13 * Math.sin(t * Math.PI)) * (0.75 + R() * 0.5)
      const cx = x + (t - 0.5) * w, cy = y - r * 0.25
      c.moveTo(cx + r, cy)
      c.arc(cx, cy, r, 0, TAU)
    }
    fill(lin(0, y - w * 0.2, 0, y + w * 0.13, [[0, top], [1, bot]]))
  }
  /** Stone slabs in true perspective, each its own shade, with a lit far edge and some cracks and moss. */
  const flags = (o: Slabs) => {
    depth(o.to ?? 9)
    const { from = 1, to = 9, sx = 0.34, sz = 0.42, a, b, gap, edge, crack, moss } = o
    poly([P(-9, from * 0.9), P(-9 * to, to), P(9 * to, to), P(9, from * 0.9)])
    fill(gap)
    let row = 0
    for (let z = to; z > from * 0.9; row++) {
      const d = sz * (0.8 + R() * 0.4) * Math.min(1.8, 0.55 + z * 0.16), z1 = Math.max(from * 0.88, z - d), lim = z * 1.12 / 1 + 0.4
      for (let x = -lim - R() * sx; x < lim; ) {
        const w = sx * (0.75 + R() * 0.6) * (1 + z * 0.05), g = 0.013 * Math.sqrt(z), j = () => (R() - 0.5) * 0.02 * z ** 0.5
        const q = [P(x + g + j(), z - g), P(x + w - g + j(), z - g), P(x + w - g + j(), z1 + g), P(x + g + j(), z1 + g)]
        const t = R(), shade = mix(a, b, t), far = Math.min(0.55, (z - 1) / to * 0.6)
        poly(q)
        fill(o.fog ? mix(shade, o.fog, far) : shade)
        if (q[2][1] - q[1][1] > 7) grain(q[3][0], q[0][1], q[2][0] - q[3][0], q[3][1] - q[0][1], Math.min(40, 6 + (q[2][1] - q[1][1]) * 0.35), '#000000', edge, 7, 0.05, 0.55)
        c.strokeStyle = edge
        c.globalAlpha = 0.45
        c.lineWidth = Math.max(1, 2.4 / z)
        c.beginPath()
        c.moveTo(...q[0])
        c.lineTo(...q[1])
        c.stroke()
        c.globalAlpha = 1
        if (crack && R() < 0.22 && z < 6) {
          const m = P(x + w * (0.3 + R() * 0.4), z - g), n = P(x + w * (0.2 + R() * 0.6), z1 + g)
          c.strokeStyle = crack
          c.lineWidth = Math.max(1, 3 / z)
          c.beginPath()
          c.moveTo(...m)
          c.lineTo((m[0] + n[0]) / 2 + (R() - 0.5) * 30 / z, (m[1] + n[1]) / 2)
          c.lineTo(...n)
          c.stroke()
        }
        if (moss && R() < 0.3) {
          const [mx, my] = P(x + w * R(), z1 + g)
          c.beginPath()
          c.ellipse(mx, my, S * 0.08 / z, S * 0.018 / z, 0, 0, TAU)
          c.globalAlpha = 0.75
          fill(moss)
          c.globalAlpha = 1
        }
        x += w
      }
      z = z1
      if (z <= from * 0.88) break
    }
  }
  /** A circle lying on the floor. */
  const ring = (x: number, z: number, r: number, lw: number, col: string, a = 1) => {
    c.save()
    c.globalAlpha = a
    c.strokeStyle = col
    for (let i = 0; i < 96; i++) {
      const t0 = i / 96 * TAU, t1 = (i + 1) / 96 * TAU, z0 = z + Math.sin(t0) * r
      if (z0 < 0.9) continue
      c.lineWidth = Math.max(0.8, lw / z0)
      c.beginPath()
      c.moveTo(...P(x + Math.cos(t0) * r, z0))
      c.lineTo(...P(x + Math.cos(t1) * r, Math.max(0.88, z + Math.sin(t1) * r)))
      c.stroke()
    }
    c.restore()
  }
  const shadow = (x: number, y: number, w: number) => {
    c.beginPath()
    c.ellipse(x, y, w, w * 0.2, 0, 0, TAU)
    fill('#0006')
  }
  /** A stone column: rounded shading, joints, chips, and maybe runes, ivy or a broken top. */
  const column = (x: number, z: number, h: number, w: number, o: Stone) => {
    const [bx, by] = P(x, z), s = S / z, ww = w * s, hh = h * s, side = bx < W / 2 ? 1 : -1, L = bx - ww / 2, T = by - hh, st = Math.max(2, ww * 0.06)
    shadow(bx, by, ww * 0.95)
    const top: Pt[] = o.broken ? [[L, T + ww * 0.35], [L + ww * 0.2, T + ww * 0.05], [L + ww * 0.42, T + ww * 0.3], [L + ww * 0.66, T - ww * 0.12], [L + ww, T + ww * 0.22]] : [[L, T], [L + ww, T]]
    const body: Pt[] = [...top, [L + ww, by], [L, by]]
    const g = lin(L, 0, L + ww, 0, side > 0 ? [[0, o.dark], [0.55, o.mid], [0.85, o.lit], [1, o.mid]] : [[0, o.mid], [0.15, o.lit], [0.45, o.mid], [1, o.dark]])
    poly(body)
    fill(g)
    poly(body)
    grain(L, T, ww, hh, Math.min(260, hh * 0.5), '#000', o.lit, ww * 0.14, 1.5)
    c.save()
    poly(body)
    c.clip()
    c.strokeStyle = o.dark
    c.lineWidth = Math.max(1, ww * 0.028)
    for (let y = by - ww * 1; y > T; y -= ww * (0.95 + R() * 0.25)) {
      c.beginPath()
      c.moveTo(L, y)
      c.quadraticCurveTo(bx, y + ww * 0.1, L + ww, y)
      c.stroke()
      c.globalAlpha = 0.4
      c.strokeStyle = o.lit
      c.beginPath()
      c.moveTo(L, y + st * 0.7)
      c.quadraticCurveTo(bx, y + ww * 0.1 + st * 0.7, L + ww, y + st * 0.7)
      c.stroke()
      c.globalAlpha = 1
      c.strokeStyle = o.dark
    }
    if (o.rune) for (let y = by - ww * 0.55, i = 0; y > T + ww * 0.6; y -= ww * 1.05, i++) {
      c.strokeStyle = o.rune
      c.lineWidth = ww * 0.06
      c.lineJoin = 'round'
      const u = ww * 0.2
      c.beginPath()
      if (i % 3 === 0) {
        c.moveTo(bx - u, y + u)
        c.lineTo(bx - u, y - u)
        c.lineTo(bx + u, y)
        c.lineTo(bx - u, y + u * 0.3)
      } else if (i % 3 === 1) {
        c.moveTo(bx, y - u)
        c.lineTo(bx, y + u)
        c.moveTo(bx - u, y - u * 0.4)
        c.lineTo(bx, y)
        c.lineTo(bx + u, y - u * 0.4)
      } else {
        c.moveTo(bx - u, y - u)
        c.lineTo(bx + u, y + u)
        c.moveTo(bx + u, y - u)
        c.lineTo(bx - u, y + u)
      }
      c.stroke()
      glow(bx, y, ww * 0.6, o.rune, 0.25)
    }
    c.restore()
    const cap = (y: number, k: number, hgt: number) => {
      const q: Pt[] = [[bx - ww * k * 0.44, y + hgt], [bx - ww * k * 0.5, y], [bx + ww * k * 0.5, y], [bx + ww * k * 0.44, y + hgt]]
      poly(q)
      fill(g)
      poly(q)
      grain(bx - ww, y, ww * 2, hgt, 22, '#000', o.lit, ww * 0.2, 0)
      rect(bx - ww * k * 0.5, y, ww * k, Math.max(1, st * 0.5), o.lit)
    }
    cap(by - ww * 0.26, 1.42, ww * 0.26)
    cap(by - ww * 0.42, 1.2, ww * 0.17)
    if (!o.broken) {
      cap(T - ww * 0.02, 1.2, ww * 0.16)
      cap(T - ww * 0.24, 1.5, ww * 0.24)
    }
    if (o.ivy) {
      c.strokeStyle = o.ivy
      for (let k = 0; k < 4; k++) {
        let ix = L + ww * R(), iy = T + ww * 0.1
        const n = 5 + R() * 9
        for (let i = 0; i < n; i++) {
          const nx = ix + (R() - 0.5) * ww * 0.2, ny = iy + ww * 0.2
          c.lineWidth = ww * 0.03
          c.beginPath()
          c.moveTo(ix, iy)
          c.lineTo(nx, ny)
          c.stroke()
          c.beginPath()
          c.ellipse(nx, ny, ww * 0.09, ww * 0.055, R() * 3, 0, TAU)
          fill(R() < 0.5 ? o.ivy : mix(o.ivy, '#c8e67a', 0.35))
          ix = nx
          iy = ny
        }
      }
    }
    return { x: bx, top: T, by, w: ww }
  }
  const rock = (x: number, z: number, r: number, a: string, b: string) => {
    const [bx, by] = P(x, z), s = S / z * r
    shadow(bx, by, s * 1.2)
    const q: Pt[] = [[bx - s, by], [bx - s * 0.8, by - s * 0.6], [bx - s * 0.15, by - s * 0.95], [bx + s * 0.6, by - s * 0.7], [bx + s, by]]
    poly(q)
    fill(a)
    poly(q)
    grain(bx - s, by - s, s * 2, s, 26, '#000', b, s * 0.3, 0.6)
    poly([q[1], q[2], q[3], [bx + s * 0.1, by - s * 0.5]])
    fill(b)
  }
  const crystal = (x: number, y: number, h: number, tilt: number, a: string, b: string, hi: string) => {
    c.save()
    c.translate(x, y)
    c.rotate(tilt)
    const w = h * 0.2
    const o: Pt[] = [[-w, 0], [-w * 1.05, -h * 0.72], [0, -h], [w * 1.05, -h * 0.66], [w, 0]]
    poly(o)
    fill(lin(0, -h, 0, 0, [[0, b], [1, a]]))
    poly([[0, 0], [w * 0.15, -h * 0.62], [0, -h], [w * 1.05, -h * 0.66], [w, 0]])
    c.globalAlpha = 0.4
    fill('#0a0620')
    c.globalAlpha = 0.85
    poly([[-w * 0.75, -h * 0.05], [-w * 0.8, -h * 0.68], [-w * 0.45, -h * 0.76], [-w * 0.5, -h * 0.05]])
    fill(hi)
    c.globalAlpha = 1
    c.restore()
  }
  const cluster = (x: number, z: number, k: number, [a, b, hi]: string[]) => {
    const [bx, by] = P(x, z), s = S / z * k
    glow(bx, by - s * 0.5, s * 1.7, a, 0.5)
    for (const [dx, h, t] of [[-0.42, 0.6, -0.42], [0.42, 0.66, 0.38], [-0.16, 1, -0.13], [0.2, 0.84, 0.12], [0, 0.44, 0.02]]) crystal(bx + dx * s * 0.8, by, h * s, t, a, b, hi)
  }
  const vignette = (col: string, a = 0.6) => {
    c.save()
    c.globalAlpha = a
    rect(0, H * 0.55, W, H * 0.45, lin(0, H * 0.55, 0, H, [[0, 'transparent'], [1, col]]))
    rect(0, 0, W, hz * 0.7, lin(0, 0, 0, hz * 0.7, [[0, col], [1, 'transparent']]))
    c.restore()
  }
  const fogband = (col: string, a = 0.8, k = 0.12) => {
    c.save()
    c.globalAlpha = a
    rect(0, hz - H * k, W, H * k * 1.7, lin(0, hz - H * k, 0, hz + H * k * 0.7, [[0, 'transparent'], [0.55, col], [1, 'transparent']]))
    c.restore()
  }
  const scenes: Record<ArenaName, () => void> = {
    // ---- kept photo skies, a real stage in front -------------------------------------------------------------
    /** Black stone with lava in the seams, in front of the erupting volcano. */
    forge() {
      depth(7.6)
      photo(0.62, 0)
      poly([P(-9, 0.9), P(-90, 7.6), P(90, 7.6), P(9, 0.9)])
      fill(lin(0, hz, 0, H, [[0, '#8a2a12'], [0.3, '#c8430f'], [1, '#9a2408']]))
      const r = 0.23
      poly([P(-90, 7.6), P(90, 7.6), P(9, 0.9), P(-9, 0.9)])
      for (let row = 30; row >= 0; row--) {
        const z = 0.9 + row * r * 1.5
        if (z > 7.4) continue
        for (let i = -40; i < 40; i++) {
          const x = i * r * 1.75 + row % 2 * r * 0.875
          if (Math.abs(x) > z * 1.25 + 0.4) continue
          const k = R() < 0.16 ? 0.86 : 0.955, pts = [...Array(6)].map((_, n) => {
            const t2 = n / 6 * TAU + Math.PI / 6
            return P(x + Math.cos(t2) * r * k, Math.max(0.86, z + Math.sin(t2) * r * k))
          })
          const xs2 = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), t = R()
          poly(pts)
          fill(mix(mix('#2b2230', '#40303a', t), '#5a2a22', Math.min(0.6, z / 11)))
          const hh = Math.max(...ys) - Math.min(...ys)
          if (hh > 8) {
            poly(pts)
            grain(Math.min(...xs2), Math.min(...ys), Math.max(...xs2) - Math.min(...xs2), hh, 16, '#000', '#8a5a50', 12, 0.1)
          }
          c.strokeStyle = '#8d5648'
          c.globalAlpha = 0.6
          c.lineWidth = Math.max(0.8, 2 / z)
          c.beginPath()
          c.moveTo(...pts[0])
          c.lineTo(...pts[1])
          c.lineTo(...pts[2])
          c.stroke()
          c.globalAlpha = 1
        }
      }
      ring(0, 4.4, 2.6, 9, '#ffb45a', 0.75)
      ring(0, 4.4, 2.2, 4, '#ffb45a', 0.6)
      const st = { dark: '#170f17', mid: '#3a2a33', lit: '#a8543a', rune: '#ff9a3c' }
      const xs = pt ? [[2.35, 2.9, 1.7]] : [[2.9, 5.2, 1.25], [1.85, 2.5, 1.1], [1, 1.12, 0.98]]
      for (const [x, z, h] of xs) for (const m of [-1, 1]) {
        const q = column(m * x, z, h, 0.115, st)
        const s = q.w
        poly([[q.x - s * 0.8, q.top - s * 0.7], [q.x + s * 0.8, q.top - s * 0.7], [q.x + s * 0.45, q.top - s * 0.18], [q.x - s * 0.45, q.top - s * 0.18]])
        fill('#241820')
        rect(q.x - s * 0.85, q.top - s * 0.76, s * 1.7, s * 0.14, '#b0603c')
        glow(q.x, q.top - s * 1.2, s * 2.6, '#ff7a22', 0.6)
        for (const [dx, h2, col] of [[-0.35, 1, '#ff5a1c'], [0.35, 1.1, '#ff5a1c'], [0, 1.7, '#ff7a22'], [0.02, 1.05, '#ffd34d']] as [number, number, string][]) {
          c.beginPath()
          const fx = q.x + dx * s, fy = q.top - s * 0.72, a = s * 0.42
          c.moveTo(fx - a, fy)
          c.quadraticCurveTo(fx - a * 0.9, fy - h2 * s * 0.6, fx + a * 0.1, fy - h2 * s)
          c.quadraticCurveTo(fx + a * 1.1, fy - h2 * s * 0.45, fx + a, fy)
          c.closePath()
          fill(col)
        }
      }
      for (let i = 0; i < 70; i++) {
        const x = R() * W, y = R() * H * 0.9
        c.globalAlpha = 0.3 + R() * 0.6
        c.beginPath()
        c.arc(x, y, 0.8 + R() * 1.8, 0, TAU)
        fill(R() < 0.5 ? '#ffb45a' : '#ff6a2a')
      }
      c.globalAlpha = 1
      vignette('#0c0509', 0.75)
    },
    /** A flooded ruin by the sea cliffs. */
    ruins() {
      depth(7)
      photo(0.52, 0.22)
      fogband('#a9c2cc', 0.22, 0.12)
      flags({ to: 7, a: '#46605f', b: '#6d8782', gap: '#1b2c2e', edge: '#b7d0c8', crack: '#1f3233', moss: '#5e8a45', fog: '#7f9ba2' })
      for (const [x, z, r] of pt ? [[-0.6, 2.6, 0.3], [0.9, 3, 0.35]] : [[-2.2, 3.4, 0.6], [2.6, 3.9, 0.7], [-0.92, 1.35, 0.16], [0.98, 1.7, 0.2]]) {
        const [px, py] = P(x, z)
        c.beginPath()
        c.ellipse(px, py, S * r / z, S * r * 0.2 / z, 0, 0, TAU)
        fill(lin(0, py - 10, 0, py + 10, [[0, '#cfe3ea'], [1, '#6f93a1']]))
        c.strokeStyle = '#2b4144'
        c.lineWidth = 2
        c.stroke()
      }
      const st = { dark: '#22363a', mid: '#5b7472', lit: '#b9cdc2', ivy: '#5f8f45' }
      if (!pt) {
        for (const m of [-1, 1]) {
          const a = column(m * 2.55, 4, 1.12, 0.17, st), b = column(m * 1.5, 4, m < 0 ? 0.6 : 1.12, 0.17, { ...st, broken: m < 0 })
          const w = a.w, y = a.top - w * 0.2, x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x)
          c.beginPath()
          if (m > 0) {
            c.moveTo(x0 - w * 0.7, y)
            c.quadraticCurveTo((x0 + x1) / 2, y - w * 2.4, x1 + w * 0.7, y)
            c.lineTo(x1 - w * 0.4, y)
            c.quadraticCurveTo((x0 + x1) / 2, y - w * 1, x0 + w * 0.4, y)
          } else {
            c.moveTo(x0 - w * 0.7, y)
            c.quadraticCurveTo(x0 + w * 0.2, y - w * 1.4, x0 + w * 1.6, y - w * 1.5)
            c.lineTo(x0 + w * 1.7, y - w * 0.75)
            c.quadraticCurveTo(x0 + w * 0.8, y - w * 0.7, x0 + w * 0.4, y)
          }
          c.closePath()
          fill(lin(0, y - w * 2, 0, y, [[0, st.lit], [1, st.mid]]))
          c.strokeStyle = st.dark
          c.lineWidth = w * 0.05
          c.stroke()
        }
      }
      for (const [x, z, h, br] of pt ? [[-2.35, 2.9, 1.1, 1], [2.35, 2.9, 1.8, 0]] : [[-1.95, 2.45, 0.5, 1], [1.95, 2.45, 0.62, 1], [-1, 1.12, 1.05, 0], [1, 1.12, 0.66, 1]]) column(x, z, h, 0.115, { ...st, broken: !!br })
      for (const [x, z, r] of [[-2.6, 3, 0.1], [2.5, 2.9, 0.08], [1.03, 1.5, 0.07], [-1.02, 1.55, 0.06]]) rock(x, z, r, '#41595a', '#8ea79f')
      vignette('#0b1519', 0.65)
    },
    // ---- new places, all drawn -------------------------------------------------------------------------------
    /** A marble platform above the clouds at sunset. */
    isles() {
      depth(6)
      sky([[0, '#3a2f7a'], [0.4, '#8a5aa8'], [0.72, '#f08a8a'], [1, '#ffd79a']])
      const sx = W * (pt ? 0.5 : 0.66), sy = hz * 0.86
      glow(sx, sy, S * 0.75, '#ffdf9a', 0.8)
      c.beginPath()
      c.arc(sx, sy, S * 0.16, 0, TAU)
      fill('#fff2c8')
      stars(60, hz * 0.45)
      for (const [x, y, w] of [[0.06, 0.4, 0.2], [0.36, 0.3, 0.26], [0.6, 0.62, 0.2], [0.95, 0.24, 0.24]]) cloud(W * x, hz * y, S * w, '#ffc3b0', '#c9719c')
      const isle = (x: number, y: number, w: number, fall?: boolean) => {
        c.beginPath()
        c.moveTo(x - w / 2, y)
        for (let i = 1; i <= 7; i++) {
          const t = i / 8
          c.lineTo(x - w / 2 + w * t, y + w * (0.16 + 0.42 * Math.sin(t * Math.PI) ** 1.6) * (i % 2 ? 1 : 0.72))
        }
        c.lineTo(x + w / 2, y)
        c.closePath()
        fill(lin(0, y, 0, y + w * 0.5, [[0, '#8a5b6e'], [1, '#4b3468']]))
        c.beginPath()
        c.moveTo(x - w * 0.53, y + w * 0.02)
        c.quadraticCurveTo(x - w * 0.3, y - w * 0.12, x, y - w * 0.09)
        c.quadraticCurveTo(x + w * 0.35, y - w * 0.14, x + w * 0.53, y + w * 0.02)
        c.quadraticCurveTo(x, y + w * 0.12, x - w * 0.53, y + w * 0.02)
        fill(lin(0, y - w * 0.1, 0, y + w * 0.06, [[0, '#c6dd7a'], [1, '#5f9a62']]))
        if (fall) {
          c.globalAlpha = 0.85
          poly([[x + w * 0.2, y + w * 0.03], [x + w * 0.29, y + w * 0.03], [x + w * 0.31, y + w * 0.75], [x + w * 0.17, y + w * 0.75]])
          fill(lin(0, y, 0, y + w * 0.75, [[0, '#e9fbff'], [1, 'rgba(220,240,255,0)']]))
          c.globalAlpha = 1
        }
        for (const [dx, k] of [[-0.25, 1], [-0.1, 0.7]]) {
          const tx = x + dx * w, ty = y - w * 0.08
          rect(tx - w * 0.012, ty - w * 0.1 * k, w * 0.024, w * 0.12 * k, '#5b3a55')
          for (const [ax, ay, ar] of [[0, -0.17, 0.085], [-0.06, -0.12, 0.06], [0.06, -0.12, 0.06]]) {
            c.beginPath()
            c.arc(tx + ax * w * k, ty + ay * w * k, ar * w * k, 0, TAU)
            fill(ay < -0.15 ? '#ffb7c9' : '#e88fb0')
          }
        }
      }
      if (pt) {
        isle(W * 0.13, hz * 0.62, W * 0.26, true)
        isle(W * 0.9, hz * 0.45, W * 0.2)
      } else {
        isle(W * 0.24, hz * 0.5, W * 0.13, true)
        isle(W * 0.81, hz * 0.42, W * 0.14, true)
        isle(W * 0.35, hz * 0.32, W * 0.04)
      }
      for (let i = 0; i < (pt ? 7 : 14); i++) cloud(i / (pt ? 6 : 13) * W, hz * (1 + R() * 0.05), S * (0.16 + R() * 0.12), '#ffe9d2', '#e79bb0', 8)
      const rim = 5.6
      const e: Pt[] = []
      for (let i = 0; i <= 60; i++) {
        const x = -rim * 1.3 + i / 60 * rim * 2.6
        e.push(P(x, rim - (x / rim) ** 4 * 0.7))
      }
      c.save()
      poly([[-W, H], [-W, e[0][1]], ...e, [2 * W, e[60][1]], [2 * W, H]])
      c.clip()
      flags({ to: 6, sx: 0.42, sz: 0.5, a: '#b7a6c4', b: '#dccbd6', gap: '#6e5a86', edge: '#fff3e6', crack: '#8a759c', fog: '#ffd9c0' })
      ring(0, 2.6, 1.35, 26, '#e0a83c')
      ring(0, 2.6, 1.12, 9, '#e0a83c')
      c.restore()
      c.strokeStyle = '#fff3e6'
      c.lineWidth = 3
      c.beginPath()
      e.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p))
      c.stroke()
      const st = { dark: '#6c568a', mid: '#c4b0cb', lit: '#fff0e2' }
      for (const [x, z, h] of pt ? [[2.35, 2.9, 1.7]] : [[1.85, 2.5, 1.05], [1, 1.12, 0.98]]) for (const m of [-1, 1]) {
        const q = column(m * x, z, h, 0.11, st)
        const w = q.w * 0.62, y = q.top + q.w * 0.55, l = q.w * 2.7
        poly([[q.x - w / 2, y], [q.x + w / 2, y], [q.x + w / 2, y + l], [q.x, y + l * 0.84], [q.x - w / 2, y + l]])
        fill(lin(q.x - w / 2, 0, q.x + w / 2, 0, [[0, '#2f5fae'], [0.6, '#4b86dc'], [1, '#2f5fae']]))
        c.beginPath()
        c.arc(q.x, y + l * 0.35, w * 0.22, 0, TAU)
        c.strokeStyle = '#ffd36b'
        c.lineWidth = w * 0.09
        c.stroke()
      }
      vignette('#2a1f55', 0.6)
    },
    /** A stone clearing between giant trees, by moonlight. */
    grove() {
      depth(6.5)
      sky([[0, '#081a2e'], [0.55, '#11424f'], [1, '#4f9a8a']])
      stars(90, hz * 0.8)
      const mx = W * (pt ? 0.8 : 0.7), my = hz * 0.42, mr = S * 0.13
      glow(mx, my, mr * 4, '#bff5e6', 0.55)
      c.beginPath()
      c.arc(mx, my, mr, 0, TAU)
      fill('#effff4')
      for (const [a, b, r] of [[-0.3, -0.2, 0.2], [0.25, 0.3, 0.26], [0.35, -0.35, 0.12]]) {
        c.beginPath()
        c.arc(mx + a * mr, my + b * mr, r * mr, 0, TAU)
        fill('#cdeee0')
      }
      const wall = (y: number, n: number, w: number, col: string, leaf: string) => {
        for (let i = 0; i < n; i++) {
          const x = (i + R() * 0.7) / n * W * 1.05 - W * 0.02, k = w * (0.7 + R() * 0.7)
          poly([[x - k * 0.5, y], [x - k * 0.24, y - hz * 0.55], [x - k * 0.3, -10], [x + k * 0.3, -10], [x + k * 0.22, y - hz * 0.55], [x + k * 0.55, y]])
          fill(col)
          for (let j = 0; j < 3; j++) {
            const yy = hz * R() * 0.45, d = R() < 0.5 ? -1 : 1
            poly([[x, yy + k * 0.3], [x + d * k * 2.2, yy - k * 0.5], [x + d * k * 2.3, yy - k * 0.45], [x, yy + k * 0.62]])
            fill(col)
          }
        }
        for (let i = 0; i < n * 3; i++) cloud(R() * W, hz * R() * 0.12, S * (0.16 + R() * 0.2), leaf, col, 7)
      }
      wall(hz * 1.04, 17, S * 0.022, '#256a68', '#2f7f78')
      fogband('#8fdcc4', 0.55, 0.1)
      wall(hz * 1.07, 9, S * 0.045, '#164a50', '#1b575a')
      fogband('#6fc4ae', 0.4, 0.07)
      flags({ to: 6.5, sx: 0.3, sz: 0.36, a: '#2f4f4a', b: '#4c6f60', gap: '#0f2624', edge: '#a4d8b2', crack: '#122b28', moss: '#5fa04a', fog: '#3f8074' })
      ring(0, 3.2, 1.75, 12, '#8ff0c8', 0.55)
      glow(W / 2, P(0, 3)[1], S * 0.6, '#5fe0b0', 0.18)
      for (const [x, z, h] of pt ? [[-1.05, 3.4, 0.4], [1.1, 3.4, 0.48]] : [[-3, 4.2, 0.55], [-2.2, 4.4, 0.42], [2.2, 4.4, 0.5], [3, 4.2, 0.38]]) {
        const [bx, by] = P(x, z), s = S / z
        shadow(bx, by, s * 0.13)
        const q: Pt[] = [[bx - s * 0.1, by], [bx - s * 0.085, by - s * h * 0.86], [bx - s * 0.02, by - s * h], [bx + s * 0.08, by - s * h * 0.9], [bx + s * 0.1, by]]
        poly(q)
        fill(lin(bx - s * 0.1, 0, bx + s * 0.1, 0, [[0, '#24433f'], [1, '#6f9382']]))
        poly(q)
        grain(bx - s * 0.1, by - s * h, s * 0.2, s * h, 40, '#000', '#b8e0c4', 9, 1.4)
        c.strokeStyle = '#9dffd6'
        c.lineWidth = Math.max(1.5, s * 0.012)
        c.beginPath()
        c.arc(bx, by - s * h * 0.55, s * 0.045, 0.4, 5.4)
        c.stroke()
        glow(bx, by - s * h * 0.55, s * 0.18, '#5fe0b0', 0.6)
      }
      const mush = (x: number, y: number, r: number, col: string) => {
        glow(x, y - r, r * 3.2, col, 0.45)
        poly([[x - r * 0.18, y], [x - r * 0.14, y - r], [x + r * 0.14, y - r], [x + r * 0.2, y]])
        fill('#e8f7e4')
        c.beginPath()
        c.moveTo(x - r, y - r * 0.8)
        c.quadraticCurveTo(x - r * 0.8, y - r * 1.9, x, y - r * 1.9)
        c.quadraticCurveTo(x + r * 0.8, y - r * 1.9, x + r, y - r * 0.8)
        c.quadraticCurveTo(x, y - r * 0.55, x - r, y - r * 0.8)
        fill(lin(0, y - r * 1.9, 0, y - r * 0.7, [[0, '#d4fff2'], [1, col]]))
        for (const [a, b, q] of [[-0.45, 1.2, 0.13], [0.1, 1.5, 0.16], [0.5, 1.15, 0.1]]) {
          c.beginPath()
          c.arc(x + a * r, y - b * r, q * r, 0, TAU)
          fill('#ffffffcc')
        }
      }
      const giant = (m: number, x: number, z: number, w: number) => {
        const [bx, by] = P(m * x, z), s = S / z * w
        const q = (a: number, b: number): Pt => [bx + m * a * s, by + b * s]
        c.beginPath()
        c.moveTo(...q(-1.35, 0.1))
        c.quadraticCurveTo(...q(-0.45, -0.5), ...q(-0.42, -2.6))
        c.quadraticCurveTo(...q(-0.5, -5), ...q(-1.1, -20))
        c.lineTo(...q(2.4, -20))
        c.lineTo(...q(2.4, 0.3))
        c.closePath()
        fill(lin(...q(-0.9, 0), ...q(0.9, 0), [[0, '#2c5a4e'], [0.35, '#173a38'], [1, '#0a1f22']]))
        c.beginPath()
        c.moveTo(...q(-1.35, 0.1))
        c.quadraticCurveTo(...q(-0.45, -0.5), ...q(-0.42, -2.6))
        c.quadraticCurveTo(...q(-0.5, -5), ...q(-1.1, -20))
        c.lineTo(...q(2.4, -20))
        c.lineTo(...q(2.4, 0.3))
        c.closePath()
        grain(Math.min(bx - s * 1.4, bx - s * 2.4), by - s * 9, s * 4.8, s * 9.2, 300, '#000', '#5f9a7e', s * 0.5, 1.5)
        for (const [a, b, r, col] of [[-0.62, -1.5, 0.26, '#49e0c0'], [-0.35, -2.25, 0.19, '#7ab8ff'], [-0.98, -0.12, 0.24, '#7ab8ff'], [-0.55, -3.3, 0.16, '#49e0c0']] as [number, number, number, string][]) mush(...q(a, b), r * s, col)
      }
      if (pt) {
        giant(-1, 1.08, 1.3, 0.15)
        giant(1, 1.08, 1.3, 0.15)
      } else {
        giant(-1, 1, 1.25, 0.17)
        giant(1, 1, 1.25, 0.17)
        for (const [x, z, r, k] of [[-1.95, 2.5, 0.05, '#7ab8ff'], [-1.8, 2.35, 0.034, '#49e0c0'], [1.9, 2.5, 0.05, '#49e0c0'], [2.05, 2.6, 0.03, '#7ab8ff']] as [number, number, number, string][]) {
          const [x0, y0] = P(x, z)
          mush(x0, y0, S * r * 2.4 / z, k)
        }
      }
      for (let i = 0; i < 55; i++) {
        const x = R() * W, y = hz * 0.3 + R() * H * 0.6
        glow(x, y, 5 + R() * 7, '#e6ff8a', 0.8)
      }
      vignette('#04121a', 0.7)
    },
    /** Glowing crystals deep underground. */
    cavern() {
      depth(7)
      sky([[0, '#0c0820'], [0.6, '#241552'], [1, '#4a2a86']])
      glow(W / 2, hz * 0.75, S * 0.95, '#7a5cff', 0.5)
      glow(W / 2, hz * 0.85, S * 0.4, '#8fe8ff', 0.45)
      const teeth = (y: number, amp: number, n: number, col: string, lit: string) => {
        const q: Pt[] = [[0, -5]]
        for (let i = 0; i <= n; i++) {
          const x = i / n * W, e = Math.abs(x / W - 0.5) * 2
          q.push([x, y + (i % 2 ? amp * (0.35 + R() * 0.8) * (0.45 + e) : R() * amp * 0.15)])
        }
        q.push([W, -5])
        poly(q)
        fill(col)
        poly(q)
        grain(0, 0, W, y + amp * 1.5, 220, '#000', lit, 20, 1.5)
      }
      ridge(hz * 1.05, hz * 0.45, 15, '#33206a', '#4d3594')
      for (const x of pt ? [0.1, 0.9] : [0.08, 0.27, 0.4, 0.61, 0.76, 0.93]) {
        const y = hz * 1.02, h = S * (0.1 + R() * 0.08), pk = R() < 0.5
        crystal(W * x, y, h * 1.2, (R() - 0.5) * 0.4, pk ? '#b03cc8' : '#2f8fd8', pk ? '#ff9ae8' : '#a8f4ff', '#ffffff88')
        crystal(W * x + h * 0.25, y, h * 0.8, 0.35, pk ? '#b03cc8' : '#2f8fd8', pk ? '#ff9ae8' : '#a8f4ff', '#ffffff88')
      }
      fogband('#8a6cff', 0.45, 0.09)
      teeth(hz * 0.06, hz * 0.5, 34, '#2a1a58', '#6a4cc0')
      teeth(-hz * 0.02, hz * 0.38, 22, '#170e36', '#4a3490')
      flags({ to: 7, sx: 0.5, sz: 0.55, a: '#2c2052', b: '#43327a', gap: '#0d0820', edge: '#9a86ff', crack: '#66e6ff', fog: '#5a3fa8' })
      ring(0, 3.4, 1.9, 10, '#66e6ff', 0.55)
      ring(0, 3.4, 1.7, 4, '#ff9ae8', 0.6)
      if (!pt) for (const m of [-1, 1]) {
        const [px, py] = P(m * 2.9, 3.6)
        c.beginPath()
        c.ellipse(px, py, S * 0.17, S * 0.026, 0, 0, TAU)
        fill(lin(px - 90, 0, px + 90, 0, [[0, '#2f8fd8'], [0.5, '#a8f4ff'], [1, '#2f8fd8']]))
        glow(px, py, S * 0.2, '#66e6ff', 0.4)
      }
      const A = ['#2f7fe0', '#a8f4ff', '#ffffffaa'], B = ['#b03cc8', '#ffa8ec', '#ffffffaa']
      if (pt) {
        cluster(-2.2, 2.9, 0.75, A)
        cluster(2.25, 2.9, 0.85, B)
      } else {
        cluster(-1.9, 2.5, 0.42, B)
        cluster(1.9, 2.5, 0.4, A)
        cluster(-1, 1.15, 0.36, A)
        cluster(1, 1.3, 0.4, B)
        cluster(-3.4, 4.4, 0.4, A)
        cluster(3.4, 4.4, 0.42, B)
      }
      for (let i = 0; i < 60; i++) glow(R() * W, R() * H, 3 + R() * 6, R() < 0.5 ? '#a8f4ff' : '#ffa8ec', 0.7)
      vignette('#070414', 0.7)
    },
    /** The top room of a wizard's tower, at night. */
    tower() {
      depth(5.2)
      rect(0, 0, W, H, lin(0, 0, 0, hz * 1.1, [[0, '#2a1c2c'], [1, '#4a3040']]))
      const n = pt ? 3 : 7, bw = W / n
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * bw, w = bw * 0.68, y = hz * 0.16, b = hz * 0.84
        const arch = (g2: number) => {
          c.beginPath()
          c.moveTo(x - w / 2 - g2, b + g2)
          c.lineTo(x - w / 2 - g2, y + w * 0.42)
          c.quadraticCurveTo(x - w / 2 - g2, y - g2, x, y - w * 0.1 - g2)
          c.quadraticCurveTo(x + w / 2 + g2, y - g2, x + w / 2 + g2, y + w * 0.42)
          c.lineTo(x + w / 2 + g2, b + g2)
          c.closePath()
        }
        const g = Math.max(4, w * 0.055)
        arch(g)
        fill('#7a5548')
        c.strokeStyle = '#c08e62'
        c.lineWidth = 2
        c.stroke()
        c.save()
        arch(0)
        c.clip()
        rect(x - w, 0, w * 2, b, lin(0, 0, 0, b, [[0, '#0d1240'], [0.6, '#2b3a8c'], [1, '#7a6cc8']]))
        for (let k = 0; k < 40; k++) {
          c.globalAlpha = 0.4 + R() * 0.6
          c.beginPath()
          c.arc(x - w / 2 + R() * w, R() * b, R() ** 3 * 2.2 + 0.7, 0, TAU)
          fill('#fff6d8')
        }
        c.globalAlpha = 1
        if (i === (pt ? 2 : 1)) {
          glow(x, hz * 0.45, w * 0.8, '#ffe9b0', 0.7)
          c.beginPath()
          c.arc(x, hz * 0.45, w * 0.2, 0, TAU)
          fill('#fff3cf')
          c.beginPath()
          c.arc(x + w * 0.09, hz * 0.42, w * 0.17, 0, TAU)
          fill('#26307a')
        }
        ridge(b * 1.02, hz * 0.16, 5, '#1c2260', '#2d378a')
        c.restore()
        c.strokeStyle = '#5a3d3c'
        c.lineWidth = Math.max(2, w * 0.03)
        c.beginPath()
        c.moveTo(x, y - w * 0.1)
        c.lineTo(x, b)
        c.moveTo(x - w / 2, y + (b - y) * 0.5)
        c.lineTo(x + w / 2, y + (b - y) * 0.5)
        c.stroke()
      }
      rect(0, hz * 0.88, W, hz * 0.14, '#3a2430')
      rect(0, hz * 0.88, W, Math.max(2, hz * 0.02), '#95603f')
      for (let x = 0; x < W; x += S * 0.07) rect(x, hz * 0.91, 2, hz * 0.09, '#1d1119')
      flags({ to: 5.2, sx: 0.4, sz: 0.4, a: '#4c2f38', b: '#6b4442', gap: '#1d1119', edge: '#d99a6a', fog: '#6a4a5a' })
      const Z = 2.9
      ring(0, Z, 1.65, 18, '#e3b04b')
      ring(0, Z, 1.45, 6, '#e3b04b')
      for (let i = 0; i < 8; i++) {
        const t = i / 8 * TAU, L = i % 2 ? 0.75 : 1.35, q = (a: number, l: number): Pt => P(Math.cos(a) * l, Z + Math.sin(a) * l)
        poly([P(0, Z), q(t - 0.4, 0.34), q(t, L)])
        fill('#e3b04b')
        poly([P(0, Z), q(t + 0.4, 0.34), q(t, L)])
        fill('#8a5a2c')
      }
      const cols = ['#a23b3b', '#3f6fae', '#4f8f5a', '#c78a35', '#7a4fa0', '#d9c7a0', '#2f7f86']
      const shelf = (m: number, x: number, z: number, w: number, h: number) => {
        const [bx, by] = P(m * x, z), s = S / z, ww = w * s, hh = h * s, L = bx - ww / 2, T = by - hh
        shadow(bx, by, ww * 0.6)
        rect(L, T, ww, hh, lin(L, 0, L + ww, 0, m < 0 ? [[0, '#3a2222'], [1, '#7a4a36']] : [[0, '#7a4a36'], [1, '#3a2222']]))
        c.beginPath()
        c.rect(L, T, ww, hh)
        grain(L, T, ww, hh, 90, '#000', '#d99a6a', 18, 1.5)
        rect(L - ww * 0.05, T - ww * 0.07, ww * 1.1, ww * 0.09, '#95603f')
        const rows = Math.round(hh / (ww * 0.42)), rh = (hh - ww * 0.08) / rows
        for (let r = 0; r < rows; r++) {
          const y = T + ww * 0.06 + r * rh, hgt = rh * 0.84
          rect(L + ww * 0.08, y, ww * 0.84, hgt, '#1a0f16')
          for (let q = L + ww * 0.1; q < L + ww * 0.86; ) {
            const bw2 = ww * (0.05 + R() * 0.05), k = 0.62 + R() * 0.32
            if (R() < 0.1) {
              q += bw2 * 1.4
              continue
            }
            const col = cols[Math.floor(R() * cols.length)]
            rect(q, y + hgt * (1 - k), bw2, hgt * k, lin(q, 0, q + bw2, 0, [[0, mix(col, '#000000', 0.35)], [0.4, col], [1, mix(col, '#000000', 0.2)]]))
            rect(q, y + hgt * (1 - k * 0.8), bw2, Math.max(1, hgt * 0.05), '#ffe0a0aa')
            q += bw2 + 1
          }
          rect(L + ww * 0.04, y + hgt, ww * 0.92, ww * 0.045, '#95603f')
        }
      }
      const candle = (x: number, z: number, k: number) => {
        const [bx, by] = P(x, z), s = S / z * k
        shadow(bx, by, s * 0.3)
        rect(bx - s * 0.04, by - s, s * 0.08, s, '#c08e3c')
        rect(bx - s * 0.22, by - s * 0.05, s * 0.44, s * 0.05, '#e3b04b')
        rect(bx - s * 0.26, by - s, s * 0.52, s * 0.05, '#e3b04b')
        for (const [d, h] of [[-0.2, 0.18], [0, 0.3], [0.2, 0.18]]) {
          rect(bx + d * s - s * 0.035, by - s - h * s, s * 0.07, h * s, '#f4e6c8')
          const fy = by - s - h * s - s * 0.07
          glow(bx + d * s, fy, s * 0.55, '#ffb24a', 0.55)
          c.beginPath()
          c.ellipse(bx + d * s, fy, s * 0.03, s * 0.075, 0, 0, TAU)
          fill('#fff0b0')
        }
      }
      if (pt) {
        shelf(-1, 2.45, 3, 0.55, 1.5)
        shelf(1, 2.45, 3, 0.55, 1.5)
        candle(-1.65, 2.7, 0.7)
        candle(1.65, 2.7, 0.7)
      } else {
        shelf(-1, 2.95, 3.6, 0.42, 1.12)
        shelf(1, 2.95, 3.6, 0.42, 1.12)
        candle(-1.72, 2.7, 0.52)
        candle(1.72, 2.7, 0.52)
        shelf(-1, 1.08, 1.2, 0.27, 1.02)
        shelf(1, 1.08, 1.2, 0.27, 1.02)
        const ox = W * 0.5, oy = 0
        for (const m of [-1, 1]) {
          const x = ox + m * W * 0.17, y = hz * 0.36, r = S * 0.075
          c.strokeStyle = '#a9782e'
          c.lineWidth = 2
          c.beginPath()
          c.moveTo(x, oy)
          c.lineTo(x, y - r)
          c.stroke()
          for (const [a, t] of [[1, 0], [0.8, 0.7], [0.62, -0.6]]) {
            c.strokeStyle = '#e3b04b'
            c.lineWidth = 3
            c.beginPath()
            c.ellipse(x, y, r * a, r * a * 0.42, t, 0, TAU)
            c.stroke()
          }
          c.beginPath()
          c.arc(x, y, r * 0.24, 0, TAU)
          fill(rad(x - 4, y - 4, r * 0.3, [[0, '#fff0b0'], [1, m < 0 ? '#e06a4a' : '#4a9ae0']]))
          glow(x, y, r, '#ffcf70', 0.3)
        }
      }
      vignette('#120a14', 0.7)
    }
  }
  c.save()
  c.lineJoin = 'round'
  scenes[name]()
  c.restore()
}
