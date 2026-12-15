'use client'

import Link from 'next/link'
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
export function HomeUpdates({ items }: { items: NewsStripItem[] }) {
  if (items.length === 0) return null
  const feed = items.slice(0, 3)
  const ticker = [...items, ...items]

  return (
    <>
      <section className="hm-feed" aria-label="עדכונים אחרונים">
        <h2>
          <i className="hm-dot" aria-hidden="true" />
          עדכונים אחרונים
        </h2>
        <ul>
          {feed.map((item) => (
            <li key={item.key} className={isToday(item) ? 'is-new' : undefined}>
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
