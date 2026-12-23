'use client'

import { useEffect, useId, useRef, type ReactNode, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'

export type ChartPopupProps = {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string | null
  /** Chart + controls (main column). */
  main: ReactNode
  /** Data table (side column on desktop). */
  table?: ReactNode
  /** Extra header actions (source link, share…). */
  actions?: ReactNode
}

const FOCUSABLE =
  'button:not([disabled]), a[href], [tabindex="0"], input:not([disabled]), select:not([disabled])'

/**
 * Mechanic-C popup: full-screen sheet on phones, compact two-column layout in
 * phone landscape, centered 80vw modal on desktop. Focus trap, Esc, backdrop
 * click (desktop), `inert` background and body scroll lock.
 */
export function ChartPopup({ open, onClose, title, subtitle, main, table, actions }: ChartPopupProps) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const portalRoot = dialogRef.current?.closest('.chp-backdrop') ?? null
    const siblings = Array.from(document.body.children).filter(
      (el) => el !== portalRoot && !el.hasAttribute('inert'),
    ) as HTMLElement[]
    siblings.forEach((el) => el.setAttribute('inert', ''))
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const dialog = dialogRef.current
      if (!dialog) return
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      )
      if (items.length === 0) return
      const first = items[0]!
      const last = items[items.length - 1]!
      const active = document.activeElement
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey, true)

    return () => {
      document.removeEventListener('keydown', onKey, true)
      siblings.forEach((el) => el.removeAttribute('inert'))
      document.body.style.overflow = prevOverflow
      opener?.focus?.()
    }
  }, [open])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="chp-backdrop"
      dir="rtl"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div ref={dialogRef} className="chp-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="chp-head">
          <h2 className="chp-title" id={titleId}>
            {title}
            {subtitle ? <small>{subtitle}</small> : null}
          </h2>
          {actions}
          <button ref={closeRef} type="button" className="chp-iconbtn" aria-label="סגירה" onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>
        <div className="chp-body">
          <div className="chp-main">{main}</div>
          {table ? <div className="chp-side">{table}</div> : null}
        </div>
      </div>
    </div>,
    document.body,
  )
}
