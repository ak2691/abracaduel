// Wizard looks (Dec 12): the school palettes and presets from the wizard mock, your saved look (this device only,
// localStorage; sent to the players you're in an online room with), and looks for dummies.
import { ELEMS, EYES, GLOVE_STYLES, HATS, PATTERNS, ROBES, type Elem, type Look } from './wizardModel'
import { isLookCode, type LookCode } from '../protocol'

export const PALETTES: Record<Elem, [string, string, string]> = {
  F: ['#b8322a', '#ffaa33', '#6b1a16'], // Fire: crimson, ember gold, charred maroon
  I: ['#4c94cc', '#e8f7ff', '#25527d'], // Ice: glacier blue, frost white, deep ice
  W: ['#235eb8', '#7ce0ff', '#153a78'], // Water: ocean blue, seafoam cyan, abyss navy
  E: ['#7d5634', '#d8c06e', '#476636'], // Earth: warm umber, sandstone gold, moss green
  L: ['#4e359e', '#ffe14d', '#2b1c63'], // Lightning: storm indigo, bolt yellow, thunder violet
  A: ['#e8e3d5', '#f0c44d', '#4cb878'], // Angelic: ivory cloth, radiant gold, serene emerald
  U: ['#261f33', '#a864e8', '#482a6b'], // Unholy: shadow slate, cursed violet, dread plum
}
export const EYE_COLORS = ['#ffaa33', '#9cf0ff', '#6be8ff', '#e8c65a', '#ffe95c', '#8affb0', '#c87dff', '#ffffff']
export const GLOVE_COLORS = ['#6e3f28', '#8c5a38', '#332d40', '#e8e3d5', '#8f3028', '#366494', '#5c3c8a', '#557044']

const pal = (el: Elem) => {
  const [main, trim, second] = PALETTES[el]
  return { main, trim, second }
}
export const PRESETS: Record<Elem, Look> = {
  F: { robe: 'F', hat: 'F', pattern: 'F', eyes: 'keen', gloveStyle: 'gauntlet', ...pal('F'), eyeColor: '#ffaa33', gloveColor: '#6e3f28' },
  I: { robe: 'I', hat: 'I', pattern: 'I', eyes: 'oval', gloveStyle: 'banded', ...pal('I'), eyeColor: '#9cf0ff', gloveColor: '#e8e3d5' },
  W: { robe: 'W', hat: 'W', pattern: 'W', eyes: 'round', gloveStyle: 'wrapped', ...pal('W'), eyeColor: '#6be8ff', gloveColor: '#366494' },
  E: { robe: 'E', hat: 'E', pattern: 'E', eyes: 'oval', gloveStyle: 'gauntlet', ...pal('E'), eyeColor: '#e8c65a', gloveColor: '#8c5a38' },
  L: { robe: 'L', hat: 'L', pattern: 'L', eyes: 'keen', gloveStyle: 'banded', ...pal('L'), eyeColor: '#ffe95c', gloveColor: '#332d40' },
  A: { robe: 'A', hat: 'A', pattern: 'A', eyes: 'happy', gloveStyle: 'banded', ...pal('A'), eyeColor: '#8affb0', gloveColor: '#e8e3d5' },
  U: { robe: 'U', hat: 'U', pattern: 'U', eyes: 'narrow', gloveStyle: 'wrapped', ...pal('U'), eyeColor: '#c87dff', gloveColor: '#332d40' },
}

const LOOK_KEY = 'spells-wizard-look'
/** Your look, for the other players online. */
export const myLookCode = (): LookCode => packLook(loadMyLook())
/** A look as its place in each list (order matters: both sides read it back the same way; add options at the end). */
export function packLook(l: Look): LookCode {
  const at = <T>(list: readonly T[], x: T) => Math.max(0, list.indexOf(x))
  return [at(ROBES, l.robe), at<string>(HATS, l.hat), at(PATTERNS, l.pattern), at(EYES, l.eyes), at(GLOVE_STYLES, l.gloveStyle), Math.max(0, ELEMS.findIndex((e) => PALETTES[e][0] === l.main)), at(EYE_COLORS, l.eyeColor), at(GLOVE_COLORS, l.gloveColor)]
}
/** Back to a look; null if it isn't one (another version of the game, or a tampered message). */
export function unpackLook(c: unknown): Look | null {
  if (!isLookCode(c)) return null
  const robe = ROBES[c[0]]
  const hat = HATS[c[1]]
  const pattern = PATTERNS[c[2]]
  const eyes = EYES[c[3]]
  const gloveStyle = GLOVE_STYLES[c[4]]
  const el = ELEMS[c[5]]
  const eyeColor = EYE_COLORS[c[6]]
  const gloveColor = GLOVE_COLORS[c[7]]
  if (!robe || !hat || !pattern || !eyes || !gloveStyle || !el || !eyeColor || !gloveColor) return null
  return { robe, hat, pattern, eyes, gloveStyle, ...pal(el), eyeColor, gloveColor }
}
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
/** A mix of everything, in one school's colours (Wardrobe's Random, and what a new player starts in). */
export function randomLook(): Look {
  return { robe: pick(ROBES), hat: pick(HATS), pattern: pick(PATTERNS), eyes: pick(EYES), gloveStyle: pick(GLOVE_STYLES), ...pal(pick(ELEMS)), eyeColor: pick(EYE_COLORS), gloveColor: pick(GLOVE_COLORS) }
}
let myLook: Look | null = null // also kept here, so it holds for the visit where storage is off
/** Your look, saved on this device. New players get a random one the first time, and keep it until they change it. */
export function loadMyLook(): Look {
  if (myLook) return { ...myLook }
  try {
    const v = JSON.parse(localStorage.getItem(LOOK_KEY) ?? 'null') as Partial<Look> | null
    if (v && typeof v === 'object') return { ...(myLook = { ...PRESETS.W, ...v }) }
  } catch {
    /* fall through */
  }
  const l = randomLook()
  saveMyLook(l)
  return { ...l }
}
export function saveMyLook(l: Look) {
  myLook = { ...l }
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(l))
  } catch {
    /* not saved */
  }
}
/** Looks for anyone whose own isn't known (dummies, an older version of the game): school presets, no two alike and none in a colour already worn. */
export function otherLooks(worn: Look[], n: number): Look[] {
  const pool = ELEMS.filter((e) => !worn.some((w) => PRESETS[e].main === w.main))
  return Array.from({ length: n }, () => ({ ...PRESETS[pool.splice(Math.floor(Math.random() * pool.length), 1)[0]] }))
}
