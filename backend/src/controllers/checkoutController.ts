import { ObjectId, type Db } from "mongodb";
import type { RequestHandler } from "express";
import { z } from "zod";
import { serialize, type Product } from "../catalog.js";
import { polarCreateCheckout } from "../lib/polar.js";
import type { Order } from "../orders.js";

const cartSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().regex(/^[0-9a-f]{24}$/),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(100),
});

export function createCheckout(db: Db): RequestHandler {
  return async (req, res) => {
    const { items } = cartSchema.parse(req.body);
    const ids = items.map((item) => new ObjectId(item.productId));
    const rows = await db
      .collection<Product>("products")
      .find({ active: true, _id: { $in: ids } })
      .toArray();
    if (rows.length !== items.length) {
      return void res.status(400).json({ error: "Unavailable or duplicate product" });
    }
    const products = new Map(rows.map((row) => [row._id.toHexString(), serialize(row)]));
    const lines = items.map(({ productId, quantity }) => {
      const product = products.get(productId)!;
      return { id: productId, product, quantity, unitPriceCents: product.priceCents };
    });
    const totalCents = lines.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
    if (totalCents < 10 || totalCents > 99999999) {
      return void res.status(400).json({ error: "Cart total outside checkout limits" });
    }
    const {
      POLAR_ACCESS_TOKEN,
      POLAR_CHECKOUT_PRODUCT_ID: productId,
      POLAR_API_BASE = "https://sandbox-api.polar.sh",
      FRONTEND_URL,
    } = process.env;
    if (!POLAR_ACCESS_TOKEN || !productId || !FRONTEND_URL || !process.env.POLAR_WEBHOOK_SECRET) {
      return void res.status(503).json({ error: "Payments are not configured" });
    }
    const orders = db.collection<Order>("orders");
    const userId = res.locals.user.clerkUserId;
    const orderId = new ObjectId();
    const checkout = await polarCreateCheckout(
      { POLAR_ACCESS_TOKEN, POLAR_API_BASE },
      {
        products: [productId],
        prices: {
          [productId]: [{ amount_type: "fixed", price_currency: "usd", price_amount: totalCents }],
        },
        success_url: FRONTEND_URL + "/checkout/return?checkout_id={CHECKOUT_ID}",
        return_url: FRONTEND_URL + "/cart",
        external_customer_id: userId,
        metadata: { checkout_session_id: orderId.toHexString() },
      },
    );
    // Save a complete checkout in one write before the buyer receives the payment link.
    await orders.insertOne({
      _id: orderId,
      userId,
      status: "pending",
      polarCheckoutId: checkout.id,
      items: lines,
      totalCents,
      currency: "usd",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 86400000),
    });
    res.json({ checkoutUrl: checkout.url });
  };
}
