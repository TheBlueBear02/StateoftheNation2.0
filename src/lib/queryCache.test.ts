import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { QueryCache } from './queryCache.ts'

describe('QueryCache', () => {
  it('shares one request between callers of the same key', async () => {
    const cache = new QueryCache()
    let calls = 0
    const fetcher = async () => {
      calls += 1
      return [1, 2, 3]
    }
    await Promise.all([cache.fetch('k', fetcher), cache.fetch('k', fetcher)])
    assert.equal(calls, 1)
    assert.deepEqual(cache.get('k')?.data, [1, 2, 3])
    assert.equal(cache.get('k')?.status, 'success')
  })

  it('keeps the last good data when a refetch fails', async () => {
    const cache = new QueryCache()
    await cache.fetch('k', async () => 'first')
    await cache.fetch('k', async () => {
      throw new Error('boom')
    })
    const entry = cache.get('k')
    assert.equal(entry?.status, 'error')
    assert.equal(entry?.data, 'first')
    assert.equal(entry?.error, 'boom')
  })

  it('notifies subscribers of the key only', async () => {
    const cache = new QueryCache()
    const seen: string[] = []
    const unsubscribe = cache.subscribe('a', () => seen.push(cache.get('a')!.status))
    cache.subscribe('b', () => seen.push('wrong key'))
    await cache.fetch('a', async () => 1)
    unsubscribe()
    await cache.fetch('a', async () => 2)
    assert.deepEqual(seen, ['loading', 'success'])
  })

  it('seeds server data without overwriting newer client data', async () => {
    const cache = new QueryCache()
    cache.seed([{ key: 'k', data: 'server', updatedAt: 100 }])
    assert.equal(cache.get('k')?.data, 'server')
    cache.seed([{ key: 'k', data: 'older', updatedAt: 50 }])
    assert.equal(cache.get('k')?.data, 'server')
    await cache.fetch('k', async () => 'client')
    cache.seed([{ key: 'k', data: 'server again', updatedAt: 100 }])
    assert.equal(cache.get('k')?.data, 'client')
  })

  it('decides when a key needs fetching', () => {
    const cache = new QueryCache()
    assert.equal(cache.needsFetch('k', 1000), true)
    cache.seed([{ key: 'k', data: 1, updatedAt: 10_000 }])
    assert.equal(cache.needsFetch('k', 1000, 10_500), false)
    assert.equal(cache.needsFetch('k', 1000, 11_001), true)
  })
})
