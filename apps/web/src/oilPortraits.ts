// Oil chiaroscuro bot portraits (Dec 5, picked from mock): dark backdrop, one warm light from the upper left,
// deep shadow on the far side, a thin rim of the bot's element color. The strongest bots get an aura (element
// colored smoke behind them). Built as SVG markup and baked to an image once (raster.ts), so nothing here
// runs per frame. Each bot has its own eyes, brows, mouth and build to fit its story.
import { lineColor } from './botColors'
import { bake } from './raster'

type Skin = { lit: string; mid: string; deep: string; blush: string }
type EyeO = {
  iris: string; w: number; open: number; botOpen?: number; tilt?: number; inner?: number; peak?: number; lid: number
  look: number; down?: number; ir?: number; pupil?: number; white?: string; glow?: string; line?: number; crease?: number; bags?: number
  closed?: boolean
}
type Char = {
  seed: number; skin: Skin; head: string; eyeY: number; noseY: number; mouthY: number; noseW: number; gap: number
  eye: EyeO; eyeR?: Partial<EyeO>; brow: { inner: number; y?: number; l?: number; r?: number; col: string; t: number }
  aura?: { c: string; c2: string }; shadeEyes?: number; glint?: string
  back?: string; body: string; lines?: string; mouth: string; front?: string; tilt?: number
  chin: number; hw?: number; jaw?: number; bodyDy?: number; sockets?: number
}

let seed = 1
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const R = (a: number, b: number) => a + (b - a) * rnd()
const f = (n: number) => n.toFixed(1)
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]

/** Many soft strokes falling from a line: hair, beards. */
function strands(n: number, x0: number, x1: number, yTop: (x: number) => number, len: (x: number) => number, curl: number, cols: string[], w: number, sway = 0) {
  let s = ''
  for (let i = 0; i < n; i++) {
    const x = R(x0, x1), y = yTop(x) + R(-2, 2), l = len(x) * R(0.75, 1.1), dx = R(-curl, curl) + (sway * (x - 100)) / 40
    s += `<path d="M${f(x)} ${f(y)} q${f(dx)} ${f(l / 2)} ${f(dx * 0.4 + R(-curl, curl))} ${f(l)}" stroke="${pick(cols)}" stroke-width="${f(R(w * 0.5, w))}" fill="none" stroke-linecap="round" opacity="${f(R(0.5, 0.95))}"/>`
  }
  return `<g filter="url(#b05)" opacity=".6">${s}</g>`
}
function brow(x: number, y: number, dir: number, inner: number, col: string, thick: number) {
  let s = `<path d="M${f(x)} ${f(y)} Q${f(x + dir * 8)} ${f(y - 4 * thick - inner / 2)} ${f(x + dir * 17)} ${f(y - inner)}" stroke="${col}" stroke-width="${f(1.6 + thick)}" fill="none" stroke-linecap="round" opacity=".35" filter="url(#b05)"/>`
  for (let i = 0; i < 34; i++) {
    const t = i / 33, px = x + dir * t * 17, py = y - Math.sin(t * Math.PI) * 4 * thick - inner * t
    s += `<path d="M${f(px)} ${f(py + R(-1, 1.5))} l${f(dir * R(3, 5))} ${f(R(-2.2, -0.6))}" stroke="${col}" stroke-width="${f(R(0.5, 1))}" stroke-linecap="round" opacity="${f(R(0.35, 0.75))}"/>`
  }
  return s
}

