import assert from "node:assert/strict";
import test from "node:test";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { createMongoClient } from "../src/db/client.js";
import { catalog, seed, serialize, type Product } from "../src/catalog.js";
import { prepareOrders, type Order } from "../src/orders.js";

test("restart and reseed preserve edited products and historical order prices", async () => {
  const mongo = await MongoMemoryServer.create({ instance: { storageEngine: "wiredTiger" } });
  const connect = () => createMongoClient(mongo.getUri("cartcall_test")).connect();
  let client = await connect();
  try {
    const db = client.db();
    await catalog(db);
    await prepareOrders(db);
    await seed(db);
    const products = db.collection<Product>("products");
    const product = await products.findOne({ slug: "pulse-speaker" });
    assert.ok(product);
    const id = product._id.toHexString();
    const { insertedId } = await db.collection<Order>("orders").insertOne({
      userId: "buyer",
      status: "paid",
      currency: "usd",
      createdAt: new Date(),
      totalCents: product.priceCents,
      items: [{ id, quantity: 1, unitPriceCents: product.priceCents, product: serialize(product) }],
      polarOrderId: "payment",
      polarCheckoutId: "checkout",
    });
    const newPrice = product.priceCents + 100;
    await products.updateOne({ _id: product._id }, { $set: { priceCents: newPrice } });
    await client.close();
    await mongo.stop({ doCleanup: false });
    await mongo.start();

    client = await connect();
    const restored = client.db();
    await seed(restored);
    const current = await restored.collection("products").findOne({ _id: product._id });
    assert.equal(current?.priceCents, newPrice);
    const orders = restored.collection<Order>("orders");
    const paid = await orders.findOne({ _id: insertedId });
    assert.equal(paid?.items[0].unitPriceCents, product.priceCents);
    assert.equal(paid?.items[0].product.priceCents, product.priceCents);
    assert.equal(paid?.totalCents, product.priceCents);
    const indexes = await orders.indexes();
    assert.equal(indexes.find((index) => index.key.expiresAt)?.expireAfterSeconds, 0);
    assert.ok(indexes.find((index) => index.key.polarOrderId)?.unique);
    assert.ok(indexes.find((index) => index.key.polarCheckoutId)?.unique);
  } finally {
    await client.close();
    await mongo.stop();
  }
});
