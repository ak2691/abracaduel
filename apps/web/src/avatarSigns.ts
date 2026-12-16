// A player's picture (Dec 4 redesign): a hand sign on a dark square in its own colour. Picked on Edit profile
// (portrait 'sign:F'); until then, picked from the name, so it's the same everywhere. Dec 16: Angelic (A) and
// Unholy (U) are gone; the Summoner's and Enchanter's signs joined, each under a one-letter code.
export const SIGN_COLOR: Record<string, string> = {
  F: '#ff6a3d', I: '#8fd8ff', W: '#3d8bff', E: '#b58a4c', L: '#ffe14d', // Elementalist: Fire, Ice, Water, Earth, Lightning
  K: '#b9c6de', H: '#ff5f57', S: '#c49a5c', T: '#ff9ad5', V: '#ffd166', // Summoner: Claw, Horns, Fist, Tips, V
  N: '#7be06b', Y: '#f4b8ff', D: '#c084fc', // Enchanter: Fangs, I Love You, One
}
const SIGN_IMG: Record<string, string> = { K: '/hands/sign-claw.png', H: '/hands/sign-horns.png', S: '/hands/sign-fist.png', T: '/hands/sign-tips.png', V: '/hands/sign-v.png', N: '/hands/sign-fangs.png', Y: '/hands/sign-ily.png', D: '/hands/asl-one.png' }
export const signPic = (s: string) => SIGN_IMG[s] ?? `/asl/${s}.png`
export const SIGNS = Object.keys(SIGN_COLOR)
export const SIGN_NAME: Record<string, string> = { F: 'F', I: 'I', W: 'W', E: 'E', L: 'L', K: 'Claw', H: 'Horns', S: 'Fist', T: 'Tips to thumb', V: 'V', N: 'Fangs', Y: 'I Love You', D: 'One' }

export function signOf(name: string | null | undefined, portrait?: string | null): string | null {
  if (portrait?.startsWith('sign:') && SIGN_COLOR[portrait[5]]) return portrait[5]
  const n = (name ?? '').trim().toLowerCase()
  if (!n) return null
  let h = 0
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return SIGNS[h % SIGNS.length]
}
