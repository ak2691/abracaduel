// Bot colors from their favored element (bots page: line color and the picked card's top edge).
import { SIGN_COLOR } from './avatarSigns'

/** Each bot's favored element (none: white). Used for the line color and the picked card's top edge. */
export const FAV_EL: Record<string, string | undefined> = {
  pebble: 'E', ember: 'L', frost: 'I', cleric: 'A', hexer: 'U', tide: 'W', zealot: 'U', magus: 'F',
}
const EL_COLOR: Record<string, string> = { ...SIGN_COLOR, A: '#6be38a', U: '#a05cd6' } // the old Angelic and Unholy bots keep their colours
const LINE: Record<string, string> = { ...EL_COLOR, E: '#d9a865', U: '#b77ff0' }
export const favColor = (id: string) => (FAV_EL[id] ? EL_COLOR[FAV_EL[id]!] : '#ffffff')
export const lineColor = (id: string) => (FAV_EL[id] ? LINE[FAV_EL[id]!] : '#f4f2ff')

