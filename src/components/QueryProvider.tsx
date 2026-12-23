'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import { QueryCache, type DehydratedQuery } from '../lib/queryCache'

const QueryCacheContext = createContext<QueryCache | null>(null)

/** One cache for the whole browser session, so data survives page navigation. */
let browserCache: QueryCache | null = null

function createCache(): QueryCache {
  // On the server every request renders with its own cache: data must never leak between visitors.
  if (typeof window === 'undefined') return new QueryCache()
  browserCache ??= new QueryCache()
  return browserCache
}

/** Mounted once in the root layout. */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [cache] = useState(createCache)
  return <QueryCacheContext.Provider value={cache}>{children}</QueryCacheContext.Provider>
}

export function useQueryCache(): QueryCache {
  const cache = useContext(QueryCacheContext)
  if (!cache) throw new Error('useQueryCache must be used inside <QueryProvider>')
  return cache
}

/**
 * Puts data a server page already fetched into the cache before its children render,
 * so they show it on the first paint (and in the HTML) instead of a loading state.
 */
export function HydrateQueries({
  queries,
  children,
}: {
  queries: readonly DehydratedQuery[]
  children: ReactNode
}) {
  const cache = useQueryCache()
  // Seeding is idempotent and never replaces newer data, so doing it during render is safe.
  cache.seed(queries)
  return <>{children}</>
}
