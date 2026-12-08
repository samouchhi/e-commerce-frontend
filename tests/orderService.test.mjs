import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createContext, SourceTextModule } from 'node:vm'

async function loadOrderService(response) {
  const requests = []
  const context = createContext({
    fetch: async (url, options) => {
      requests.push({ url, options })
      return response
    },
    localStorage: { getItem: () => 'customer-test-token' },
  })
  const api = new SourceTextModule(
    await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8'),
    {
      context,
      initializeImportMeta: (meta) => {
        meta.env = { VITE_API_URL: 'https://api.example.test' }
      },
    },
  )
  const orders = new SourceTextModule(
    await readFile(new URL('../src/services/orderService.js', import.meta.url), 'utf8'),
    { context },
  )
  await api.link(() => {})
  await orders.link(() => api)
  await orders.evaluate()
  return { service: orders.namespace, requests }
}

test('payment service reads the ABA PNG from JSON and sends customer authentication', async () => {
  const image = 'data:image/png;base64,aGVsbG8='
  const { service, requests } = await loadOrderService(
    Response.json({
      expires_at: '2026-09-10T16:00:00+07:00',
      order_id: 76,
      amount: '0.20',
      qr_image: image,
      status: 'pending',
    }),
  )

  assert.equal((await service.generateOrderPayment(76)).qr_image, image)
  assert.equal(requests[0].url, 'https://api.example.test/api/orders/76/payment')
  assert.equal(requests[0].options.method, 'POST')
  assert.equal(requests[0].options.headers.Accept, 'application/json')
  assert.equal(requests[0].options.headers.Authorization, 'Bearer customer-test-token')
})

test('payment service preserves expired-payment error details', async () => {
  const { service } = await loadOrderService(
    Response.json({ message: 'QR expired.' }, { status: 409 }),
  )
  await assert.rejects(
    service.generateOrderPayment(76),
    (error) => error.message === 'QR expired.' && error.status === 409,
  )
})

test('payment service rejects missing images rather than displaying the raw payload as an image', async () => {
  const { service } = await loadOrderService(Response.json({ qr_string: '000201' }))
  await assert.rejects(service.generateOrderPayment(76), /did not include a valid QR image/)
})

test('verification reads the backend payment status', async () => {
  const { service, requests } = await loadOrderService(
    Response.json({ success: true, status: 'paid' }),
  )
  const controller = new AbortController()
  const payment = await service.verifyOrderPayment(76, { signal: controller.signal })
  assert.equal(requests[0].options.signal, controller.signal)
  assert.equal(payment.status, 'paid')
  assert.equal(requests[0].url, 'https://api.example.test/api/orders/76/verify')
})

test('payment service rejects invalid expiry before starting a countdown', async () => {
  const { service } = await loadOrderService(
    Response.json({ qr_image: 'data:image/png;base64,test', expires_at: 'not-a-date' }),
  )
  await assert.rejects(service.generateOrderPayment(76), /did not include a valid QR expiry/)
})

test('payment can resume only when the backend returned a pending payment status', async () => {
  const { service } = await loadOrderService(Response.json({}))

  assert.equal(service.canResumeOrderPayment({ id: 76, payment_status: 'pending' }), true)
  assert.equal(
    service.canResumeOrderPayment({ id: 76, payment_status: { value: 'pending' } }),
    true,
  )
  assert.equal(service.canResumeOrderPayment({ id: 76, payment_status: 'paid' }), false)
  assert.equal(service.canResumeOrderPayment({ id: 76 }), false)
  assert.equal(service.canResumeOrderPayment({ payment_status: 'pending' }), false)
})

test('guest checkout stores the returned guest token and sends it for payment and verification', async () => {
  const storage = new Map()
  const requests = []
  const responses = [
    Response.json({ data: { id: 91, order_number: 'ORD-GUEST1', guest_token: 'guest-secret-token' } }),
    Response.json({
      expires_at: '2026-09-10T16:00:00+07:00',
      order_id: 91,
      amount: '15.00',
      qr_image: 'data:image/png;base64,aGVsbG8=',
      status: 'pending',
    }),
    Response.json({ success: true, status: 'paid' }),
  ]
  const context = createContext({
    fetch: async (url, options) => {
      requests.push({ url, options })
      return responses.shift()
    },
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
  })
  const api = new SourceTextModule(
    await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8'),
    {
      context,
      initializeImportMeta: (meta) => {
        meta.env = { VITE_API_URL: 'https://api.example.test' }
      },
    },
  )
  const orders = new SourceTextModule(
    await readFile(new URL('../src/services/orderService.js', import.meta.url), 'utf8'),
    { context },
  )
  await api.link(() => {})
  await orders.link(() => api)
  await orders.evaluate()

  const service = orders.namespace
  await service.createOrder({ name: 'Guest', items: [] })
  assert.equal(service.getGuestOrderToken(91), 'guest-secret-token')

  await service.generateOrderPayment(91)
  assert.equal(requests[1].options.headers['X-Guest-Token'], 'guest-secret-token')
  assert.equal(requests[1].options.headers.Authorization, undefined)

  await service.verifyOrderPayment(91)
  assert.equal(requests[2].options.headers['X-Guest-Token'], 'guest-secret-token')
  assert.equal(service.getGuestOrderToken(91), '')

  const stored = service.getGuestOrders()
  assert.equal(stored.length, 1)
  assert.equal(stored[0].id, 91)
  assert.equal(stored[0].payment_status, 'paid')
  assert.equal(stored[0].guest_token, undefined)
})