function eye(x: number, y: number, o: EyeO, dir: 1 | -1) {
  const w = o.w, outer = y - (o.tilt ?? 0), inner = y + (o.inner ?? 0), xl = x - w, xr = x + w
  const yl = dir === 1 ? outer : inner, yr = dir === 1 ? inner : outer
  if (o.closed) {
    return `<path d="M${xl} ${yl} Q${x} ${y + w * 0.45} ${xr} ${yr}" stroke="#2a1712" stroke-width="1.4" fill="none" opacity=".8"/>
    <path d="M${xl + 1} ${yl - 2} Q${x} ${y - w * 0.3} ${xr - 1} ${yr - 2}" stroke="#5a3424" stroke-width="1.2" fill="none" opacity=".35" filter="url(#b05)"/>`
  }
  const top = Math.min(yl, yr) - w * 0.55 * o.open, bot = Math.max(yl, yr) + w * 0.38 * (o.botOpen ?? o.open), pk = x + (o.peak ?? 0) * dir
  const id = 'e' + seed++
  const d = `M${f(xl)} ${f(yl)} Q${f(pk)} ${f(top)} ${f(xr)} ${f(yr)} Q${f(x)} ${f(bot)} ${f(xl)} ${f(yl)}Z`
  const cy = (yl + yr) / 2 - 0.5 + (o.down ?? 0), ir = o.ir ?? w * 0.52, cx = x + o.look * (o.look > 0 ? 1 : 1)
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${o.white ?? '#d9cfc6'}"/>
  <g clip-path="url(#${id})"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(ir)}" fill="${o.iris}"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(ir)}" fill="url(#irisR)"/>
  <circle cx="${f(cx)}" cy="${f(cy)}" r="${f(o.pupil ?? w * 0.2)}" fill="#0c0808"/>
  <path d="M${f(xl - 2)} ${f(top - 6)} H${f(xr + 2)} V${f((yl + yr) / 2 + o.lid - 3)} Q${f(pk)} ${f(top + o.lid + 1)} ${f(xl - 2)} ${f(yl + o.lid * 0.5 - 3)}Z" fill="#2a1712" opacity=".55" filter="url(#b1)"/></g>
  ${o.glow ? `<circle cx="${f(cx)}" cy="${f(cy)}" r="7" fill="${o.glow}" opacity=".3" filter="url(#b3)" style="mix-blend-mode:screen"/>` : ''}
  <circle cx="${f(cx - 1.4)}" cy="${f(cy - 1.5)}" r=".9" fill="#fff" opacity=".85"/>
  <path d="M${f(xl)} ${f(yl)} Q${f(pk)} ${f(top)} ${f(xr)} ${f(yr)}" stroke="#241410" stroke-width="${o.line ?? 1.3}" fill="none" opacity=".85"/>
  <path d="M${f(xl + dir)} ${f(yl - 3)} Q${f(pk)} ${f(top - 4 - o.lid * 0.6)} ${f(xr + dir)} ${f(yr - 3)}" stroke="#5a3424" stroke-width="1" fill="none" opacity="${o.crease ?? 0.45}" filter="url(#b05)"/>
  ${o.bags ? `<path d="M${f(xl + 2)} ${f(bot + 1)} Q${f(x)} ${f(bot + 5)} ${f(xr - 2)} ${f(bot)}" stroke="#5a3424" stroke-width="1" fill="none" opacity="${o.bags}" filter="url(#b05)"/>` : ''}`
}

/** A head outline: hw half width at the cheeks, top of the skull, cheek line, chin, jaw half width. */
const headP = (hw: number, top: number, cheek: number, chin: number, jaw: number) =>
  `M${100 - hw} ${cheek} Q${100 - hw} ${top} 100 ${top} Q${100 + hw} ${top} ${100 + hw} ${cheek} Q${100 + hw + 1} ${cheek + (chin - cheek) * 0.55} ${100 + jaw} ${chin - 12} Q${100 + jaw * 0.45} ${chin} 100 ${chin} Q${100 - jaw * 0.45} ${chin} ${100 - jaw} ${chin - 12} Q${100 - hw - 1} ${cheek + (chin - cheek) * 0.55} ${100 - hw} ${cheek}Z`
/** Shoulders in a garment, shadowed on the far side. */
const coat = (c: string, dark: string, top = 150, w = 40) =>
  `<path d="M0 200 Q6 ${top + 12} ${100 - w} ${top} L${100 + w} ${top} Q194 ${top + 12} 200 200Z" fill="${c}"/><path d="M120 ${top} Q194 ${top + 12} 200 200 L118 200Z" fill="${dark}" opacity=".55" filter="url(#b6)"/>`
const beardShade = (y0: number, w: number) =>
  `<path d="M${100 + w * 0.25} ${y0 + 10} Q${100 + w * 0.55} ${y0 + 40} ${100 + w * 0.15} ${y0 + 70}" stroke="#5a5850" stroke-width="14" opacity=".45" filter="url(#b6)" fill="none"/><ellipse cx="100" cy="${y0 + 18}" rx="18" ry="6" fill="#6a6860" opacity=".4" filter="url(#b3)"/>`
const WHITE = ['#ffffff', '#d8d6d0', '#a8a49a']

const SK = {
  old: { lit: '#f2cfae', mid: '#d29c78', deep: '#7a4632', blush: '#d0705a' },
  ruddy: { lit: '#f0c49a', mid: '#c98c5e', deep: '#6e3e24', blush: '#d06a4c' },
  fair: { lit: '#f6dcc4', mid: '#dcb092', deep: '#7a4a38', blush: '#d87a6c' },
  pale: { lit: '#f4e6e0', mid: '#d8c2bc', deep: '#6e5260', blush: '#c08a96' },
  tan: { lit: '#e8b88c', mid: '#b47c54', deep: '#5a3220', blush: '#c0604a' },
  olive: { lit: '#e6c49a', mid: '#bf946c', deep: '#5e3e2a', blush: '#c07058' },
  dark: { lit: '#b88458', mid: '#7e5034', deep: '#2e1a10', blush: '#8a4030' },
  grey: { lit: '#e2cdbe', mid: '#b4968a', deep: '#4a2e30', blush: '#a06060' },
}

/** Face geometry from a few numbers: half width at the cheeks, top of the skull, chin, jaw half width, and taper
 *  (0 = round jaw; up to 1 = the jaw runs in on a slight diagonal to a softly pointed chin, no cheek modeling).
 *  Eyes sit near the middle of the head. */
function geo(hw: number, top: number, chin: number, jaw: number, taper = 0) {
  const h = chin - top, cheek = top + h * 0.45
  let head = headP(hw, top, cheek, chin, jaw)
  if (taper) {
    // one smooth curve per side: straight down from the cheek, turning in low, into a softly pointed chin (no corner)
    const y1 = cheek + (chin - cheek) * (0.62 - taper * 0.1), x2 = jaw * 1.05
    head = `M${100 - hw} ${cheek} Q${100 - hw} ${top} 100 ${top} Q${100 + hw} ${top} ${100 + hw} ${cheek} C${100 + hw + 0.5} ${y1} ${100 + x2} ${chin} 100 ${chin} C${100 - x2} ${chin} ${100 - hw - 0.5} ${y1} ${100 - hw} ${cheek}Z`
  }
  return { head, hw, jaw, chin, eyeY: Math.round(top + h * 0.47), noseY: Math.round(top + h * 0.68), mouthY: Math.round(top + h * 0.845) }
}

/** A soft, simple mouth: one seam line, a faint tint for each lip, soft corners. smile: corners up (down if
 *  negative), asym: one corner higher (a smirk), full: lip size. open: a simple open mouth with a band of teeth. */
function mouth(y: number, w: number, o: { open?: number; smile?: number; asym?: number; full?: number; teeth?: boolean; lips?: [string, string] } = {}) {
  const op = o.open ?? 0, sm = o.smile ?? 0, as = o.asym ?? 0, fu = o.full ?? 0
  const [lt, ll] = o.lips ?? ['#a55a4c', '#c27668']
  const lx = 100 - w, ly = y - sm + as, rx = 100 + w, ry = y - sm - as, mid = y + sm * 0.5
  if (op) {
    const id = 'm' + seed++, d = `M${f(lx)} ${f(ly)} Q100 ${f(mid - 1)} ${f(rx)} ${f(ry)} Q100 ${f(mid + op * 2)} ${f(lx)} ${f(ly)}Z`
    return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="#4a1a16"/><g clip-path="url(#${id})">
    ${o.teeth ? `<rect x="${f(lx)}" y="${f(mid - 6)}" width="${f(w * 2)}" height="${f(5.5 + Math.min(op * 0.15, 0.8))}" fill="#efe6dc"/>` : ''}
    <ellipse cx="100" cy="${f(mid + op * 1.1)}" rx="${f(w * 0.55)}" ry="${f(op * 0.45)}" fill="#c05a50"/></g>
    <path d="M${f(lx)} ${f(ly)} Q100 ${f(mid + op * 2)} ${f(rx)} ${f(ry)}" stroke="${ll}" stroke-width="${f(1.6 + fu)}" fill="none" opacity=".7" filter="url(#b05)"/>`
  }
  return `<ellipse cx="100" cy="${f(mid - 1.4)}" rx="${f(w * 0.7)}" ry="${f(1 + fu * 0.4)}" fill="${lt}" opacity=".45" filter="url(#b05)"/>
  <ellipse cx="100" cy="${f(mid + 2 + fu * 0.4)}" rx="${f(w * 0.6)}" ry="${f(1.6 + fu * 0.6)}" fill="${ll}" opacity=".55" filter="url(#b05)"/>
  <path d="M${f(lx)} ${f(ly)} Q100 ${f(mid + sm * 0.4)} ${f(rx)} ${f(ry)}" stroke="#4a1c14" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".75"/>`
}

