import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { once } from "node:events";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import type { MongoClient } from "mongodb";
import { createMongoClient } from "../src/db/client.js";
import { createApp } from "../src/app.js";
import { resolveAccount } from "../src/auth.js";
import type { User as ClerkUser } from "@clerk/backend";
import { seed } from "../src/catalog.js";
import { CATALOG } from "../src/samples.js";
import { Webhook } from "standardwebhooks";
import { createServer } from "node:http";
import { StreamChat } from "stream-chat";

let mongo: MongoMemoryServer;
let client: MongoClient;
let server: Server;
let base: string;

before(async () => {
  mongo = await MongoMemoryServer.create();
  client = await createMongoClient(mongo.getUri()).connect();
  const app = await createApp(client.db(), (req, res, next) => {
    const identity = req.get("x-test-user");
    if (!identity) return void res.status(401).json({ error: "Unauthorized" });
    res.locals.user = {
      clerkUserId: identity,
      role: req.get("x-test-role") || "customer",
      displayName: null,
      email: identity + "@example.com",
    };
    next();
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  base = "http://127.0.0.1:" + address.port;
});

after(async () => {
  server?.close();
  await client?.close();
  await mongo?.stop();
});

test("health pings MongoDB and unknown endpoints return 404", async () => {
  const response = await fetch(base + "/health");
  assert.deepEqual(await response.json(), { status: "ok" });
  assert.equal((await fetch(base + "/missing")).status, 404);
});

test("catalog only shows active products and preserves edits on reseed", async () => {
  const db = client.db();
  await seed(db);
  const products = db.collection("products");
  await products.updateOne({ slug: "nova-watch" }, { $set: { active: false } });
  await seed(db);
  assert.equal(CATALOG.length, 50);
  assert.equal(await products.countDocuments(), CATALOG.length);
  const url = base + "/api/products";
  const visible = (await (await fetch(url)).json()).products;
  assert.equal(visible.length, CATALOG.length - 1);
  assert.equal(new Set(visible.map((p: { name: string }) => p.name)).size, visible.length);
  assert.equal((await fetch(url + "/nova-watch")).status, 404);
  assert.equal((await fetch(url + "?category=a&category=b")).status, 400);
  const audio = (await (await fetch(url + "?category=Audio")).json()).products;
  assert.deepEqual(
    audio.map((p: { slug: string }) => p.slug).sort(),
    CATALOG.filter((p) => p.category === "Audio").map((p) => p.slug).sort(),
  );
});

test("profile requires authentication and unsigned events cannot create users", async () => {
  assert.equal((await fetch(base + "/api/me")).status, 401);
  process.env.CLERK_WEBHOOK_SECRET = "whsec_dGVzdA==";
  const response = await fetch(base + "/webhooks/clerk", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(response.status, 400);
  assert.equal(await client.db().collection("users").countDocuments(), 0);
});

test("signed Clerk events synchronize roles without duplicating user records", async () => {
  const secret = "whsec_dGVzdA==";
  process.env.CLERK_WEBHOOK_SECRET = secret;
  const signer = new Webhook(secret);
  const users = client.db().collection("users");
  async function send(type: string, role: string) {
    const data = { id: "user_test", first_name: "Sam", public_metadata: { role } };
    const body = JSON.stringify({ type, data, object: "event" });
    const now = new Date();
    const response = await fetch(base + "/webhooks/clerk", {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        "svix-id": type,
        "svix-timestamp": String(Math.floor(now.getTime() / 1000)),
        "svix-signature": signer.sign(type, now, body),
      },
    });
    assert.equal(response.status, 200);
  }
  await send("user.created", "unknown");
  assert.equal((await users.findOne({ clerkUserId: "user_test" }))?.role, "customer");
  await send("user.updated", "support");
  assert.equal(await users.countDocuments(), 1);
  assert.equal((await users.findOne({ clerkUserId: "user_test" }))?.role, "support");
  await send("user.deleted", "support");
  assert.equal(await users.countDocuments(), 0);
});

test("signed-in users missing a webhook get a single account on first access", async () => {
  const db = client.db();
  const id = "user_first_visit";
  const users = db.collection("users");
  const profile = {
    id,
    firstName: "Sam",
    lastName: "Lee",
    primaryEmailAddress: { emailAddress: "sam@example.com" },
    publicMetadata: {},
    unsafeMetadata: { role: "admin" },
  } as unknown as ClerkUser;
  try {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => resolveAccount(db, id, async () => profile)),
    );
    assert.equal(await users.countDocuments({ clerkUserId: id }), 1);
    for (const account of results) {
      assert.equal(account?.displayName, "Sam Lee");
      assert.equal(account?.email, "sam@example.com");
      assert.equal(account?.role, "customer");
      assert.equal(account?._id.toString(), results[0]?._id.toString());
    }
    const cached = await resolveAccount(db, id, async () => assert.fail("unexpected Clerk lookup"));
    assert.equal(cached?.clerkUserId, id);
  } finally {
    await users.deleteOne({ clerkUserId: id });
  }
});

