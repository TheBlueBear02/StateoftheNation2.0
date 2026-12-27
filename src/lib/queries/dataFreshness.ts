import { db, throwIfError } from './db'

/** The pipelines whose last sync the site shows. */
export type FreshPipeline = 'knesset' | 'knesset-committees'

export const dataFreshnessKey = (pipeline: FreshPipeline) => `data-freshness:${pipeline}`

/** When the pipeline last finished a successful sync (its checks and failed runs do not count). */
export async function fetchLastSync(pipeline: FreshPipeline): Promise<string | null> {
  const { data, error } = await db()
    .from('pipeline_runs')
    .select('finished_at')
    .eq('pipeline', pipeline)
    .eq('status', 'success')
    .like('action', 'sync%')
    .order('finished_at', { ascending: false })
    .limit(1)
  throwIfError(error)
  return (data?.[0]?.finished_at as string | undefined) ?? null
}
