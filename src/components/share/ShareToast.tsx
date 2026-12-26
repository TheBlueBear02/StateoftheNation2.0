'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import './share.css'

const SHOW_MS = 2000

/** Status toast for a chart share; `flash(text)` shows it for two seconds. */
export function useShareToast() {
  const [status, setStatus] = useState({ text: '', on: false })
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const flash = useCallback((text: string | null) => {
    if (!text) return
    timers.current.forEach((t) => window.clearTimeout(t))
    setStatus({ text, on: true })
    timers.current = [
      window.setTimeout(() => setStatus((s) => ({ ...s, on: false })), SHOW_MS),
      // The text stays through the fade-out, then clears so the next message is announced again.
      window.setTimeout(() => setStatus({ text: '', on: false }), SHOW_MS + 300),
    ]
  }, [])
  return { status, flash }
}

export function ShareToast({ text, on }: { text: string; on: boolean }) {
  return (
    <p className={on ? 'shc-toast is-on' : 'shc-toast'} role="status">
      {text}
    </p>
  )
}
