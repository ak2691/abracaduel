// A wizard's picture on a page (never live 3D: arena3d/wizardStill.ts draws it once). Its parent is a .fo-wiz.
import { memo, useEffect, useState } from 'react'
import { TURN, wizardStill, type StillPose } from './arena3d/wizardStill'
import type { Look } from './arena3d/wizardModel'
import type { ModelId } from './arena3d/botModels'

export const Still = memo(function Still({ who, side, pose = 'stand' }: { who: Look | ModelId; side: 'left' | 'right'; pose?: StillPose }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void wizardStill(who, TURN[side], pose).then((url) => live && setSrc(url))
    return () => void (live = false)
  }, [who, side, pose])
  return src && <img src={src} alt="" draggable={false} />
})
