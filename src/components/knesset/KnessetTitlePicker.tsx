'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { formatKnessetTitle } from '../../hooks/useKnessetList'
import type { KnessetOption } from '../../lib/supabase'

/** Years of a term, e.g. "2022–2026" or "2026–היום". */
function formatKnessetYears(term: KnessetOption): string {
  const startYear = term.startDate ? new Date(term.startDate).getFullYear() : '?'
  const endYear = term.endDate ? new Date(term.endDate).getFullYear() : 'היום'
  return `${startYear}–${endYear}`
}

type KnessetTitlePickerProps = {
  knessets: KnessetOption[]
  selected: KnessetOption | null
  onSelect: (term: KnessetOption) => void
  disabled?: boolean
  id?: string
}

/**
 * Clickable Knesset title that opens a term list.
 * Same look as GovernmentTitlePicker: reuses its `hm-gov-pick` styles.
 */
export function KnessetTitlePicker({
  knessets,
  selected,
  onSelect,
  disabled = false,
  id,
}: KnessetTitlePickerProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const headingId = id ?? 'knesset-title'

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
        disabled={disabled || knessets.length === 0}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{selected ? formatKnessetTitle(selected) : 'הכנסת'}</span>
        <i aria-hidden="true" />
      </button>
      {open ? (
        <ul id={listId} className="hm-gov-pick__list" role="listbox" aria-labelledby={headingId}>
          {knessets.map((term) => {
            const on = selected?.id === term.id
            return (
              <li key={term.id} role="option" aria-selected={on}>
                <button
                  type="button"
                  className={on ? 'is-on' : undefined}
                  onClick={() => {
                    onSelect(term)
                    setOpen(false)
                  }}
                >
                  <span>{formatKnessetTitle(term)}</span>
                  <small>{formatKnessetYears(term)}</small>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
