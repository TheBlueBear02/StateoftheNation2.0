'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { formatGovernmentLabel } from '../../hooks/useGovernmentList'
import type { GovernmentOption } from '../../lib/supabase'

export function formatGovernmentHeading(government: GovernmentOption | null): string {
  if (!government) return 'הממשלה'
  return `הממשלה ה־${government.governmentNumber}`
}

type GovernmentTitlePickerProps = {
  governments: GovernmentOption[]
  selected: GovernmentOption | null
  onSelect: (government: GovernmentOption) => void
  disabled?: boolean
  id?: string
}

/** Clickable government title that opens a term list (homepage typography). */
export function GovernmentTitlePicker({
  governments,
  selected,
  onSelect,
  disabled = false,
  id,
}: GovernmentTitlePickerProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const headingId = id ?? 'government-title'

  useEffect(() => {
    if (!open) return
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className={`hm-gov-pick${open ? ' is-open' : ''}`}>
      <button
        type="button"
        id={headingId}
        className="hm-gov-pick__btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled || governments.length === 0}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{formatGovernmentHeading(selected)}</span>
        <i aria-hidden="true" />
      </button>
      {open ? (
        <ul id={listId} className="hm-gov-pick__list" role="listbox" aria-labelledby={headingId}>
          {governments.map((government) => {
            const on = selected?.id === government.id
            return (
              <li key={government.id} role="option" aria-selected={on}>
                <button
                  type="button"
                  className={on ? 'is-on' : undefined}
                  onClick={() => {
                    onSelect(government)
                    setOpen(false)
                  }}
                >
                  <span>{formatGovernmentHeading(government)}</span>
                  <small>{formatGovernmentLabel(government)}</small>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}