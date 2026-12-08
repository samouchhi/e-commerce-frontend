import api from './api'
import { createCachedFetcher } from './cache'

export const getCategories = createCachedFetcher(
  async () => {
    const payload = await api.request('/api/categories')
    return Array.isArray(payload) ? payload : payload.data || []
  },
  { ttlMs: 300_000 },
)