test('pending guest orders remain resumable until expiry and transition to expired after deadline', async () => {
  const storage = new Map()
  const expiresAt = '2026-09-10T16:15:00Z'
  const beforeExpiry = Date.parse('2026-09-10T16:05:00Z')
  const afterExpiry = Date.parse('2026-09-10T16:16:00Z')
  const responses = [
    Response.json({
      data: {
        id: 105,
        order_number: 'ORD-PENDING1',
        total_amount: 24.5,
        guest_token: 'guest-pending-token',
      },
    }),
    Response.json({
      expires_at: expiresAt,
      order_id: 105,
      amount: '24.50',
      qr_image: 'data:image/png;base64,aGVsbG8=',
      status: 'pending',
    }),
  ]
  const context = createContext({
    fetch: async () => responses.shift(),
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
  })
  const api = new SourceTextModule(
    await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8'),
    {
      context,
      initializeImportMeta: (meta) => {
        meta.env = { VITE_API_URL: 'https://api.example.test' }
      },
    },
  )
  const orders = new SourceTextModule(
    await readFile(new URL('../src/services/orderService.js', import.meta.url), 'utf8'),
    { context },
  )
  await api.link(() => {})
  await orders.link(() => api)
  await orders.evaluate()

  const service = orders.namespace
  await service.createOrder({ name: 'Guest', total_amount: 24.5, items: [] })
  await service.generateOrderPayment(105)

  const beforeOrders = service.getGuestOrders(beforeExpiry)
  assert.equal(beforeOrders.length, 1)
  assert.equal(beforeOrders[0].payment_status, 'pending')
  assert.equal(beforeOrders[0].payment_expires_at, expiresAt)
  assert.equal(service.effectivePaymentStatus(beforeOrders[0], beforeExpiry), 'pending')
  assert.equal(service.canResumeOrderPayment(beforeOrders[0], beforeExpiry), true)

  assert.equal(service.effectivePaymentStatus(beforeOrders[0], afterExpiry), 'expired')
  assert.equal(service.canResumeOrderPayment(beforeOrders[0], afterExpiry), false)

  const afterOrders = service.getGuestOrders(afterExpiry)
  assert.equal(afterOrders[0].payment_status, 'expired')
})

test('expired payment responses and legacy pending orders are surfaced in guest orders', async () => {
  const storage = new Map()
  const savedAt = Date.parse('2026-09-10T10:00:00Z')
  storage.set(
    'mongkol_pending_order',
    JSON.stringify({
      id: 88,
      order_number: 'ORD-LEGACY',
      total_amount: 12,
      savedAt,
    }),
  )
  const context = createContext({
    fetch: async () => Response.json({ message: 'QR expired.' }, { status: 409 }),
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
  })
  const api = new SourceTextModule(
    await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8'),
    {
      context,
      initializeImportMeta: (meta) => {
        meta.env = { VITE_API_URL: 'https://api.example.test' }
      },
    },
  )
  const orders = new SourceTextModule(
    await readFile(new URL('../src/services/orderService.js', import.meta.url), 'utf8'),
    { context },
  )
  await api.link(() => {})
  await orders.link(() => api)
  await orders.evaluate()

  const service = orders.namespace
  const listBefore = service.getGuestOrders(savedAt + 60 * 1000)
  assert.equal(listBefore.length, 1)
  assert.equal(listBefore[0].id, 88)
  assert.equal(listBefore[0].payment_status, 'pending')

  const listAfterTtl = service.getGuestOrders(savedAt + 2 * 60 * 1000 + 1000)
  assert.equal(listAfterTtl[0].payment_status, 'expired')

  await assert.rejects(service.generateOrderPayment(88), (error) => error.status === 409)
  assert.equal(storage.has('mongkol_pending_order'), false)
  const listAfter = service.getGuestOrders(savedAt + 60 * 1000)
  assert.equal(listAfter[0].payment_status, 'expired')
  assert.equal(service.canResumeOrderPayment(listAfter[0], savedAt + 60 * 1000), false)
})

test('422 non-pending payment error clears cached pending order and marks guest order expired', async () => {
  const storage = new Map()
  const savedAt = Date.parse('2026-09-10T10:00:00Z')
  storage.set(
    'mongkol_pending_order',
    JSON.stringify({
      id: 60024,
      order_number: 'ORD-SXZVCC',
      total_amount: 0.1,
      savedAt,
    }),
  )
  const context = createContext({
    fetch: async () =>
      Response.json({ message: 'Order is not pending payment.' }, { status: 422 }),
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
  })
  const api = new SourceTextModule(
    await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8'),
    {
      context,
      initializeImportMeta: (meta) => {
        meta.env = { VITE_API_URL: 'https://api.example.test' }
      },
    },
  )
  const orders = new SourceTextModule(
    await readFile(new URL('../src/services/orderService.js', import.meta.url), 'utf8'),
    { context },
  )
  await api.link(() => {})
  await orders.link(() => api)
  await orders.evaluate()

  const service = orders.namespace
  service.saveGuestOrder({
    id: 60024,
    order_number: 'ORD-SXZVCC',
    payment_status: 'pending',
  })

  await assert.rejects(
    service.generateOrderPayment(60024),
    (error) => error.status === 422 && error.message === 'Order is not pending payment.',
  )
  assert.equal(storage.has('mongkol_pending_order'), false)
  assert.equal(service.getGuestOrders(savedAt + 30 * 1000)[0].payment_status, 'expired')
})
