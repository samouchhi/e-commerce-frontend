import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createCachedFetcher,
  createConcurrencyQueue,
  createKeyedCache,
} from '../src/services/cache.js'

test('createCachedFetcher deduplicates in-flight calls and caches resolved values', async () => {
  let calls = 0
  let release
  const fetcher = createCachedFetcher(
    () =>
      new Promise((resolve) => {
        calls += 1
        release = () => resolve({ ok: true, calls })
      }),
    { ttlMs: 5_000 },
  )

  const first = fetcher()
  const second = fetcher()
  assert.equal(calls, 1)
  release()

  const [a, b] = await Promise.all([first, second])
  assert.deepEqual(a, { ok: true, calls: 1 })
  assert.deepEqual(b, { ok: true, calls: 1 })

  const third = await fetcher()
  assert.deepEqual(third, { ok: true, calls: 1 })
  assert.equal(calls, 1)

  fetcher.invalidate()
  const fourth = fetcher()
  assert.equal(calls, 2)
  release()
  assert.deepEqual(await fourth, { ok: true, calls: 2 })
})

test('createCachedFetcher does not cache rejected promises', async () => {
  let calls = 0
  const fetcher = createCachedFetcher(async () => {
    calls += 1
    if (calls === 1) throw new Error('network error')
    return 'recovered'
  })

  await assert.rejects(() => fetcher(), /network error/)
  assert.equal(await fetcher(), 'recovered')
  assert.equal(calls, 2)
})

test('createKeyedCache isolates keys and deduplicates concurrent requests per key', async () => {
  let calls = 0
  const cache = createKeyedCache(async (id) => {
    calls += 1
    return `value-${id}-${calls}`
  })

  const [a1, a2, b1] = await Promise.all([cache('a', 'a'), cache('a', 'a'), cache('b', 'b')])
  assert.equal(a1, a2)
  assert.notEqual(a1, b1)
  assert.equal(calls, 2)
})

test('createConcurrencyQueue caps simultaneous in-flight tasks', async () => {
  const enqueue = createConcurrencyQueue(2)
  let active = 0
  let maxActive = 0

  const makeTask = (value) =>
    enqueue(async () => {
      active += 1
      maxActive = Math.max(maxActive, active)
      await new Promise((resolve) => setTimeout(resolve, 10))
      active -= 1
      return value
    })

  const results = await Promise.all([makeTask(1), makeTask(2), makeTask(3), makeTask(4), makeTask(5)])
  assert.deepEqual(results, [1, 2, 3, 4, 5])
  assert.equal(maxActive, 2)
})