function chars(): Record<string, Char> {
  const pip = geo(34, 56, 140, 24)
  const hol = geo(32, 52, 142, 20)
  const ald = geo(36, 54, 142, 27)
  const mor = geo(32, 54, 142, 18, 0.5)
  const ito = geo(32, 46, 142, 20)
  const nyx = geo(31, 58, 142, 20)
  const vel = geo(35, 54, 142, 28)
  const roo = geo(33, 54, 142, 24)
  const gid = geo(31, 56, 144, 20, 0.4)
  const tam = geo(32, 52, 140, 18, 0.6)
  const gla = geo(33, 50, 140, 18, 0.5)
  return {
    // Old groundskeeper: content, half asleep. Big bald head, heavy lids, bulb nose, fluffy beard.
    pebble: {
      seed: 3, skin: SK.ruddy, head: 'M56 96 Q54 52 100 50 Q146 52 144 96 Q146 130 130 148 Q116 160 100 160 Q84 160 70 148 Q54 130 56 96Z', chin: 156, bodyDy: 0,
      eyeY: 100, noseY: 124, mouthY: 138, noseW: 9, gap: 17.5,
      eye: { iris: '#5a3c22', w: 8.6, open: 0.75, botOpen: 0.5, lid: 6, look: 0, tilt: -1.5, peak: 1, bags: 0.6, line: 1.4 },
      brow: { inner: 1, col: '#d8d8d2', t: 1 },
      lines: '<path d="M66 108 q10 6 22 4 M134 108 q-10 6 -22 4" stroke="#6e3e24" stroke-width="1" fill="none" opacity=".45" filter="url(#b05)"/><path d="M70 70 q30 -5 60 0" stroke="#6e3e24" stroke-width="1" opacity=".3" fill="none"/>',
      body: coat('#6a4a2c', '#20140a'), mouth: '',
      front: '<path d="M58 118 Q54 176 82 192 Q100 200 118 192 Q146 176 142 118 Q130 140 112 138 Q100 136 88 138 Q70 140 58 118Z" fill="#e6e4de"/>' + beardShade(124, 80) +
        strands(120, 64, 136, () => 140, (x) => 48 - Math.abs(x - 100) * 0.5, 2.5, WHITE, 1.2) +
        '<path d="M100 134 Q84 130 72 140 Q80 144 88 142 Q96 141 100 139 Q104 141 112 142 Q120 144 128 140 Q116 130 100 134Z" fill="#f2f0ea"/>' +
        '<ellipse cx="100" cy="120" rx="10" ry="9" fill="#d48c64"/><ellipse cx="96" cy="116" rx="4" ry="3" fill="#f6c8a4" opacity=".6" filter="url(#b1)"/>' +
        '<path d="M56 86 Q42 90 44 106 Q48 116 56 114 Q52 100 58 92Z M144 86 Q158 90 156 106 Q152 116 144 114 Q148 100 142 92Z" fill="#d4d4ce"/>',
    },
    // First-year who can't stop zapping: thrilled. Round wide eyes, brows shot up, a laughing open mouth, a mop of
    // bright yellow hair standing up like it's charged. Round young face, head cocked.
    ember: {
      seed: 5, skin: SK.fair, ...pip, noseW: 6, gap: 16, tilt: -5,
      eye: { iris: '#4a7ab0', w: 8.4, open: 1.2, botOpen: 0.95, lid: -1, look: 0.5, ir: 4, crease: 0.3 },
      brow: { inner: 0, y: -6, col: '#c89a2a', t: 1.2 },
      back: '<path d="M60 100 Q52 50 100 34 Q148 50 140 100Z" fill="#b8861e"/>',
      body: coat('#7a5a20', '#2a1a08', 152, 34),
      mouth: mouth(pip.mouthY, 10, { open: 5, smile: 2.5, teeth: true }),
      // one mop of hair over the whole skull: spikes on top, a ragged fringe on the forehead, tufts over the temples
      front: '<path d="M60 98 Q54 62 64 46 L60 30 L76 38 L80 18 L94 32 L102 12 L112 32 L124 18 L126 38 L142 30 L136 48 Q146 64 140 98 Q136 86 133 76 L127 82 L121 70 L113 79 L105 68 L97 79 L89 68 L81 79 L74 70 L68 84 Q65 90 60 98Z" fill="#e2b23a"/>' +
        '<path d="M100 40 Q124 44 134 60 Q140 74 138 92 Q130 70 118 62 Q108 52 100 40Z" fill="#9a6e12" opacity=".55" filter="url(#b3)"/><path d="M70 44 Q84 34 100 34" stroke="#fff2a8" stroke-width="5" fill="none" opacity=".5" filter="url(#b1)"/>' +
        strands(70, 64, 136, (x) => 34 + Math.abs(x - 100) * 0.4, () => 34, 5, ['#f4cc4a', '#c8961e', '#ffe27a'], 1.3),
    },
    // Prim frost teacher: politely unimpressed. Fine bones, one brow cocked, eyes glancing sideways, small pursed
    // lips, a tall icy bun, a high scarf.
    frost: {
      seed: 9, skin: SK.fair, ...hol, noseW: 5, gap: 16,
      eye: { iris: '#5a8ab0', w: 8, open: 0.75, botOpen: 0.5, lid: 2.5, look: 2.6, tilt: 1, peak: 1 },
      brow: { inner: -1, l: 5, col: '#8a8a98', t: 0.9 },
      back: '<ellipse cx="100" cy="30" rx="22" ry="26" fill="#cfd6e2"/>' + strands(30, 82, 118, () => 8, () => 40, 6, ['#e8eef6', '#a8b4c6'], 1.2),
      body: coat('#3a5a7e', '#101a28', 152, 34) + '<path d="M70 148 Q100 166 130 148 L132 168 Q100 182 68 168Z" fill="#dfe8f2"/><path d="M70 158 Q100 174 130 158" stroke="#9fb0c4" stroke-width="2" fill="none" opacity=".6"/>',
      mouth: mouth(hol.mouthY, 6, { full: 0.3, smile: -0.4, lips: ['#a05a5a', '#bf7c76'] }),
      front: '<path d="M68 84 Q64 48 100 44 Q136 48 132 84 Q124 60 100 58 Q76 60 68 84Z" fill="#d6dde8"/>' + strands(40, 70, 130, (x) => 48 + Math.abs(x - 100) * 0.2, () => 18, 2, ['#eef2f8', '#aab4c4'], 1),
    },
    // Healer, creepily nice: a wide patient smile with teeth that doesn't reach the eyes, eyes open and fixed on
    // you. Soft round face, tonsure, halo.
    cleric: {
      seed: 13, skin: SK.ruddy, ...ald, noseW: 7.5, gap: 17,
      eye: { iris: '#6a7a4a', w: 8.2, open: 1, botOpen: 0.8, lid: 0.5, look: 0, ir: 3.4, pupil: 1.2, crease: 0.3 },
      brow: { inner: 3.5, col: '#7a5a3a', t: 0.8 },
      back: '<ellipse cx="100" cy="38" rx="46" ry="12" fill="none" stroke="#ffe6a0" stroke-width="3" opacity=".8" filter="url(#b1)"/>',
      body: coat('#6a4a30', '#20140a', 150, 42) + '<path d="M70 150 Q100 172 130 150" stroke="#3a2818" stroke-width="5" fill="none" opacity=".6"/>',
      mouth: mouth(ald.mouthY, 12, { open: 2.2, smile: 3.5, teeth: true }) + `<path d="M${84} ${ald.mouthY - 8} q-4 6 -1 12 M${116} ${ald.mouthY - 8} q4 6 1 12" stroke="#6e3e24" stroke-width="1" fill="none" opacity=".5" filter="url(#b05)"/>`,
      front: '<path d="M64 94 Q62 64 74 56 Q70 72 72 92Z M136 94 Q138 64 126 56 Q130 72 128 92Z" fill="#7a5a3a"/>' + strands(50, 64, 76, () => 62, () => 30, 1.5, ['#8a6a48', '#5a3a24'], 1.2) + strands(50, 124, 136, () => 62, () => 30, 1.5, ['#8a6a48', '#5a3a24'], 1.2),
    },
    // Curse witch: sly and striking. High cheekbones, the brim shades her eyes, eyes slid to the side under winged
    // liner, dark lips in a one-sided smirk, long black hair.
    hexer: {
      seed: 17, skin: SK.pale, ...mor, noseW: 5, gap: 16, shadeEyes: 0.4,
      eye: { iris: '#6a8a3a', w: 8.4, open: 0.65, botOpen: 0.4, lid: 2, look: -2.6, tilt: 3.4, peak: 2, line: 2, crease: 0.2 },
      brow: { inner: -2, r: 4, col: '#1a1218', t: 0.8 },
      back: '<path d="M62 70 Q58 140 48 200 L152 200 Q142 140 138 70Z" fill="#141018"/>',
      body: coat('#2a1a36', '#08040c', 154, 34),
      mouth: mouth(mor.mouthY, 8, { asym: 2, smile: 0.6, full: 0.8, lips: ['#5a2034', '#7a3448'] }),
      front: strands(50, 62, 72, () => 70, () => 120, 1.5, ['#2a2030', '#0a080c'], 1.4) + strands(50, 128, 138, () => 70, () => 120, 1.5, ['#2a2030', '#0a080c'], 1.4) +
        '<path d="M40 80 Q78 70 110 14 Q118 -4 138 -10 Q124 8 128 30 Q134 56 160 80Z" fill="#241830"/><path d="M110 14 Q124 8 128 30 Q134 56 160 80 L120 76Z" fill="#000" opacity=".4" filter="url(#b3)"/>' +
        '<path d="M8 86 Q100 62 192 84 Q100 104 8 86Z" fill="#2c1e3a"/><path d="M8 86 Q100 102 192 84 Q100 96 8 90Z" fill="#000" opacity=".5" filter="url(#b1)"/><path d="M52 80 Q100 68 150 76 L150 82 Q100 74 52 86Z" fill="#6a3a8a"/>',
    },
    // Patient water master: serene. Eyes calmly shut, long white drooping brows and mustache, tall bald head.
    tide: {
      seed: 19, skin: SK.tan, ...ito, noseW: 6.5, gap: 16,
      eye: { iris: '#000', w: 8, open: 1, lid: 0, look: 0, closed: true },
      brow: { inner: -1, col: '#f0f0ea', t: 0.6 },
      lines: '<path d="M78 62 q22 -4 44 0 M80 70 q20 -3 40 0 M82 78 q18 -3 36 0" stroke="#5a3220" stroke-width="1" fill="none" opacity=".35" filter="url(#b05)"/>',
      body: coat('#2a5a8a', '#0a1a2a', 150, 30) + '<path d="M72 150 L100 196 L128 150 L118 150 L100 182 L82 150Z" fill="#dfe8f0" opacity=".9"/>',
      mouth: mouth(ito.mouthY + 2, 7, { smile: 0.8, full: -0.6, lips: ['#8a4a38', '#a05e4a'] }),
      front: strands(14, 70, 84, () => ito.eyeY - 10, () => 18, 3, ['#f0f0ea', '#c8c8c0'], 1.2) + strands(14, 116, 130, () => ito.eyeY - 10, () => 18, 3, ['#f0f0ea', '#c8c8c0'], 1.2) +
        `<path d="M100 ${ito.mouthY - 6} Q88 ${ito.mouthY - 8} 82 ${ito.mouthY + 2} Q78 ${ito.mouthY + 16} 72 ${ito.mouthY + 28} Q84 ${ito.mouthY + 14} 90 ${ito.mouthY + 2} Q96 ${ito.mouthY - 2} 100 ${ito.mouthY - 2} Q104 ${ito.mouthY - 2} 110 ${ito.mouthY + 2} Q116 ${ito.mouthY + 14} 128 ${ito.mouthY + 28} Q122 ${ito.mouthY + 16} 118 ${ito.mouthY + 2} Q112 ${ito.mouthY - 8} 100 ${ito.mouthY - 6}Z" fill="#eeeee8"/>`,
    },
    // Shadow caster: menacing and unseen. A deep hood, the face lost in shadow, two glowing slanted eyes.
    zealot: {
      seed: 23, skin: SK.dark, ...nyx, noseW: 5, gap: 14, shadeEyes: 0.92, bodyDy: 0,
      eye: { iris: '#000', w: 7, open: 1, lid: 0, look: 0, closed: true }, brow: { inner: 0, col: 'transparent', t: 0 },
      glint: '#d6a8ff', aura: { c: '#b77ff0', c2: '#3a1a5a' },
      body: coat('#1a1222', '#000', 148, 46),
      mouth: mouth(nyx.mouthY, 7, { smile: -0.5, lips: ['#3a2020', '#4a2a28'] }),
      front: '<path d="M30 200 Q34 120 50 80 Q62 30 100 24 Q138 30 150 80 Q166 120 170 200 L140 200 Q140 150 132 116 Q124 80 100 76 Q76 80 68 116 Q60 150 60 200Z" fill="#1e1628"/>' +
        '<path d="M60 200 Q60 150 68 116 Q76 80 100 76 Q124 80 132 116 Q140 150 140 200" fill="none" stroke="#000" stroke-width="10" opacity=".7" filter="url(#b3)"/>' +
        '<path d="M50 80 Q62 30 100 24 Q120 26 134 40" stroke="#4a3a5a" stroke-width="3" fill="none" opacity=".6" filter="url(#b1)"/>',
    },
    // Strict proctor: cross. A big square jaw, brows pulled down hard, narrowed eyes behind square glasses, a deep
    // frown, short grey hair, a mortarboard.
    warden: {
      seed: 29, skin: SK.olive, ...vel, noseW: 7.5, gap: 17,
      eye: { iris: '#4a3a2a', w: 7.8, open: 0.5, botOpen: 0.45, lid: 3, look: 0, tilt: -0.5 },
      brow: { inner: -6, y: 2, col: '#5a5a5a', t: 0.6 },
      lines: `<path d="M96 ${vel.eyeY - 14} l2 8 M104 ${vel.eyeY - 14} l-2 8" stroke="#5e3e2a" stroke-width="1.2" opacity=".5" fill="none"/><path d="M84 ${vel.noseY + 2} q-4 8 -2 16 M116 ${vel.noseY + 2} q4 8 2 16" stroke="#5e3e2a" stroke-width="1.2" opacity=".5" fill="none" filter="url(#b05)"/>`,
      body: coat('#22222a', '#000', 150, 40) + '<path d="M90 150 L94 172 L100 156 L106 172 L110 150Z" fill="#f0eee8"/>',
      mouth: mouth(vel.mouthY, 10, { smile: -2.6, full: -0.8, lips: ['#8a4a3a', '#a4624e'] }),
      front: '<path d="M66 86 Q64 56 100 52 Q136 56 134 86 Q130 70 100 68 Q70 70 66 86Z" fill="#8a8a88"/>' + strands(40, 68, 132, (x) => 56 + Math.abs(x - 100) * 0.3, () => 12, 2, ['#9a9a98', '#6a6a68'], 1) +
        `<g transform="translate(0 ${vel.eyeY - 100})"><rect x="73" y="92" width="21" height="15" rx="2" fill="#bcd2e0" fill-opacity=".12" stroke="#1e1e22" stroke-width="1.8"/><rect x="106" y="92" width="21" height="15" rx="2" fill="#bcd2e0" fill-opacity=".12" stroke="#1e1e22" stroke-width="1.8"/><path d="M94 97 h12 M73 96 l-8 -2 M127 96 l8 -2" stroke="#1e1e22" stroke-width="1.6"/><path d="M76 94 l6 0" stroke="#fff" stroke-width="1" opacity=".5"/></g>` +
        '<path d="M56 54 L100 38 L144 54 L100 66Z" fill="#1a1a20"/><path d="M68 58 Q100 66 132 58 L132 64 Q100 72 68 64Z" fill="#26262c"/><path d="M100 52 L138 62 L140 80" stroke="#c9a446" stroke-width="1.5" fill="none"/>',
    },
    // Top of the class, and knows he looks good: cocky. A chiseled jaw, one brow up, one eye lazily half shut, a
    // lopsided grin, a sharp high-top with a shaved fade, a deep blue apprentice mantle with a gold clasp.
    adept: {
      seed: 31, skin: SK.dark, ...roo, noseW: 8, gap: 16.5, tilt: 2, sockets: 0.2,
      eye: { iris: '#3a2210', w: 8.2, open: 0.8, botOpen: 0.5, lid: 2, look: 0.6, white: '#d6c8bc' }, eyeR: { lid: 3.5, open: 0.7 },
      brow: { inner: -0.5, l: 4, col: '#120a06', t: 1.1 },
      body: coat('#1e2c5a', '#060a18', 150, 40) + '<path d="M60 152 Q100 176 140 152 L146 162 Q100 190 54 162Z" fill="#2a3e7a"/><circle cx="100" cy="174" r="5" fill="#d4a838"/><circle cx="99" cy="173" r="2" fill="#fff3c0" opacity=".7"/>',
      mouth: mouth(roo.mouthY, 9, { smile: 1, asym: 2.6, lips: ['#5a2e24', '#7a4436'] }),
      front: '<path d="M68 70 Q68 34 100 32 Q132 34 132 70 Q122 60 100 60 Q78 60 68 70Z" fill="#0e0806"/>' + strands(60, 70, 130, () => 40, () => 22, 1, ['#1a100a', '#0a0604', '#2a1a10'], 1.4) +
        '<path d="M66 76 Q66 66 70 62 L70 84Z M134 76 Q134 66 130 62 L130 84Z" fill="#1a100a" opacity=".6" filter="url(#b05)"/>',
    },
    // The punisher: a cold glare. Head lowered, eyes rolled up from deep shaded sockets, brows in a hard V, gaunt
    // with hollow cheeks and a hard jaw, a tight mouth, a pointed goatee, a dark red hat.
    magus: {
      seed: 37, skin: SK.grey, ...gid, noseW: 5.5, gap: 15.5, shadeEyes: 0.78,
      eye: { iris: '#8a2a1a', w: 7.6, open: 0.6, botOpen: 0.6, lid: 1, look: 0, down: -2, ir: 3.2, pupil: 1.1, white: '#c8bcb4', glow: '#ff6a3a' },
      brow: { inner: -7, y: 2, col: '#1a0e0a', t: 0.5 }, aura: { c: '#ff6a3a', c2: '#5a1008' },
      body: coat('#3a0e0e', '#000', 152, 34),
      mouth: mouth(gid.mouthY, 7.5, { smile: -1, full: -1, lips: ['#6a3a36', '#80504a'] }),
      front: `<path d="M94 ${gid.chin - 4} Q100 ${gid.chin + 16} 106 ${gid.chin - 4} Q100 ${gid.chin} 94 ${gid.chin - 4}Z" fill="#1a0e0a"/><path d="M90 ${gid.mouthY - 5} Q100 ${gid.mouthY - 9} 110 ${gid.mouthY - 5} Q100 ${gid.mouthY - 6} 90 ${gid.mouthY - 5}Z" fill="#1a0e0a"/>` +
        '<path d="M44 80 Q60 40 100 18 Q120 6 150 2 Q132 18 136 40 Q142 62 156 80Z" fill="#6a1410"/><path d="M150 2 Q132 18 136 40 Q142 62 156 80 L126 78 Q130 40 150 2Z" fill="#000" opacity=".45" filter="url(#b3)"/>' +
        '<path d="M14 86 Q100 66 186 84 Q100 104 14 86Z" fill="#5a1010"/><path d="M14 86 Q100 102 186 84 Q100 96 14 90Z" fill="#000" opacity=".55" filter="url(#b1)"/>',
    },
    // The shapeshifter a step ahead: aloof and beautiful. Two sides (green and violet hair, a mask over one eye),
    // a softly pointed chin, a half-shut eye looking down at you, full lips held level.
    archmage: {
      seed: 41, skin: SK.olive, ...tam, noseW: 5, gap: 16,
      eye: { iris: '#2a6a4a', w: 8.4, open: 0.6, botOpen: 0.45, lid: 4, look: 0, down: 1.4, tilt: 2, peak: -1, glow: '#7fe0b0', line: 1.6 },
      brow: { inner: -1, y: -1, col: '#1a3a22', t: 0.7 }, aura: { c: '#7fe0b0', c2: '#4a2a7a' },
      back: '<path d="M100 34 Q58 38 60 72 L56 130 Q78 134 82 118 L100 118Z" fill="#1f7a44"/><path d="M100 34 Q142 38 140 72 L144 130 Q122 134 118 118 L100 118Z" fill="#5a2a96"/>',
      body: coat('#1e3a30', '#000', 154, 32) + '<path d="M72 152 Q100 164 128 152 L126 160 Q100 172 74 160Z" fill="#c9a446" opacity=".8"/>',
      mouth: mouth(tam.mouthY, 8, { full: 1.2, smile: 0.2, lips: ['#8a4a44', '#a8625a'] }),
      // her two sides: green hair on one, violet on the other, and a violet mask over the violet side's eye
      front: '<path d="M62 112 Q58 60 74 46 Q88 36 100 34 L100 50 Q92 56 86 58 Q70 74 62 112Z" fill="#2a9a56"/><path d="M138 112 Q142 60 126 46 Q112 36 100 34 L100 50 Q108 66 122 62 Q134 80 138 112Z" fill="#6a36b0"/>' +
        '<path d="M70 60 Q66 80 66 104" stroke="#a8ffc4" stroke-width="3" fill="none" opacity=".35" filter="url(#b1)"/><path d="M130 60 Q134 80 134 104" stroke="#d8b8ff" stroke-width="3" fill="none" opacity=".3" filter="url(#b1)"/>' +
        `<path d="M${103} ${tam.eyeY - 9} Q${118} ${tam.eyeY - 15} ${131} ${tam.eyeY - 8} Q${135} ${tam.eyeY + 4} ${126} ${tam.eyeY + 10} Q${114} ${tam.eyeY + 14} ${106} ${tam.eyeY + 8} Q${101} ${tam.eyeY} ${103} ${tam.eyeY - 9}Z" fill="#5a2a96"/>` +
        `<path d="M${103} ${tam.eyeY - 9} Q${118} ${tam.eyeY - 15} ${131} ${tam.eyeY - 8}" stroke="#b48ae8" stroke-width="1.5" fill="none" opacity=".6" filter="url(#b05)"/>` +
        `<path d="M${109} ${tam.eyeY} Q${116} ${tam.eyeY - 3} ${123} ${tam.eyeY} Q${116} ${tam.eyeY + 2.5} ${109} ${tam.eyeY}Z" fill="#140a20"/><circle cx="116" cy="${tam.eyeY}" r="1.4" fill="#8dffb0"/><circle cx="116" cy="${tam.eyeY}" r="5" fill="#7fe0b0" opacity=".45" filter="url(#b1)" style="mix-blend-mode:screen"/>`,
    },
    // The mirror who remembers: wistful, cold and lovely. Brows lifted in the middle, eyes cast down, soft full lips
    // turned down, long silver hair, a high collar.
    lich: {
      seed: 11, skin: SK.pale, ...gla, noseW: 5, gap: 16, bodyDy: 4,
      eye: { iris: '#4f8fae', w: 8.2, open: 0.72, botOpen: 0.45, lid: 3, look: -0.5, down: 1, tilt: 2.6, inner: 0.5, peak: 2, crease: 0.25, ir: 4.2, pupil: 1.3, white: '#b4b8c2', glow: '#b7e6ff' },
      brow: { inner: 3, col: '#8a8494', t: 0.7 }, aura: { c: '#b7e6ff', c2: '#283a5a' },
      back: '<path d="M56 60 Q58 28 100 24 Q142 28 144 60 Q152 130 152 200 L48 200 Q48 130 56 60Z" fill="#9fa4b2"/>',
      body: '<path d="M14 200 Q24 166 70 156 L130 156 Q176 166 186 200Z" fill="#2c3040"/><path d="M76 150 L70 190 L100 172 L130 190 L124 150 Q100 162 76 150Z" fill="#3c4256"/>',
      mouth: mouth(gla.mouthY, 7, { smile: -1, full: 0.8, lips: ['#9a6672', '#b88490'] }),
      front: '<path d="M100 44 Q70 46 61 70 Q57 92 59 120 Q53 90 57 68 Q68 40 100 40Z" fill="#c4c8d4"/><path d="M100 44 Q130 46 139 70 Q143 92 141 120 Q147 90 143 68 Q132 40 100 40Z" fill="#8a90a0"/>' +
        strands(45, 52, 64, () => 60, () => 130, 1.5, ['#e0e4ec', '#b0b6c4', '#7a8090'], 1) + strands(45, 136, 148, () => 60, () => 130, 1.5, ['#c0c6d2', '#8a90a0', '#5a6070'], 1),
    },
    // The finale. Wizard hat pulled low, the brim's shadow swallows his eyes; only two pale glints show. Blue aura.
    ascendant: {
      seed: 7, skin: SK.old, head: 'M64 92 Q62 48 100 46 Q138 48 136 92 Q136 124 124 142 Q112 156 100 156 Q88 156 76 142 Q64 124 64 92Z', chin: 152, bodyDy: 0,
      eyeY: 98, noseY: 122, mouthY: 136, noseW: 7, gap: 16.5, shadeEyes: 0.95, glint: '#cfe8ff',
      eye: { iris: '#3c6fa8', w: 8.4, open: 0.6, lid: 4, look: 0, tilt: -1.5, peak: -2 },
      brow: { inner: -3, col: '#eeeeea', t: 1.2 }, aura: { c: '#8fc4ff', c2: '#2a4a98' },
      lines: '<path d="M63 98 q4 5 9 6 M137 98 q-4 5 -9 6" stroke="#7a4632" stroke-width="1" fill="none" opacity=".5"/>',
      body: coat('#cfc6b0', '#3a3428', 152, 36),
      mouth: '',
      front: '<path d="M66 124 Q60 170 80 192 Q92 204 100 206 Q108 204 120 192 Q140 170 134 124 Q120 140 100 140 Q80 140 66 124Z" fill="#e8e6e0"/>' + beardShade(130, 70) +
        strands(120, 72, 128, () => 138, (x) => 58 - Math.abs(x - 100) * 0.7, 2, WHITE, 1.1) +
        '<path d="M100 128 Q86 124 74 134 Q80 138 88 136 Q96 134 100 132 Q104 134 112 136 Q120 138 126 134 Q114 124 100 128Z" fill="#f4f2ee"/>' +
        '<path d="M50 80 Q66 26 100 2 Q118 -10 150 -18 Q132 6 138 30 Q146 56 150 78Z" fill="#d8d0bc"/><path d="M150 -18 Q132 6 138 30 Q146 56 150 78 L124 76 Q132 36 150 -18Z" fill="#6a604c" opacity=".5" filter="url(#b3)"/>' +
        '<path d="M10 84 Q100 60 190 80 Q100 100 10 84Z" fill="#cdc4ac"/><path d="M10 84 Q100 100 190 80 Q100 94 10 88Z" fill="#4a4234" opacity=".6" filter="url(#b1)"/><path d="M50 78 Q100 66 150 74 L150 82 Q100 74 50 86Z" fill="#c9a446"/>',
    },
  }
}

