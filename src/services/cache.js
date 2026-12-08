export const createCachedFetcher = (fetcher, { ttlMs = 60_000 } = {}) => {
  let hasValue = false
  let cachedValue
  let expiresAt = 0
  let inFlight = null

  const get = ({ force = false } = {}) => {
    const now = Date.now()
    if (!force && hasValue && now < expiresAt) {
      return Promise.resolve(cachedValue)
    }
    if (!force && inFlight) {
      return inFlight
    }

    const request = new Promise((resolve) => resolve(fetcher()))
      .then((result) => {
        cachedValue = result
        hasValue = true
        expiresAt = Date.now() + ttlMs
        return result
      })
      .finally(() => {
        if (inFlight === request) inFlight = null
      })

    inFlight = request
    return request
  }

  get.invalidate = () => {
    hasValue = false
    cachedValue = undefined
    expiresAt = 0
  }

  return get
}

export const createKeyedCache = (fetcher, { ttlMs = 60_000, maxEntries = 200 } = {}) => {
  const entries = new Map()
  const inFlight = new Map()

  const get = (key, ...args) => {
    const cacheKey = String(key)
    const now = Date.now()
    const existing = entries.get(cacheKey)
    if (existing && now < existing.expiresAt) {
      return Promise.resolve(existing.value)
    }
    if (inFlight.has(cacheKey)) {
      return inFlight.get(cacheKey)
    }

    const request = new Promise((resolve) => resolve(fetcher(...args)))
      .then((value) => {
        if (entries.size >= maxEntries) {
          const oldestKey = entries.keys().next().value
          if (oldestKey !== undefined) entries.delete(oldestKey)
        }
        entries.set(cacheKey, { value, expiresAt: Date.now() + ttlMs })
        return value
      })
      .finally(() => {
        if (inFlight.get(cacheKey) === request) inFlight.delete(cacheKey)
      })

    inFlight.set(cacheKey, request)
    return request
  }

  get.invalidate = (key) => {
    if (key === undefined) entries.clear()
    else entries.delete(String(key))
  }

  return get
}

export const createConcurrencyQueue = (maxConcurrent = 4) => {
  let active = 0
  const queue = []

  const runNext = () => {
    if (active >= maxConcurrent || !queue.length) return
    const { task, resolve, reject } = queue.shift()
    active += 1
    Promise.resolve()
      .then(task)
      .then(resolve, reject)
      .finally(() => {
        active -= 1
        runNext()
      })
  }

  return (task) =>
    new Promise((resolve, reject) => {
      queue.push({ task, resolve, reject })
      runNext()
    })
}
