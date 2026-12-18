import assert from 'node:assert/strict'
import { before, after, test } from 'node:test'
import { once } from 'node:events'
import type { Server } from 'node:http'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { MongoClient } from 'mongodb'
import { createApp } from '../src/app.js'

let mongo: MongoMemoryServer
let client: MongoClient
let server: Server
let base: string

before(async () => {
  mongo = await MongoMemoryServer.create()
  client = await MongoClient.connect(mongo.getUri())
  const app = await createApp(client.db(), (req, res, next) => {
    const identity = req.get('x-test-user')
    if (!identity) return void res.status(401).json({ error: 'Unauthorized' })
    res.locals.user = { clerkUserId: identity, role: req.get('x-test-role') || 'customer' }
    next()
  })
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address === 'object')
  base = 'http://127.0.0.1:' + address.port
})

after(async () => {
  server?.close()
  await client?.close()
  await mongo?.stop()
})

test('health pings MongoDB and unknown endpoints return 404', async () => {
  const response = await fetch(base + '/health')
  assert.deepEqual(await response.json(), { status: 'ok' })
  assert.equal((await fetch(base + '/missing')).status, 404)
})

import { seed } from '../src/catalog.js'

test('catalog only shows active products and preserves edits on reseed', async () => {
  const db = client.db()
  await seed(db)
  const products = db.collection('products')
  await products.updateOne({ slug: 'nova-watch' }, { $set: { active: false } })
  await seed(db)
  assert.equal(await products.countDocuments(), 18)
  const url = base + '/api/products'
  assert.equal((await (await fetch(url)).json()).products.length, 17)
  assert.equal((await fetch(url + '/nova-watch')).status, 404)
  assert.equal((await fetch(url + '?category=a&category=b')).status, 400)
  assert.equal((await (await fetch(url + '?category=Audio')).json()).products.length, 3)
})

test('profile requires authentication and unsigned events cannot create users', async () => {
  assert.equal((await fetch(base + '/api/me')).status, 401)
  process.env.CLERK_WEBHOOK_SECRET = 'whsec_dGVzdA=='
  const response = await fetch(base + '/webhooks/clerk', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}'
  })
  assert.equal(response.status, 400)
  assert.equal(await client.db().collection('users').countDocuments(), 0)
})

function api(path: string, method = 'GET', body?: unknown, role = 'customer', user = 'alice') {
  return fetch(base + '/api' + path, {
    method, body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-test-user': user, 'x-test-role': role }
  })
}

test('admin product operations validate roles and preserve partial updates', async () => {
  const path = '/admin/products'
  assert.equal((await api(path)).status, 403)
  const product = { name: 'Lens', category: 'Photo', slug: 'lens', description: '', active: true, priceCents: 900 }
  const create = (body: unknown) => api(path, 'POST', body, 'admin')
  assert.equal((await create({ ...product, priceCents: -1 })).status, 400)
  const response = await create(product)
  assert.equal(response.status, 201)
  const url = path + '/' + (await response.json()).product.id
  assert.equal((await create(product)).status, 409)
  const update = await api(url, 'PATCH', { active: false }, 'admin')
  assert.equal((await update.json()).product.name, 'Lens')
  assert.equal((await api(url, 'DELETE', undefined, 'admin')).status, 200)
  assert.equal((await api(url, 'DELETE', undefined, 'admin')).status, 404)
})

test('only administrators receive a signed ImageKit upload', async () => {
  const path = '/admin/imagekit/auth'
  assert.equal((await api(path)).status, 403)
  process.env.IMAGEKIT_PRIVATE_KEY = 'private_test_only'
  process.env.IMAGEKIT_PUBLIC_KEY = 'public_test_only'
  process.env.IMAGEKIT_URL_ENDPOINT = 'https://ik.imagekit.io/test'
  const response = await api(path, 'GET', undefined, 'admin')
  const auth = await response.json()
  assert.ok(auth.signature && auth.token && auth.expire)
  assert.equal(JSON.stringify(auth).includes('private_test_only'), false)
})

test('checkout rejects malformed, inactive and duplicate items', async () => {
  const checkout = (items: unknown[]) => api('/checkout', 'POST', { items })
  assert.equal((await checkout([])).status, 400)
  for (const slug of ['nova-watch', 'pulse-speaker']) {
    const row = await client.db().collection('products').findOne({ slug })
    const item = { productId: row!._id.toHexString(), quantity: 1 }
    assert.equal((await checkout(slug === 'nova-watch' ? [item] : [item, item])).status, 400)
  }
  assert.equal(await client.db().collection('orders').countDocuments(), 0)
})
