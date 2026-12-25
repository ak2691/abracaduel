export type ArenaName = 'forge' | 'ruins' | 'isles' | 'grove' | 'cavern' | 'tower'

/** The six arenas (server/index.ts picks one of these per online match, so keep its count the same). Drawn in
 *  paintArena.ts. `photo`: the background photo used as the sky; the others are drawn completely. */
export const ARENAS: { name: ArenaName; photo?: string }[] = [
  { name: 'forge', photo: 'fire' },
  { name: 'ruins', photo: 'water' },
  { name: 'isles' },
  { name: 'grove' },
  { name: 'cavern' },
  { name: 'tower' },
]
