// A wizard's picture on a page: a school's look (public/wizards) or a bot (public/bots). Its parent is a .fo-wiz.
import { memo } from 'react'
import type { Difficulty } from './battle'
import type { Look } from './protocol'
import { stillSrc, type StillPose } from './stillSrc'

/** The pictures face left, toward the other team from the right side; the left side's are mirrored. */
export const Still = memo(function Still({ who, side, pose }: { who: Look | Difficulty; side: 'left' | 'right'; pose?: StillPose }) {
  return (
    <span className={`fo-still ${side}`}>
      <img src={stillSrc(who, pose)} alt="" draggable={false} />
    </span>
  )
})
