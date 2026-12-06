import api from './api'

const MAX_PAGES = 12

const fetchPage = async (page) => {
  const payload = await api.request(`/api/products?page=${page}`)
  const products = (Array.isArray(payload) ? payload : payload.data || []).filter(
    (product) => product.is_active === true,
  )
  return { products, lastPage: Number(payload?.meta?.last_page) || 1 }
}

export const getProducts = async () => {
  const first = await fetchPage(1)
  const remainingPages = Math.min(first.lastPage - 1, MAX_PAGES - 1)
  if (remainingPages < 1) return first.products

  const rest = await Promise.all(
    Array.from({ length: remainingPages }, (_, index) => fetchPage(index + 2)),
  )

  return rest.reduce((products, page) => products.concat(page.products), first.products)
}

export const getProductReviews = async (productId, page = 1) => {
  const payload = await api.request(`/api/products/${productId}/reviews?page=${page}`)
  if (Array.isArray(payload)) {
    return { data: payload, meta: { current_page: 1, last_page: 1, total: payload.length } }
  }
  return {
    data: Array.isArray(payload?.data) ? payload.data : [],
    meta: payload?.meta || { current_page: page, last_page: page },
  }
}

const MAX_RATING_PAGES = 5
const ratingSummaryCache = new Map()

export const getProductRatingSummary = (productId) => {
  if (!productId) return Promise.resolve({ average: 0, count: 0 })
  const key = String(productId)
  if (!ratingSummaryCache.has(key)) {
    const request = (async () => {
      try {
        const first = await getProductReviews(productId, 1)
        const lastPage = Math.min(Number(first.meta?.last_page) || 1, MAX_RATING_PAGES)
        let allReviews = [...first.data]
        if (lastPage > 1) {
          const rest = await Promise.all(
            Array.from({ length: lastPage - 1 }, (_, index) =>
              getProductReviews(productId, index + 2),
            ),
          )
          for (const page of rest) allReviews = allReviews.concat(page.data)
        }
        const ratings = allReviews
          .map((review) => Number(review?.rating))
          .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5)
        const count = ratings.length
          ? Math.max(Number(first.meta?.total) || 0, ratings.length)
          : 0
        const average = ratings.length
          ? Number((ratings.reduce((sum, value) => sum + value, 0) / ratings.length).toFixed(1))
          : 0
        return { average, count }
      } catch {
        ratingSummaryCache.delete(key)
        return { average: 0, count: 0 }
      }
    })()
    ratingSummaryCache.set(key, request)
  }
  return ratingSummaryCache.get(key)
}
