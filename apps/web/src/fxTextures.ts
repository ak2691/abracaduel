// Textured sprites for the impact particles (same look as the projectiles; Dec 21: clean outlines, texture inside):
// grainy rock and ice, hair-thin highlights. Baked to images once and handed to the CSS as variables
// (--tx-ember etc.), plus a noise mask that tears the edges of the big washes (clouds, fog, frost).
import { bake } from './raster'

const F = `<filter id="w" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.03 0.04" numOctaves="1" seed="3"/><feDisplacementMap in="SourceGraphic" scale="10" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.4" numOctaves="2" seed="5" result="n"/><feColorMatrix in="n" values="0.5 0 0 0 0.62 0.5 0 0 0 0.62 0.5 0 0 0 0.62 0 0 0 0 1" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply" result="x"/><feComposite in="x" in2="SourceGraphic" operator="in"/></filter>
<filter id="p" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.07" numOctaves="3" seed="11" result="n"/><feColorMatrix in="n" values="1.5 0 0 0 0.2 1.5 0 0 0 0.2 1.5 0 0 0 0.2 0 0 0 0 1" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply" result="x"/><feComposite in="x" in2="SourceGraphic" operator="in"/></filter>
<filter id="h" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.03 0.09" numOctaves="4" seed="11" result="n"/><feColorMatrix in="n" values="2 0 0 0 0 2 0 0 0 0 2 0 0 0 0 0 0 0 0 1" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply" result="x"/><feComposite in="x" in2="SourceGraphic" operator="in"/></filter>
<filter id="hv" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.09 0.03" numOctaves="4" seed="6" result="n"/><feColorMatrix in="n" values="2 0 0 0 0 2 0 0 0 0 2 0 0 0 0 0 0 0 0 1" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply" result="x"/><feComposite in="x" in2="SourceGraphic" operator="in"/></filter>
<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>`

