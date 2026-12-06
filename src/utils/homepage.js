import { isOnPromotion } from './pricing.js'
import { availableVariant } from './productDetail.js'

const hasAvailableStock = (product) => (product?.variants || []).some(availableVariant)

const isValidReview = (review) => {
  const rating = Number(review?.rating)
  return Boolean(review?.description?.trim()) && Number.isFinite(rating) && rating >= 1 && rating <= 5
}

export const selectHomepageShowcase = (products = [], categories = []) => {
  const bestSellersAll = products.filter((product) => Boolean(product?.is_best_seller))
  const isBestSellerFallback = bestSellersAll.length === 0
  const bestSellers = (
    isBestSellerFallback ? products.filter(hasAvailableStock) : bestSellersAll
  ).slice(0, 4)

  const seenIds = new Set(bestSellersAll.map((product) => product.id))
  const reviewCandidates = [
    ...bestSellersAll,
    ...products.filter((product) => !seenIds.has(product.id)),
  ].slice(0, 6)

  return {
    categories: categories.slice(0, 4),
    bestSellers,
    isBestSellerFallback,
    promotions: products.filter(isOnPromotion).slice(0, 4),
    reviewCandidates,
  }
}

export const selectHomepageReviews = (reviewBatches = [], { limit = 3 } = {}) => {
  const preferred = []
  const fallback = []

  for (const batch of reviewBatches) {
    const product = batch?.product
    if (!product) continue
    const valid = (batch.reviews || []).filter(isValidReview)
    if (!valid.length) continue

    const topRated = valid.find((review) => Number(review.rating) >= 4)
    if (topRated) {
      preferred.push({ ...topRated, product })
    } else {
      fallback.push({ ...valid[0], product })
    }
  }

  return [...preferred, ...fallback].slice(0, limit)
}

export const maskReviewerName = (name) => {
  const trimmed = String(name || '').trim()
  if (!trimmed) return ''
  return trimmed
    .split(/\s+/)
    .map((word) => {
      const chars = Array.from(word)
      if (chars.length <= 1) return '*'
      if (chars.length === 2) return `${chars[0]}*`
      if (chars.length <= 4) return `${chars[0]}${'*'.repeat(chars.length - 2)}${chars[chars.length - 1]}`
      return `${chars.slice(0, 2).join('')}${'*'.repeat(chars.length - 3)}${chars[chars.length - 1]}`
    })
    .join(' ')
}