let CHARS: Record<string, Char> | null = null

/** The whole portrait as SVG markup (200 x 200), ready to bake. */
export function oilSvg(id: string): string {
  CHARS ??= chars()
  const P = CHARS[id]
  seed = P.seed
  const el = lineColor(id), s = P.skin, k = 1
  const defs = `<defs>
  <filter id="smoke" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".025" numOctaves="3" seed="${P.seed}"/><feDisplacementMap in="SourceGraphic" scale="45"/><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="b05"><feGaussianBlur stdDeviation=".5"/></filter><filter id="b1"><feGaussianBlur stdDeviation="1.2"/></filter>
  <filter id="b3"><feGaussianBlur stdDeviation="3"/></filter><filter id="b6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="paint" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="${P.seed}"/><feDisplacementMap in="SourceGraphic" scale="3"/></filter>
  <filter id="grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .6 0"/></filter>
  <filter id="canvas" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".05 .4" numOctaves="3"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .5 0"/></filter>
  <radialGradient id="irisR"><stop offset=".3" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
  <radialGradient id="bg" cx=".3" cy=".35" r=".85"><stop offset="0" stop-color="#3a2c22"/><stop offset="1" stop-color="#0a0706"/></radialGradient>
  <radialGradient id="vig" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></radialGradient>
  <clipPath id="head"><path d="${P.head}"/></clipPath><clipPath id="rimside"><rect x="112" y="0" width="88" height="200"/></clipPath></defs>`
  let g = `<rect width="200" height="200" fill="url(#bg)"/>`
  if (P.aura) {
    const A = P.aura
    g += `<rect width="200" height="200" fill="#000" opacity=".45"/><g filter="url(#smoke)" style="mix-blend-mode:screen">
    <ellipse cx="100" cy="120" rx="80" ry="95" fill="${A.c2}" opacity=".8"/><ellipse cx="100" cy="110" rx="58" ry="78" fill="${A.c}" opacity=".55"/>
    ${Array.from({ length: 6 }, (_, i) => `<path d="M${f(40 + i * 24)} 200 Q${f(R(20, 180))} ${f(R(60, 120))} ${f(R(50, 150))} ${f(R(-10, 30))}" stroke="${A.c}" stroke-width="${f(R(4, 10))}" fill="none" opacity=".5"/>`).join('')}</g>
    <path d="M100 30 Q46 40 40 120 Q40 160 60 200 L140 200 Q160 160 160 120 Q154 40 100 30Z" fill="#05060a" opacity=".55" filter="url(#b6)"/>
    <g style="mix-blend-mode:screen">${Array.from({ length: 22 }, () => `<circle cx="${f(R(20, 180))}" cy="${f(R(10, 190))}" r="${f(R(0.6, 2))}" fill="${A.c}" opacity="${f(R(0.4, 0.9))}" filter="url(#b05)"/>`).join('')}</g>`
  }
  g += P.back ?? ''
  // a neck that fits the jaw, shadowed under the chin and on the far side
  const nw = Math.min(18, Math.max(13, (P.jaw ?? 20) * 0.72)), c = P.chin
  g += `<path d="M${100 - nw} ${c - 26} Q${100 - nw} ${c + 12} ${100 - nw - 7} 200 L${100 + nw + 7} 200 Q${100 + nw} ${c + 12} ${100 + nw} ${c - 26}Z" fill="${s.mid}"/>
  <path d="M${100 + nw * 0.3} ${c - 10} L${100 + nw} ${c - 10} L${100 + nw + 7} 200 L${100 + nw * 0.3} 200Z" fill="${s.deep}" opacity=".5" filter="url(#b3)"/>
  <ellipse cx="100" cy="${c + 5}" rx="${nw + 4}" ry="8" fill="${s.deep}" opacity=".85" filter="url(#b3)"/>`
  g += `<g transform="translate(0 ${P.bodyDy ?? 8})">${P.body}</g>`
  let face = `<path d="${P.head}" fill="${s.mid}"/><g clip-path="url(#head)">
  <ellipse cx="${100 - k * 30}" cy="70" rx="55" ry="60" fill="${s.lit}" opacity=".55" filter="url(#b6)"/>
  <ellipse cx="${100 + k * 50}" cy="110" rx="34" ry="70" fill="${s.deep}" opacity=".85" filter="url(#b6)"/>
  <ellipse cx="${100 - P.gap}" cy="${P.eyeY}" rx="12" ry="8" fill="${s.deep}" opacity="${P.sockets ?? 0.45}" filter="url(#b3)"/>
  <ellipse cx="${100 + P.gap}" cy="${P.eyeY}" rx="12" ry="8" fill="${s.deep}" opacity="${P.sockets ?? 0.45}" filter="url(#b3)"/>
  <ellipse cx="74" cy="${P.eyeY + 22}" rx="12" ry="8" fill="${s.blush}" opacity=".35" filter="url(#b6)"/>
  <ellipse cx="126" cy="${P.eyeY + 22}" rx="12" ry="8" fill="${s.blush}" opacity=".3" filter="url(#b6)"/>
  <path d="M99 ${P.eyeY - 4} L98 ${P.noseY - 6}" stroke="${s.lit}" stroke-width="5" opacity=".35" filter="url(#b3)"/>
  <path d="M106 ${P.eyeY + 2} Q108 ${P.noseY - 6} 107 ${P.noseY}" stroke="${s.deep}" stroke-width="5" opacity=".3" filter="url(#b3)"/>
  <ellipse cx="102" cy="${P.noseY + 4}" rx="8" ry="2.5" fill="${s.deep}" opacity=".3" filter="url(#b1)"/>
  <ellipse cx="100" cy="${P.mouthY + 8}" rx="8" ry="2.5" fill="${s.deep}" opacity=".3" filter="url(#b1)"/>
    ${P.lines ?? ''}
  <g clip-path="url(#rimside)"><path d="${P.head}" fill="none" stroke="${el}" stroke-width="3" opacity=".8" filter="url(#b1)"/></g>
  ${P.aura ? `<ellipse cx="140" cy="100" rx="30" ry="70" fill="${P.aura.c}" opacity=".35" filter="url(#b6)" style="mix-blend-mode:screen"/>` : ''}</g>`
  const G = P.gap, b = P.brow
  face += eye(100 - G, P.eyeY, P.eye, 1) + eye(100 + G, P.eyeY, { ...P.eye, ...P.eyeR }, -1)
  if (b.t) face += brow(100 - G - 8, P.eyeY - 12 + b.inner + (b.y ?? 0) - (b.l ?? 0), 1, -b.inner, b.col, b.t) + brow(100 + G + 8, P.eyeY - 12 + b.inner + (b.y ?? 0) - (b.r ?? 0), -1, -b.inner, b.col, b.t)
  face += `<path d="M${100 + P.noseW * 0.3} ${P.noseY - 2} q2 3 0 5" stroke="${s.lit}" stroke-width="2.5" opacity=".6" filter="url(#b05)" fill="none"/>
  <ellipse cx="${100 - P.noseW * 0.45}" cy="${P.noseY + 2}" rx="1.8" ry="1" fill="#3a1d16" opacity=".5" filter="url(#b05)"/><ellipse cx="${100 + P.noseW * 0.45}" cy="${P.noseY + 2}" rx="1.8" ry="1" fill="#3a1d16" opacity=".5" filter="url(#b05)"/>
  <path d="M${100 - P.noseW} ${P.noseY} q${P.noseW} 6 ${P.noseW * 2} 0" stroke="${s.deep}" stroke-width="1.2" fill="none" opacity=".35" filter="url(#b05)"/>`
  face += P.mouth
  // a band of shadow over the eyes (a brim, a hood, a lowered head); glints are what still shows through it
  if (P.shadeEyes) face += `<g clip-path="url(#head)"><rect x="40" y="0" width="120" height="${P.eyeY + (P.shadeEyes > 0.8 ? 8 : 2)}" fill="#050306" opacity="${P.shadeEyes}" filter="url(#b6)"/><rect x="40" y="0" width="120" height="${P.eyeY - 6}" fill="#050306" opacity="${P.shadeEyes}" filter="url(#b3)"/></g>`
  if (P.glint) face += [-1, 1].map((d) => `<ellipse cx="${100 + d * G}" cy="${P.eyeY}" rx="4" ry="1.6" fill="${P.glint}" opacity=".9" filter="url(#b05)" transform="rotate(${d * 12} ${100 + d * G} ${P.eyeY})"/><circle cx="${100 + d * G}" cy="${P.eyeY}" r="7" fill="${P.glint}" opacity=".35" filter="url(#b3)" style="mix-blend-mode:screen"/>`).join('')
  face += P.front ?? ''
  g += P.tilt ? `<g transform="rotate(${P.tilt} 100 150)">${face}</g>` : face
  g += `<rect width="200" height="200" fill="url(#vig)"/>`
  return `<svg viewBox="0 0 200 200" width="200" height="200" xmlns="http://www.w3.org/2000/svg">${defs}<g filter="url(#paint)">${g}</g>
  <rect width="200" height="200" filter="url(#grain)" opacity=".22" style="mix-blend-mode:overlay"/><rect width="200" height="200" filter="url(#canvas)" opacity=".12" style="mix-blend-mode:soft-light"/></svg>`
}

/** Bakes every portrait in the background right after the page loads, one at a time, so the Bots page has them
 *  ready (main.tsx). */
export function prebakePortraits(ids: string[]) {
  ids.reduce((p, id) => p.then(() => bake(`oil|${id}`, oilSvg(id), 256)).then(() => undefined), Promise.resolve())
}