test("profile reads recover missed promotions and staff requests enforce revocations", async () => {
  const db = client.db();
  const users = db.collection("users");
  const id = "user_role_refresh";
  const filter = { clerkUserId: id };
  const profile = (role: string) => async () =>
    ({ id, publicMetadata: { role } }) as unknown as ClerkUser;
  await users.insertOne({ ...filter, role: "customer", updatedAt: new Date() });
  try {
    const promoted = await resolveAccount(db, id, profile("admin"), true);
    assert.equal(promoted?.role, "admin");
    assert.equal((await users.findOne(filter))?.role, "admin");
    await assert.rejects(resolveAccount(db, id, async () => {
      throw new Error("unreachable");
    }), /Unable to verify/);
    const revoked = await resolveAccount(db, id, profile("customer"));
    assert.equal(revoked?.role, "customer");
    assert.equal((await users.findOne(filter))?.role, "customer");
    const stale = await resolveAccount(db, id, async () => {
      await users.updateOne(filter, { $set: { role: "support", updatedAt: new Date() } });
      return profile("admin")();
    }, true);
    assert.equal(stale, null);
    assert.equal((await users.findOne(filter))?.role, "support");
  } finally {
    await users.deleteOne(filter);
  }
});

test("account recovery respects concurrent webhook updates and rejects missing profiles", async () => {
  const db = client.db();
  const users = db.collection("users");
  const id = "user_recovery";
  const filter = { clerkUserId: id };
  try {
    assert.equal(await resolveAccount(db, id, async () => {
      throw Object.assign(new Error("deleted"), { status: 404 });
    }), null);
    await assert.rejects(resolveAccount(db, id, async () => {
      throw new Error("offline");
    }), /Unable to verify/);
    assert.equal(await users.countDocuments(filter), 0);
    const account = await resolveAccount(db, id, async () => {
      await users.insertOne({ ...filter, role: "customer", displayName: "Updated" });
      return { id, emailAddresses: [], publicMetadata: { role: "admin" } } as unknown as ClerkUser;
    });
    assert.equal(account?.role, "customer");
    assert.equal(account?.displayName, "Updated");
  } finally {
    await users.deleteOne(filter);
  }
});

function api(path: string, method = "GET", body?: unknown, role = "customer", user = "alice") {
  return fetch(base + "/api" + path, {
    method,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", "x-test-user": user, "x-test-role": role },
  });
}

test("admin product operations validate roles and preserve partial updates", async () => {
  const path = "/admin/products";
  assert.equal((await api(path)).status, 403);
  const product = {
    name: "Lens",
    category: "Photo",
    slug: "lens",
    description: "",
    active: true,
    priceCents: 900,
  };
  const create = (body: unknown) => api(path, "POST", body, "admin");
  assert.equal((await create({ ...product, priceCents: -1 })).status, 400);
  const response = await create(product);
  assert.equal(response.status, 201);
  const url = path + "/" + (await response.json()).product.id;
  assert.equal((await create(product)).status, 409);
  const update = await api(url, "PATCH", { active: false }, "admin");
  assert.equal((await update.json()).product.name, "Lens");
  assert.equal((await api(url, "DELETE", undefined, "admin")).status, 200);
  assert.equal((await api(url, "DELETE", undefined, "admin")).status, 404);
});

test("only administrators receive a signed ImageKit upload", async () => {
  const path = "/admin/imagekit/auth";
  assert.equal((await api(path)).status, 403);
  process.env.IMAGEKIT_PRIVATE_KEY = "private_test_only";
  process.env.IMAGEKIT_PUBLIC_KEY = "public_test_only";
  process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/test";
  const response = await api(path, "GET", undefined, "admin");
  const auth = await response.json();
  assert.ok(auth.signature && auth.token && auth.expire);
  assert.equal(JSON.stringify(auth).includes("private_test_only"), false);
});

test("checkout rejects malformed, inactive and duplicate items", async () => {
  const checkout = (items: unknown[]) => api("/checkout", "POST", { items });
  assert.equal((await checkout([])).status, 400);
  for (const slug of ["nova-watch", "pulse-speaker"]) {
    const row = await client.db().collection("products").findOne({ slug });
    const item = { productId: row!._id.toHexString(), quantity: 1 };
    assert.equal((await checkout(slug === "nova-watch" ? [item] : [item, item])).status, 400);
  }
  assert.equal(await client.db().collection("orders").countDocuments(), 0);
});

