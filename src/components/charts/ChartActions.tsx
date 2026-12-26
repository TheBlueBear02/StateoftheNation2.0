'use client'

import './charts.css'

/** Public page of the Knesset data service, where people, offices and factions come from. */
export const KNESSET_DATA_URL = 'https://main.knesset.gov.il/activity/info/pages/databases.aspx'
/** Budget Key, where every office budget comes from. */
export const BUDGET_KEY_URL = 'https://next.obudget.org/'

type ChartActionsProps = {
  /** Chart name, for screen readers. */
  title: string
  /** Where the numbers come from; no source button without it. */
  source?: string | null
  /** Opens the enlarged chart; no expand button without it. */
  onExpand?: () => void
  /** Shares the chart; without it the share button does nothing yet. */
  onShare?: () => void
}

/** The button row every chart carries: source, share, expand. */
export function ChartActions({ title, source, onExpand, onShare }: ChartActionsProps) {
  return (
    <div className="chf-actions">
      {source ? (
        <a
          className="chp-iconbtn chf-source"
          href={source}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`מקור הנתונים: ${title}`}
        >
          מקור
        </a>
      ) : null}
      {/* Charts that pass no onShare keep a look-only button for now. */}
      <button
        type="button"
        className="chp-iconbtn"
        aria-label={`שיתוף הגרף: ${title}`}
        title="שיתוף"
        onClick={onShare}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="M8.59 13.51 15.42 17.49" />
          <path d="M15.41 6.51 8.59 10.49" />
        </svg>
      </button>
      {onExpand ? (
        <button
          type="button"
          className="chp-iconbtn"
          aria-haspopup="dialog"
          aria-label={`הרחב גרף: ${title}`}
          title="הרחבה"
          onClick={onExpand}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
          </svg>
        </button>
      ) : null}
    </div>
  )
}
