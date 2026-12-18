import { Router } from 'express'
import { type Db } from 'mongodb'
import { z } from 'zod'

export const productInput = z.object({
  slug: z.string().max(90).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(40),
  description: z.string().trim().max(1500),
  priceCents: z.number().int().min(50).max(10000000),
  imageUrl: z.string().url().startsWith('https://').max(2048),
  active: z.boolean()
})
export type Product = z.infer<typeof productInput>

export async function catalog(db: Db) {
  const products = db.collection<Product>('products')
  await products.createIndex({ slug: 1 }, { unique: true })
  await products.createIndex({ active: 1, category: 1 })
  const router = Router()
  router.get('/', async (req, res) => {
    const category = productInput.shape.category.optional().parse(req.query.category)
    const filter = category ? { active: true, category } : { active: true }
    res.json(await products.find(filter).sort({ name: 1 }).toArray())
  })
  router.get('/categories', async (_req, res) => {
    res.json((await products.distinct('category', { active: true })).sort())
  })
  router.get('/:slug', async (req, res) => {
    const product = await products.findOne({ slug: req.params.slug, active: true })
    if (!product) return void res.status(404).json({ error: 'Product unavailable' })
    res.json(product)
  })
  return router
}

export async function seed(db: Db) {
  const samples = [
    ['Studio 01', 'Audio', 14900, '1505740420928-5e560c06d30e', 'Over-ear headphones with cushioned pads and a folding headband.'],
    ['Field Watch', 'Watches', 8900, '1524805444758-089113d48a6d', 'A slim analogue dial with a soft everyday strap.'],
    ['Transit Pack', 'Bags', 7200, '1553062407-98eeb64c6a62', 'A day pack with a laptop sleeve and two quick-access pockets.'],
    ['Track Runner', 'Footwear', 11500, '1542291026-7eec264c27ff', 'A lightweight trainer with a flexible sole and breathable upper.'],
    ['Pocket Camera', 'Cameras', 34900, '1516035069371-29a1b244cc32', 'Compact digital camera for travel and street photography.'],
    ['Mono Speaker', 'Audio', 5900, '1608043152269-423dbba4e7e1', 'A portable wireless speaker with tactile volume controls.']
  ] as const
  for (const [name, category, priceCents, photo, description] of samples) {
    const slug = name.toLowerCase().replaceAll(' ', '-')
    const imageUrl = 'https://images.unsplash.com/photo-' + photo + '?w=1000&q=85'
    const product = productInput.parse({ name, category, slug, priceCents, imageUrl, description, active: true })
    await db.collection<Product>('products').updateOne({ slug }, { $setOnInsert: product }, { upsert: true })
  }
}
