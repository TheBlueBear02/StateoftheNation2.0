'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import { getHeaderDateLabels } from '../lib/headerDates'

export function SiteHeader() {
  const pathname = usePathname()
  const isHome = pathname === '/'
  const termLabel = useCurrentTermLabel()
  const { civilDate, hebrewDate, isoDate } = getHeaderDateLabels()

  return (
    <header className={isHome ? 'site-header site-header--home' : 'site-header'}>
      <div className="site-header__inner container">
        <Link href="/" className="site-header__logo-link">
          <img
            src="/header-logo%203.svg"
            alt="מצב האומה"
            className="site-logo"
            width={122}
            height={40}
          />
        </Link>
        <div className="site-header__meta">
          <time dateTime={isoDate} className="site-header__date" aria-label="התאריך היום">
            <span>{hebrewDate}</span>
            <span aria-hidden="true">|</span>
            <span dir="ltr">{civilDate}</span>
          </time>
          {termLabel ? <p className="site-header__term">{termLabel}</p> : null}
        </div>
      </div>
    </header>
  )
}
