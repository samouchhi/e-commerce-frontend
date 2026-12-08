import api from './api.js'

const LOCAL_ADDRESSES_KEY = 'mongkol_saved_addresses'
const LOCAL_ID_PREFIX = 'local_'

const currentScopeKey = () => {
  if (typeof localStorage === 'undefined') return 'default'
  try {
    const raw = localStorage.getItem('auth-user')
    const user = raw ? JSON.parse(raw) : null
    if (user?.id) return `user:${user.id}`
    if (user?.email) return `email:${String(user.email).trim().toLowerCase()}`
  } catch {
    // Ignore malformed user storage.
  }
  return 'default'
}

const addressKey = (item) =>
  JSON.stringify([
    String(item?.address ?? '').trim().toLowerCase(),
    String(item?.city ?? '').trim().toLowerCase(),
    String(item?.phone ?? '').replace(/\s+/g, ''),
  ])

const readLocalStore = () => {
  if (typeof localStorage === 'undefined') return {}
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_ADDRESSES_KEY) || '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

const writeLocalStore = (store) => {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(LOCAL_ADDRESSES_KEY, JSON.stringify(store))
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

const getLocalAddresses = () => {
  const list = readLocalStore()[currentScopeKey()]
  return Array.isArray(list) ? list : []
}

const setLocalAddresses = (list) => {
  const store = readLocalStore()
  store[currentScopeKey()] = list
  writeLocalStore(store)
}

export const isLocalAddressId = (id) => String(id ?? '').startsWith(LOCAL_ID_PREFIX)

export const createAddress = async (payload) => {
  const entry = {
    id: `${LOCAL_ID_PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: String(payload?.name ?? '').trim(),
    phone: String(payload?.phone ?? '').trim(),
    address: String(payload?.address ?? '').trim(),
    city: String(payload?.city ?? '').trim(),
    note: String(payload?.note ?? '').trim() || null,
  }
  const key = addressKey(entry)
  const existing = getLocalAddresses().filter((item) => addressKey(item) !== key)
  setLocalAddresses([entry, ...existing])
  return entry
}

export const updateAddress = async (id, payload) => {
  const updated = {
    name: String(payload?.name ?? '').trim(),
    phone: String(payload?.phone ?? '').trim(),
    address: String(payload?.address ?? '').trim(),
    city: String(payload?.city ?? '').trim(),
    note: String(payload?.note ?? '').trim() || null,
  }
  if (isLocalAddressId(id)) {
    const entry = { id: String(id), ...updated }
    const key = addressKey(entry)
    const list = getLocalAddresses()
    const next = []
    let replaced = false
    for (const item of list) {
      if (String(item.id) === String(id)) {
        next.push(entry)
        replaced = true
      } else if (addressKey(item) !== key) {
        next.push(item)
      }
    }
    if (!replaced) next.unshift(entry)
    setLocalAddresses(next)
    return entry
  }
  await api.request(`/api/addresses/${id}`, { method: 'DELETE' })
  return createAddress(updated)
}

export const deleteAddress = async (id) => {
  if (isLocalAddressId(id)) {
    const remaining = getLocalAddresses().filter((item) => String(item.id) !== String(id))
    setLocalAddresses(remaining)
    return
  }
  await api.request(`/api/addresses/${id}`, { method: 'DELETE' })
}

export const getAddresses = async () => {
  const payload = await api.request('/api/addresses')
  const serverAddresses = Array.isArray(payload) ? payload : payload.data
  if (!Array.isArray(serverAddresses)) throw new Error('Invalid address response')

  const serverKeys = new Set(serverAddresses.map(addressKey))
  const localOnly = getLocalAddresses().filter((item) => !serverKeys.has(addressKey(item)))
  const seen = new Set()
  const merged = []
  for (const item of [...localOnly, ...serverAddresses]) {
    const key = addressKey(item)
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(item)
  }
  return merged
}
