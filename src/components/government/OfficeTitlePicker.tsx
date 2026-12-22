'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import type { GovernmentOfficeGroup } from '../../lib/governmentStructure'

type OfficeTitlePickerProps = {
  officeName: string
  officeId: number
  /** Offices of the same government. */
  offices: GovernmentOfficeGroup[]
}

/** Office name as the page title; opens the other offices of the same government. */
export function OfficeTitlePicker({ officeName, officeId, offices }: OfficeTitlePickerProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    setOpen(false)
  }, [officeId])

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
    <div ref={rootRef} className={`hm-gov-pick hm-office-pick${open ? ' is-open' : ''}`}>
      <h1 className="hm-office-pick__h">
        <button
          type="button"
          className="hm-gov-pick__btn"
          aria-expanded={open}
          aria-controls={listId}
          disabled={offices.length === 0}
          onClick={() => setOpen((value) => !value)}
        >
          <span>{officeName}</span>
          <i aria-hidden="true" />
        </button>
      </h1>
      {open ? (
        <nav id={listId} className="hm-gov-pick__list" aria-label="משרדים באותה ממשלה">
          {offices.map((group) =>
            group.officeId == null ? null : (
              <Link
                key={group.officeId}
                href={`/government/${group.officeId}`}
                className={group.officeId === officeId ? 'is-on' : undefined}
                aria-current={group.officeId === officeId ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                <span>{group.officeName}</span>
                <small>{(group.ministers[0] ?? group.deputies[0])?.fullName}</small>
              </Link>
            ),
          )}
        </nav>
      ) : null}
    </div>
  )
}
