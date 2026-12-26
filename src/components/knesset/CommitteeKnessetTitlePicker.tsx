'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { CommitteeKnessetOption } from '../../lib/committeeKnessetOptions'

type CommitteeKnessetTitlePickerProps = {
  options: CommitteeKnessetOption[]
  selected: CommitteeKnessetOption | null
  onSelect: (knessetNumber: number) => void
  disabled?: boolean
  id?: string
}

function formatTitle(option: CommitteeKnessetOption | null): string {
  return option ? `ועדות הכנסת ה־${option.knessetNumber}` : 'ועדות הכנסת'
}

/**
 * Page title of /knesset/committees that opens the list of Knesset terms
 * with committees. Same look as KnessetTitlePicker (`hm-gov-pick` styles).
 */
export function CommitteeKnessetTitlePicker({
  options,
  selected,
  onSelect,
  disabled = false,
  id,
}: CommitteeKnessetTitlePickerProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const headingId = id ?? 'committees-title'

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
      <h1 className="committees-page__title">
        <button
          type="button"
          id={headingId}
          className="hm-gov-pick__btn"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${formatTitle(selected)}, בחירת כנסת`}
          disabled={disabled || options.length < 2}
          onClick={() => setOpen((v) => !v)}
        >
          <span>{formatTitle(selected)}</span>
          {options.length > 1 ? <i aria-hidden="true" /> : null}
        </button>
      </h1>
      {open ? (
        <ul id={listId} className="hm-gov-pick__list" role="listbox" aria-labelledby={headingId}>
          {options.map((option) => {
            const on = selected?.id === option.id
            return (
              <li key={option.id} role="option" aria-selected={on}>
                <button
                  type="button"
                  className={on ? 'is-on' : undefined}
                  onClick={() => {
                    onSelect(option.knessetNumber)
                    setOpen(false)
                  }}
                >
                  <span>{option.label}</span>
                  {option.isCurrent ? <small>הכנסת הנוכחית</small> : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
