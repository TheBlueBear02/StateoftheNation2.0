'use client'

import { useLayoutEffect, useState, type RefObject } from 'react'

/** Live content-box size of an element (ResizeObserver). */
export function useElementSize<T extends HTMLElement>(ref: RefObject<T | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const read = () => {
      const width = node.clientWidth
      const height = node.clientHeight
      setSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      )
    }
    read()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', read)
      return () => window.removeEventListener('resize', read)
    }
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])

  return size
}
