import { CATALOG } from "./samples.js";
import { Router } from "express";
import { type Db } from "mongodb";
import { z } from "zod";

export const productInput = z.object({
  slug: z
    .string()
    .max(90)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(40),
  description: z.string().trim().max(1500),
  priceCents: z.number().int().min(1).max(10000000),
  imageUrl: z.string().url().startsWith("https://").max(2048).nullable().default(null),
  imageKitFileId: z.string().max(180).nullable().default(null),
  currency: z.literal("usd").default("usd"),
  active: z.boolean(),
});
export type Product = z.infer<typeof productInput>;

export function serialize<T extends { _id: import("mongodb").ObjectId }>({ _id, ...fields }: T) {
  return { ...fields, id: _id.toHexString() };
}

export async function catalog(db: Db) {
  const products = db.collection<Product>("products");
  await products.createIndex({ slug: 1 }, { unique: true });
  await products.createIndex({ active: 1, category: 1 });
  const router = Router();
  router.get("/", async (req, res) => {
    const category = productInput.shape.category.optional().parse(req.query.category);
    const filter = category ? { active: true, category } : { active: true };
    const rows = await products.find(filter).sort({ name: 1 }).toArray();
    res.json({ products: rows.map(serialize) });
  });
  router.get("/categories", async (_req, res) => {
    res.json({ categories: (await products.distinct("category", { active: true })).sort() });
  });
  router.get("/:slug", async (req, res) => {
    const product = await products.findOne({ slug: req.params.slug, active: true });
    if (!product) return void res.status(404).json({ error: "Product unavailable" });
    res.json({ product: serialize(product) });
  });
  return router;
}

export async function seed(db: Db) {
  for (const sample of CATALOG) {
    const product = productInput.parse({ ...sample, active: true });
    await db
      .collection<Product>("products")
      .updateOne({ slug: product.slug }, { $setOnInsert: product }, { upsert: true });
  }
}
