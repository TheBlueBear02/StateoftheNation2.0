'use client'

import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { clamp } from './chartMath'

export type UseChartScrubOptions = {
  /** First and one-past-last selectable index (the visible window). */
  start: number
  end: number
  /** null = nothing is pointed at, so the chart shows no highlight. */
  selected: number | null
  onSelect: (index: number | null) => void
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
 * - keys: ←/→ and ↑/↓ step, Home/End jump (the time axis is left-to-right);
 *   the first arrow press starts at the newest point
 * The selection clears when the mouse leaves, focus leaves, or the reader presses
 * anywhere else. A touch selection stays after the finger lifts, so it can be read.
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
  const hostRef = useRef<HTMLElement | null>(null)

  // Capture phase: this runs before a press on another view of the same chart selects.
  useEffect(() => {
    if (selected == null) return
    const onPressElsewhere = (event: PointerEvent) => {
      if (!hostRef.current?.contains(event.target as Node)) onSelect(null)
    }
    document.addEventListener('pointerdown', onPressElsewhere, true)
    return () => document.removeEventListener('pointerdown', onPressElsewhere, true)
  }, [onSelect, selected])

  const pick = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      hostRef.current = event.currentTarget
      const rect = event.currentTarget.getBoundingClientRect()
      const index = clamp(indexAtX(event.clientX - rect.left), start, end - 1)
      onSelect(index)
    },
    [end, indexAtX, onSelect, start],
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

  const onPointerLeave = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse') onSelect(null)
    },
    [onSelect],
  )

  const onBlur = useCallback(() => onSelect(null), [onSelect])

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      const steps: Record<string, number> = {
        ArrowRight: 1,
        ArrowUp: 1,
        ArrowLeft: -1,
        ArrowDown: -1,
      }
      let next: number | null = null
      if (event.key in steps) next = selected == null ? end - 1 : selected + steps[event.key]!
      else if (event.key === 'Home') next = start
      else if (event.key === 'End') next = end - 1
      if (next == null) return
      event.preventDefault()
      hostRef.current = event.currentTarget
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
    onPointerLeave,
    onBlur,
    onKeyDown,
  }
}
