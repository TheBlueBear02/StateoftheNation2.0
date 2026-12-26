'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { useQueryCache } from '../components/QueryProvider'

/** Data older than this is shown at once and refreshed in the background. */
export const DEFAULT_STALE_TIME_MS = 5 * 60 * 1000

export type QueryResult<T> = {
  data: T | undefined
  /** True only while there is nothing to show yet (a background refresh keeps the old data). */
  loading: boolean
  error: string | null
  refetch: () => Promise<void>
}

const noopSubscribe = () => () => {}

/**
 * Read `key` from the shared cache, fetching it with `fetcher` when missing, failed or stale.
 * Pass `key = null` to wait (for example until a parent selection is known).
 *
 * The key must describe everything the fetcher depends on: two calls with the same key
 * share one request and one result.
 */
export function useQuery<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  { staleTimeMs = DEFAULT_STALE_TIME_MS }: { staleTimeMs?: number } = {},
): QueryResult<T> {
  const cache = useQueryCache()

  const subscribe = useCallback(
    (onChange: () => void) => (key ? cache.subscribe(key, onChange) : noopSubscribe()),
    [cache, key],
  )
  const getSnapshot = () => (key ? cache.get(key) : undefined)
  const entry = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  // Latest fetcher without re-running the effect when callers pass a new closure each render.
  const fetcherRef = useRef(fetcher)
  useLayoutEffect(() => {
    fetcherRef.current = fetcher
  })

  useEffect(() => {
    if (key && cache.needsFetch(key, staleTimeMs)) {
      void cache.fetch(key, () => fetcherRef.current())
    }
  }, [cache, key, staleTimeMs])

  const refetch = useCallback(
    () => (key ? cache.fetch(key, () => fetcherRef.current()) : Promise.resolve()),
    [cache, key],
  )

  return {
    data: entry?.data as T | undefined,
    loading: key != null && entry?.data === undefined && entry?.status !== 'error',
    error: entry?.error ?? null,
    refetch,
  }
}
