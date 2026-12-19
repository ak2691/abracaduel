// Where each wizard's picture lives.
import type { Difficulty } from './battle'
import { isLook, type Look } from './protocol'

/** win: one hand high with its element lit above it. lose: on its knees, head down. */
export type StillPose = 'stand' | 'win' | 'lose'
export const stillSrc = (who: Look | Difficulty, pose: StillPose = 'stand') => `/${isLook(who) ? 'wizards' : 'bots'}/${who}-${pose}.webp`
