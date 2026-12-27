'use client'

import { useEffect, useState } from 'react'
import { useQuery } from '../hooks/useQuery'
import { dataFreshnessKey, fetchLastSync, type FreshPipeline } from '../lib/queries/dataFreshness'
import { hebrewAgo } from '../lib/relativeTime'
import './data-freshness.css'

const dateFormat = new Intl.DateTimeFormat('he-IL', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone: 'Asia/Jerusalem',
})

/** "עודכן לפני 5 שעות": when the page's data was last synced. Nothing while unknown. */
export function DataFreshness({ pipeline }: { pipeline: FreshPipeline }) {
  const { data: syncedAt } = useQuery(dataFreshnessKey(pipeline), () => fetchLastSync(pipeline))
  // The page is cached, so the server gives the date and the browser turns it into time since.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const timer = window.setInterval(tick, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  if (!syncedAt) return null
  const date = dateFormat.format(new Date(syncedAt))
  return (
    <p className="data-fresh">
      <time dateTime={syncedAt} title={date}>
        עודכן {(now != null && hebrewAgo(syncedAt, now)) || `ב־${date}`}
      </time>
    </p>
  )
}
