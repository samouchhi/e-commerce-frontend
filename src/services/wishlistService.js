const WISHLIST_KEY = 'mongkol_wishlist'

const readIds = () => {
  try {
    const raw = localStorage.getItem(WISHLIST_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : []
  } catch {
    return []
  }
}

const writeIds = (ids) => {
  try {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify([...new Set(ids)]))
  } catch {
    // Ignore storage quota errors in private browsing.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('wishlist-updated'))
  }
}

export const getWishlist = () => readIds()

export const isWishlisted = (productId) => readIds().includes(Number(productId))

export const toggleWishlist = (productId) => {
  const id = Number(productId)
  if (!Number.isFinite(id)) return false
  const ids = readIds()
  const exists = ids.includes(id)
  writeIds(exists ? ids.filter((item) => item !== id) : [...ids, id])
  return !exists
}
