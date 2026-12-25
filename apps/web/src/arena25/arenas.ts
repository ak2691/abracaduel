export type ArenaName = 'forge' | 'ruins' | 'isles' | 'grove' | 'cavern' | 'tower'

/** The six arenas, all drawn in paintArena.ts (server/index.ts picks one of these per online match, so keep its count the same). */
export const ARENAS: ArenaName[] = ['forge', 'ruins', 'isles', 'grove', 'cavern', 'tower']