const svg = (body: string, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${F}${defs}</defs>${body}</svg>`
const rg = (id: string, stops: [number, string, number?][], cx = 0.5, cy = 0.5) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="0.5">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`).join('')}</radialGradient>`
const lg = (id: string, stops: [number, string, number?][], x2 = 0.7, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`).join('')}</linearGradient>`

const ROCK = (a: string, b: string, c: string, seam = '') =>
  svg(`<path d="M18 30 L52 12 L86 32 L88 68 L58 88 L20 74 Z" fill="url(#r)" filter="url(#g)"/><path d="M18 30 L56 50 L88 68 M52 12 L56 50 L20 74" fill="none" stroke="#1a1008" stroke-width="0.8" opacity="0.5"/><path d="M24 30 L50 17" stroke="#fff" stroke-width="1" opacity="0.35"/>${seam}`, lg('r', [[0, a], [0.5, b], [1, c]]))

/** Dec 21: fire that burns. FLAME_FRAMES pictures of the same strip stacked in one sheet, a loop: every tongue stretches,
 *  shrinks and sways on its own beat, and bits break off and rise. Drawn once at load; in a fight the graphics card only
 *  slides the sheet up one picture at a time (fx2d.css .rim.fire), so it costs no more than a still image.
 *  Each picture is 300 wide x 100 deep and tiles sideways. fx2d.css repeats the number of frames. */
const FLAME_FRAMES = 10
function flameSheet() {
  let seed = 23
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const wave = (t: number) => Math.sin(t * Math.PI * 2)
  const layers = ([[92, 96, 13], [96, 66, 14], [99, 38, 13]] as const).map(([base, amp, n]) => {
    const w = Array.from({ length: n }, () => 0.6 + rnd() * 0.9)
    const sum = w.reduce((a, b) => a + b, 0)
    return { base, amp, tongues: w.map((x) => ({ w: (x / sum) * 300, tall: 0.6 + rnd() * 0.4, p: rnd(), q: rnd(), beat: rnd() < 0.5 ? 1 : 2 })) }
  })
  const bits = Array.from({ length: 9 }, (_, i) => ({ x: (i + rnd()) * 33, p: rnd(), size: 4 + rnd() * 4, top: rnd() * 22, sway: rnd() }))
  let body = ''
  for (let f = 0; f < FLAME_FRAMES; f++) {
    const t = f / FLAME_FRAMES
    const pt = (x: number, y: number) => `${(x / 3).toFixed(2)} ${((f * 100 + Math.max(3, Math.min(100, y))) / FLAME_FRAMES).toFixed(2)}`
    layers.forEach(({ base, amp, tongues }, k) => {
      let x = -300
      let d = `M${pt(x, 100)} L${pt(x, base)}`
      for (let copy = 0; copy < 3; copy++)
        for (const g of tongues) {
          const h = amp * g.tall * (0.64 + 0.26 * wave(g.beat * t + g.p) + 0.08 * wave(3 * t + g.q))
          // The tip swings a beat behind the body, so the tongue whips instead of tilting.
          const tip = x + g.w * (0.5 + 0.5 * wave(t + g.q))
          const mid = g.w * 0.22 * wave(t + g.q + 0.22)
          d += ` C${pt(x - g.w * 0.1 + mid, base - h * 0.34)} ${pt(x + g.w * 0.34 + mid, base - h * 0.6)} ${pt(tip, base - h)} C${pt(x + g.w * 0.66 + mid, base - h * 0.6)} ${pt(x + g.w * 1.1 + mid, base - h * 0.34)} ${pt(x + g.w, base)}`
          x += g.w
        }
      body += `<path d="${d} L${pt(x, 100)} Z" fill="url(#z${k + 1})"/>`
    })
    for (const b of bits) {
      // A lick that tore off a tongue: rises, sways and burns out.
      const u = (t + b.p) % 1
      const r = b.size * (1 - u)
      const y = 48 + b.top - u * 46
      const x = b.x + 6 * wave(u + b.sway)
      if (r > 1.5) body += `<path d="M${pt(x + r * 0.5, y - r * 2)} C${pt(x + r * 0.2, y - r)} ${pt(x + r * 0.8, y)} ${pt(x, y + r)} C${pt(x - r * 0.8, y)} ${pt(x - r * 0.3, y - r)} ${pt(x + r * 0.5, y - r * 2)} Z" fill="${u < 0.4 ? '#ff9a3a' : '#d8401c'}"/>`
    }
  }
  const noise = `<filter id="fl" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.07 0.2" numOctaves="3" seed="6" result="n"/><feColorMatrix in="n" values="1.5 0 0 0 0.25 1.5 0 0 0 0.25 1.5 0 0 0 0.25 0 0 0 0 1" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply" result="x"/><feComposite in="x" in2="SourceGraphic" operator="in"/></filter>`
  return svg(`<g opacity="0.94" filter="url(#fl)">${body}</g>`, noise + lg('z1', [[0, '#7a1808'], [0.5, '#d8401c'], [1, '#ff8a2a']], 0, 1) + lg('z2', [[0, '#d8401c'], [0.45, '#ff7a24'], [1, '#ffb84a']], 0, 1) + lg('z3', [[0, '#ff9a2a'], [0.5, '#ffd06a'], [1, '#fff0c0']], 0, 1))
}

/** Poison and veins are flipbooks too, STRIP_FRAMES pictures each. `draw` gets a picture's number and draws it 300 wide x 100
 *  deep; it is repeated either side so the strip tiles. Nested <svg>s keep each picture inside its own row. */
const STRIP_FRAMES = 12
const stripSheet = (draw: (f: number) => string) =>
  Array.from({ length: STRIP_FRAMES }, (_, f) => {
    const art = draw(f)
    return `<svg x="0" y="${(f * 100) / STRIP_FRAMES}" width="100" height="${100 / STRIP_FRAMES}" viewBox="0 0 300 100" preserveAspectRatio="none">${[-300, 0, 300].map((x) => `<g transform="translate(${x} 0)">${art}</g>`).join('')}</svg>`
  }).join('')

/** Poison (Thorn): each drip swells, stretches, lets a drop fall and springs back, on its own beat. A loop. */
function oozeSheet() {
  let seed = 41
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const layers = ([[20, 12, 74, 'o1'], [10, 13, 56, 'o2']] as const).map(([base, n, reach, fill]) => ({
    base, fill, n, drips: Array.from({ length: n }, (_, i) => ({ x: ((i + 0.2 + rnd() * 0.6) * 300) / n, w: 6 + rnd() * 6, long: base + 14 + rnd() * (reach - base - 14), p: rnd() })),
  }))
  const body = stripSheet((f) =>
    layers.map(({ base, fill, n, drips }) => {
      const gap = 300 / n
      let d = `M0 -5 L0 ${base}`
      for (let i = 0; i < n; i++) d += ` Q${(i + 0.5) * gap} ${base + (i % 2 ? 5 : -3)} ${(i + 1) * gap} ${base}`
      let out = `<path d="${d} L300 -5 Z" fill="url(#${fill})"/>`
      for (const g of drips) {
        const u = (f / STRIP_FRAMES + g.p) % 1
        const short = base + 8
        const grow = u < 0.68 ? (u / 0.68) ** 1.6 : (1 - (u - 0.68) / 0.32) ** 2
        const end = short + (g.long - short) * grow
        const bead = g.w * (0.42 + 0.22 * (u < 0.68 ? u / 0.68 : 0))
        const neck = g.w * (0.42 - 0.2 * grow)
        const mid = base + (end - base) * 0.55
        out += `<path d="M${g.x - g.w * 1.1} ${base - 6} Q${g.x - neck} ${base + 1} ${g.x - neck} ${mid} Q${g.x - neck} ${end - bead} ${g.x - bead} ${end} A${bead} ${bead} 0 0 0 ${g.x + bead} ${end} Q${g.x + neck} ${end - bead} ${g.x + neck} ${mid} Q${g.x + neck} ${base + 1} ${g.x + g.w * 1.1} ${base - 6} Z" fill="url(#${fill})"/>`
        if (fill === 'o2') out += `<ellipse cx="${g.x - bead * 0.35}" cy="${end - bead * 0.1}" rx="${bead * 0.2}" ry="${bead * 0.45}" fill="#f4ffd8" opacity="0.8"/>`
        if (u >= 0.68) {
          // The drop that let go: falls faster and faster, gone before the picture's edge.
          const v = (u - 0.68) / 0.32
          const r = g.w * 0.5 * (1 - v * 0.55)
          const y = g.long + 3 + v * v * (88 - g.long)
          out += `<path d="M${g.x} ${y - r * 2.4} Q${g.x + r} ${y - r * 0.6} ${g.x + r} ${y} A${r} ${r} 0 0 1 ${g.x - r} ${y} Q${g.x - r} ${y - r * 0.6} ${g.x} ${y - r * 2.4} Z" fill="url(#${fill})"/>`
        }
      }
      return out
    }).join(''),
  )
  const grad = (id: string, a: string, b: string, c: string) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="80"><stop offset="0" stop-color="${a}"/><stop offset="0.45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`
  const noise = `<filter id="fl" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.1 0.3" numOctaves="3" seed="11" result="n"/><feColorMatrix in="n" values="1.2 0 0 0 0.4 1.2 0 0 0 0.4 1.2 0 0 0 0.4 0 0 0 0 1" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply" result="x"/><feComposite in="x" in2="SourceGraphic" operator="in"/></filter>`
  return svg(`<g opacity="0.94" filter="url(#fl)">${body}</g>`, noise + grad('o1', '#1c4a12', '#3f9a30', '#8fe070') + grad('o2', '#2a6a1a', '#6fce55', '#d4f79a'))
}

