// Textured sprites for the impact particles (Dec 5, same look as the projectiles): noise-warped fire and smoke,
// grainy rock and ice, hair-thin highlights. Baked to images once and handed to the CSS as variables
// (--tx-ember etc.), plus a noise mask that tears the edges of the big washes (clouds, fog, frost).
import { bake } from './raster'

const F = `<filter id="w" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.09 0.12" numOctaves="4" seed="3"/><feDisplacementMap in="SourceGraphic" scale="16" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="0.6"/></filter>
<filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="5" result="n"/><feColorMatrix in="n" values="0.5 0 0 0 0.62 0.5 0 0 0 0.62 0.5 0 0 0 0.62 0 0 0 0 1" result="m"/><feBlend in="SourceGraphic" in2="m" mode="multiply" result="x"/><feComposite in="x" in2="SourceGraphic" operator="in"/></filter>
<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>`

const svg = (body: string, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${F}${defs}</defs>${body}</svg>`
const rg = (id: string, stops: [number, string, number?][], cx = 0.5, cy = 0.5) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="0.5">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`).join('')}</radialGradient>`
const lg = (id: string, stops: [number, string, number?][], x2 = 0.7, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`).join('')}</linearGradient>`

const ROCK = (a: string, b: string, c: string, seam = '') =>
  svg(`<path d="M18 30 L52 12 L86 32 L88 68 L58 88 L20 74 Z" fill="url(#r)" filter="url(#g)"/><path d="M18 30 L56 50 L88 68 M52 12 L56 50 L20 74" fill="none" stroke="#1a1008" stroke-width="0.8" opacity="0.5"/><path d="M24 30 L50 17" stroke="#fff" stroke-width="1" opacity="0.35"/>${seam}`, lg('r', [[0, a], [0.5, b], [1, c]]))

const SPRITES: Record<string, string> = {
  ember: svg(`<circle cx="50" cy="50" r="34" fill="url(#e)" filter="url(#w)"/>`, rg('e', [[0, '#fff3c0'], [0.3, '#ffc24a'], [0.65, '#ff6a1f', 0.8], [1, '#a01e06', 0]])),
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
  wave: svg(`<path d="M0 100 L0 34 Q8 20 18 30 Q26 16 38 26 Q48 12 60 24 Q70 10 82 22 Q92 14 100 20 L100 100 Z" fill="url(#wv)" filter="url(#w)"/><g fill="none" stroke="#eef7ff" stroke-linecap="round" filter="url(#w)"><path d="M0 34 Q8 20 18 30 Q26 16 38 26 Q48 12 60 24 Q70 10 82 22 Q92 14 100 20" stroke-width="2" opacity="0.85"/><path d="M4 50 Q30 42 56 50 Q78 56 98 46" stroke-width="0.6" opacity="0.5"/><path d="M8 70 Q36 62 62 70 Q82 74 96 66" stroke-width="0.5" opacity="0.35"/></g><g fill="#eef7ff" opacity="0.8" filter="url(#w)"><circle cx="20" cy="18" r="2"/><circle cx="46" cy="10" r="1.6"/><circle cx="72" cy="8" r="2.2"/><circle cx="90" cy="10" r="1.4"/></g>`, lg('wv', [[0, '#8cc4f4', 0.9], [0.25, '#2f7bdc', 0.85], [1, '#0a2458', 0.9]], 0, 1)),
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
    Object.entries(SPRITES).map(([k, s]) => bake(`fx|${k}`, s, k === 'wave' ? 768 : ['tear', 'frost', 'cloud'].includes(k) ? 384 : 192).then((url) => url && root.style.setProperty(`--tx-${k}`, `url("${url}")`))),
  ).then(() => root.classList.add('tx'))
}
