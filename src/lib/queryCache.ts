/**
 * Tiny keyed data cache shared by the data hooks (see `useQuery`).
 *
 * - One request per key at a time: hooks that ask for the same data share it.
 * - Results stay in memory for the browser session, so navigating between pages
 *   reuses them instead of refetching.
 * - Server-rendered pages can seed it (`seed`) so the first render already has data.
 *
 * Pure and framework-free so it can be unit-tested and used on the server.
 */

export type QueryStatus = 'loading' | 'success' | 'error'

export type QueryEntry<T = unknown> = {
  status: QueryStatus
  /** Last good data; kept while a refetch is loading or after it fails. */
  data: T | undefined
  error: string | null
  /** When `data` was fetched (ms since epoch); 0 when there is none yet. */
  updatedAt: number
}

/** A prefetched result passed from a server page to the client cache. */
export type DehydratedQuery = {
  key: string
  data: unknown
  updatedAt: number
}

type Listener = () => void

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return 'שגיאה בטעינת הנתונים'
}

export class QueryCache {
  private readonly entries = new Map<string, QueryEntry>()
  private readonly inflight = new Map<string, Promise<void>>()
  private readonly listeners = new Map<string, Set<Listener>>()

  get(key: string): QueryEntry | undefined {
    return this.entries.get(key)
  }

  subscribe(key: string, listener: Listener): () => void {
    let set = this.listeners.get(key)
    if (!set) {
      set = new Set()
      this.listeners.set(key, set)
    }
    set.add(listener)
    return () => {
      set.delete(listener)
      if (set.size === 0) this.listeners.delete(key)
    }
  }

  /**
   * Store server-fetched results. Never replaces newer data already in the cache.
   * Does not notify subscribers: it runs during render, and readers pick the value
   * up on their next render.
   */
  seed(queries: readonly DehydratedQuery[]): void {
    for (const query of queries) {
      const existing = this.entries.get(query.key)
      if (existing && existing.updatedAt >= query.updatedAt) continue
      this.entries.set(query.key, {
        status: 'success',
        data: query.data,
        error: null,
        updatedAt: query.updatedAt,
      })
    }
  }

  /** True when the key has no usable data, failed, or is older than `staleTimeMs`. */
  needsFetch(key: string, staleTimeMs: number, now = Date.now()): boolean {
    const entry = this.entries.get(key)
    if (!entry) return true
    if (entry.status === 'loading') return false
    if (entry.status === 'error') return true
    return now - entry.updatedAt > staleTimeMs
  }

  /** Run `fetcher` for `key` unless a request for it is already in flight. */
  fetch<T>(key: string, fetcher: () => Promise<T>): Promise<void> {
    const running = this.inflight.get(key)
    if (running) return running

    const previous = this.entries.get(key)
    this.set(key, {
      status: 'loading',
      data: previous?.data,
      error: null,
      updatedAt: previous?.updatedAt ?? 0,
    })

    const request = fetcher()
      .then((data) => {
        this.set(key, { status: 'success', data, error: null, updatedAt: Date.now() })
      })
      .catch((error: unknown) => {
        const current = this.entries.get(key)
        this.set(key, {
          status: 'error',
          data: current?.data,
          error: errorMessage(error),
          updatedAt: current?.updatedAt ?? 0,
        })
      })
      .finally(() => {
        this.inflight.delete(key)
      })

    this.inflight.set(key, request)
    return request
  }

  private set(key: string, entry: QueryEntry): void {
    this.entries.set(key, entry)
    this.listeners.get(key)?.forEach((listener) => listener())
  }
}
