import { useEffect } from 'react'

const CAN_FOCUS = 'button:not(:disabled), a[href], input:not(:disabled), select, textarea, [tabindex="0"]'

/** Keyboard and screen readers follow a menu: opening it takes them inside, closing it puts them back where they were.
 *  `selector`: the open menu's box, or null when none is open. `trap`: Tab stays inside (for one that covers the rest).
 *  `which`: tells apart menus that share a selector, so going from one to the next moves too. */
export function useMenuFocus(selector: string | null, trap = true, which?: string | null) {
  useEffect(() => {
    if (!selector) return
    const box = document.querySelector<HTMLElement>(selector)
    if (!box) return
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!box.contains(before)) {
      box.tabIndex = -1
      box.focus({ preventScroll: true })
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !trap) return
      const all = [...box.querySelectorAll<HTMLElement>(CAN_FOCUS)].filter((x) => x.getClientRects().length)
      if (!all.length) return
      const at = all.indexOf(document.activeElement as HTMLElement)
      const wrap = e.shiftKey ? at <= 0 : at === all.length - 1 || at < 0
      if (!wrap) return
      e.preventDefault()
      all[e.shiftKey ? all.length - 1 : 0].focus()
    }
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('keydown', onKey)
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [selector, trap, which])
}
