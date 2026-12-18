import type { RequestHandler } from "express";
import { ObjectId, type Db } from "mongodb";
import { Webhook } from "standardwebhooks";
import { z } from "zod";
import type { Order } from "../orders.js";

const paidOrder = z.object({
  id: z.string().min(1),
  checkout_id: z.string().min(1),
  currency: z.literal("usd"),
  subtotal_amount: z.number().int().positive(),
  metadata: z.object({ checkout_session_id: z.string().regex(/^[a-f0-9]{24}$/) }),
});

export function polarWebhookHandler(db: Db): RequestHandler {
  return async (req, res) => {
    const secret = process.env.POLAR_WEBHOOK_SECRET;
    if (!secret) return void res.status(503).json({ error: "Webhook not configured" });
    let event;
    try {
      const verifier = new Webhook(Buffer.from(secret).toString("base64"));
      event = z.object({ type: z.string(), data: z.unknown() }).parse(
        verifier.verify(req.body, {
          "webhook-id": req.get("webhook-id") || "",
          "webhook-timestamp": req.get("webhook-timestamp") || "",
          "webhook-signature": req.get("webhook-signature") || "",
        }),
      );
    } catch {
      return void res.status(400).json({ error: "Invalid webhook" });
    }
    if (event.type !== "order.paid") return void res.json({ ok: true });
    const data = paidOrder.parse(event.data);
    const orders = db.collection<Order>("orders");
    const match = {
      _id: new ObjectId(data.metadata.checkout_session_id),
      polarCheckoutId: data.checkout_id,
      totalCents: data.subtotal_amount,
      currency: data.currency,
    };
    // The order and its line items live in one document. Only one delivery can change its status.
    const result = await orders.updateOne(
      { ...match, status: "pending" },
      {
        $set: { status: "paid", polarOrderId: data.id, createdAt: new Date() },
        $unset: { expiresAt: "" },
      },
    );
    if (
      !result.modifiedCount &&
      !(await orders.findOne({ ...match, status: "paid", polarOrderId: data.id }))
    ) {
      return void res.status(409).json({ error: "Payment does not match checkout" });
    }
    res.json({ ok: true, duplicate: result.modifiedCount === 0 });
  };
}
