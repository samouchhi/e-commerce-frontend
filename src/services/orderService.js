import api from './api'

const GUEST_TOKENS_KEY = 'mongkol_guest_order_tokens'
const GUEST_ORDERS_KEY = 'mongkol_guest_orders'
const LEGACY_PENDING_ORDER_KEY = 'mongkol_pending_order'
const LEGACY_PENDING_ORDER_TTL_MS = 2 * 60 * 1000
const MAX_GUEST_ORDERS = 50

const normalizeStatus = (status) =>
  String((typeof status === 'object' ? status?.value || status?.name : status) || '')
    .trim()
    .toLowerCase()

const readGuestTokens = () => {
  try {
    const raw = localStorage.getItem(GUEST_TOKENS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

const saveGuestOrderToken = (orderId, token) => {
  if (!orderId || typeof token !== 'string' || !token) return
  try {
    const tokens = readGuestTokens()
    tokens[String(orderId)] = token
    localStorage.setItem(GUEST_TOKENS_KEY, JSON.stringify(tokens))
  } catch {
    // Ignore storage errors.
  }
}

export const getGuestOrderToken = (orderId) => {
  if (!orderId) return ''
  const token = readGuestTokens()[String(orderId)]
  return typeof token === 'string' ? token : ''
}

export const clearGuestOrderToken = (orderId) => {
  if (!orderId) return
  try {
    const tokens = readGuestTokens()
    if (!Object.prototype.hasOwnProperty.call(tokens, String(orderId))) return
    delete tokens[String(orderId)]
    localStorage.setItem(GUEST_TOKENS_KEY, JSON.stringify(tokens))
  } catch {
    // Ignore storage errors.
  }
}

const guestHeadersFor = (orderId) => {
  const token = getGuestOrderToken(orderId)
  return token ? { 'X-Guest-Token': token } : {}
}

export const isPaymentExpired = (order, now = Date.now()) => {
  const rawExpiry = order?.payment_expires_at || order?.expires_at
  if (!rawExpiry) return false
  const timestamp = Date.parse(rawExpiry)
  return Number.isFinite(timestamp) && timestamp <= now
}

export const effectivePaymentStatus = (order, now = Date.now()) => {
  const status = normalizeStatus(order?.payment_status)
  if (status === 'pending' && isPaymentExpired(order, now)) return 'expired'
  return status
}

const readStoredGuestOrders = () => {
  try {
    const raw = localStorage.getItem(GUEST_ORDERS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.id != null) : []
  } catch {
    return []
  }
}

const writeStoredGuestOrders = (orders) => {
  try {
    localStorage.setItem(GUEST_ORDERS_KEY, JSON.stringify(orders.slice(0, MAX_GUEST_ORDERS)))
  } catch {
    // Ignore storage errors.
  }
}

const clearLegacyPendingOrder = (orderId) => {
  try {
    const raw = localStorage.getItem(LEGACY_PENDING_ORDER_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (!orderId || !parsed?.id || String(parsed.id) === String(orderId)) {
      localStorage.removeItem(LEGACY_PENDING_ORDER_KEY)
    }
  } catch {
    try {
      localStorage.removeItem(LEGACY_PENDING_ORDER_KEY)
    } catch {
      // Ignore storage errors.
    }
  }
}

const readLegacyPendingOrder = () => {
  try {
    const raw = localStorage.getItem(LEGACY_PENDING_ORDER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.id) return null
    const savedAt = Number(parsed.savedAt || 0)
    const createdAt = savedAt > 0 ? new Date(savedAt).toISOString() : new Date().toISOString()
    const expiresAt =
      savedAt > 0 ? new Date(savedAt + LEGACY_PENDING_ORDER_TTL_MS).toISOString() : null
    return {
      id: parsed.id,
      order_number: parsed.order_number || `#${parsed.id}`,
      total_amount: Number(parsed.total_amount || 0),
      subtotal_amount: Number(parsed.subtotal_amount ?? parsed.total_amount ?? 0),
      shipping_cost: parsed.shipping_cost ?? 0,
      logistic: parsed.logistic || '',
      created_at: createdAt,
      payment_status: 'pending',
      shipping_status: 'pending',
      payment_expires_at: expiresAt,
      items: Array.isArray(parsed.items) ? parsed.items : [],
    }
  } catch {
    return null
  }
}

const sanitizeGuestOrder = (order, existing = null) => {
  const id = order?.id ?? existing?.id
  if (!id) return null
  const merged = { ...(existing || {}), ...(order || {}), id }
  delete merged.guest_token

  const paymentStatus = normalizeStatus(merged.payment_status) || 'pending'
  const shippingStatus = normalizeStatus(merged.shipping_status) || 'pending'
  const items = Array.isArray(order?.items) && order.items.length
    ? order.items
    : Array.isArray(existing?.items)
      ? existing.items
      : []

  return {
    id,
    order_number: merged.order_number || `#${id}`,
    created_at: merged.created_at || new Date().toISOString(),
    payment_status: paymentStatus,
    shipping_status: shippingStatus,
    total_amount: Number(merged.total_amount ?? 0),
    subtotal_amount: Number(merged.subtotal_amount ?? merged.total_amount ?? 0),
    shipping_cost: merged.shipping_cost ?? 0,
    logistic: merged.logistic || '',
    payment_expires_at:
      merged.payment_expires_at !== undefined
        ? merged.payment_expires_at
        : (merged.expires_at ?? null),
    items,
  }
}

export const getGuestOrders = (now = Date.now()) => {
  const stored = readStoredGuestOrders()
  const byId = new Map()
  let changed = false

  for (const raw of stored) {
    const order = sanitizeGuestOrder(raw)
    if (!order) continue
    if (order.payment_status === 'pending' && isPaymentExpired(order, now)) {
      order.payment_status = 'expired'
      changed = true
    }
    byId.set(String(order.id), order)
  }

  const legacy = readLegacyPendingOrder()
  if (legacy && !byId.has(String(legacy.id))) {
    if (legacy.payment_status === 'pending' && isPaymentExpired(legacy, now)) {
      legacy.payment_status = 'expired'
    }
    byId.set(String(legacy.id), legacy)
    changed = true
  }

  const list = Array.from(byId.values()).sort((a, b) => {
    const diff = (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)
    if (diff !== 0) return diff
    return Number(b.id || 0) - Number(a.id || 0)
  })

  if (changed) writeStoredGuestOrders(list)
  return list
}

export const saveGuestOrder = (order) => {
  if (!order?.id) return null
  const stored = readStoredGuestOrders()
  const key = String(order.id)
  const index = stored.findIndex((item) => String(item.id) === key)
  const sanitized = sanitizeGuestOrder(order, index >= 0 ? stored[index] : null)
  if (!sanitized) return null
  if (index >= 0) {
    stored[index] = sanitized
  } else {
    stored.unshift(sanitized)
  }
  writeStoredGuestOrders(stored)
  return sanitized
}

export const updateGuestOrder = (orderId, patch) => {
  if (!orderId || !patch || typeof patch !== 'object') return null
  const stored = readStoredGuestOrders()
  const key = String(orderId)
  const index = stored.findIndex((item) => String(item.id) === key)
  if (index < 0) return null
  const updated = sanitizeGuestOrder({ ...stored[index], ...patch, id: stored[index].id }, stored[index])
  if (!updated) return null
  stored[index] = updated
  writeStoredGuestOrders(stored)
  return updated
}

export const getOrders = async () => {
  const payload = await api.request('/api/orders')
  return Array.isArray(payload) ? payload : payload.data || []
}

export const createOrder = async (payload) => {
  const created = await api.request('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const order = created?.data || created
  if (order?.id && typeof order?.guest_token === 'string' && order.guest_token) {
    saveGuestOrderToken(order.id, order.guest_token)
    saveGuestOrder({
      ...payload,
      ...order,
      id: order.id,
      payment_status: order.payment_status || 'pending',
      shipping_status: order.shipping_status || 'pending',
      created_at: order.created_at || new Date().toISOString(),
    })
  }
  return created
}

export const canResumeOrderPayment = (order, now = Date.now()) => {
  if (!order?.id || !Object.prototype.hasOwnProperty.call(order, 'payment_status')) return false
  return effectivePaymentStatus(order, now) === 'pending'
}

export const generateOrderPayment = async (orderId) => {
  let payment
  try {
    payment = await api.request('/api/orders/' + orderId + '/payment', {
      method: 'POST',
      headers: guestHeadersFor(orderId),
    })
  } catch (error) {
    if (
      error?.status === 404 ||
      error?.status === 409 ||
      error?.status === 422 ||
      /expired|not pending/i.test(error?.message || '')
    ) {
      updateGuestOrder(orderId, { payment_status: 'expired' })
      clearGuestOrderToken(orderId)
      clearLegacyPendingOrder(orderId)
    }
    throw error
  }

  if (
    typeof payment.qr_image !== 'string' ||
    !payment.qr_image.startsWith('data:image/png;base64,')
  ) {
    throw new Error('The payment response did not include a valid QR image.')
  }

  if (!Number.isFinite(Date.parse(payment.expires_at))) {
    throw new Error('The payment response did not include a valid QR expiry.')
  }

  updateGuestOrder(orderId, {
    payment_status: 'pending',
    payment_expires_at: payment.expires_at,
    ...(payment.amount != null ? { total_amount: Number(payment.amount) } : {}),
  })

  return payment
}

export const verifyOrderPayment = async (orderId, options = {}) => {
  const result = await api.request('/api/orders/' + orderId + '/verify', {
    ...options,
    headers: {
      ...guestHeadersFor(orderId),
      ...options?.headers,
    },
  })
  const status = normalizeStatus(result?.status)
  if (status === 'paid') {
    updateGuestOrder(orderId, { payment_status: 'paid', payment_expires_at: null })
    clearGuestOrderToken(orderId)
    clearLegacyPendingOrder(orderId)
  } else if (status === 'expired') {
    updateGuestOrder(orderId, { payment_status: 'expired' })
    clearGuestOrderToken(orderId)
    clearLegacyPendingOrder(orderId)
  } else if (status === 'pending' && result?.expires_at) {
    updateGuestOrder(orderId, { payment_status: 'pending', payment_expires_at: result.expires_at })
  }
  return result
}
