import api from './api'
import { createCachedFetcher } from './cache'

export const getBanners = createCachedFetcher(
  async () => {
    const payload = await api.request('/api/banners')
    const banners = Array.isArray(payload) ? payload : payload.data || []
    return banners.slice().sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
  },
  { ttlMs: 300_000 },
)
