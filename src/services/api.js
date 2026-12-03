const apiUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export const assetUrl = (path) => {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return `${apiUrl}/${path.replace(/^\/+/, '')}`
}

const request = async (path, options = {}) => {
  const token = localStorage.getItem('auth-token')
  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body && !(typeof FormData !== 'undefined' && options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  if (response.status === 204) return null
  const contentType = response.headers.get('content-type') || ''
  const responseBody = contentType.includes('application/json')
    ? await response.json()
    : await response.text()

  if (!response.ok) {
    const error = new Error(
      typeof responseBody === 'string'
        ? responseBody
        : responseBody.message || `Request failed with status ${response.status}`,
    )
    // A late failure from an old token must not clear a newly signed-in session.
    if (
      response.status === 401 &&
      token &&
      localStorage.getItem('auth-token') === token &&
      !['/api/login', '/api/register', '/api/verify-otp', '/api/reset-password'].includes(path)
    ) {
      localStorage.removeItem('auth-token')
      localStorage.removeItem('auth-user')
      window.dispatchEvent(new Event('auth-updated'))
    }
    error.status = response.status
    error.details = typeof responseBody === 'string' ? null : responseBody
    throw error
  }

  if (typeof responseBody === 'string') {
    throw new Error(`Expected JSON from ${path}, received: ${responseBody.slice(0, 200)}`)
  }

  return responseBody
}

export default { request }
