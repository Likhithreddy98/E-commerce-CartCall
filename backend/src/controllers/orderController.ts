import { connectSupport, createStreamToken, inviteToCall } from "./streamController.js";
import { Router } from "express";
import { ObjectId, type Db } from "mongodb";
import { serialize } from "../catalog.js";
import { isStaff } from "../lib/roles.js";
import type { Order } from "../orders.js";
import type { User } from "../db/schema.js";

function visibleOrders(user: User) {
  return { status: "paid" as const, ...(isStaff(user.role) ? {} : { userId: user.clerkUserId }) };
}

export function orderRouter(db: Db) {
  const orders = db.collection<Order>("orders");
  const router = Router();
  router.get("/", async (_req, res) => {
    const rows = await orders
      .find(visibleOrders(res.locals.user))
      .sort({ createdAt: -1 })
      .toArray();
    res.json({
      orders: rows.map(({ items, ...row }) => ({
        ...serialize(row),
        previewItems: items.map(({ product, quantity }) => ({
          name: product.name,
          slug: product.slug,
          imageUrl: product.imageUrl,
          quantity,
        })),
      })),
    });
  });

  router.use("/:id", async (req, res, next) => {
    const id = req.params.id;
    const order =
      ObjectId.isValid(id) &&
      (await orders.findOne({
        _id: new ObjectId(id),
        ...visibleOrders(res.locals.user),
      }));
    if (!order) return void res.status(404).json({ error: "Order not found" });
    res.locals.order = serialize(order);
    next();
  });
  router.get("/:id", (_req, res) => {
    const { items, ...order } = res.locals.order;
    res.json({ order, items });
  });
  router.post("/:id/stream-channel", connectSupport, createStreamToken);
  router.post(
    "/:id/video-invite",
    (_req, res, next) => {
      if (!isStaff(res.locals.user.role)) return void res.status(403).json({ error: "Staff only" });
      next();
    },
    connectSupport,
    inviteToCall(db),
  );
  return router;
}
