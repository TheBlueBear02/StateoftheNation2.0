'use client'

import Link from 'next/link'
import { HomeHeader } from '../components/home/HomeHeader'
import { SiteFooter } from '../components/SiteFooter'
import { useCurrentTermLabel } from '../hooks/useCurrentTermLabel'
import '../components/home/home.css'
import './NotFoundPage.css'

const SECTIONS = [
  { label: 'מדדי הממשלה', href: '/government/dashboard' },
  { label: 'הכנסת', href: '/knesset' },
  { label: 'ועדות הכנסת', href: '/knesset/committees' },
  { label: 'ממשלת ישראל', href: '/government' },
  { label: 'אודות', href: '/about' },
] as const

export function NotFoundPage() {
  const termLabel = useCurrentTermLabel()

  return (
    <div className="hm hm-404" dir="rtl">
      <div className="hm-topbar" aria-hidden="true" />
      <HomeHeader termLabel={termLabel} />
      <main>
        <section className="hm-404__section" aria-labelledby="not-found-title">
          <div className="hm-wrap">
            <p className="hm-404__code" aria-hidden="true">
              404
            </p>
            <h1 id="not-found-title" className="hm-h1">
              העמוד לא נמצא<span className="hm-h1__dot">.</span>
            </h1>
            <p className="hm-404__text">
              הכתובת שביקשתם אינה קיימת, או שהעמוד הועבר למקום אחר.
            </p>
            <Link href="/" className="hm-404__home">
              חזרה לדף הבית
            </Link>

            <nav className="hm-404__nav" aria-label="עמודים באתר">
              <h2 className="hm-404__nav-title">אולי חיפשתם</h2>
              <ul>
                {SECTIONS.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
