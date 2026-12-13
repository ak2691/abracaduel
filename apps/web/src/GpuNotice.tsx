// The built-in graphics notice (see gpu.ts): once on the home page, once before a fight. Static, no timers.
import { memo, useState } from 'react'
import { GPU_TIP_TEXT, dismissGpuTip, shouldShowGpuTip } from './gpu'

export const GpuNotice = memo(function GpuNotice({ storeKey, className }: { storeKey: string; className: string }) {
  const [show, setShow] = useState(() => shouldShowGpuTip(storeKey))
  if (!show) return null
  return (
    <div className={`gpu-notice ${className}`} role="note">
      <p>{GPU_TIP_TEXT}</p>
      <button
        onClick={() => {
          dismissGpuTip(storeKey)
          setShow(false)
        }}
      >
        Got it
      </button>
    </div>
  )
})
