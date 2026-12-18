import { existsSync } from 'node:fs'
import { MongoClient } from 'mongodb'
import { createApp } from './app.js'

if (existsSync('backend/.env')) process.loadEnvFile('backend/.env')
const uri = process.env.MONGODB_URI
if (!uri) throw new Error('Set MONGODB_URI in backend/.env')
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
await client.connect()
const app = await createApp(client.db())
const port = Number(process.env.PORT ?? 3001)
const server = app.listen(port, () => console.log('CartCall listening on', port))
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => void client.close()))
}