test("failed payment setup leaves no pending MongoDB order", async () => {
  const polar = createServer((_req, res) => res.writeHead(503).end());
  polar.listen(0, "127.0.0.1");
  await once(polar, "listening");
  const address = polar.address();
  assert(address && typeof address === "object");
  Object.assign(process.env, {
    POLAR_WEBHOOK_SECRET: "test",
    POLAR_CHECKOUT_PRODUCT_ID: "store",
    POLAR_API_BASE: "http://127.0.0.1:" + address.port,
    POLAR_ACCESS_TOKEN: "test",
    FRONTEND_URL: "http://localhost:5173",
  });
  try {
    const product = await client.db().collection("products").findOne({ slug: "pulse-speaker" });
    const items = [{ productId: product!._id.toString(), quantity: 1 }];
    const response = await api("/checkout", "POST", { items }, "customer", "failed-buyer");
    assert.equal(response.status, 500);
    assert.equal(
      await client.db().collection("orders").countDocuments({ userId: "failed-buyer" }),
      0,
    );
  } finally {
    polar.close();
  }
});

test("checkout uses database prices and concurrent signed deliveries fulfill exactly once", async () => {
  let checkout: any;
  const polar = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    checkout = JSON.parse(body);
    res.end(JSON.stringify({ id: "checkout1", url: "https://example.com/pay" }));
  });
  polar.listen(0, "127.0.0.1");
  await once(polar, "listening");
  const address = polar.address();
  assert(address && typeof address === "object");
  const secret = "webhook-test";
  Object.assign(process.env, {
    POLAR_WEBHOOK_SECRET: secret,
    POLAR_CHECKOUT_PRODUCT_ID: "store",
    POLAR_API_BASE: "http://127.0.0.1:" + address.port,
    POLAR_ACCESS_TOKEN: "test",
    FRONTEND_URL: "http://localhost:5173",
  });
  try {
    const product = await client.db().collection("products").findOne({ slug: "pulse-speaker" });
    const items = [{ productId: product!._id.toString(), quantity: 2, priceCents: 1 }];
    assert.equal((await api("/checkout", "POST", { items })).status, 200);
    assert.equal(checkout.prices.store[0].price_amount, 17800);
    const pending = await client
      .db()
      .collection("orders")
      .findOne({ polarCheckoutId: "checkout1" });
    assert.equal(pending?.status, "pending");
    assert.equal(pending?._id.toHexString(), checkout.metadata.checkout_session_id);
    assert.ok(pending?.expiresAt instanceof Date);
    const path = "/orders/" + pending._id;
    assert.equal((await api(path + "/stream-channel", "POST")).status, 404);
    assert.equal((await api(path + "/video-invite", "POST", {}, "support", "staff")).status, 404);
  } finally {
    polar.close();
  }
  const signer = new Webhook(Buffer.from(secret).toString("base64"));
  function deliver(amount: number, valid = true) {
    const data = {
      id: "payment1",
      checkout_id: "checkout1",
      currency: "usd",
      subtotal_amount: amount,
      metadata: checkout.metadata,
    };
    const body = JSON.stringify({ type: "order.paid", data });
    const date = new Date();
    return fetch(base + "/webhooks/polar", {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        "webhook-id": "evt1",
        "webhook-timestamp": String(Math.floor(date.getTime() / 1000)),
        "webhook-signature": valid ? signer.sign("evt1", date, body) : "invalid",
      },
    });
  }
  assert.equal((await deliver(17800, false)).status, 400);
  assert.equal((await deliver(100)).status, 409);
  const replies = await Promise.all([deliver(17800), deliver(17800)]);
  const results = await Promise.all(replies.map((response) => response.json()));
  assert.deepEqual(results.map((r) => r.duplicate).sort(), [false, true]);
  const orders = client.db().collection("orders");
  assert.equal(await orders.countDocuments({ status: "paid" }), 1);
  assert.equal((await orders.findOne({ status: "paid" }))?.expiresAt, undefined);
});

test("admin deletion protects product images used by pending and paid orders", async () => {
  const products = client.db().collection("products");
  const orders = client.db().collection("orders");
  const product = await products.findOne({ slug: "aurora-headphones" });
  assert.ok(product);
  const id = product._id.toHexString();
  const { insertedId } = await orders.insertOne({
    status: "pending",
    userId: "test-buyer",
    items: [{ product: { id } }],
  });
  try {
    const remove = () => api("/admin/products/" + id, "DELETE", undefined, "admin");
    assert.equal((await remove()).status, 409);
    await orders.updateOne({ _id: insertedId }, { $set: { status: "paid" } });
    assert.equal((await remove()).status, 409);
    assert.ok(await products.findOne({ _id: product._id }));
  } finally {
    await orders.deleteOne({ _id: insertedId });
  }
});

