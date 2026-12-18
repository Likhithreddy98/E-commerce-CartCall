import type { Db } from "mongodb";
import type { Product } from "./catalog.js";

export type Order = {
  userId: string;
  status: "pending" | "paid";
  items: Array<{
    id: string;
    quantity: number;
    unitPriceCents: number;
    product: Product & { id: string };
  }>;
  totalCents: number;
  currency: "usd";
  createdAt: Date;
  expiresAt?: Date;
  polarCheckoutId?: string;
  polarOrderId?: string;
};

export async function prepareOrders(db: Db) {
  const orders = db.collection<Order>("orders");
  await orders.createIndex({ userId: 1, status: 1, createdAt: -1 });
  await orders.createIndex({ "items.product.id": 1 });
  await orders.createIndex({ polarOrderId: 1 }, { unique: true, sparse: true });
  await orders.createIndex({ polarCheckoutId: 1 }, { unique: true, sparse: true });
  await orders.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}
