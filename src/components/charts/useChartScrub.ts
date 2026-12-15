'use client'

import {
  useCallback,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { clamp } from './chartMath'

export type UseChartScrubOptions = {
  /** First and one-past-last selectable index (the visible window). */
  start: number
  end: number
  selected: number
  onSelect: (index: number) => void
  /** Map an x offset (px, relative to the host's left edge) to a point index. */
  indexAtX: (x: number) => number
  /** Called when the user starts interacting (pointer or keyboard). */
  onInteract?: () => void
}

/**
 * Pointer + keyboard selection for mechanic-C charts.
 * - touch/pen: press and drag horizontally (host has `touch-action: pan-y`,
 *   so vertical drags still scroll the page)
 * - mouse: hover selects without pressing
 * - keys: ←/→ and ↑/↓ step, Home/End jump (the time axis is left-to-right)
 */
export function useChartScrub({
  start,
  end,
  selected,
  onSelect,
  indexAtX,
  onInteract,
}: UseChartScrubOptions) {
  const down = useRef(false)

  const pick = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const rect = event.currentTarget.getBoundingClientRect()
      const index = clamp(indexAtX(event.clientX - rect.left), start, end - 1)
      if (index !== selected) onSelect(index)
    },
    [end, indexAtX, onSelect, selected, start],
  )

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return
      down.current = true
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // Capture can fail on synthetic events; scrubbing still works.
      }
      onInteract?.()
      pick(event)
    },
    [onInteract, pick],
  )

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (down.current || event.pointerType === 'mouse') pick(event)
    },
    [pick],
  )

  const onPointerEnd = useCallback(() => {
    down.current = false
  }, [])

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      const steps: Record<string, number> = {
        ArrowRight: 1,
        ArrowUp: 1,
        ArrowLeft: -1,
        ArrowDown: -1,
      }
      let next: number | null = null
      if (event.key in steps) next = selected + steps[event.key]!
      else if (event.key === 'Home') next = start
      else if (event.key === 'End') next = end - 1
      if (next == null) return
      event.preventDefault()
      onInteract?.()
      const clamped = clamp(next, start, end - 1)
      if (clamped !== selected) onSelect(clamped)
    },
    [end, onInteract, onSelect, selected, start],
  )

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
    onKeyDown,
  }
}