test("order visibility is scoped to the owner and staff", async () => {
  const { orders } = await (await api("/orders")).json();
  assert.equal(orders[0].previewItems[0].quantity, 2);
  const path = "/orders/" + orders[0].id;
  const detail = await (await api(path)).json();
  assert.equal(detail.items[0].product.slug, "pulse-speaker");
  assert.equal((await api(path, "GET", undefined, "customer", "bob")).status, 404);
  assert.equal((await api(path, "GET", undefined, "support", "staff")).status, 200);
  assert.equal((await api("/orders/invalid")).status, 404);
});

test("support channel is limited to paid order participants", async () => {
  const order = await client.db().collection("orders").findOne({ status: "paid" });
  const path = "/orders/" + order!._id + "/stream-channel";
  assert.equal((await api(path, "POST", {}, "customer", "bob")).status, 404);
  assert.equal((await api(path, "POST")).status, 503);
});

test("chat and video renewal recheck access to the specific paid order", async (t) => {
  const orders = client.db().collection("orders");
  const { insertedId } = await orders.insertOne({ userId: "chat-buyer", status: "paid" });
  const path = "/orders/" + insertedId + "/stream-channel";
  const channelIds: string[] = [];
  const signer = new StreamChat("local", "test-only-secret");
  t.mock.method(StreamChat, "getInstance", () => ({
    async upsertUser() {},
    channel(type: string, id: string) {
      assert.equal(type, "messaging");
      channelIds.push(id);
      return { async create() {}, async addMembers() {} };
    },
    createToken: signer.createToken.bind(signer),
  }));
  process.env.STREAM_API_KEY = "local";
  process.env.STREAM_API_SECRET = "test-only-secret";
  try {
    for (const [role, id] of [
      ["customer", "chat-buyer"],
      ["support", "staff"],
      ["admin", "admin"],
    ]) {
      const response = await api(path, "POST", {}, role, id);
      assert.equal(response.status, 200);
      const session = await response.json();
      const claims = JSON.parse(Buffer.from(session.token.split(".")[1], "base64url").toString());
      assert.equal(claims.user_id, "clerk_" + id);
      assert.equal(claims.user_id, session.userId);
      assert.ok(claims.exp > Date.now() / 1000);
    }
    assert.equal((await api(path, "POST", {}, "customer", "other")).status, 404);
    await orders.updateOne({ _id: insertedId }, { $set: { status: "pending" } });
    assert.equal((await api(path, "POST", {}, "customer", "chat-buyer")).status, 404);
    assert.deepEqual(channelIds, Array(3).fill("order-" + insertedId));
  } finally {
    delete process.env.STREAM_API_KEY;
    delete process.env.STREAM_API_SECRET;
    await orders.deleteOne({ _id: insertedId });
  }
});

test("customers cannot send video invites even on their own order", async () => {
  const order = await client.db().collection("orders").findOne({ status: "paid" });
  const path = "/orders/" + order!._id + "/video-invite";
  assert.equal((await api(path, "POST")).status, 403);
  assert.equal((await api(path, "POST", {}, "support", "staff")).status, 503);
});

test("staff invitations add the buyer before sending the call link", async (t) => {
  const db = client.db();
  const userId = "invite-buyer";
  const users = db.collection("users");
  await users.insertOne({ clerkUserId: userId, displayName: "Buyer", role: "customer" });
  const { insertedId } = await db.collection("orders").insertOne({ userId, status: "paid" });
  const members: string[] = [];
  const channel = {
    async create() {},
    async addMembers(ids: string[]) {
      members.push(...ids);
    },
    async sendMessage(message: { custom: { join_url: string } }) {
      assert.deepEqual(members, ["clerk_staff", "clerk_invite-buyer"]);
      assert.equal(new URL(message.custom.join_url).pathname, "/orders/" + insertedId + "/call");
    },
  };
  const send = t.mock.method(channel, "sendMessage");
  t.mock.method(StreamChat, "getInstance", () => ({
    async upsertUser() {},
    channel: () => channel,
  }));
  process.env.STREAM_API_KEY = "test";
  process.env.STREAM_API_SECRET = "test";
  try {
    const path = "/orders/" + insertedId + "/video-invite";
    assert.equal((await api(path, "POST", {}, "support", "staff")).status, 200);
    assert.equal(send.mock.callCount(), 1);
  } finally {
    delete process.env.STREAM_API_KEY;
    delete process.env.STREAM_API_SECRET;
    await users.deleteOne({ clerkUserId: userId });
    await db.collection("orders").deleteOne({ _id: insertedId });
  }
});
