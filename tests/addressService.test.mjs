import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createContext, SourceTextModule } from 'node:vm'

const makeStorage = () => {
  const store = new Map()
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  }
}

async function loadAddressService(fetchImpl) {
  const localStorage = makeStorage()
  localStorage.setItem('auth-token', 'customer-test-token')
  localStorage.setItem('auth-user', JSON.stringify({ id: 7, email: 'shopper@example.com' }))

  const context = createContext({
    fetch: fetchImpl,
    localStorage,
    Headers,
    Response,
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
  const addresses = new SourceTextModule(
    await readFile(new URL('../src/services/addressService.js', import.meta.url), 'utf8'),
    { context },
  )
  await api.link(() => {})
  await addresses.link(() => api)
  await addresses.evaluate()
  return { service: addresses.namespace }
}

test('createAddress saves locally, merges with server addresses, and deletes cleanly', async () => {
  const serverAddresses = [
    {
      id: 42,
      name: 'Saved On Server',
      phone: '012345678',
      address: 'Street 100',
      city: 'Phnom Penh',
      note: null,
    },
  ]
  const deletedServerUrls = []

  const { service } = await loadAddressService(async (url, options = {}) => {
    if (options.method === 'DELETE') {
      deletedServerUrls.push(String(url))
      return new Response(null, { status: 204 })
    }
    return Response.json({ data: serverAddresses })
  })

  const created = await service.createAddress({
    name: 'Home',
    phone: '098765432',
    address: 'House 12, St 271',
    city: 'Phnom Penh',
    note: 'Call on arrival',
  })
  assert.equal(service.isLocalAddressId(created.id), true)
  assert.equal(created.name, 'Home')

  const edited = await service.updateAddress(created.id, {
    name: '098765432',
    phone: '098765432',
    address: 'House 99, St 271',
    city: 'Phnom Penh',
    note: 'Leave at gate',
  })
  assert.equal(edited.id, created.id)
  assert.equal(edited.address, 'House 99, St 271')

  const merged = await service.getAddresses()
  assert.equal(merged.length, 2)
  assert.equal(merged[0].id, created.id)
  assert.equal(merged[0].address, 'House 99, St 271')
  assert.equal(merged[1].id, 42)

  await service.deleteAddress(created.id)
  assert.equal(deletedServerUrls.length, 0)
  const afterLocalDelete = await service.getAddresses()
  assert.deepEqual(
    Array.from(afterLocalDelete, (item) => item.id),
    [42],
  )

  await service.deleteAddress(42)
  assert.equal(deletedServerUrls.length, 1)
  assert.match(deletedServerUrls[0], /\/api\/addresses\/42$/)
})
