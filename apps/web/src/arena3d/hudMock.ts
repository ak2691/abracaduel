// Dev-only (hud3d.html): three HUD layouts for the 3D fight over the real view, with statuses shown both as icons
// and on the bodies. Pick a direction with the buttons at the bottom.
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/800.css'
import '@fontsource/rubik/500.css'
import { Arena3D } from './view'
import type { Snapshot } from '../battle'
import { ROW_ICONS } from '../statusIcons'

const canvas = document.getElementById('c') as HTMLCanvasElement
const view = new Arena3D(canvas, false, devicePixelRatio, { map: 'tower' })
const fields: Record<string, Record<string, unknown>> = {}
const snap = new Proxy({ running: true, over: false, bolts: [], enemyCast: null, aim: { player: 'enemy' } } as Record<string, unknown>, {
  get: (t, k: string) => (k in t ? t[k] : (fields[k] ??= {})),
}) as unknown as Snapshot
const set = (k: string, f: string, v: unknown) => ((fields[k] ??= {})[f] = v)
// Statuses on the bodies too (today's placeholder body looks).
set('burning', 'player', 1)
set('chill', 'player', 30)
set('static', 'enemy', 1)
set('soaked', 'enemy', 3000)
set('charge', 'player', 'F')

type St = { k: keyof typeof ROW_ICONS; c: string; s?: string; w: string }
const ME = {
  name: 'You',
  hp: 63,
  charge: 'Fire',
  chargeC: '#ff7a3d',
  st: [
    { k: 'burn', c: '#ff6a3d', s: '3', w: 'Burning' },
    { k: 'chill', c: '#8fd8ff', s: '30%', w: 'Chilled' },
  ] as St[],
}
const FOE = {
  name: 'Ember Witch',
  hp: 81,
  st: [
    { k: 'static', c: '#ffe14d', s: '', w: 'Static' },
    { k: 'soaked', c: '#5aa8ff', s: '3', w: 'Soaked' },
    { k: 'doom', c: '#b07dff', s: '5', w: 'Doom' },
  ] as St[],
}

// Power bar: compact single row of pills (element letter or shield + number) with three white primed dots
// when over the effect cutoff. Docked at the bottom so top-left and top-right health bars stay consistent.
const ELC: Record<string, string> = { F: '#ff6a3d', I: '#8fd8ff', W: '#3d8bff', E: '#b58a4c', L: '#ffe14d', A: '#6be38a', U: '#a05cd6', P: '#e8f2ff' }
const POWER: [string, number][] = [['F', 82], ['I', 64], ['W', 100], ['E', 41], ['L', 73], ['A', 100], ['U', 55], ['P', 90]]
const CHARGING = 'F'
const SHIELD_SVG = `<svg class="sh" viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/></svg>`
const powerDock = () =>
  `<div class="pw-dock"><div class="pw">${POWER.map(([e, v]) => {
    const cut = e === CHARGING ? 70 : 100
    const lit = v >= cut
    return `<span class="${e === CHARGING ? 'cur' : ''}" style="--c:${ELC[e]}">${e === 'P' ? SHIELD_SVG : `<b>${e}</b>`}<i class="pv">${v}</i>${lit ? '<em><q></q><q></q><q></q></em>' : ''}</span>`
  }).join('')}</div></div>`
