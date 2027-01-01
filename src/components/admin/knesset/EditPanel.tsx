'use client'

import { useEffect, type ReactNode } from 'react'

/** Side panel (same look as the office-KPI panel) that closes on Escape or scrim click. */
export function EditPanel({
  eyebrow,
  title,
  onClose,
  children,
}: {
  eyebrow: string
  title: string
  onClose: () => void
  children: ReactNode
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <div className="adm-scrim" onClick={onClose} aria-hidden="true" />
      <aside className="adm-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="adm-panel__in">
          <div className="adm-panel__top">
            <div>
              <small>{eyebrow}</small>
              <h2>{title}</h2>
            </div>
            <button type="button" className="adm-x" onClick={onClose} aria-label="סגירה">
              ×
            </button>
          </div>
          {children}
        </div>
      </aside>
    </>
  )
}

export type SaveState = {
  status: 'idle' | 'saving' | 'success' | 'error'
  message: string | null
}

export const IDLE: SaveState = { status: 'idle', message: null }

/** Ask before throwing away unsaved edits. */
export function confirmDiscard(dirty: boolean): boolean {
  return !dirty || window.confirm('יש שינויים שלא נשמרו. לסגור בלי לשמור?')
}
