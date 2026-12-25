// What the training dummy can be told to cast, for each class (Dec 24). A move is "element:shape", plus the hand move
// that throws it when a plain push isn't the only one ("wolf:fangs:pull" = call the Wolf in its second mode).
import {
  ENCHANTER_CHARGES, ENCHANTER_SHAPE, PACK, STANCE_NAME, SUMMON_CHARGES, SUMMON_SHAPE, isSigilId, signImg,
  type ClassId, type EnchanterId, type FamiliarId,
} from './classes'
import { COMBOS_ON, COMBO_INFO, COMBO_SHAPE, ELEMENTS, chargeInfo, elementOn, shapesFor, spellName } from './spells'

export interface DummyMoveInfo { key: string; name: string; color: string }
export interface DummyGroup { id: string; name: string; color: string; sign: string; moves: DummyMoveInfo[] }

const ORDER: Record<FamiliarId, string> = { wolf: 'Wolf bite', dragon: 'Dragon breath', golem: 'Golem throw', fairy: 'Fairy order', raven: 'Raven strike' }

const elementalist: DummyGroup[] = [
  ...['F', 'I', 'W', 'E', 'L', 'A', 'U'].filter(elementOn).map((el) => {
    const { name, color } = ELEMENTS[el]
    return { id: el, name, color, sign: signImg(el), moves: shapesFor(el).map((sh) => ({ key: `${el}:${sh}`, name: spellName(el, sh), color })) }
  }),
  ...(COMBOS_ON
    ? [{ id: 'C', name: 'Combos', color: COMBO_INFO.color, sign: signImg('C'), moves: Object.entries(COMBO_SHAPE).map(([el, sh]) => ({ key: `${el}:${sh}`, name: spellName(el, sh), color: chargeInfo(el).color })) }]
    : []),
]

const summoner: DummyGroup[] = [
  ...(Object.keys(SUMMON_SHAPE) as FamiliarId[]).map((id) => {
    const { name, color } = SUMMON_CHARGES[id]
    const [a, b] = STANCE_NAME[id]
    return {
      id, name, color, sign: signImg(id),
      moves: [
        { key: `${id}:${SUMMON_SHAPE[id]}:push`, name: `${name} ${a}`, color },
        { key: `${id}:${SUMMON_SHAPE[id]}:pull`, name: `${name} ${b}`, color },
        { key: `${id}:line`, name: ORDER[id], color },
      ],
    }
  }),
  {
    id: PACK, name: 'Pack', color: SUMMON_CHARGES[PACK].color, sign: signImg(PACK),
    moves: [
      { key: `${PACK}:line`, name: 'Rally', color: SUMMON_CHARGES[PACK].color },
      { key: `${PACK}:line:intercept`, name: 'Intercept', color: SUMMON_CHARGES[PACK].color },
    ],
  },
]

const runesmith: DummyGroup[] = (['fury', 'blight', 'time', 'veil', 'ward', 'verdict'] as EnchanterId[]).map((id) => {
  const { name, color } = ENCHANTER_CHARGES[id]
  const move = (how: string, label: string) => ({ key: `${id}:${ENCHANTER_SHAPE[id]}:${how}`, name: label, color })
  return {
    id, name, color, sign: signImg(id),
    moves: isSigilId(id)
      ? [move('push', `${name} Rune`), move('pull', `Fuse ${name}`)]
      : id === 'ward'
        ? [move('push', 'Shield Up'), move('pull', 'Strengthen')]
        : [move('push', 'Shatter'), move('drop', 'Chip oldest'), move('up', 'Chip newest')],
  }
})

export const DUMMY_KITS: Record<ClassId, DummyGroup[]> = { elementalist, summoner, enchanter: runesmith }

const keysOf = (kit: DummyGroup[]) => kit.flatMap((g) => g.moves.map((m) => m.key))
/** Every move each class's dummy can be given (stable lists, so the memoized menu doesn't redraw). */
export const DUMMY_MOVES: Record<ClassId, string[]> = {
  elementalist: keysOf(elementalist),
  summoner: keysOf(summoner),
  enchanter: keysOf(runesmith),
}