/** Veins (Vein). Pictures 0-5: they branch out of the edge. 6-11: full grown, light running back down to the edge as the life
 *  is drawn out (a loop). fx2d.css plays 0-5, then 6-11 twice, then 5-0. The glow is drawn in, not a live filter. */
function veinSheet() {
  let seed = 29
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const grown = STRIP_FRAMES / 2
  const lines: { d: string; from: number; len: number; w: number }[] = []
  const grow = (x: number, y: number, ang: number, left: number, from: number, w: number, depth: number) => {
    let d = `M${x.toFixed(1)} ${y.toFixed(1)}`
    let len = 0
    let side = rnd() < 0.5 ? 1 : -1
    while (len < left) {
      const step = 6 + rnd() * 5
      const a = ang + (rnd() - 0.5) * 0.9
      x += Math.cos(a) * step
      y -= Math.sin(a) * step
      if (y < 8) break
      len += step
      d += ` L${x.toFixed(1)} ${y.toFixed(1)}`
      if (depth < 2 && len > 10 && rnd() < 0.6) {
        grow(x, y, ang + side * (0.6 + rnd() * 0.5), (left - len) * (0.45 + rnd() * 0.35) + 6, from + len, w * 0.6, depth + 1)
        side = -side
      }
    }
    lines.push({ d, from, len, w })
  }
  for (let i = 0; i < 6; i++) grow((i + 0.2 + rnd() * 0.6) * 50, 104, Math.PI / 2 + (rnd() - 0.5) * 0.5, i % 2 ? 48 + rnd() * 16 : 76 + rnd() * 20, 0, i % 2 ? 2.6 : 3.6, 0)
  const far = Math.max(...lines.map((l) => l.from + l.len))
  const body = stripSheet((f) => {
    const reach = f >= grown ? far : (far * (f + 1)) / (grown + 0.5)
    const seen = lines.map((l) => ({ ...l, show: Math.min(l.len, reach - l.from) })).filter((l) => l.show > 0.5)
    const pass = (color: string, extra: number, opacity: number) => seen.map((l) => `<path d="${l.d}" stroke="${color}" stroke-width="${(l.w + extra).toFixed(2)}" opacity="${opacity}" stroke-dasharray="${l.show.toFixed(1)} 999"/>`).join('')
    // The light: a bright bead every 48 along each vein, 8 closer to the edge each picture.
    const light = f < grown ? '' : seen.map((l) => `<path d="${l.d}" stroke="#fffbe0" stroke-width="${(l.w * 1.25).toFixed(2)}" stroke-dasharray="12 36" stroke-dashoffset="${((l.from + (f - grown) * 8) % 48).toFixed(1)}"/>`).join('')
    return `<g fill="none" stroke-linejoin="round" stroke-linecap="butt">${pass('#ff9a1a', 7, 0.14)}${pass('#ff9a1a', 4, 0.25)}${pass('#7a4a08', 1.2, 1)}${pass('#ffc04a', 0, 1)}${light}</g>`
  })
  return svg(body)
}

