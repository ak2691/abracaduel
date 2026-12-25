import { useEffect, type RefObject } from 'react'

const REST = [2200, 6500] // ms between two blinks, at random; never less, so nobody seems to blink twice in a row
const FAST = 230

/** Both eyes in `ref` blink together, now and then, each pair at its own times. Moves the drawing directly, so nothing redraws. */
export function useBlink(ref: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    if (!on || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let timer = 0
    const wait = () => {
      timer = window.setTimeout(blink, REST[0] + Math.random() * (REST[1] - REST[0]))
    }
    const blink = () => {
      const box = ref.current
      box?.querySelectorAll('.eye-lid').forEach((x) => x.animate([{ transform: 'translateY(-100px)' }, { transform: 'none', offset: 0.4 }, { transform: 'none', offset: 0.6 }, { transform: 'translateY(-100px)' }], FAST))
      box?.querySelectorAll('.eye-brow').forEach((x) => x.animate([{ transform: 'none' }, { transform: 'translateY(9px)', offset: 0.4 }, { transform: 'translateY(9px)', offset: 0.6 }, { transform: 'none' }], FAST))
      wait()
    }
    wait()
    return () => clearTimeout(timer)
  }, [ref, on])
}
