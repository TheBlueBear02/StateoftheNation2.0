'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { NewsStripItem } from '../../hooks/useSiteUpdates'

/** True for a `HH:mm` stamp (today) — drawn with the "new" dot like the prototype. */
function isToday(item: NewsStripItem): boolean {
  return Boolean(item.whenLabel && item.whenLabel.includes(':'))
}

function whenText(item: NewsStripItem): string {
  if (!item.whenLabel) return ''
  return isToday(item) ? `היום ${item.whenLabel}` : item.whenLabel
}

/** Latest updates: list under the subtitle on desktop, ticker strip on phones. Real `site_updates` rows. */
const FEED_SIZE = 5
const ARRIVE_MS = 3000

export function HomeUpdates({ items }: { items: NewsStripItem[] }) {
  // The newest update is held back and slides in 3s after the data arrives.
  const [arrived, setArrived] = useState(false)
  const hasItems = items.length > 0
  useEffect(() => {
    if (!hasItems) return
    const t = window.setTimeout(() => setArrived(true), ARRIVE_MS)
    return () => window.clearTimeout(t)
  }, [hasItems])

  if (!hasItems) return null
  const feed = arrived || items.length < 2 ? items.slice(0, FEED_SIZE) : items.slice(1, FEED_SIZE + 1)
  const ticker = [...items, ...items]

  return (
    <>
      <section className="hm-feed" aria-label="עדכונים אחרונים">
        <h2>
          <i className="hm-dot" aria-hidden="true" />
          עדכונים אחרונים
        </h2>
        <ul aria-live="polite">
          {feed.map((item, i) => (
            <li
              key={item.key}
              className={
                [isToday(item) ? 'is-new' : '', arrived && i === 0 ? 'is-arriving' : ''].filter(Boolean).join(' ') ||
                undefined
              }
            >
              <time>{whenText(item)}</time>
              <Link href={item.href}>{item.headline}</Link>
            </li>
          ))}
        </ul>
      </section>
      <div className="hm-strip" aria-label="עדכונים אחרונים" role="region">
        <span className="hm-strip__tag">
          <b>
            <i className="hm-dot" aria-hidden="true" />
            עדכונים אחרונים
          </b>
        </span>
        <div className="hm-strip__vp">
          <div className="hm-strip__track">
            {ticker.map((item, i) => (
              <Link
                key={`${item.key}-${i}`}
                className="hm-strip__it"
                href={item.href}
                aria-hidden={i >= items.length ? true : undefined}
                tabIndex={i >= items.length ? -1 : undefined}
              >
                {item.whenLabel ? (
                  <>
                    <time>{whenText(item)}</time>
                    <i aria-hidden="true">|</i>
                  </>
                ) : null}
                {item.headline}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
