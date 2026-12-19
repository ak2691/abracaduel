// Cel-Inked Facets 2D canvas renderer for ?2d fights: mirrors the 3D Blender models,
// proportions (anchored to wizard height W), palettes, and straight projectile paths.
import type { Bolt, CombatView, Side } from './combat'
import type { OppCast, Snapshot } from './battle'
import type { FamiliarView } from './classes'
import { chargeInfo } from './spells'

const INK = '#120c1c'

/** Deterministic pseudo-random in [0, 1) for stable per-frame flicker without allocations. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Trace a closed polygon path from flat [x0, y0, x1, y1, ...] coordinates. */
function poly(ctx: CanvasRenderingContext2D, pts: number[], scale = 1) {
  ctx.beginPath()
  for (let i = 0; i < pts.length; i += 2) {
    const px = pts[i] * scale
    const py = pts[i + 1] * scale
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/** Draw a spinning arcane rune ring (perspective ellipse or circular). */
function drawRuneCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  glyphs: number,
  rot: number,
  alpha = 0.72,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 1.2
  ctx.globalAlpha = alpha * 0.65
  ctx.beginPath()
  ctx.ellipse(0, 0, rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2)
  ctx.stroke()
  // Rotating rune ticks around the band
  ctx.lineWidth = 1.8
  ctx.globalAlpha = alpha
  for (let i = 0; i < glyphs; i++) {
    const a = rot + (i / glyphs) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    ctx.beginPath()
    ctx.moveTo(c * rx * 0.82, s * ry * 0.82)
    ctx.lineTo(c * rx, s * ry)
    ctx.stroke()
  }
  ctx.restore()
}

/** Draw 3 orbiting primed sparks (white core + dark violet halo) matching the 3D primed indicator. */
function drawPrimedSparks(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, now: number) {
  ctx.save()
  ctx.translate(x, y)
  const baseA = now * 0.008
  for (let i = 0; i < 3; i++) {
    const a = baseA + (i * Math.PI * 2) / 3
    const sx = Math.cos(a) * r
    const sy = Math.sin(a) * r
    ctx.beginPath()
    ctx.arc(sx, sy, Math.max(4, r * 0.14), 0, Math.PI * 2)
    ctx.fillStyle = '#140a20'
    ctx.globalAlpha = 0.78
    ctx.fill()
    ctx.beginPath()
    ctx.arc(sx, sy, Math.max(2.5, r * 0.08), 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.globalAlpha = 1
    ctx.fill()
  }
  ctx.restore()
}

/** Draw a 3D-matched Cel-Inked Facets familiar (wolf, dragon, golem, fairy, raven) at ~0.42-0.54 W scale. */
function drawFamiliar(
  ctx: CanvasRenderingContext2D,
  f: FamiliarView,
  x: number,
  y: number,
  W: number,
  facing: 1 | -1,
  now: number,
) {
  const col = chargeInfo(f.id)?.color ?? '#9fe3ff'
  const life = Math.max(0, Math.min(1, f.life))
  const scale = (0.78 + 0.28 * life) * W * 0.44
  const bob = Math.sin(now * 0.005 + x * 0.02) * W * 0.018
  const spin = (f.b ? -1 : 1) * now * 0.0014

  ctx.save()
  ctx.translate(x, y + bob)

  // Spinning ground/air rune circle + life arc
  drawRuneCircle(ctx, 0, scale * 0.44, scale * 0.58, scale * 0.2, f.b ? '#ffd166' : col, 8, spin, 0.72)
  ctx.beginPath()
  ctx.ellipse(0, scale * 0.44, scale * 0.64, scale * 0.23, 0, -Math.PI / 2, -Math.PI / 2 + life * Math.PI * 2)
  ctx.lineWidth = 3.2
  ctx.strokeStyle = life > 0.35 ? '#6be38a' : '#ff6b6b'
  ctx.stroke()

  // Stance B ("2") faint badge matching plans/classes.md
  if (f.b) {
    ctx.font = `700 ${Math.max(12, Math.round(scale * 0.26))}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = col
    ctx.globalAlpha = 0.85
    ctx.fillText('2', facing * scale * 0.62, scale * 0.42)
    ctx.globalAlpha = 1
  }

  ctx.scale(facing, 1)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  if (f.id === 'wolf') {
    // Lean moonlit wolf: navy/blue back, ice-white spiked ruff & muzzle, bushy tail, glowing cyan eye
    poly(ctx, [-0.66, 0.02, -0.42, -0.18, -0.18, -0.16, -0.42, 0.14], scale)
    ctx.fillStyle = '#4f7fc6'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    ctx.stroke()

    // Body + ears + snout
    poly(
      ctx,
      [
        -0.44, 0.36, -0.46, 0.04, -0.22, -0.22, 0.04, -0.26, 0.08, -0.52, 0.2, -0.3, 0.32, -0.46, 0.36, -0.22,
        0.58, -0.09, 0.5, 0.06, 0.24, 0.16, 0.2, 0.38, 0.04, 0.38, 0.02, 0.18, -0.26, 0.18, -0.3, 0.36,
      ],
      scale,
    )
    ctx.fillStyle = '#22366e'
    ctx.fill()

    // Lit blue dorsal facet
    poly(ctx, [-0.42, 0.04, -0.22, -0.22, 0.04, -0.26, 0.34, -0.2, 0.08, -0.06, -0.24, -0.04], scale)
    ctx.fillStyle = '#4f7fc6'
    ctx.fill()

    // Ice-white spiked neck ruff & muzzle
    poly(ctx, [-0.04, -0.16, 0.24, -0.1, 0.52, 0.04, 0.22, 0.18, 0.06, 0.26, -0.12, 0.12], scale)
    ctx.fillStyle = '#a9d8fa'
    ctx.fill()
    poly(ctx, [0.16, -0.06, 0.48, 0.03, 0.22, 0.12], scale)
    ctx.fillStyle = '#f2faff'
    ctx.fill()

    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    poly(
      ctx,
      [
        -0.44, 0.36, -0.46, 0.04, -0.22, -0.22, 0.04, -0.26, 0.08, -0.52, 0.2, -0.3, 0.32, -0.46, 0.36, -0.22,
        0.58, -0.09, 0.5, 0.06, 0.24, 0.16, 0.2, 0.38, 0.04, 0.38, 0.02, 0.18, -0.26, 0.18, -0.3, 0.36,
      ],
      scale,
    )
    ctx.stroke()

    // Glowing cyan eye + fang
    ctx.fillStyle = '#7fd4ff'
    ctx.beginPath()
    ctx.arc(scale * 0.3, -scale * 0.16, scale * 0.055, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff6e0'
    poly(ctx, [0.42, 0.04, 0.46, 0.13, 0.37, 0.06], scale)
    ctx.fill()

    // Escalating bite pips (0..2)
    for (let i = 0; i < f.step; i++) {
      ctx.beginPath()
      ctx.arc((-0.14 + i * 0.22) * scale, -0.56 * scale, scale * 0.075, 0, Math.PI * 2)
      ctx.fillStyle = '#ffd166'
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = INK
      ctx.stroke()
    }
  } else if (f.id === 'dragon') {
    const swell = 1 + f.breath * 0.2
    const flap = Math.sin(now * 0.009) * 0.08
    // Bat-like 3-finger wing (gold-to-crimson web)
    poly(ctx, [-0.04, -0.04, -0.68, -0.52 + flap, -0.42, -0.14, -0.58, 0.16 + flap, -0.26, 0.04, -0.12, 0.24], scale)
    ctx.fillStyle = '#d42a14'
    ctx.fill()
    poly(ctx, [-0.04, -0.04, -0.52, -0.34 + flap, -0.32, 0.04, -0.12, 0.16], scale)
    ctx.fillStyle = '#ff7a14'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    poly(ctx, [-0.04, -0.04, -0.68, -0.52 + flap, -0.42, -0.14, -0.58, 0.16 + flap, -0.26, 0.04, -0.12, 0.24], scale)
    ctx.stroke()

    // Curled spade tail
    poly(ctx, [-0.3, 0.28, -0.64, 0.34, -0.74, 0.22, -0.62, 0.16, -0.48, 0.26], scale)
    ctx.fillStyle = '#7c0d1c'
    ctx.fill()
    ctx.stroke()

    // Drake body + dorsal spines + snout
    poly(
      ctx,
      [
        -0.34, 0.38, -0.26, -0.04, -0.06, -0.28, 0.18, -0.38, 0.52, -0.22, 0.44, -0.04, 0.26, 0.02, 0.26 * swell,
        0.24, 0.04, 0.4,
      ],
      scale,
    )
    ctx.fillStyle = '#7c0d1c'
    ctx.fill()

    // Lit crimson shoulder/neck facet
    poly(ctx, [-0.22, 0.04, -0.06, -0.28, 0.18, -0.38, 0.48, -0.22, 0.14, -0.12], scale)
    ctx.fillStyle = '#d42a14'
    ctx.fill()

    // Glowing orange-gold chest & throat
    ctx.beginPath()
    ctx.ellipse(scale * 0.12, scale * 0.12, scale * 0.14 * swell, scale * 0.22 * swell, 0.28, 0, Math.PI * 2)
    ctx.fillStyle = f.breath > 0.5 ? '#ffc43a' : '#ff7a14'
    ctx.fill()

    ctx.lineWidth = 2.5
    ctx.strokeStyle = INK
    poly(
      ctx,
      [
        -0.34, 0.38, -0.26, -0.04, -0.06, -0.28, 0.18, -0.38, 0.52, -0.22, 0.44, -0.04, 0.26, 0.02, 0.26 * swell,
        0.24, 0.04, 0.4,
      ],
      scale,
    )
    ctx.stroke()

    // Swept cream horns
    poly(ctx, [0.1, -0.36, -0.16, -0.58, 0.02, -0.28], scale)
    ctx.fillStyle = '#ffe9a8'
    ctx.fill()
    ctx.stroke()

    // Glowing amber eye + breath charge orb at mouth
    ctx.fillStyle = '#ffc02a'
    ctx.beginPath()
    ctx.arc(scale * 0.26, -scale * 0.24, scale * 0.055, 0, Math.PI * 2)
    ctx.fill()
    if (f.breath > 0.05) {
      ctx.beginPath()
      ctx.arc(scale * 0.54, -scale * 0.12, scale * (0.08 + f.breath * 0.18), 0, Math.PI * 2)
      ctx.fillStyle = '#ff7a14'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(scale * 0.54, -scale * 0.12, scale * (0.04 + f.breath * 0.1), 0, Math.PI * 2)
      ctx.fillStyle = '#fff6cf'
      ctx.fill()
    }
  } else if (f.id === 'golem') {
    // 5 pointed amber crystals sprouting from back
    const crystals = [
      [-0.24, -0.28, -0.36, -0.62, -0.1, -0.32],
      [-0.08, -0.34, -0.06, -0.68, 0.06, -0.34],
      [0.08, -0.3, 0.22, -0.58, 0.18, -0.26],
    ]
    for (const c of crystals) {
      poly(ctx, c, scale)
      ctx.fillStyle = '#ffb03c'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = INK
      ctx.stroke()
    }

    // Glowing amber core energy joint
    ctx.beginPath()
    ctx.arc(0, 0.02 * scale, scale * 0.22, 0, Math.PI * 2)
    ctx.fillStyle = '#ffb03c'
    ctx.fill()

    // Asymmetric chiseled stone torso + broad shoulders
    poly(ctx, [-0.46, -0.16, -0.24, -0.38, 0.22, -0.34, 0.42, -0.14, 0.32, 0.26, 0.12, 0.4, -0.16, 0.4, -0.38, 0.24], scale)
    ctx.fillStyle = '#5a4226'
    ctx.fill()
    // Mid & lit top facets
    poly(ctx, [-0.46, -0.16, -0.24, -0.38, 0.22, -0.34, 0.06, -0.02, -0.34, 0.06], scale)
    ctx.fillStyle = '#a8824e'
    ctx.fill()
    poly(ctx, [-0.24, -0.38, 0.22, -0.34, 0.08, -0.18, -0.22, -0.2], scale)
    ctx.fillStyle = '#e0b878'
    ctx.fill()
    // Shoulder moss patch
    poly(ctx, [-0.42, -0.16, -0.26, -0.34, -0.14, -0.24, -0.28, -0.12], scale)
    ctx.fillStyle = '#7d9a3c'
    ctx.fill()

    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    poly(ctx, [-0.46, -0.16, -0.24, -0.38, 0.22, -0.34, 0.42, -0.14, 0.32, 0.26, 0.12, 0.4, -0.16, 0.4, -0.38, 0.24], scale)
    ctx.stroke()

    // Glowing amber eyes + chest crack
    ctx.fillStyle = '#ffe08a'
    ctx.fillRect(-scale * 0.16, -scale * 0.18, scale * 0.12, scale * 0.08)
    ctx.fillRect(scale * 0.06, -scale * 0.18, scale * 0.12, scale * 0.08)

    // Floating ready boulder when f.stone is active
    if (f.stone) {
      poly(ctx, [0.46, -0.12, 0.62, -0.2, 0.72, -0.02, 0.62, 0.16, 0.44, 0.1], scale)
      ctx.fillStyle = '#a8824e'
      ctx.fill()
      ctx.strokeStyle = '#ffd070'
      ctx.lineWidth = 2.2
      ctx.stroke()
    }
  } else if (f.id === 'fairy') {
    const flap = Math.sin(now * 0.016) * 0.12
    // Huge 4-panel luna moth wings (upper with gold-purple eyespots + lower swallowtails)
    for (const sgn of [-1, 1] as const) {
      // Upper wing
      poly(ctx, [0, -0.04, sgn * 0.56, -0.44 + flap, sgn * 0.68, -0.08 + flap, sgn * 0.26, 0.08], scale)
      ctx.fillStyle = '#ff6fc0'
      ctx.fill()
      poly(ctx, [0, -0.04, sgn * 0.44, -0.32 + flap, sgn * 0.48, -0.1 + flap, sgn * 0.18, 0.02], scale)
      ctx.fillStyle = '#ffe0f2'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = '#9c2f96'
      poly(ctx, [0, -0.04, sgn * 0.56, -0.44 + flap, sgn * 0.68, -0.08 + flap, sgn * 0.26, 0.08], scale)
      ctx.stroke()

      // Eyespot
      ctx.beginPath()
      ctx.arc(sgn * scale * 0.38, scale * (-0.18 + flap), scale * 0.09, 0, Math.PI * 2)
      ctx.fillStyle = '#ffe27a'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(sgn * scale * 0.38, scale * (-0.18 + flap), scale * 0.045, 0, Math.PI * 2)
      ctx.fillStyle = '#7a2a8c'
      ctx.fill()

      // Lower swallowtail wing
      poly(ctx, [0, 0.04, sgn * 0.44, 0.14 - flap, sgn * 0.34, 0.52 - flap, sgn * 0.12, 0.26], scale)
      ctx.fillStyle = '#a8ffe0'
      ctx.fill()
      ctx.stroke()
    }

    // 2-tier petal skirt + glowing sprite body
    poly(ctx, [0, -0.04, 0.22, 0.32, 0, 0.26, -0.22, 0.32], scale)
    ctx.fillStyle = '#ff6fc0'
    ctx.fill()
    ctx.strokeStyle = INK
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(0, -scale * 0.16, scale * 0.14, 0, Math.PI * 2)
    ctx.fillStyle = '#ffd2c2'
    ctx.fill()
    ctx.stroke()

    // Ball-tipped gold antennae
    ctx.strokeStyle = '#ffe9a8'
    ctx.lineWidth = 2
    for (const sgn of [-1, 1] as const) {
      ctx.beginPath()
      ctx.moveTo(sgn * scale * 0.05, -scale * 0.28)
      ctx.quadraticCurveTo(sgn * scale * 0.14, -scale * 0.46, sgn * scale * 0.22, -scale * 0.42)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(sgn * scale * 0.22, -scale * 0.42, scale * 0.04, 0, Math.PI * 2)
      ctx.fillStyle = '#ffe9a8'
      ctx.fill()
    }
  } else if (f.id === 'raven') {
    const flap = Math.sin(now * 0.012) * 0.14
    // Strike-ready tilted violet halo ring
    if (f.strike) {
      drawRuneCircle(ctx, 0, -scale * 0.04, scale * 0.72, scale * 0.32, '#b9a2ff', 8, now * 0.004, 0.85)
    }

    // Layered split-finger wings (ink indigo + violet/pale tips)
    poly(ctx, [-0.1, -0.06, -0.68, -0.42 + flap, -0.58, -0.16 + flap, -0.74, -0.02 + flap, -0.5, 0.14, -0.22, 0.12], scale)
    ctx.fillStyle = '#1d1640'
    ctx.fill()
    poly(ctx, [-0.46, -0.28 + flap, -0.68, -0.42 + flap, -0.58, -0.16 + flap, -0.74, -0.02 + flap, -0.48, 0.02], scale)
    ctx.fillStyle = '#7a4dff'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    poly(ctx, [-0.1, -0.06, -0.68, -0.42 + flap, -0.58, -0.16 + flap, -0.74, -0.02 + flap, -0.5, 0.14, -0.22, 0.12], scale)
    ctx.stroke()

    // Wedge tail + crow body + 4-feather crest + hooked beak
    poly(ctx, [-0.48, 0.26, -0.2, 0.08, -0.06, -0.24, 0.06, -0.44, 0.2, -0.26, 0.36, -0.22, 0.6, -0.1, 0.36, 0.02, 0.16, 0.2, -0.28, 0.34], scale)
    ctx.fillStyle = '#35307c'
    ctx.fill()
    ctx.stroke()

    // Hooked beak + violet eye
    poly(ctx, [0.36, -0.22, 0.62, -0.1, 0.38, -0.02], scale)
    ctx.fillStyle = '#6a6488'
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#d9c8ff'
    ctx.beginPath()
    ctx.arc(scale * 0.26, -scale * 0.16, scale * 0.05, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

/** Draw a straight-flying, 3D-matched Cel-Inked Facets projectile. */
function drawBolt(
  ctx: CanvasRenderingContext2D,
  b: Bolt,
  x: number,
  y: number,
  x0: number,
  y0: number,
  ang: number,
  baseR: number,
  W: number,
  now: number,
) {
  const el = b.el
  const shape = b.shape
  const tick = Math.floor(now / 45)
  ctx.save()

  // Lightning / Thunderbolt / Storm: multi-strand jagged beam + starburst head (+ storm cloud for sig/combo)
  if (el === 'L' || el === 'storm' || shape === 'zigzag7' || shape === 'cloud') {
    const segs = 10
    const dx = x - x0
    const dy = y - y0
    const dist = Math.hypot(dx, dy) || 1
    const nx = -dy / dist
    const ny = dx / dist
    const strands = el === 'storm' || shape === 'zigzag7' ? 3 : 2
    const beamCol = el === 'storm' ? '#7f9cff' : '#ffd23f'

    for (let s = 0; s < strands; s++) {
      for (let pass = 0; pass < 3; pass++) {
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        for (let i = 1; i < segs; i++) {
          const f = i / segs
          const amp = baseR * (s === 0 ? 1.5 : 2.3)
          const jitter = (hash(b.id * 31 + s * 17 + i * 7 + tick) - 0.5) * amp
          ctx.lineTo(x0 + dx * f + nx * jitter, y0 + dy * f + ny * jitter)
        }
        ctx.lineTo(x, y)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.lineWidth = pass === 0 ? baseR * 0.58 : pass === 1 ? baseR * 0.34 : baseR * 0.14
        ctx.strokeStyle = pass === 0 ? INK : pass === 1 ? beamCol : '#ffffff'
        ctx.globalAlpha = pass === 0 ? 0.65 : pass === 1 ? 0.9 : 1
        ctx.stroke()
      }
    }

    // Starburst head
    ctx.translate(x, y)
    ctx.rotate(now * 0.015)
    ctx.beginPath()
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const rr = i % 2 === 0 ? baseR * 1.15 : baseR * 0.45
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.fillStyle = beamCol
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, baseR * 0.45, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()

    // Faceted storm cloud crest for Thunderbolt / Storm
    if (el === 'storm' || shape === 'zigzag7' || shape === 'cloud') {
      ctx.rotate(-now * 0.015)
      ctx.translate(0, -baseR * 1.05)
      poly(ctx, [-1.2, 0.25, -1.0, -0.35, -0.35, -0.62, 0.35, -0.58, 1.05, -0.3, 1.2, 0.25], baseR * 0.95)
      ctx.fillStyle = '#3a3b4e'
      ctx.fill()
      ctx.lineWidth = 2.6
      ctx.strokeStyle = INK
      ctx.stroke()
    }
    ctx.restore()
    if ((b.power ?? 0) >= 0.75 || b.charged) drawPrimedSparks(ctx, x, y, baseR * 1.2, now)
    return
  }

  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  // 1. Advancing Glacier (I+E): 8-peak faceted ice mountain cluster shrinking with hp/hpMax
  if (el === 'glacier' || shape === 'iceberg') {
    const hpRatio = b.hpMax ? Math.max(0.45, (b.hp ?? b.hpMax) / b.hpMax) : 1
    const gs = W * 0.42 * hpRatio
    ctx.rotate(-ang) // keep mountain upright
    poly(ctx, [-1.05, 0.55, -0.82, -0.28, -0.52, -0.05, -0.25, -0.95, 0.08, -0.45, 0.35, -0.85, 0.7, -0.18, 1.05, 0.55], gs)
    ctx.fillStyle = '#1f61b3'
    ctx.fill()
    // Lit crystal facets
    poly(ctx, [-0.52, -0.05, -0.25, -0.95, 0.05, 0.55, -0.65, 0.55], gs)
    ctx.fillStyle = '#6ec8ff'
    ctx.fill()
    poly(ctx, [-0.25, -0.95, 0.08, -0.45, 0.35, -0.85, 0.42, 0.55, 0.02, 0.55], gs)
    ctx.fillStyle = '#bfeaff'
    ctx.fill()
    // Snow caps
    poly(ctx, [-0.36, -0.52, -0.25, -0.95, -0.1, -0.6], gs)
    ctx.fillStyle = '#f2faff'
    ctx.fill()
    poly(ctx, [0.22, -0.58, 0.35, -0.85, 0.48, -0.52], gs)
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = INK
    poly(ctx, [-1.05, 0.55, -0.82, -0.28, -0.52, -0.05, -0.25, -0.95, 0.08, -0.45, 0.35, -0.85, 0.7, -0.18, 1.05, 0.55], gs)
    ctx.stroke()
    ctx.restore()
    return
  }

  // 2. Tidal Wave (W signature): Hokusai 3-peaked curling breaker
  if (shape === 'spiral') {
    const ws = Math.max(baseR * 1.45, W * 0.36)
    poly(ctx, [1.1, 0.65, 0.95, -0.35, 0.45, -0.88, -0.15, -0.7, -0.75, -0.95, -1.15, -0.2, -1.05, 0.65], ws)
    ctx.fillStyle = '#082666'
    ctx.fill()
    poly(ctx, [0.95, -0.35, 0.45, -0.88, -0.15, -0.7, -0.75, -0.95, -0.9, 0.2, 0.8, 0.25], ws)
    ctx.fillStyle = '#1466d6'
    ctx.fill()
    // Cyan crest + jagged white foam fingers
    poly(ctx, [1.02, -0.25, 0.52, -0.92, 0.12, -0.52, -0.28, -0.82, -0.78, -0.98, -0.55, -0.35, 0.4, -0.25], ws)
    ctx.fillStyle = '#80d9ff'
    ctx.fill()
    poly(ctx, [1.08, -0.22, 0.58, -0.95, 0.32, -0.68, -0.05, -0.85, -0.32, -0.62, -0.78, -0.98, -0.65, -0.58, 0.45, -0.46], ws)
    ctx.fillStyle = '#f2faff'
    ctx.fill()
    ctx.lineWidth = 2.8
    ctx.strokeStyle = INK
    poly(ctx, [1.1, 0.65, 0.95, -0.35, 0.45, -0.88, -0.15, -0.7, -0.75, -0.95, -1.15, -0.2, -1.05, 0.65], ws)
    ctx.stroke()
    ctx.restore()
    return
  }

  // 3. Execute / Verdict: Giant spectral greatsword (1.15 W long!)
  if (shape === 'blade' || shape === 'pierced_diamond') {
    const sw = W * 0.54
    // Violet ghost shell behind blade
    poly(ctx, [1.22, 0, 0.78, -0.24, -0.45, -0.2, -0.45, 0.2, 0.78, 0.24], sw)
    ctx.fillStyle = 'rgba(176, 90, 255, 0.35)'
    ctx.fill()
    // Steel fullered blade
    poly(ctx, [1.15, 0, 0.78, -0.16, -0.45, -0.14, -0.45, 0.14, 0.78, 0.16], sw)
    ctx.fillStyle = '#8d86a6'
    ctx.fill()
    poly(ctx, [1.15, 0, 0.78, -0.16, -0.45, -0.14, -0.45, 0], sw)
    ctx.fillStyle = '#e9e4ff'
    ctx.fill()
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    poly(ctx, [1.15, 0, 0.78, -0.16, -0.45, -0.14, -0.45, 0.14, 0.78, 0.16], sw)
    ctx.stroke()
    // Glowing violet fuller groove
    ctx.beginPath()
    ctx.moveTo(sw * 0.85, 0)
    ctx.lineTo(-sw * 0.4, 0)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#c070ff'
    ctx.stroke()
    // Curved horned crossguard + wrapped grip + pommel
    poly(ctx, [-0.4, -0.44, -0.54, -0.34, -0.52, 0.34, -0.4, 0.44, -0.36, 0], sw)
    ctx.fillStyle = '#3b3149'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.fillStyle = '#4a1f3c'
    ctx.fillRect(-sw * 0.92, -sw * 0.06, sw * 0.42, sw * 0.12)
    ctx.strokeRect(-sw * 0.92, -sw * 0.06, sw * 0.42, sw * 0.12)
    ctx.beginPath()
    ctx.arc(-sw * 0.98, 0, sw * 0.1, 0, Math.PI * 2)
    ctx.fillStyle = '#8d86a6'
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    return
  }

  // 4. Meteor (F signature): Cratered dark basalt boulder split by molten cracks + roaring flame shell
  if (shape === 'flame') {
    const r = Math.max(baseR * 1.15, W * 0.25)
    const flick = Math.sin(now * 0.025 + b.id) * r * 0.2
    // Outer roaring flame shell
    ctx.beginPath()
    ctx.moveTo(r * 1.35, 0)
    ctx.quadraticCurveTo(0, -r * 1.45, -r * 3.1, flick)
    ctx.quadraticCurveTo(0, r * 1.45, r * 1.35, 0)
    ctx.fillStyle = '#ff7a1a'
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = INK
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(r * 1.05, 0)
    ctx.quadraticCurveTo(0, -r * 0.95, -r * 2.0, -flick * 0.6)
    ctx.quadraticCurveTo(0, r * 0.95, r * 1.05, 0)
    ctx.fillStyle = '#ffc04a'
    ctx.fill()

    // Chiseled basalt boulder core
    const pts = [1, 0, 0.66, -0.78, -0.18, -0.94, -0.92, -0.46, -0.84, 0.54, -0.08, 0.94, 0.72, 0.72]
    poly(ctx, pts, r)
    ctx.fillStyle = '#2b2024'
    ctx.fill()
    poly(ctx, [1, 0, 0.66, -0.78, -0.18, -0.94, 0.06, -0.06], r)
    ctx.fillStyle = '#6b3f2c'
    ctx.fill()
    ctx.lineWidth = 2.8
    ctx.strokeStyle = INK
    poly(ctx, pts, r)
    ctx.stroke()

    // Glowing molten magma cracks
    ctx.beginPath()
    ctx.moveTo(r * 0.7, -r * 0.22)
    ctx.lineTo(0, r * 0.08)
    ctx.lineTo(-r * 0.62, -r * 0.36)
    ctx.moveTo(0, r * 0.08)
    ctx.lineTo(r * 0.26, r * 0.74)
    ctx.lineWidth = 4.2
    ctx.strokeStyle = '#ff7a1e'
    ctx.stroke()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = '#fff7d1'
    ctx.stroke()
    ctx.restore()
    if ((b.power ?? 0) >= 0.75 || b.charged) drawPrimedSparks(ctx, x, y, r * 1.35, now)
    return
  }

  // 5. Sunfire (Phoenix firebird + 16-ray sun orb)
  if (el === 'sunfire' || shape === 'sun') {
    const r = Math.max(baseR * 1.2, W * 0.28)
    // Swept phoenix wings
    for (const sgn of [-1, 1] as const) {
      poly(ctx, [0.4, 0, -0.25, sgn * 1.55, -0.7, sgn * 1.25, -0.45, sgn * 0.75, -0.95, sgn * 0.85, -0.5, 0], r)
      ctx.fillStyle = '#e2340c'
      ctx.fill()
      poly(ctx, [0.35, 0, -0.18, sgn * 1.1, -0.48, sgn * 0.5, -0.2, 0], r)
      ctx.fillStyle = '#ffc43a'
      ctx.fill()
      ctx.lineWidth = 2.4
      ctx.strokeStyle = INK
      poly(ctx, [0.4, 0, -0.25, sgn * 1.55, -0.7, sgn * 1.25, -0.45, sgn * 0.75, -0.95, sgn * 0.85, -0.5, 0], r)
      ctx.stroke()
    }
    // Blazing sun orb at head
    ctx.rotate(now * 0.008)
    ctx.beginPath()
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const rr = i % 2 === 0 ? r * 0.95 : r * 0.45
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.fillStyle = '#ffd774'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2)
    ctx.fillStyle = '#fff6cf'
    ctx.fill()
    ctx.restore()
    return
  }

  // 6. Plasma (F+L): Rippling magenta-violet energy orb + crackling electric tendrils
  if (el === 'plasma' || shape === 'plasma') {
    const r = Math.max(baseR * 1.15, W * 0.24)
    ctx.beginPath()
    ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2)
    ctx.fillStyle = '#8c0d99'
    ctx.fill()
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2)
    ctx.fillStyle = '#ff4ad8'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2)
    ctx.fillStyle = '#ffebff'
    ctx.fill()
    // Crackling surface tendrils
    ctx.strokeStyle = '#ffe0fa'
    ctx.lineWidth = 2.2
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + now * 0.012
      const midR = r * (1.2 + hash(b.id + i * 7 + tick) * 0.45)
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7)
      ctx.lineTo(Math.cos(a + 0.18) * midR, Math.sin(a + 0.18) * midR)
      ctx.lineTo(Math.cos(a - 0.1) * (midR * 1.18), Math.sin(a - 0.1) * (midR * 1.18))
      ctx.stroke()
    }
    ctx.restore()
    return
  }

  // 7. Thermal Shock (F+I): Yin-yang Fire/Ice sphere + interlocking flame & ice blade crescents
  if (el === 'thermal' || shape === 'thermo') {
    const r = Math.max(baseR * 1.05, W * 0.22)
    ctx.rotate(now * 0.012)
    // Fire half
    ctx.beginPath()
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2)
    ctx.closePath()
    ctx.fillStyle = '#ff5a14'
    ctx.fill()
    // Ice half
    ctx.beginPath()
    ctx.arc(0, 0, r, Math.PI / 2, (Math.PI * 3) / 2)
    ctx.closePath()
    ctx.fillStyle = '#3cb8ff'
    ctx.fill()
    // White-hot steam fracture seam
    ctx.beginPath()
    ctx.moveTo(0, -r)
    ctx.quadraticCurveTo(r * 0.35, -r * 0.45, 0, 0)
    ctx.quadraticCurveTo(-r * 0.35, r * 0.45, 0, r)
    ctx.lineWidth = 3.5
    ctx.strokeStyle = '#fffaf2'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    ctx.stroke()
    // Interlocking flame & ice crescents
    ctx.beginPath()
    ctx.arc(0, 0, r * 1.38, -0.9, 0.9)
    ctx.lineWidth = 5
    ctx.strokeStyle = '#ff8a1f'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r * 1.38, Math.PI - 0.9, Math.PI + 0.9)
    ctx.strokeStyle = '#c2f5ff'
    ctx.stroke()
    ctx.restore()
    return
  }

  // 8. Magma (F+E): Dark crusted lava glob with bright molten veins
  if (el === 'magma' || shape === 'volcano') {
    const r = Math.max(baseR * 1.1, W * 0.23)
    const pts = [1.05, 0, 0.72, -0.76, -0.12, -0.95, -0.92, -0.52, -0.88, 0.48, -0.15, 0.92, 0.75, 0.7]
    poly(ctx, pts, r)
    ctx.fillStyle = '#21120d'
    ctx.fill()
    ctx.lineWidth = 2.8
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(r * 0.7, -r * 0.3)
    ctx.lineTo(-r * 0.1, 0)
    ctx.lineTo(-r * 0.65, r * 0.42)
    ctx.moveTo(-r * 0.1, 0)
    ctx.lineTo(r * 0.35, r * 0.68)
    ctx.moveTo(-r * 0.1, 0)
    ctx.lineTo(-r * 0.45, -r * 0.65)
    ctx.lineWidth = 4.5
    ctx.strokeStyle = '#ff520d'
    ctx.stroke()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#ffd959'
    ctx.stroke()
    ctx.restore()
    return
  }

  // 9. Steam (F+W): Multi-puff cel-shaded white/silver cloud
  if (el === 'steam' || shape === 'puff') {
    const r = Math.max(baseR * 1.15, W * 0.24)
    const puffs = [
      [-0.55, 0.18, 0.56],
      [0.48, 0.2, 0.52],
      [-0.18, -0.28, 0.64],
      [0.28, -0.22, 0.54],
      [0, 0.15, 0.68],
    ]
    ctx.fillStyle = '#c9d4e0'
    for (const [px, py, pr] of puffs) {
      ctx.beginPath()
      ctx.arc(px * r, py * r, pr * r, 0, Math.PI * 2)
      ctx.fill()
      ctx.lineWidth = 2.4
      ctx.strokeStyle = INK
      ctx.stroke()
    }
    ctx.fillStyle = '#f4f6fa'
    for (const [px, py, pr] of puffs) {
      ctx.beginPath()
      ctx.arc((px - 0.06) * r, (py - 0.1) * r, pr * r * 0.82, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    return
  }

  // 10. Twilight (A+U): Spinning gold/starry-dark yin-yang disc
  if (el === 'twilight' || shape === 'yinyang') {
    const r = Math.max(baseR * 1.05, W * 0.22)
    ctx.rotate(now * 0.01)
    ctx.beginPath()
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2)
    ctx.closePath()
    ctx.fillStyle = '#ffedbd'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, r, Math.PI / 2, (Math.PI * 3) / 2)
    ctx.closePath()
    ctx.fillStyle = '#38126b'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.lineWidth = 3
    ctx.strokeStyle = '#bf99ff'
    ctx.stroke()
    ctx.restore()
    return
  }

  // 11. Gravestone (E+U): Chipped stone headstone with glowing violet cross & iron chains
  if (el === 'grave' || shape === 'tomb') {
    const r = Math.max(baseR * 1.05, W * 0.24)
    ctx.rotate(-ang)
    poly(ctx, [-0.62, 0.85, -0.62, -0.35, -0.38, -0.78, 0.38, -0.78, 0.62, -0.35, 0.62, 0.85], r)
    ctx.fillStyle = '#4d4a58'
    ctx.fill()
    poly(ctx, [-0.62, -0.35, -0.38, -0.78, 0.04, -0.78, -0.08, 0.85, -0.62, 0.85], r)
    ctx.fillStyle = '#8b8798'
    ctx.fill()
    ctx.lineWidth = 2.8
    ctx.strokeStyle = INK
    poly(ctx, [-0.62, 0.85, -0.62, -0.35, -0.38, -0.78, 0.38, -0.78, 0.62, -0.35, 0.62, 0.85], r)
    ctx.stroke()
    // Glowing violet carved cross
    ctx.strokeStyle = '#b48cff'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(0, -r * 0.48)
    ctx.lineTo(0, r * 0.42)
    ctx.moveTo(-r * 0.28, -r * 0.16)
    ctx.lineTo(r * 0.28, -r * 0.16)
    ctx.stroke()
    ctx.restore()
    return
  }

  // 12. Enchanter Signatures: Blight, Expose, Hex Bomb, Bomb Pop, Jinx, Aegis Burst
  if (shape === 'tri_down') {
    // Blight: lumpy dripping poison glob + bubbles
    const r = baseR * 1.05
    poly(ctx, [1.0, 0, 0.62, -0.74, -0.18, -0.92, -0.96, -0.38, -0.85, 0.56, -0.05, 0.88, 0.74, 0.64], r)
    ctx.fillStyle = '#2f6b1f'
    ctx.fill()
    poly(ctx, [0.95, 0, 0.56, -0.65, -0.18, -0.82, -0.35, 0.15, 0.52, 0.32], r)
    ctx.fillStyle = '#7be06b'
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = INK
    poly(ctx, [1.0, 0, 0.62, -0.74, -0.18, -0.92, -0.96, -0.38, -0.85, 0.56, -0.05, 0.88, 0.74, 0.64], r)
    ctx.stroke()
    ctx.fillStyle = '#c8ff6a'
    ctx.beginPath()
    ctx.arc(r * 0.2, -r * 0.28, r * 0.24, 0, Math.PI * 2)
    ctx.arc(-r * 0.32, r * 0.22, r * 0.16, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }
  if (shape === 'arch') {
    // Expose: faceted 6-sided cyan crystal spear + 3 rear shards
    const r = baseR * 1.15
    poly(ctx, [1.8, 0, 0.2, -0.46, -1.1, 0, 0.2, 0.46], r)
    ctx.fillStyle = '#1d6f9e'
    ctx.fill()
    poly(ctx, [1.8, 0, 0.2, -0.46, -1.1, 0], r)
    ctx.fillStyle = '#63d2ff'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    poly(ctx, [1.8, 0, 0.2, -0.46, -1.1, 0, 0.2, 0.46], r)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(r * 1.6, 0)
    ctx.lineTo(-r * 0.9, 0)
    ctx.strokeStyle = '#e8fbff'
    ctx.lineWidth = 2.4
    ctx.stroke()
    ctx.restore()
    return
  }
  if (shape === 'spike_bolt') {
    // Hex Bomb projectile: riveted iron bomb + glowing red cracks + lit fuse
    const r = baseR * 1.05
    ctx.rotate(-ang)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fillStyle = '#2a1a22'
    ctx.fill()
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.strokeStyle = '#5a4650'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(-r, 0)
    ctx.lineTo(r, 0)
    ctx.stroke()
    ctx.strokeStyle = '#ff5f6d'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(-r * 0.45, -r * 0.5)
    ctx.lineTo(0, -r * 0.08)
    ctx.lineTo(r * 0.42, r * 0.46)
    ctx.stroke()
    ctx.strokeStyle = '#8a623c'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(0, -r)
    ctx.quadraticCurveTo(r * 0.5, -r * 1.45, r * 0.72, -r * 1.15)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(r * 0.72, -r * 1.15, r * 0.28, 0, Math.PI * 2)
    ctx.fillStyle = '#fff3b0'
    ctx.fill()
    ctx.restore()
    return
  }
  if (shape === 'bomb_pop') {
    // Hex Bomb detonation: expanding crimson-gold fireball
    const r = Math.max(baseR * 1.5, W * 0.34)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fillStyle = '#ff404d'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2)
    ctx.fillStyle = '#ffd98c'
    ctx.fill()
    ctx.restore()
    return
  }
  if (shape === 'closed_moon') {
    // Jinx: thick carved violet crescent moon cartwheeling
    const r = baseR * 1.15
    ctx.rotate(now * 0.014)
    ctx.beginPath()
    ctx.arc(0, 0, r, -Math.PI * 0.72, Math.PI * 0.72)
    ctx.arc(r * 0.36, 0, r * 0.78, Math.PI * 0.62, -Math.PI * 0.62, true)
    ctx.closePath()
    ctx.fillStyle = '#6c3ec2'
    ctx.fill()
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(-r * 0.1, 0, r * 0.72, -Math.PI * 0.55, Math.PI * 0.55)
    ctx.lineWidth = 2.4
    ctx.strokeStyle = '#e0c8ff'
    ctx.stroke()
    ctx.restore()
    return
  }
  if (shape === 'burst') {
    // Aegis counter-blast: golden-white radiant burst
    const r = Math.max(baseR * 1.25, W * 0.26)
    ctx.beginPath()
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const rr = i % 2 === 0 ? r * 1.25 : r * 0.62
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.fillStyle = '#ffc74d'
    ctx.fill()
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2)
    ctx.fillStyle = '#fff7e0'
    ctx.fill()
    ctx.restore()
    return
  }

  // 13. Familiar Attacks: Wolf Fangs, Fairy Dust, Raven Quills, Pack Gem
  if (el === 'wolf') {
    const r = baseR * 1.15
    const bite = Math.abs(Math.sin(now * 0.02)) * r * 0.28
    for (const sgn of [-1, 1] as const) {
      poly(ctx, [1.2, sgn * (0.05 + bite), 0.2, sgn * (0.75 + bite), -0.9, sgn * (0.2 + bite), 0.35, sgn * (0.28 + bite)], r)
      ctx.fillStyle = '#bfe9ff'
      ctx.fill()
      ctx.lineWidth = 2.4
      ctx.strokeStyle = INK
      ctx.stroke()
    }
    ctx.restore()
    return
  }
  if (el === 'fairy') {
    const r = baseR * 0.95
    for (let i = 0; i < 6; i++) {
      const lx = r * (0.7 - i * 0.48)
      const ly = Math.sin(now * 0.02 + i * 1.2) * r * 0.55
      ctx.beginPath()
      ctx.arc(lx, ly, r * (0.32 - i * 0.03), 0, Math.PI * 2)
      ctx.fillStyle = i % 2 === 0 ? '#ff7ac8' : '#bfffe6'
      ctx.fill()
      ctx.lineWidth = 1.8
      ctx.strokeStyle = INK
      ctx.stroke()
    }
    ctx.restore()
    return
  }
  if (el === 'raven') {
    const r = baseR * 1.05
    for (let i = -1; i <= 1; i++) {
      ctx.save()
      ctx.translate(i * r * 0.25, i * r * 0.42)
      poly(ctx, [1.2, 0, -0.2, -0.24, -1.1, 0, -0.2, 0.24], r * 0.85)
      ctx.fillStyle = '#9a78ff'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = INK
      ctx.stroke()
      ctx.restore()
    }
    ctx.restore()
    return
  }
  if (el === 'pack' || shape === 'gem') {
    const r = baseR * 1.05
    poly(ctx, [1.25, 0, 0, -0.58, -1.25, 0, 0, 0.58], r)
    ctx.fillStyle = '#dfe8f6'
    ctx.fill()
    poly(ctx, [1.25, 0, 0, -0.58, -1.25, 0], r)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    poly(ctx, [1.25, 0, 0, -0.58, -1.25, 0, 0, 0.58], r)
    ctx.stroke()
    ctx.restore()
    return
  }

  // 14. Basic Elements: Fire, Ice, Water, Earth, Earthquake, Frozen Prison, Enchanter Light Hex
  if (el === 'F' || el === 'dragon') {
    const flick = Math.sin(now * 0.025 + b.id) * baseR * 0.22
    ctx.beginPath()
    ctx.moveTo(baseR * 1.25, 0)
    ctx.quadraticCurveTo(0, -baseR * 1.2, -baseR * 2.7, flick)
    ctx.quadraticCurveTo(0, baseR * 1.2, baseR * 1.25, 0)
    ctx.fillStyle = '#d1290f'
    ctx.fill()
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(baseR * 0.95, 0)
    ctx.quadraticCurveTo(0, -baseR * 0.82, -baseR * 1.85, -flick * 0.6)
    ctx.quadraticCurveTo(0, baseR * 0.82, baseR * 0.95, 0)
    ctx.fillStyle = '#ff7a1a'
    ctx.fill()

    ctx.beginPath()
    ctx.arc(baseR * 0.25, 0, baseR * 0.48, 0, Math.PI * 2)
    ctx.fillStyle = '#fff7d1'
    ctx.fill()
  } else if (el === 'I' || shape === 'cage') {
    const r = baseR * 1.1
    poly(ctx, [1.95, 0, 0.15, -0.52, -1.25, 0, 0.15, 0.52], r)
    ctx.fillStyle = '#3a86b8'
    ctx.fill()
    poly(ctx, [1.95, 0, 0.15, -0.52, -1.25, 0], r)
    ctx.fillStyle = '#c4ecff'
    ctx.fill()
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    poly(ctx, [1.95, 0, 0.15, -0.52, -1.25, 0, 0.15, 0.52], r)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(r * 1.75, 0)
    ctx.lineTo(-r * 1.0, 0)
    ctx.lineWidth = 2.4
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
  } else if (el === 'E' || el === 'golem' || shape === 'battlements') {
    const r = baseR * 1.05
    ctx.rotate(now * 0.011 + b.id)
    const pts: number[] = []
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      const rr = 0.84 + hash(b.id * 5 + i) * 0.3
      pts.push(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    poly(ctx, pts, r)
    ctx.fillStyle = '#5a4226'
    ctx.fill()
    // Lit top rock facet
    poly(ctx, [pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], 0, 0], r)
    ctx.fillStyle = '#e0b878'
    ctx.fill()
    poly(ctx, [pts[4], pts[5], pts[6], pts[7], pts[8], pts[9], 0, 0], r)
    ctx.fillStyle = '#a8824e'
    ctx.fill()
    ctx.lineWidth = 2.8
    ctx.strokeStyle = INK
    poly(ctx, pts, r)
    ctx.stroke()
    // Golden-amber glowing cracks
    ctx.beginPath()
    ctx.moveTo(pts[0] * r * 0.7, pts[1] * r * 0.7)
    ctx.lineTo(0, 0)
    ctx.lineTo(pts[6] * r * 0.7, pts[7] * r * 0.7)
    ctx.lineWidth = 2.6
    ctx.strokeStyle = '#ffd070'
    ctx.stroke()
  } else if (el === 'W') {
    const r = baseR * 1.05
    const wob = 1 + Math.sin(now * 0.018 + b.id) * 0.08
    ctx.scale(wob, 1 / wob)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fillStyle = '#0d388f'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(-r * 0.08, -r * 0.1, r * 0.82, 0, Math.PI * 2)
    ctx.fillStyle = '#2e85f5'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, r, -Math.PI * 0.75, Math.PI * 0.15)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#d1f2ff'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.lineWidth = 2.6
    ctx.strokeStyle = INK
    ctx.stroke()
    // Specular glint
    ctx.beginPath()
    ctx.ellipse(r * 0.3, -r * 0.32, r * 0.24, r * 0.12, -0.5, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
  } else {
    // Enchanter Light Hex or fallback: white core inside colored shell framed by spinning hexagon rune
    const r = baseR * 1.0
    ctx.rotate(now * 0.01)
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      if (i === 0) ctx.moveTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25)
      else ctx.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25)
    }
    ctx.closePath()
    ctx.lineWidth = 3
    ctx.strokeStyle = b.color
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2)
    ctx.fillStyle = b.color
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
  }

  ctx.restore()
  if ((b.power ?? 0) >= 0.75 || b.charged) drawPrimedSparks(ctx, x, y, baseR * 1.25, now)
}

/** Draw Aegis honeycomb ellipsoid, Twilight Guard bubble, or Pack Intercept barrier. */
function drawShields(ctx: CanvasRenderingContext2D, v: CombatView, side: Side, a: { x: number; y: number }, W: number, portrait: boolean) {
  const hasAegis = (v.aegisMs?.[side] ?? 0) > 0
  const hasGuard = (v.guard[side] ?? 0) > 0
  const hasIntercept = (v.intercept?.[side] ?? 0) > 0
  if (!hasAegis && !hasGuard && !hasIntercept) return

  ctx.save()
  ctx.translate(a.x, a.y - W * 0.04)

  if (hasAegis) {
    const rx = W * 0.36
    const ry = W * 0.56
    const stored = v.aegisStored?.[side] ?? 0
    const col = stored >= 30 ? '#fff7e0' : '#ffc74d'
    ctx.beginPath()
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 199, 77, 0.14)'
    ctx.fill()
    ctx.lineWidth = 3.5
    ctx.strokeStyle = col
    ctx.stroke()

    // Honeycomb hex cells along front face
    const dir = side === 'player' ? 1 : -1
    ctx.lineWidth = 1.6
    ctx.strokeStyle = 'rgba(255, 244, 200, 0.58)'
    for (let row = -2; row <= 2; row++) {
      const hy = row * ry * 0.3
      const hx = portrait ? row * rx * 0.25 : dir * (rx * 0.58 - Math.abs(row) * rx * 0.08)
      const hr = rx * 0.18
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2
        const px = hx + Math.cos(ang) * hr
        const py = (portrait ? -dir * ry * 0.55 : hy) + Math.sin(ang) * hr
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.stroke()
    }
    if (stored > 0) {
      ctx.font = '700 15px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fff5cc'
      ctx.fillText(`+${stored}`, 0, -ry - 10)
    }
  } else if (hasGuard) {
    const r = W * 0.48
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(200, 162, 255, 0.18)'
    ctx.fill()
    ctx.lineWidth = 3.5
    ctx.strokeStyle = '#c8a2ff'
    ctx.stroke()
  } else if (hasIntercept) {
    const r = W * 0.5
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.setLineDash([12, 8])
    ctx.lineWidth = 4
    ctx.strokeStyle = '#ffd166'
    ctx.stroke()
    ctx.setLineDash([])
  }

  ctx.restore()
}

/** Draw Enchanter hexes (Hex Bomb, Blight, Jinx, Doom clock, Expose, Blood Rage, Siphon, Purge) & body overlays. */
function drawHexAndStatuses(ctx: CanvasRenderingContext2D, v: CombatView, side: Side, a: { x: number; y: number }, W: number, now: number) {
  const hx = v.hex?.[side]
  ctx.save()

  // Blight: bubbling green slime pool at feet
  if (hx && hx.blight > 0) {
    ctx.beginPath()
    ctx.ellipse(a.x, a.y + W * 0.44, W * 0.42, W * 0.13, 0, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(76, 154, 42, 0.45)'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = '#7be06b'
    ctx.stroke()
    for (let i = 0; i < 4; i++) {
      const p = ((now * 0.0012 + i * 0.27) % 1)
      const bx = a.x + (hash(i * 13) - 0.5) * W * 0.55
      const by = a.y + W * 0.42 - p * W * 0.45
      ctx.beginPath()
      ctx.arc(bx, by, W * 0.032 * (1 - p * 0.5), 0, Math.PI * 2)
      ctx.fillStyle = '#c8ff6a'
      ctx.fill()
    }
  }

  // Jinx: 16-link dark iron shackle chain around waist
  if (hx && hx.jinxed) {
    ctx.beginPath()
    ctx.ellipse(a.x, a.y + W * 0.08, W * 0.34, W * 0.1, 0, 0, Math.PI * 2)
    ctx.lineWidth = 6
    ctx.strokeStyle = '#2a2236'
    ctx.stroke()
    ctx.setLineDash([7, 7])
    ctx.lineWidth = 3
    ctx.strokeStyle = '#b58cff'
    ctx.stroke()
    ctx.setLineDash([])
  }

  // Hex Bomb: riveted iron bomb hovering by shoulder, swelling with damage
  if (hx && hx.bomb > 0) {
    const dir = side === 'player' ? -1 : 1
    const bx = a.x + dir * W * 0.36
    const by = a.y - W * 0.2
    const br = W * (0.12 + Math.min(0.08, hx.bombDmg * 0.0012))
    const pulse = 1 + Math.sin(now * (hx.bomb < 1500 ? 0.028 : 0.01)) * 0.08
    ctx.save()
    ctx.translate(bx, by)
    ctx.scale(pulse, pulse)
    ctx.beginPath()
    ctx.arc(0, 0, br, 0, Math.PI * 2)
    ctx.fillStyle = '#2a1a22'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.strokeStyle = '#ff5f6d'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(-br * 0.45, -br * 0.45)
    ctx.lineTo(0, 0)
    ctx.lineTo(br * 0.45, br * 0.42)
    ctx.stroke()
    // Countdown ring around bomb
    ctx.beginPath()
    ctx.arc(0, 0, br + 5, -Math.PI / 2, -Math.PI / 2 + Math.min(1, hx.bomb / 6000) * Math.PI * 2)
    ctx.lineWidth = 3.2
    ctx.strokeStyle = '#ff5f6d'
    ctx.stroke()
    if (hx.bombDmg > 0) {
      ctx.font = '700 13px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#ff9ebb'
      ctx.fillText(`${hx.bombDmg}`, 0, -br - 10)
    }
    ctx.restore()
  }

  // Enchanter / Unholy Doom: ornate gold pocket-clock hovering overhead
  const doomMs = Math.max(hx?.doom ?? 0, v.doom[side] ?? 0)
  if (doomMs > 0) {
    const cx = a.x
    const cy = a.y - W * 0.68
    const cr = W * 0.15
    const urgent = doomMs < 1000
    ctx.save()
    ctx.translate(cx, cy)
    ctx.beginPath()
    ctx.arc(0, 0, cr, 0, Math.PI * 2)
    ctx.fillStyle = '#1a1204'
    ctx.fill()
    ctx.lineWidth = 3.5
    ctx.strokeStyle = urgent ? '#ff8a3d' : '#ffd166'
    ctx.stroke()
    // Sweeping glowing clock hand
    const handA = -Math.PI / 2 + (1 - Math.min(1, doomMs / 2500)) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(Math.cos(handA) * cr * 0.72, Math.sin(handA) * cr * 0.72)
    ctx.lineWidth = 2.8
    ctx.strokeStyle = '#fff6d8'
    ctx.stroke()
    ctx.restore()
  }

  // Expose: 3 orbiting faceted cyan crystal shards
  if ((v.exposed[side] ?? 0) > 0) {
    for (let i = 0; i < 3; i++) {
      const ang = now * 0.004 + (i * Math.PI * 2) / 3
      const sx = a.x + Math.cos(ang) * W * 0.38
      const sy = a.y + Math.sin(ang) * W * 0.16
      ctx.save()
      ctx.translate(sx, sy)
      ctx.rotate(ang + Math.PI)
      poly(ctx, [0.1, 0, -0.04, -0.04, -0.1, 0, -0.04, 0.04], W)
      ctx.fillStyle = '#63d2ff'
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = INK
      ctx.stroke()
      ctx.restore()
    }
  }

  // Blood Rage / Siphon / Purge rune rings
  if (hx && hx.rage > 0) {
    drawRuneCircle(ctx, a.x, a.y + W * 0.44, W * 0.44, W * 0.13, '#ff5f6d', 6, now * 0.003, 0.8)
  }
  if (hx && hx.siphon > 0) {
    drawRuneCircle(ctx, a.x, a.y, W * 0.34, W * 0.34, '#7be06b', 10, -now * 0.0025, 0.72)
  }
  if (hx && hx.purge > 0) {
    drawRuneCircle(ctx, a.x, a.y - W * 0.05, W * 0.32, W * 0.32, '#ff8a3d', 12, now * 0.0035, 0.75)
  }

  // Staggered / Locked / Silenced / Fizzled: 3 orbiting stars at hat height
  const stunned = (v.staggered?.[side] ?? 0) > 0 || (v.locked?.[side] ?? 0) > 0 || (v.silenced[side] ?? 0) > 0 || (v.fizzled[side] ?? 0) > 0
  if (stunned) {
    const starCol = (v.silenced[side] ?? 0) > 0 ? '#ff6b6b' : '#ffe14d'
    for (let i = 0; i < 3; i++) {
      const ang = now * 0.006 + (i * Math.PI * 2) / 3
      const sx = a.x + Math.cos(ang) * W * 0.22
      const sy = a.y - W * 0.56 + Math.sin(ang) * W * 0.06
      ctx.save()
      ctx.translate(sx, sy)
      poly(ctx, [0, -0.048, 0.036, 0, 0, 0.048, -0.036, 0], W)
      ctx.fillStyle = starCol
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = INK
      ctx.stroke()
      ctx.restore()
    }
  }

  // Grounded pinning ring
  if ((v.grounded?.[side] ?? 0) > 0) {
    ctx.beginPath()
    ctx.ellipse(a.x, a.y + W * 0.45, W * 0.36, W * 0.1, 0, 0, Math.PI * 2)
    ctx.lineWidth = 4.5
    ctx.strokeStyle = '#8a5a2b'
    ctx.stroke()
  }

  ctx.restore()
}

/** Draw the opponent's live stroke inside their blank drawing frame (no 2D character silhouette). */
function drawEnemyDrawing(
  ctx: CanvasRenderingContext2D,
  cast: OppCast | null | undefined,
  fx: number,
  fy: number,
  fw: number,
  fh: number,
) {
  if (!cast || cast.points.length < 2) return
  const aspect = cast.view.aspect || 1
  const boxAspect = fw / Math.max(1, fh)
  let dw = fw
  let dh = fh
  if (cast.view.fit === 'contain') {
    if (boxAspect > aspect) dw = fh * aspect
    else dh = fw / aspect
  } else {
    if (boxAspect > aspect) dh = fw / aspect
    else dw = fh * aspect
  }
  const ox = fx + (fw - dw) / 2
  const oy = fy + (fh - dh) / 2

  ctx.save()
  ctx.beginPath()
  ctx.rect(fx, fy, fw, fh)
  ctx.clip()

  ctx.beginPath()
  for (let i = 0; i < cast.points.length; i++) {
    const px = ox + cast.points[i].x * dw
    const py = oy + cast.points[i].y * dh
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Soft outer glow + crisp colored stroke + bright core
  ctx.lineWidth = 12
  ctx.strokeStyle = cast.color
  ctx.globalAlpha = 0.28
  ctx.stroke()

  ctx.lineWidth = 5.5
  ctx.globalAlpha = 0.95
  ctx.stroke()

  ctx.lineWidth = 2.2
  ctx.strokeStyle = '#ffffff'
  ctx.globalAlpha = 0.85
  ctx.stroke()

  ctx.restore()
}

/** Draw the full 2D Cel-Inked Facets fight overlay for one animation frame. */
/** `bolts`: false when the SVG art (effects2d.tsx, classFx2d.tsx) draws the spells, impacts and statuses instead:
 *  then only the opponent's drawing and your readied spell come from here (familiars live on the power chips). */
export function drawArena2D(ctx: CanvasRenderingContext2D, w: number, h: number, v: Snapshot, now: number, bolts = true) {
  ctx.clearRect(0, 0, w, h)
  const portrait = h > w && w <= 720
  // 1.0 W = wizard height, sized generously so spells & familiars match 3D presence on desktop and phone
  const W = portrait ? Math.min(h * 0.24, w * 0.52) : Math.min(h * 0.42, w * 0.26)
  const anchor = (side: Side) =>
    portrait
      ? { x: w * 0.5, y: side === 'player' ? h * 0.77 : h * 0.24 }
      : { x: side === 'player' ? w * 0.23 : w * 0.77, y: h * 0.54 }

  // Opponent's blank drawing screen: only show whatever they are actively drawing
  const pad = portrait ? 24 : 36
  if (portrait) {
    drawEnemyDrawing(ctx, v.enemyCast, pad, pad + 44, w - pad * 2, h * 0.5 - pad * 2 - 44)
  } else {
    drawEnemyDrawing(ctx, v.enemyCast, w * 0.5 + pad, pad + 48, w * 0.5 - pad * 2, h - pad * 2 - 48)
  }

  // Shields, Enchanter hexes/statuses, Summoner familiars, and Player readied spell crest
  for (const side of ['player', 'enemy'] as const) {
    const a = anchor(side)
    if (bolts) {
      drawHexAndStatuses(ctx, v, side, a, W, now)
      drawShields(ctx, v, side, a, W, portrait)
    }

    // Summoner familiars (0.44 W scale, with Raven tether)
    const fams = bolts ? v.familiars[side] ?? [] : []
    if (fams.length > 0) {
      fams.forEach((f, idx) => {
        const spread = (idx - (fams.length - 1) / 2) * (portrait ? w * 0.44 : h * 0.38)
        const fx = portrait ? a.x + spread : side === 'player' ? w * 0.38 : w * 0.62
        const fy = portrait ? (side === 'player' ? h * 0.6 : h * 0.4) : a.y + spread
        if (f.id === 'raven') {
          ctx.save()
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(fx, fy)
          ctx.lineWidth = 2.6
          ctx.strokeStyle = 'rgba(154, 134, 255, 0.65)'
          ctx.stroke()
          ctx.restore()
        }
        drawFamiliar(ctx, f, fx, fy, W, side === 'player' ? 1 : -1, now)
      })
    }

    // Readied spell crest (player side only; enemy drawing frame stays clean)
    const rd = side === 'player' ? v.ready[side] : null
    if (rd) {
      const col = chargeInfo(rd.el).color
      const rx = side === 'player' && !portrait ? w * 0.36 : a.x
      const ry = side === 'player' && portrait ? h * 0.62 : a.y
      const rr = Math.max(26, W * 0.16)
      drawRuneCircle(ctx, rx, ry, rr, rr, col, 8, now * 0.0025, 0.9)
      ctx.save()
      ctx.beginPath()
      ctx.arc(rx, ry, rr * 0.78, 0, Math.PI * 2)
      ctx.fillStyle = col
      ctx.globalAlpha = 0.25
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.font = '700 13px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#ffffff'
      ctx.fillText(rd.shape.toUpperCase(), rx, ry)
      ctx.restore()
    }
  }

  // Straight-flying bolts & crisp faceted impact bursts (NO arcing!)
  for (const b of bolts ? v.bolts : []) {
    if (!b.fly) continue
    const p = (now - b.t) / b.fly
    if (p < 0 || p > 1.35) continue
    const s0 = anchor(b.from)
    const s1 = anchor(b.from === 'player' ? 'enemy' : 'player')
    const t = Math.min(1, p)
    const x = s0.x + (s1.x - s0.x) * t
    const y = s0.y + (s1.y - s0.y) * t
    const ang = Math.atan2(s1.y - s0.y, s1.x - s0.x)
    const lobBoost = 1 + (b.lobK ?? 0) * 0.45
    const baseR = (b.tier === 'signature' ? W * 0.22 : b.tier === 'heavy' ? W * 0.17 : W * 0.125) * lobBoost

    if (p <= 1) {
      drawBolt(ctx, b, x, y, s0.x, s0.y, ang, baseR, W, now)
      ctx.save()
      ctx.font = '700 13px sans-serif'
      ctx.textAlign = 'center'
      ctx.lineWidth = 3.5
      ctx.strokeStyle = INK
      ctx.strokeText(b.name, x, y - baseR * 1.15 - 8)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(b.name, x, y - baseR * 1.15 - 8)
      ctx.restore()
    } else {
      const ip = (p - 1) / 0.35
      ctx.save()
      ctx.translate(s1.x, s1.y)
      // Expanding faceted starburst + shock ring on impact
      const impR = baseR * (1.1 + ip * 2.4)
      ctx.beginPath()
      ctx.arc(0, 0, impR, 0, Math.PI * 2)
      ctx.lineWidth = Math.max(1.5, 8 * (1 - ip))
      ctx.strokeStyle = b.color
      ctx.globalAlpha = Math.max(0, 1 - ip)
      ctx.stroke()

      ctx.beginPath()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + b.id
        const rr = i % 2 === 0 ? impR * 0.95 : impR * 0.42
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      ctx.closePath()
      ctx.fillStyle = b.color
      ctx.globalAlpha = Math.max(0, 0.5 * (1 - ip))
      ctx.fill()
      ctx.restore()
    }
  }
}
