'use client'

import Link from 'next/link'
import { useEffect, useState, type UIEvent } from 'react'
import type { NewsStripItem } from '../../hooks/useSiteUpdates'

/** True for a `HH:mm` stamp (today) — drawn with the "new" dot like the prototype. */
function isToday(item: NewsStripItem): boolean {
  return Boolean(item.whenLabel && item.whenLabel.includes(':'))
}

function whenText(item: NewsStripItem): string {
  if (!item.whenLabel) return ''
  return item.whenLabel
}

const FEED_SIZE = 10
const ARRIVE_MS = 3000

/** Latest updates on desktop: fixed-height scrolling list under the subtitle. Real `site_updates` rows. */
export function HomeUpdates({ items }: { items: NewsStripItem[] }) {
  // The newest update is held back and slides in 3s after the data arrives.
  const [arrived, setArrived] = useState(false)
  // The bottom fade hints at more updates, so it goes away at the end of the list.
  const [atEnd, setAtEnd] = useState(false)
  const hasItems = items.length > 0
  useEffect(() => {
    if (!hasItems) return
    const t = window.setTimeout(() => setArrived(true), ARRIVE_MS)
    return () => window.clearTimeout(t)
  }, [hasItems])

  const onScroll = (event: UIEvent<HTMLUListElement>) => {
    const el = event.currentTarget
    setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 4)
  }

  if (!hasItems) return null
  const feed = arrived || items.length < 2 ? items.slice(0, FEED_SIZE) : items.slice(1, FEED_SIZE + 1)

  return (
    <section className="hm-feed" aria-label="עדכונים אחרונים">
      <h2>
        <i className="hm-dot" aria-hidden="true" />
        עדכונים אחרונים
      </h2>
      <ul className={atEnd ? 'is-end' : undefined} aria-live="polite" onScroll={onScroll}>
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
  )
}

/** Latest updates on phones: ticker strip under the main chart. */
export function HomeUpdatesStrip({ items }: { items: NewsStripItem[] }) {
  if (items.length === 0) return null
  const ticker = [...items, ...items]

  return (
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
  )
}
