// The six arenas, drawn in code. The players' windows must stand out, so an arena is a quiet backdrop: a few big flat shapes,
// middling-to-dark colours close to each other, a haze over everything far away (right behind the opponents), and the only
// strong shapes at the far left and right. No small texture, no bright spots behind a window.
// Painted once per match onto one canvas, so it costs a fight nothing.
import type { ArenaName } from './arenas'

type Pt = [x: number, y: number]
type Paint = string | CanvasGradient
type Stops = [at: number, color: string][]
type Stone = { dark: string; mid: string; lit: string; broken?: boolean }

/** Always the same picture for the same arena: each one's random numbers start from its own seed. */
const SEED: Record<ArenaName, number> = { forge: 11, ruins: 7, isles: 23, grove: 5, cavern: 31, tower: 17 }
const TAU = Math.PI * 2

/** `hz`: how far down the horizon is. `pt`: an upright phone. `vx`: where across the screen the floor runs back to. */
export function paintArena(name: ArenaName, c: CanvasRenderingContext2D, { W, H, hz, pt, vx = W / 2 }: { W: number; H: number; hz: number; pt: boolean; vx?: number }) {
  const S = Math.min(W * (pt ? 0.95 : 0.6), H * 0.75) // the size of things one step away
  let seed = SEED[name] * 7919
  const R = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const FAR = 6 // how many steps away the floor ends, exactly on the horizon
  const hv = (hz * FAR - H) / (FAR - 1)
  /** A spot on the floor: x is -1 to 1 across the front edge, z is how many steps away. */
  const P = (x: number, z: number): Pt => [vx + (W / 2 + x * W * 0.5 - vx) / z, hv + (H - hv) / z]
  const lin = (x0: number, y0: number, x1: number, y1: number, st: Stops) => {
    const g = c.createLinearGradient(x0, y0, x1, y1)
    st.forEach(([o, k]) => g.addColorStop(o, k))
    return g
  }
  const poly = (pts: Pt[], f: Paint) => {
    c.beginPath()
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.closePath()
    c.fillStyle = f
    c.fill()
  }
  const disc = (x: number, y: number, r: number, f: Paint, squash = 1) => {
    c.beginPath()
    c.ellipse(x, y, r, r * squash, 0, 0, TAU)
    c.fillStyle = f
    c.fill()
  }
  const rect = (x: number, y: number, w: number, h: number, f: Paint) => {
    c.fillStyle = f
    c.fillRect(x, y, w, h)
  }
  const glow = (x: number, y: number, r: number, col: string, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, col)
    g.addColorStop(1, 'transparent')
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = a
    rect(x - r, y - r, r * 2, r * 2, g)
    c.restore()
  }
  const sky = (st: Stops) => rect(0, 0, W, H, lin(0, 0, 0, hz, st))
  /** One colour laid over everything painted so far: pulls light and dark together, so windows are the clearest thing. */
  const haze = (col: string, a: number) => {
    c.save()
    c.globalAlpha = a
    rect(0, 0, W, H, col)
    c.restore()
  }
  const ridge = (y: number, amp: number, n: number, col: string) => {
    const pts: Pt[] = [[-W * 0.05, H]]
    for (let i = 0; i <= n; i++) pts.push([(i / n) * W * 1.1 - W * 0.05, y - (i % 2 ? amp * (0.6 + R() * 0.5) : amp * R() * 0.3)])
    poly([...pts, [W * 1.05, H]], col)
  }
  const cloud = (x: number, y: number, w: number, f: Paint) => {
    c.beginPath()
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7
      const r = w * (0.08 + 0.13 * Math.sin(t * Math.PI)) * (0.85 + R() * 0.3)
      c.moveTo(x + (t - 0.5) * w + r, y)
      c.arc(x + (t - 0.5) * w, y, r, 0, TAU)
    }
    c.fillStyle = f
    c.fill()
  }
  /** Big plain slabs: a smooth floor with a few seams only a little darker than it, fading out with distance. */
  const floor = (far: string, near: string, seam: string, wide = 0.95) => {
    rect(0, hz, W, H - hz, lin(0, hz, 0, H, [[0, far], [1, near]]))
    c.save()
    c.strokeStyle = seam
    const rows = [0.92, 1.2, 1.62, 2.25, 3.2, FAR]
    rows.slice(1).forEach((z, r) => {
      const back = P(0, z)[1]
      const near1 = rows[r]
      c.globalAlpha = Math.max(0.12, 0.85 - r * 0.17)
      c.lineWidth = Math.max(1, (S * 0.012) / z)
      c.beginPath()
      if (z < FAR) {
        c.moveTo(0, back)
        c.lineTo(W, back)
      }
      if (r < 4)
        for (let x = -12 * wide + (r % 2) * wide * 0.5; x < 12; x += wide) {
          c.moveTo(...P(x, z))
          c.lineTo(...P(x, near1))
        }
      c.stroke()
    })
    c.restore()
  }
  /** A circle on the floor. */
  const ring = (z: number, r: number, lw: number, col: string, a: number) => {
    c.save()
    c.globalAlpha = a
    c.fillStyle = col
    c.beginPath()
    for (const [q, back] of [[r, false], [r - lw, true]] as const)
      for (let i = 0; i <= 72; i++) {
        const t = ((back ? 72 - i : i) / 72) * TAU
        const p = P(Math.cos(t) * q, Math.max(0.88, z + Math.sin(t) * q))
        if (i) c.lineTo(...p)
        else c.moveTo(...p)
      }
    c.fill('evenodd')
    c.restore()
  }
  const shadow = (x: number, y: number, w: number) => disc(x, y, w, '#0005', 0.2)
  /** A plain round column with a base and a cap. */
  const column = (x: number, z: number, h: number, w: number, o: Stone) => {
    const [bx, by] = P(x, z)
    const ww = (w * S) / z
    const L = bx - ww / 2
    const T = by - (h * S) / z
    const g = lin(L, 0, L + ww, 0, bx < W / 2 ? [[0, o.dark], [0.38, o.dark], [0.4, o.mid], [0.8, o.mid], [0.82, o.lit], [1, o.lit]] : [[0, o.lit], [0.18, o.lit], [0.2, o.mid], [0.6, o.mid], [0.62, o.dark], [1, o.dark]])
    shadow(bx, by, ww)
    poly(o.broken ? [[L, T + ww * 0.4], [L + ww * 0.35, T], [L + ww * 0.6, T + ww * 0.3], [L + ww, T + ww * 0.1], [L + ww, by], [L, by]] : [[L, T], [L + ww, T], [L + ww, by], [L, by]], g)
    for (let y = by - ww * 2.2; y > T + ww; y -= ww * 2.2) rect(L, y, ww, Math.max(1, ww * 0.045), o.dark)
    const block = (y: number, k: number, hgt: number) => poly([[bx - ww * k * 0.46, y + hgt], [bx - ww * k * 0.5, y], [bx + ww * k * 0.5, y], [bx + ww * k * 0.46, y + hgt]], g)
    block(by - ww * 0.3, 1.4, ww * 0.3)
    if (!o.broken) block(T - ww * 0.26, 1.45, ww * 0.28)
    return { x: bx, top: T, w: ww }
  }
  const crystal = (x: number, y: number, h: number, tilt: number, a: string, b: string) => {
    c.save()
    c.translate(x, y)
    c.rotate(tilt)
    const w = h * 0.21
    poly([[-w, 0], [-w, -h * 0.72], [0, -h], [w, -h * 0.66], [w, 0]], lin(0, -h, 0, 0, [[0, b], [1, a]]))
    poly([[0, 0], [w * 0.1, -h * 0.62], [0, -h], [w, -h * 0.66], [w, 0]], '#0a062055')
    c.restore()
  }
  const cluster = (x: number, z: number, k: number, a: string, b: string) => {
    const [bx, by] = P(x, z)
    const s = (S / z) * k
    glow(bx, by - s * 0.4, s * 1.4, a, 0.35)
    for (const [dx, h, t] of [[-0.3, 0.62, -0.36], [0.32, 0.66, 0.34], [0, 1, 0]]) crystal(bx + dx * s, by, h * s, t, a, b)
  }
  /** Where the big props stand: beside your window, and on an upright phone at the edges beside the opponent. */
  const sides: [x: number, z: number, h: number][] = pt ? [[2.35, 2.9, 1.7]] : [[1, 1.12, 0.98]]

  const scenes: Record<ArenaName, () => void> = {
    /** Dark stone and two fires, with the volcano far off. */
    forge() {
      sky([[0, '#1f1019'], [0.55, '#42191f'], [1, '#7a3226']])
      // The volcano stands to one side, clear of the opponent's window.
      const mx = W * (pt ? 0.25 : 0.24)
      const vw = W * (pt ? 0.46 : 0.3)
      const vy = hz * (pt ? 0.5 : 0.36)
      ;[[0.05, 0, 0.34], [0.32, -0.16, 0.5], [0.75, -0.26, 0.66]].forEach(([dx, dy, w]) => cloud(mx + dx * vw * 0.7, vy + dy * hz, vw * w, '#3a1c25'))
      glow(mx, vy, vw * 0.5, '#ff6a2a', 0.4)
      ridge(hz * 0.96, hz * 0.3, 11, '#35181e')
      const at = (a: number, b: number): Pt => [mx + a * vw, vy + b * (hz * 1.04 - vy)]
      poly([at(-0.62, 1), at(-0.3, 0.5), at(-0.12, 0), at(0.12, 0), at(0.26, 0.46), at(0.62, 1)], '#2b141b')
      poly([at(0.02, 0), at(0.12, 0), at(0.26, 0.46), at(0.62, 1), at(0.2, 1), at(0.1, 0.5)], '#3b1c22')
      poly([at(-0.12, 0), at(0.12, 0), at(0.08, 0.06), at(-0.09, 0.05)], '#e2652c')
      poly([at(-0.05, 0.03), at(0.03, 0.03), at(0.05, 0.3), at(0.13, 0.52), at(0.09, 0.78), at(0.05, 0.55), at(-0.02, 0.34)], '#c84f24')
      poly([at(-0.08, 0.03), at(-0.04, 0.03), at(-0.12, 0.36), at(-0.2, 0.62), at(-0.17, 0.35)], '#c84f24')
      floor('#4a2320', '#1d1216', '#a8401c')
      haze('#2a1218', 0.15)
      for (const [x, z, h] of sides)
        for (const m of [-1, 1]) {
          const { x: fx, top, w: s } = column(m * x, z, h, 0.13, { dark: '#170f14', mid: '#38252b', lit: '#6b3a30' })
          const y = top - s * 0.26
          glow(fx, y - s * 0.6, s * 2.2, '#ff7a22', 0.45)
          for (const [k, up, col] of [[0.55, 1.5, '#e8561c'], [0.34, 0.95, '#ffb23c']] as [number, number, string][]) {
            c.beginPath()
            c.moveTo(fx - s * k, y)
            c.quadraticCurveTo(fx - s * k, y - s * up * 0.6, fx, y - s * up)
            c.quadraticCurveTo(fx + s * k, y - s * up * 0.6, fx + s * k, y)
            c.closePath()
            c.fillStyle = col
            c.fill()
          }
        }
    },
    /** Old columns by the sea cliffs, in fog. */
    ruins() {
      sky([[0, '#3a5058'], [0.7, '#5f7a7e'], [1, '#7f9896']])
      const sea = hz * 0.86
      ;[[0.16, 0.24, 0.5], [0.8, 0.14, 0.42], [0.5, 0.42, 0.36]].forEach(([x, y, w]) => cloud(W * x, hz * y, S * w, '#54707555'))
      disc(W * (pt ? 0.55 : 0.88), hz * (pt ? 0.2 : 0.34), S * 0.08, '#93a9a4')
      rect(0, sea, W, hz - sea + 2, lin(0, sea, 0, hz, [[0, '#6a8788'], [1, '#456065']]))
      // Flat-topped cliffs, and one with a hole the sea has worn through.
      const cliff = (m: number, w: number, h: number, col: string) => {
        const x = m < 0 ? 0 : W
        const q = (a: number, b: number): Pt => [x - m * a * W, sea + hz * 0.03 - b * hz]
        poly([q(-0.05, -0.02), q(-0.05, h), q(w * 0.62, h * 0.96), q(w * 0.7, h * 0.8), q(w * 0.86, h * 0.74), q(w * 0.92, h * 0.3), q(w, -0.02)], col)
      }
      cliff(1, pt ? 0.5 : 0.36, 0.24, '#5c7679')
      cliff(-1, pt ? 0.34 : 0.27, 0.42, '#4f686c')
      const ax = W * (pt ? 0.8 : 0.72)
      const aw = S * (pt ? 0.2 : 0.17)
      poly([[ax - aw, sea + hz * 0.03], [ax - aw * 0.8, sea - aw * 0.95], [ax - aw * 0.3, sea - aw * 1.2], [ax + aw * 0.7, sea - aw * 1.05], [ax + aw, sea + hz * 0.03], [ax + aw * 0.42, sea + hz * 0.03], [ax + aw * 0.3, sea - aw * 0.5], [ax - aw * 0.05, sea - aw * 0.72], [ax - aw * 0.36, sea - aw * 0.45], [ax - aw * 0.42, sea + hz * 0.03]], '#4f686c')
      haze('#48626a', 0.22)
      floor('#50676b', '#2a3b3f', '#1c2b2f')
      const faint = { dark: '#465c60', mid: '#54696d', lit: '#61777a' }
      if (!pt) {
        column(-2.5, 3.6, 1, 0.2, faint)
        column(-1.6, 3.6, 0.5, 0.2, { ...faint, broken: true })
        column(2.4, 3.6, 0.7, 0.2, { ...faint, broken: true })
      }
      const st = { dark: '#25363a', mid: '#4d6365', lit: '#7d9490' }
      for (const [x, z, h] of sides) {
        column(-x, z, h, 0.13, st)
        column(x, z, h * 0.62, 0.13, { ...st, broken: true })
      }
    },
    /** A stone platform above the clouds, at dusk. */
    isles() {
      sky([[0, '#33305f'], [0.6, '#6d5486'], [1, '#b07c8e']])
      const isle = (x: number, y: number, w: number) => {
        const under: Pt[] = [[-0.5, 0], [-0.42, 0.13], [-0.3, 0.16], [-0.24, 0.3], [-0.12, 0.33], [-0.02, 0.5], [0.08, 0.34], [0.2, 0.3], [0.28, 0.17], [0.42, 0.12], [0.5, 0]]
        poly(under.map(([a, b]): Pt => [x + a * w, y + b * w]), '#5b4a77')
        poly(under.slice(5).concat([[0.05, 0]]).map(([a, b]): Pt => [x + a * w, y + b * w]), '#4a3b66')
        c.beginPath()
        c.moveTo(x - w * 0.52, y + w * 0.03)
        c.bezierCurveTo(x - w * 0.4, y - w * 0.13, x - w * 0.1, y - w * 0.06, x, y - w * 0.09)
        c.bezierCurveTo(x + w * 0.15, y - w * 0.13, x + w * 0.42, y - w * 0.1, x + w * 0.52, y + w * 0.03)
        c.quadraticCurveTo(x, y + w * 0.07, x - w * 0.52, y + w * 0.03)
        c.fillStyle = '#6d8f7c'
        c.fill()
        rect(x - w * 0.22, y - w * 0.24, w * 0.03, w * 0.18, '#4a3b56')
        disc(x - w * 0.205, y - w * 0.28, w * 0.11, '#b07f9c')
      }
      if (pt) {
        isle(W * 0.1, hz * 0.6, W * 0.24)
        isle(W * 0.92, hz * 0.42, W * 0.2)
      } else {
        isle(W * 0.17, hz * 0.45, W * 0.13)
        isle(W * 0.84, hz * 0.4, W * 0.15)
      }
      for (let i = 0; i < (pt ? 5 : 9); i++) cloud((i / (pt ? 4 : 8)) * W, hz * 1.02, S * 0.3, '#a98099')
      floor('#7d6d92', '#4b4266', '#3a3354')
      ring(2.6, 1.3, 0.08, '#d9a95a', 0.45)
      for (const [x, z, h] of sides)
        for (const m of [-1, 1]) {
          const q = column(m * x, z, h, 0.13, { dark: '#4d4468', mid: '#837699', lit: '#b3a3bb' })
          const [w, y, l] = [q.w * 0.62, q.top + q.w * 0.3, q.w * 2.6]
          poly([[q.x - w / 2, y], [q.x + w / 2, y], [q.x + w / 2, y + l], [q.x, y + l * 0.84], [q.x - w / 2, y + l]], '#3f69a8')
        }
    },
    /** A clearing between two giant trees, by moonlight. */
    grove() {
      sky([[0, '#0d2733'], [1, '#2c6262']])
      const mx = W * (pt ? 0.86 : 0.74)
      glow(mx, hz * 0.4, S * 0.34, '#9fd8c8', 0.35)
      disc(mx, hz * 0.4, S * 0.1, '#a9cfc2')
      const n = pt ? 6 : 11
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.2 + R() * 0.6) / n) * W
        const k = S * (0.02 + R() * 0.018)
        poly([[x - k, hz * 1.02], [x - k * 0.5, 0], [x + k * 0.5, 0], [x + k, hz * 1.02]], '#1e4c50')
      }
      for (let i = 0; i <= 8; i++) cloud((i / 8) * W, 0, S * 0.42, '#173f45')
      haze('#1f4a4c', 0.3)
      floor('#2f5a55', '#152e2f', '#0f2426')
      ring(3, 1.6, 0.06, '#7fd8b8', 0.3)
      const giant = (m: number, x: number, z: number, w: number) => {
        const [bx, by] = P(m * x, z)
        const s = (S / z) * w
        const q = (a: number, b: number): Pt => [bx + m * a * s, by + b * s]
        c.beginPath()
        c.moveTo(...q(-1.35, 0.1))
        c.quadraticCurveTo(...q(-0.45, -0.5), ...q(-0.42, -2.6))
        c.quadraticCurveTo(...q(-0.5, -5), ...q(-1.1, -20))
        c.lineTo(...q(2.4, -20))
        c.lineTo(...q(2.4, 0.3))
        c.closePath()
        c.fillStyle = lin(...q(-0.9, 0), ...q(0.9, 0), [[0, '#204740'], [0.4, '#12302f'], [1, '#0a1f22']])
        c.fill()
        for (const [a, b, r] of pt ? [[-0.55, -1.5, 0.3], [-0.42, -2.5, 0.2]] : [[0.3, -1.5, 0.24], [0.62, -1.9, 0.16], [0.42, -3.6, 0.18]]) {
          const [x0, y0] = q(a, b)
          const k = r * s
          glow(x0, y0 - k, k * 2.6, '#49c8b0', 0.3)
          rect(x0 - k * 0.16, y0 - k, k * 0.32, k, '#a9cfc0')
          c.beginPath()
          c.arc(x0, y0 - k * 0.8, k, Math.PI, TAU)
          c.fillStyle = '#58c4ae'
          c.fill()
        }
      }
      for (const m of [-1, 1]) giant(m, pt ? 1.08 : 1, 1.25, pt ? 0.15 : 0.17)
    },
    /** Big crystals deep underground. Blue, so the Summoner's purple frame stands out. */
    cavern() {
      sky([[0, '#0b1428'], [1, '#234a68']])
      ridge(hz * 1.05, hz * 0.4, 9, '#1b3853')
      haze('#1c3a54', 0.3)
      const teeth: Pt[] = [[0, -5]]
      const n = pt ? 9 : 17
      for (let i = 0; i <= n; i++) {
        const e = Math.abs(i / n - 0.5) * 2
        teeth.push([(i / n) * W, i % 2 ? hz * (0.12 + 0.4 * e) * (0.7 + R() * 0.5) : 0])
      }
      poly([...teeth, [W, -5]], '#0f2036')
      floor('#28506c', '#11233a', '#0b182a')
      const blue = ['#2f62b8', '#7fc4e8'] as const
      const pink = ['#7d3a9c', '#cf86cc'] as const
      if (pt) {
        cluster(-2.3, 2.9, 0.7, ...blue)
        cluster(2.35, 2.9, 0.78, ...pink)
      } else {
        cluster(-1.01, 1.15, 0.42, ...blue)
        cluster(1.01, 1.2, 0.46, ...pink)
        cluster(-2.5, 3, 0.5, ...pink)
        cluster(2.5, 3, 0.46, ...blue)
      }
    },
    /** The top room of a wizard's tower, at night. */
    tower() {
      rect(0, 0, W, H, '#3b2935')
      const n = pt ? 3 : 5
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) * W) / n
        const w = (W / n) * (pt ? 0.62 : 0.46)
        const [y, b] = [hz * 0.14, hz * 0.84]
        for (const [g, f] of [[Math.max(4, w * 0.05), '#5d4346'], [0, lin(0, 0, 0, b, [[0, '#1d2450'], [1, '#46508a']])]] as [number, Paint][]) {
          c.beginPath()
          c.moveTo(x - w / 2 - g, b + g)
          c.lineTo(x - w / 2 - g, y + w * 0.35)
          c.quadraticCurveTo(x - w / 2 - g, y - g, x, y - g)
          c.quadraticCurveTo(x + w / 2 + g, y - g, x + w / 2 + g, y + w * 0.35)
          c.lineTo(x + w / 2 + g, b + g)
          c.closePath()
          c.fillStyle = f
          c.fill()
        }
        if (i === (pt ? 2 : 1)) {
          disc(x, hz * 0.45, S * 0.05, '#d8cfae')
          disc(x + S * 0.022, hz * 0.43, S * 0.042, '#2c3566')
        }
      }
      haze('#33283a', 0.25)
      floor('#5a4148', '#2c1e26', '#1f141b')
      ring(2.7, 1.45, 0.08, '#c9a052', 0.45)
      const books = ['#6b3a40', '#3d5470', '#4a6352', '#80633c', '#54436e']
      const shelf = (m: number, x: number, z: number, w: number, h: number) => {
        const [bx, by] = P(m * x, z)
        const ww = (w * S) / z
        const hh = (h * S) / z
        const [L, T] = [bx - ww / 2, by - hh]
        shadow(bx, by, ww * 0.6)
        rect(L, T, ww, hh, '#533639')
        const rows = Math.round(hh / (ww * 0.62))
        const rh = (hh - ww * 0.1) / rows
        for (let r = 0; r < rows; r++) {
          const y = T + ww * 0.08 + r * rh
          const deep = rh * 0.84
          rect(L + ww * 0.09, y, ww * 0.82, deep, '#24161e')
          for (let q = 0; q < 5; q++) {
            const k = 0.66 + R() * 0.2
            rect(L + ww * (0.11 + q * 0.157), y + deep * (1 - k), ww * 0.14, deep * k, books[Math.floor(R() * books.length)])
          }
        }
        rect(L - ww * 0.05, T - ww * 0.07, ww * 1.1, ww * 0.1, '#6d4a45')
      }
      if (pt) for (const m of [-1, 1]) shelf(m, 2.5, 3, 0.6, 1.5)
      else for (const m of [-1, 1]) shelf(m, 1.08, 1.2, 0.27, 1.02)
    },
  }

  c.save()
  c.lineJoin = 'round'
  scenes[name]()
  // A little darker at the very top and bottom, for the buttons and your own frame.
  rect(0, 0, W, H, lin(0, 0, 0, H, [[0, '#0c0a1466'], [hz / H, '#0c0a1400'], [0.6, '#0c0a1400'], [1, '#0c0a1488']]))
  c.restore()
}
