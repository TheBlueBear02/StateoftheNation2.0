import { useCallback, useRef } from 'react'

/**
 * Fires a little after a block enters from below. The huge top margin also counts blocks already
 * above the screen, so a fast jump past one never leaves it hidden.
 */
export const REVEAL_MARGIN = '100000px 0px -14% 0px'

/**
 * Ref for a block that animates the first time it scrolls into view.
 * Sets `data-rv="wait"`, then `"in"` once; home.css holds the animations.
 * Without JS, or with reduced motion, the attribute is never set and nothing is hidden.
 */
export function useReveal<T extends Element>(): (el: T | null) => void {
  const observer = useRef<IntersectionObserver | null>(null)
  return useCallback((el: T | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!el || el.getAttribute('data-rv') === 'in') return
    if (typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.setAttribute('data-rv', 'wait')
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        el.setAttribute('data-rv', 'in')
        io.disconnect()
      },
      { rootMargin: REVEAL_MARGIN },
    )
    io.observe(el)
    observer.current = io
  }, [])
}
