'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { PIPELINES } from '../../content/pipelines'
import { usePipelineRuns, type PipelineRunRow } from '../../hooks/usePipelineRuns'
import { StorageMeter } from './StorageMeter'
import { formatDateTime, timeAgo } from './adminFormat'

/** Which `pipeline_runs.pipeline` values belong to each pipeline card. */
const RUN_KEYS: Record<string, string[]> = {
  knesset: ['knesset', 'knesset-committees'],
  'elections-2026-polls': ['polls'],
  'office-kpis': ['office-kpis'],
}

/** Pipelines that already have their own admin dashboard. */
const DASHBOARDS: Record<string, string> = {
  'office-kpis': '/admin/pipelines/office-kpis',
}

const RUN_STATUS_HE: Record<string, string> = {
  success: 'הצליחה',
  warning: 'הצליחה עם אזהרות',
  error: 'נכשלה',
}

function dotFor(run: PipelineRunRow | undefined) {
  if (!run) return 'adm-dot adm-dot--unknown'
  if (run.status === 'error') return 'adm-dot adm-dot--error'
  if (run.status === 'warning') return 'adm-dot adm-dot--pending'
  return 'adm-dot adm-dot--ok'
}

/** /admin/pipelines: one row per pipeline with its schedule and last run. */
export function PipelinesOverview() {
  const { runs, loading, error } = usePipelineRuns()

  const lastRun = useMemo(() => {
    const map = new Map<string, PipelineRunRow>()
    for (const pipeline of PIPELINES) {
      const keys = RUN_KEYS[pipeline.id] ?? []
      const run = runs.find((r) => keys.includes(r.pipeline))
      if (run) map.set(pipeline.id, run)
    }
    return map
  }, [runs])

  return (
    <>
      <div className="adm-title">
        <div>
          <h1>צינורות נתונים</h1>
          <p>כל הצינורות שמעדכנים את האתר, מתי הם רצים ואיך עברה הריצה האחרונה.</p>
        </div>
      </div>

      {error ? (
        <p className="adm-alert adm-sec" role="alert">
          טעינת היסטוריית הריצות נכשלה: {error}
        </p>
      ) : null}

      <div className="adm-pipes adm-sec">
        {PIPELINES.map((pipeline) => {
          const run = lastRun.get(pipeline.id)
          const dashboard = DASHBOARDS[pipeline.id]
          const hasRuns = (RUN_KEYS[pipeline.id] ?? []).length > 0
          return (
            <article key={pipeline.id} className="adm-pipe">
              <div>
                <h2>
                  <span className={dotFor(run)} aria-hidden="true" />
                  {dashboard ? <Link href={dashboard}>{pipeline.title}</Link> : pipeline.title}
                </h2>
                <p>{pipeline.subtitle}</p>
              </div>
              <div>
                <span className="adm-pipe__k">תזמון</span>
                <span className="adm-pipe__v">{pipeline.schedule?.label ?? 'ידני'}</span>
              </div>
              <div>
                <span className="adm-pipe__k">ריצה אחרונה</span>
                <span className="adm-pipe__v">
                  {loading ? (
                    <span className="adm-skel" style={{ width: 120, height: 14 }} />
                  ) : run ? (
                    <span title={formatDateTime(run.finished_at)}>
                      {timeAgo(run.finished_at)} · {RUN_STATUS_HE[run.status] ?? run.status}
                    </span>
                  ) : hasRuns ? (
                    'אין ריצות רשומות'
                  ) : (
                    'לא נרשמות ריצות'
                  )}
                </span>
              </div>
              <div className="adm-pipe__go">
                {dashboard ? (
                  <Link className="adm-btn adm-btn--blue" href={dashboard}>
                    לוח הבקרה
                  </Link>
                ) : pipeline.editPath ? (
                  <Link className="adm-btn" href={pipeline.editPath}>
                    מסך הפעלה
                  </Link>
                ) : null}
                <Link className="adm-btn adm-btn--quiet" href={pipeline.docsPath}>
                  תיעוד
                </Link>
              </div>
            </article>
          )
        })}
      </div>

      <StorageMeter />
    </>
  )
}
