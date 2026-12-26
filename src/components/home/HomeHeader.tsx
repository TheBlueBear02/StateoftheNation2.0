'use client'

import Link from 'next/link'
import { useEffect, useState, type MouseEvent } from 'react'
import { getHeaderDateLabels } from '../../lib/headerDates'
import { HOME_FAQ_HREF, HOME_FAQ_ID } from '../../lib/homeFaq'

const HOME_NAV = [
  { label: 'מדדי הממשלה', href: '/government/dashboard' },
  { label: 'הכנסת', href: '/knesset' },
  { label: 'ממשלת ישראל', href: '/government' },
  { label: 'שאלות ותשובות', href: HOME_FAQ_HREF },
  { label: 'אודות', href: '/about' },
] as const

function scrollToFaq() {
  const el = document.getElementById(HOME_FAQ_ID)
  if (!el) return false
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
  history.replaceState(null, '', HOME_FAQ_HREF)
  return true
}

function onFaqClick(e: MouseEvent<HTMLAnchorElement>, closeDrawer?: () => void) {
  closeDrawer?.()
  if (window.location.pathname !== '/') return
  if (!scrollToFaq()) return
  e.preventDefault()
}

/** `ממשלת ישראל ה38` → `ממשלת ישראל ה־38` (maqaf before ordinal numbers). */
function withMaqaf(label: string): string {
  return label.replace(/ה(\d+)/g, 'ה־$1')
}

/** Homepage navbar (redesign r7): logo, menu, date + term stamp, burger drawer on tablets/phones. */
export function HomeHeader({ termLabel }: { termLabel: string }) {
  const [open, setOpen] = useState(false)
  // Computed after mount so a static prerender never freezes the date.
  const [dates, setDates] = useState<ReturnType<typeof getHeaderDateLabels> | null>(null)

  useEffect(() => {
    setDates(getHeaderDateLabels())
  }, [])

  return (
    <header className="hm-header">
      <div className="hm-wrap">
        <div className="hm-nav">
          <Link className="hm-logo" href="/" aria-label="מצב האומה">
            <img src="/header-logo%203.svg" alt="מצב האומה" width={116} height={38} />
          </Link>
          <ul className="hm-menu">
            {HOME_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={item.href === HOME_FAQ_HREF ? (e) => onFaqClick(e) : undefined}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="hm-stamp">
            {dates ? (
              <time dateTime={dates.isoDate}>
                {dates.hebrewDate} | <span dir="ltr">{dates.civilDate}</span>
              </time>
            ) : (
              <span>&nbsp;</span>
            )}
            <b>{termLabel ? withMaqaf(termLabel) : ' '}</b>
          </div>
          <button
            type="button"
            className="hm-burger"
            aria-label="תפריט"
            aria-expanded={open}
            aria-controls="hm-drawer"
            onClick={() => setOpen((v) => !v)}
          >
            <i />
          </button>
        </div>
      </div>
      <nav id="hm-drawer" className={open ? 'hm-drawer is-open' : 'hm-drawer'} aria-label="תפריט ראשי">
        {HOME_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={(e) => {
              if (item.href === HOME_FAQ_HREF) onFaqClick(e, () => setOpen(false))
              else setOpen(false)
            }}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  )
}
