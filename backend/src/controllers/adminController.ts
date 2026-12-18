import ImageKit from "@imagekit/nodejs";
import { Router } from "express";
import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import { productInput, serialize, type Product } from "../catalog.js";
import { isAdmin } from "../lib/roles.js";
import type { Order } from "../orders.js";

const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i)
  .transform((id) => new ObjectId(id));

export function adminRouter(db: Db) {
  const products = db.collection<Product>("products");
  const router = Router();
  router.use((_req, res, next) => {
    if (!isAdmin(res.locals.user.role)) return void res.status(403).json({ error: "Admin only" });
    next();
  });

  router.get("/imagekit/auth", (_req, res) => {
    const {
      IMAGEKIT_PRIVATE_KEY: privateKey,
      IMAGEKIT_PUBLIC_KEY: publicKey,
      IMAGEKIT_URL_ENDPOINT: urlEndpoint,
    } = process.env;
    if (!privateKey || !publicKey || !urlEndpoint) {
      return void res.status(503).json({ error: "ImageKit is not configured" });
    }
    const client = new ImageKit({ privateKey });
    res.json({ ...client.helper.getAuthenticationParameters(), publicKey, urlEndpoint });
  });

  router.get("/products", async (_req, res) => {
    const rows = await products.find().sort({ _id: -1 }).toArray();
    res.json({ products: rows.map(serialize) });
  });
  router.post("/products", async (req, res) => {
    const product = productInput.strict().parse(req.body);
    const { insertedId } = await products.insertOne(product);
    res.status(201).json({ product: serialize({ ...product, _id: insertedId }) });
  });
  router.patch("/products/:id", async (req, res) => {
    const _id = objectId.parse(req.params.id);
    const changes = productInput.partial().strict().parse(req.body);
    if (!Object.keys(changes).length) return void res.status(400).json({ error: "No changes" });
    const row = await products.findOneAndUpdate(
      { _id },
      { $set: changes },
      { returnDocument: "after" },
    );
    if (!row) return void res.status(404).json({ error: "Product unavailable" });
    res.json({ product: serialize(row) });
  });
  router.delete("/products/:id", async (req, res) => {
    const _id = objectId.parse(req.params.id);
    const inUse = await db
      .collection<Order>("orders")
      .findOne({ "items.product.id": _id.toHexString() }, { projection: { _id: 1 } });
    if (inUse) {
      return void res.status(409).json({
        error:
          "This product is part of an order or checkout. Deactivate it to hide it from the store.",
      });
    }
    const row = await products.findOneAndDelete({ _id });
    if (!row) return void res.status(404).json({ error: "Product unavailable" });
    if (row.imageKitFileId && process.env.IMAGEKIT_PRIVATE_KEY) {
      const client = new ImageKit({ privateKey: process.env.IMAGEKIT_PRIVATE_KEY });
      await client.files.delete(row.imageKitFileId).catch(() => {
        console.warn("Image cleanup pending", row.imageKitFileId);
      });
    }
    res.json({ ok: true });
  });
  return router;
}
