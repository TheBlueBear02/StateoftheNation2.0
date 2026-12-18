'use client'

import { useEffect, useRef } from 'react'
import { REVEAL_MARGIN } from './useReveal'

const COUNT_MS = 900

/** A whole number that counts up from 0 the first time it scrolls into view. */
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const done = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const show = (n: number) => {
      el.textContent = String(n)
    }
    const still =
      done.current ||
      value <= 0 ||
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) {
      show(value)
      return
    }
    show(0)
    let frame = 0
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        io.disconnect()
        const start = performance.now()
        const step = (now: number) => {
          const t = Math.min(1, Math.max(0, (now - start) / COUNT_MS))
          show(Math.round(value * (1 - (1 - t) ** 3)))
          if (t < 1) frame = requestAnimationFrame(step)
          else done.current = true
        }
        frame = requestAnimationFrame(step)
      },
      { rootMargin: REVEAL_MARGIN },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(frame)
      show(value)
    }
  }, [value])

  return <span ref={ref}>{value}</span>
}
