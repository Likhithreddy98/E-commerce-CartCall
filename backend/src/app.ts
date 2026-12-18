import { catalog } from './catalog.js'
import express, { type ErrorRequestHandler } from 'express'
import type { Db } from 'mongodb'
import { ZodError } from 'zod'

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Invalid input', fields: error.flatten().fieldErrors })
    return
  }
  if (error.status === 400 || error.status === 413) {
    res.status(error.status).json({ error: 'Invalid request body' })
    return
  }
  console.error(error.name)
  res.status(500).json({ error: 'Unable to complete request' })
}

export async function createApp(db: Db) {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '100kb' }))
  app.use('/api/products', await catalog(db))
  app.get('/health', async (_req, res) => {
    await db.command({ ping: 1 })
    res.json({ status: 'ok' })
  })
  app.use((_req, res) => res.status(404).json({ error: 'Route not found' }))
  app.use(handleError)
  return app
}
