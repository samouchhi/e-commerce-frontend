import api from './api'
import { createCachedFetcher } from './cache'

export const getSettings = createCachedFetcher(
  async () => {
    const payload = await api.request('/api/settings')
    return payload?.data || payload || {}
  },
  { ttlMs: 300_000 },
)