const SPRITES: Record<string, string> = {
  ember: svg(`<path d="M52 10 Q82 34 80 60 Q76 88 50 88 Q24 86 22 60 Q24 48 34 40 Q36 50 42 50 Q40 28 52 10 Z" fill="url(#e)"/>`, rg('e', [[0, '#fff3c0'], [0.3, '#ffc24a'], [0.65, '#ff6a1f'], [1, '#c8341a']], 0.5, 0.65)),
  shard: svg(`<path d="M2 50 L30 38 L98 50 L30 62 Z" fill="url(#i)" filter="url(#g)"/><path d="M6 49 L30 40 L94 50" fill="none" stroke="#f4fbff" stroke-width="1.2" opacity="0.8"/><path d="M40 44 L44 58" stroke="#163f60" stroke-width="0.8" opacity="0.5"/>`, lg('i', [[0, '#e8f7ff'], [0.5, '#8ccbef'], [1, '#2d6f9e']], 0, 1)),
  drop: svg(`<path d="M50 8 Q78 46 76 64 Q74 90 50 90 Q26 90 24 64 Q22 46 50 8 Z" fill="url(#d)"/><path d="M36 58 Q36 44 44 34" fill="none" stroke="#f0f8ff" stroke-width="2" opacity="0.8" stroke-linecap="round"/>`, rg('d', [[0, '#cfe6ff'], [0.4, '#5a9cf0'], [1, '#123e8a']], 0.4, 0.55)),
  rock: ROCK('#c49a62', '#8a6a3c', '#3e2c14'),
  chunk: ROCK('#6a4a30', '#3e2618', '#1a0e08', `<path d="M30 40 L44 52 L40 66 M60 30 L66 50 L80 58" fill="none" stroke="#ffb347" stroke-width="1.6" opacity="0.9"/>`),
  sparkle: svg(`<circle cx="50" cy="50" r="22" fill="url(#s)"/><path d="M50 14 V86 M14 50 H86" stroke="#fff" stroke-width="1" opacity="0.8"/>`, rg('s', [[0, '#ffffff'], [0.3, '#e9ffe9', 0.9], [1, '#9fffb0', 0]])),
  mote: svg(`<circle cx="50" cy="50" r="26" fill="url(#m)"/><path d="M50 24 V76 M24 50 H76" stroke="#fff6c2" stroke-width="0.8" opacity="0.7"/>`, rg('m', [[0, '#fffbe8'], [0.3, '#ffe08a', 0.9], [1, '#ffb81f', 0]])),
  wisp: svg(`<circle cx="50" cy="50" r="36" fill="url(#v)" filter="url(#w)"/>`, rg('v', [[0, '#f2e0ff', 0.9], [0.4, '#a05cd6', 0.7], [1, '#3a1460', 0]])),
  snow: svg(`<circle cx="50" cy="50" r="30" fill="url(#n)" filter="url(#w)"/>`, rg('n', [[0, '#ffffff'], [0.5, '#e8f7ff', 0.8], [1, '#bfe6fb', 0]])),
  glob: svg(`<path d="M50 10 Q84 14 86 52 Q86 88 50 90 Q14 88 14 52 Q16 14 50 10 Z" fill="url(#l)" filter="url(#w)"/><path d="M30 34 Q38 24 50 22" fill="none" stroke="#fff3c0" stroke-width="1.4" opacity="0.8"/>`, rg('l', [[0, '#ffe08a'], [0.45, '#ff7a1f'], [1, '#6a1404']], 0.4, 0.35)),
  // A thin, broken foam ring (water ripples): stays thin as it grows.
  ripple: svg(`<circle cx="50" cy="50" r="44" fill="none" stroke="#e6f3ff" stroke-width="1.4" opacity="0.9" filter="url(#w)"/><circle cx="50" cy="50" r="41" fill="none" stroke="#5a9cf0" stroke-width="2.5" opacity="0.35" filter="url(#w)"/>`),
  // The tidal wave that crashes through: deep water rising to a torn, foamy crest, thin foam streaks, spray.
  wave: svg(`<path d="M-15 115 L-15 40 L0 34 Q8 20 18 30 Q26 16 38 26 Q48 12 60 24 Q70 10 82 22 Q92 14 100 20 L115 26 L115 115 Z" fill="url(#wv)" filter="url(#p)"/><g fill="none" stroke="#eef7ff" stroke-linecap="round"><path d="M0 34 Q8 20 18 30 Q26 16 38 26 Q48 12 60 24 Q70 10 82 22 Q92 14 100 20" stroke-width="2" opacity="0.85"/><path d="M4 50 Q30 42 56 50 Q78 56 98 46" stroke-width="0.6" opacity="0.5"/><path d="M8 70 Q36 62 62 70 Q82 74 96 66" stroke-width="0.5" opacity="0.35"/></g><g fill="#eef7ff" opacity="0.8" filter="url(#w)"><circle cx="20" cy="18" r="2"/><circle cx="46" cy="10" r="1.6"/><circle cx="72" cy="8" r="2.2"/><circle cx="90" cy="10" r="1.4"/></g>`, lg('wv', [[0, '#8cc4f4', 0.9], [0.25, '#2f7bdc', 0.85], [1, '#0a2458', 0.9]], 0, 1)),
  // Strips for the frame (Dec 21): each is 3 wide x 1 deep, drawn squeezed into the square, and tiles along an edge.
  // Flames (Dragon, Ember): a flipbook, not one picture. See flameSheet().
  blaze: flameSheet(),
  // Poison running down from the top edge, where Thorn's drip stays.
  ooze: oozeSheet(),
  // Glowing veins growing in from an edge (Vein).
  veins: veinSheet(),
  // A storm cloud bank: dark, rolling, its underside lit faintly.
  cloud: svg(`<g filter="url(#w)"><ellipse cx="50" cy="20" rx="70" ry="30" fill="#0f0d18"/>${[10, 28, 46, 64, 82, 96].map((x, i) => `<circle cx="${x}" cy="${44 + (i % 2) * 6}" r="${16 + (i % 3) * 4}" fill="url(#cl)"/>`).join('')}</g>`, rg('cl', [[0, '#3a3650'], [0.6, '#1e1a2c'], [1, '#14111f', 0.9]], 0.5, 0.75)),
  // One prison bar: grainy translucent ice with thin bright edges.
  icebar: svg(`<rect x="20" y="0" width="60" height="100" fill="url(#ib)" filter="url(#g)"/><path d="M30 0 V100 M62 0 V100" stroke="#f4fbff" stroke-width="1.2" opacity="0.7"/><path d="M40 20 L52 28 M36 60 L48 70" stroke="#163f60" stroke-width="0.8" opacity="0.5"/>`, lg('ib', [[0, '#e8f7ff', 0.75], [0.5, '#8ccbef', 0.7], [1, '#2d6f9e', 0.7]], 1, 0)),
  // A dust shockwave ring: torn, brown, thin.
  dust: svg(`<ellipse cx="50" cy="50" rx="44" ry="40" fill="none" stroke="#c49a62" stroke-width="4" opacity="0.55" filter="url(#w)"/><ellipse cx="50" cy="50" rx="44" ry="40" fill="none" stroke="#e2c08a" stroke-width="1" opacity="0.6" filter="url(#w)"/>`),
  // Frost creeping in from the edges: thin branching crystals over a pale rim.
  frost: (() => {
    let seed = 11
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const lines: string[] = []
    for (let k = 0; k < 46; k++) {
      const side = k % 4
      let x = side === 0 ? 0 : side === 1 ? 100 : rnd() * 100
      let y = side === 2 ? 0 : side === 3 ? 100 : rnd() * 100
      const ang = side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? Math.PI / 2 : -Math.PI / 2
      let d = `M${x.toFixed(1)} ${y.toFixed(1)}`
      for (let j = 0; j < 4; j++) {
        const a = ang + (rnd() - 0.5) * 1.4
        x += Math.cos(a) * (3 + rnd() * 5)
        y += Math.sin(a) * (3 + rnd() * 5)
        d += ` L${x.toFixed(1)} ${y.toFixed(1)}`
      }
      lines.push(d)
    }
    return svg(`<rect width="100" height="100" fill="url(#fr)"/><path d="${lines.join(' ')}" fill="none" stroke="#f4fbff" stroke-width="0.35" opacity="0.9"/>`, rg('fr', [[0, '#dff4ff', 0], [0.6, '#dff4ff', 0], [1, '#dff4ff', 0.55]]))
  })(),
  // A hit glint: a thin 4-point star of light with a soft core.
  spark: svg(`<circle cx="50" cy="50" r="18" fill="url(#sp)"/><path d="M50 6 L52 48 L94 50 L52 52 L50 94 L48 52 L6 50 L48 48 Z" fill="#fff" opacity="0.95"/>`, rg('sp', [[0, '#ffffff'], [0.4, '#ffffff', 0.6], [1, '#ffffff', 0]])),
  // A tearing mask: soft noise in alpha, used to break up the edges of big washes so they read as fog and cloud.
  tear: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><filter id="t" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 2.2 0 0 0 -0.55"/></filter><rect width="100" height="100" filter="url(#t)"/></svg>`,
}

let started = false
/** Bakes every sprite once and hands them to the CSS. Until then the old flat looks show (html:not(.tx)). */
export function loadFxTextures() {
  if (started || typeof document === 'undefined') return
  started = true
  const root = document.documentElement
  Promise.all(
    Object.entries(SPRITES).map(([k, s]) => bake(`fx|${k}`, s, k === 'blaze' ? 1280 : k === 'ooze' || k === 'veins' ? 1536 : k === 'wave' ? 768 : ['tear', 'frost', 'cloud'].includes(k) ? 384 : 192).then((url) => url && root.style.setProperty(`--tx-${k}`, `url("${url}")`))),
  ).then(() => root.classList.add('tx'))
}
