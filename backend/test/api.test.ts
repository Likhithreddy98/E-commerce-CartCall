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
  const app = await createApp(client.db())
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
  assert.equal((await fetch(base + '/api/missing')).status, 404)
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