const css = `
.pw-dock{position:absolute;bottom:104px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 16px)}
.pw{display:flex;flex-wrap:nowrap;align-items:center;gap:4px}
.pw span{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:3px;height:26px;padding:0 7px;background:#100f1ae0;border:1.5px solid #0e0d18;border-left:3.5px solid var(--c);border-radius:5px;font-family:'Barlow Condensed';line-height:1;white-space:nowrap;box-sizing:border-box}
.pw span.cur{outline:2px solid var(--c);outline-offset:1px}
.pw b{font-size:14px;font-weight:800;color:var(--c)}
.pw .pv{font-style:normal;font-size:15px;font-weight:800;color:#fffaf0}
.pw .sh{width:12px;height:12px;flex:none;fill:var(--c);stroke:#0e0d18;stroke-width:1.8}
.pw em{position:absolute;top:-5px;right:-4px;width:14px;height:13px}
.pw em q{position:absolute;width:4px;height:4px;background:#fff;border-radius:50%;box-shadow:0 0 0 1.5px #0e0d18d8,0 0 5px #fff}
.pw em q:nth-child(1){left:0;top:4px}.pw em q:nth-child(2){left:5px;top:0}.pw em q:nth-child(3){left:9px;top:6px}

#hud{position:fixed;inset:0;pointer-events:none;font:500 15px Rubik,sans-serif;color:#fffaf0}
.stack{position:absolute;top:10px;display:flex;flex-direction:column;gap:8px;width:min(42vw,340px)}
.stack.lt{left:12px}.stack.rt{right:12px}
.fcard{display:flex;flex-direction:column;gap:3px}
.frow{display:flex;align-items:baseline;justify-content:space-between;gap:8px;height:20px}
.fcard.rt .frow{flex-direction:row-reverse}
.nm{font:700 16px/1.2 'Barlow Condensed';text-shadow:0 1px 3px #000c;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chg{font:800 14px/1.2 'Barlow Condensed';text-shadow:0 1px 3px #000c;flex:none}
.bar{position:relative;height:22px;background:#14131fe0;border:2px solid #0e0d18;border-radius:5px;overflow:hidden}
.bar i{position:absolute;inset:0;background:linear-gradient(#ff7064,#c8322a);transform-origin:left}
.bar.me i{background:linear-gradient(#7ee08a,#2f9e4c)}
.bar b{position:absolute;inset:0;display:flex;align-items:center;gap:3px;padding:0 8px;font:800 16px/1 'Barlow Condensed';text-shadow:0 1px 3px #000f,0 0 2px #000}
.bar b small{font-size:12px;opacity:.82;font-weight:700}
.bar.rt i{transform-origin:right}.bar.rt b{justify-content:flex-end}
.ic{display:flex;gap:4px;min-height:24px;align-items:center}
.fcard.rt .ic{justify-content:flex-end}
.ic span{position:relative;width:24px;height:24px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#14131fd8;border:2px solid currentColor;border-radius:6px}
.ic svg{width:15px;height:15px}
.ic small{position:absolute;right:1px;bottom:0;font:800 10px/1 'Barlow Condensed';color:#fffaf0;text-shadow:-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000}
#pick{position:fixed;bottom:10px;left:50%;transform:translateX(-50%);display:flex;pointer-events:auto;border:3px solid #0e0d18;border-radius:8px;overflow:hidden;z-index:9}
#pick button{font:700 17px 'Barlow Condensed';padding:8px 14px;min-height:44px;background:#252836;color:#e8e6f0;border:0;cursor:pointer;white-space:nowrap}
#pick button+button{border-left:3px solid #0e0d18}#pick button:hover{background:#343850}#pick button.on{background:#ffd24d;color:#1d1b2e}
#cap{position:fixed;bottom:66px;left:8px;right:8px;text-align:center;font:500 14px Rubik;color:#e8e6f0;text-shadow:0 1px 3px #000}
`
document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`)
const hud = document.getElementById('hud')!
const icons = (l: St[]) =>
  `<div class="ic">${l
    .map((s) => `<span title="${s.w}" style="color:${s.c}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="${ROW_ICONS[s.k]}"/></svg>${s.s ? `<small>${s.s}</small>` : ''}</span>`)
    .join('')}</div>`
const bar = (hp: number, me: boolean, rt = false) =>
  `<div class="bar ${me ? 'me' : ''} ${rt ? 'rt' : ''}"><i style="transform:scaleX(${hp / 100})"></i><b>${hp}<small>/ 100</small></b></div>`
const fighterCard = (name: string, hp: number, st: St[], opts: { me: boolean; rt?: boolean; charge?: { text: string; color: string } }) =>
  `<div class="fcard${opts.rt ? ' rt' : ''}"><div class="frow"><span class="nm">${name}</span>${opts.charge ? `<span class="chg" style="color:${opts.charge.color}">${opts.charge.text}</span>` : ''}</div>${bar(hp, opts.me, opts.rt)}${icons(st)}</div>`

const LAYOUTS: Record<string, { name: string; cap: string; html: () => string }> = {
  chips: {
    name: 'A + power dock',
    cap: 'Consistent corners for everyone (same bar height, HP inside bar, status icons under bar) + compact single-row power dock at the bottom.',
    html: () => `
      <div class="stack lt">${fighterCard(ME.name, ME.hp, ME.st, { me: true, charge: { text: ME.charge, color: ME.chargeC } })}</div>
      <div class="stack rt">${fighterCard(FOE.name, FOE.hp, FOE.st, { me: false, rt: true })}</div>
      ${powerDock()}`,
  },
  team: {
    name: '3v3',
    cap: 'Same card for you, teammates, and foes: identical bar height, HP inside every bar, status icons under every bar, and your power docked at the bottom.',
    html: () => `
      <div class="stack lt">
        ${fighterCard(ME.name, ME.hp, ME.st, { me: true, charge: { text: ME.charge, color: ME.chargeC } })}
        ${fighterCard('Rowan', 48, [{ k: 'doom', c: '#c58aff', s: '4', w: 'Doom' }], { me: true })}
        ${fighterCard('Juniper', 90, [], { me: true })}
      </div>
      <div class="stack rt">
        ${[FOE, { name: 'Frost Sage', hp: 54, st: [{ k: 'chill', c: '#9fdcff', s: '30%', w: 'Chill' }] as St[] }, { name: 'Moss Druid', hp: 100, st: [] as St[] }]
          .map((f) => fighterCard(f.name, f.hp, f.st, { me: false, rt: true })).join('')}
      </div>
      ${powerDock()}`,
  },

  corners: {
    name: 'A Corners',
    cap: 'Fighting-game corners (Street Fighter, Tekken): you top-left, foe top-right, mirrored. Icons under each bar.',
    html: () => `
      <div class="stack lt">${fighterCard(ME.name, ME.hp, ME.st, { me: true, charge: { text: ME.charge, color: ME.chargeC } })}</div>
      <div class="stack rt">${fighterCard(FOE.name, FOE.hp, FOE.st, { me: false, rt: true })}</div>`,
  },
  plates: {
    name: 'B Over heads',
    cap: 'Nameplates (Wizard101, MOBAs): the foe’s bar and icons float over their head; yours sits bottom-left, by your wizard.',
    html: () => `
      <div style="position:absolute;bottom:104px;left:12px;width:min(44vw,320px)">${fighterCard(ME.name, ME.hp, ME.st, { me: true, charge: { text: ME.charge, color: ME.chargeC } })}</div>
      <div id="plate" style="position:absolute;width:180px;transform:translate(-50%,-100%);text-align:center">
        ${fighterCard(FOE.name, FOE.hp, FOE.st, { me: false })}</div>`,
  },
  banner: {
    name: 'C Center',
    cap: 'Versus banner (Mortal Kombat, Smash): both bars meet in the middle at the top; icons hang under each side.',
    html: () => `
      <div style="position:absolute;top:10px;left:50%;transform:translateX(-50%);width:min(94vw,760px);display:grid;grid-template-columns:1fr 46px 1fr;gap:6px;align-items:start">
        ${fighterCard(ME.name, ME.hp, ME.st, { me: true, rt: true, charge: { text: ME.charge, color: ME.chargeC } })}
        <div style="margin-top:22px;height:28px;display:flex;align-items:center;justify-content:center;background:#14131f;border:2px solid #0e0d18;border-radius:5px;font:800 16px 'Barlow Condensed';color:#ffd24d">VS</div>
        ${fighterCard(FOE.name, FOE.hp, FOE.st, { me: false })}</div>`,
  },
}
const pick = document.createElement('div')
pick.id = 'pick'
const cap = document.createElement('div')
cap.id = 'cap'
document.body.append(cap, pick)
function show(k: string) {
  hud.innerHTML = LAYOUTS[k].html()
  cap.textContent = LAYOUTS[k].cap
  pick.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === k))
}
for (const [k, l] of Object.entries(LAYOUTS)) {
  const b = document.createElement('button')
  b.textContent = l.name
  b.dataset.k = k
  b.onclick = () => show(k)
  pick.append(b)
}
show(new URLSearchParams(location.search).get('hud') ?? 'corners')
function frame(now: number) {
  requestAnimationFrame(frame)
  view.resize(innerWidth, innerHeight)
  view.frame(snap, null, 'enemy', now)
  const h = view.heads.enemy
  const plate = document.getElementById('plate')
  if (plate && h) {
    plate.style.left = `${h.x}px`
    plate.style.top = `${h.y - 4}px`
  }
}
requestAnimationFrame(frame)
