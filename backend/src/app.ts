import { catalog } from "./catalog.js";
import { authenticate } from "./auth.js";
import { clerkWebhookHandler } from "./webhooks/clerk.js";
import { adminRouter } from "./controllers/adminController.js";
import { prepareOrders } from "./orders.js";
import { createCheckout } from "./controllers/checkoutController.js";
import { polarWebhookHandler } from "./webhooks/polar.js";
import { orderRouter } from "./controllers/orderController.js";
import * as Sentry from "@sentry/node-core";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import express, { type ErrorRequestHandler } from "express";
import type { Db } from "mongodb";
import { ZodError } from "zod";

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error.code === 11000) {
    res.status(409).json({ error: "Record already exists" });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid input", fields: error.flatten().fieldErrors });
    return;
  }
  if (error.status === 400 || error.status === 413) {
    res.status(error.status).json({ error: "Invalid request body" });
    return;
  }
  Sentry.captureException(error, { tags: { requestId: String(res.getHeader("X-Request-Id")) } });
  console.error(error.name);
  res.status(500).json({ error: "Unable to complete request" });
};

export async function createApp(db: Db, auth = authenticate(db)) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    const requestId = randomUUID();
    const start = Date.now();
    res.setHeader("X-Request-Id", requestId);
    res.on("finish", () => {
      const event = {
        requestId,
        method: req.method,
        route: req.route?.path || "unmatched",
        status: res.statusCode,
        durationMs: Date.now() - start,
      };
      console.info(JSON.stringify(event));
      Sentry.logger.info("HTTP request", event);
    });
    next();
  });
  await db.collection("users").createIndex({ clerkUserId: 1 }, { unique: true });
  app.post("/webhooks/clerk", express.raw({ type: "application/json" }), clerkWebhookHandler(db));
  app.post("/webhooks/polar", express.raw({ type: "application/json" }), polarWebhookHandler(db));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/products", await catalog(db));
  app.get("/health", async (_req, res) => {
    await db.command({ ping: 1 });
    res.json({ status: "ok" });
  });
  app.use("/api", auth);
  await prepareOrders(db);
  app.use("/api/orders", orderRouter(db));
  app.post("/api/checkout", createCheckout(db));
  app.use("/api/admin", adminRouter(db));
  app.get("/api/me", (_req, res) => res.json({ user: res.locals.user }));
  if (process.env.NODE_ENV === "production") {
    const directory = resolve("frontend/dist");
    app.use(express.static(directory));
    app.get("/{*path}", (req, res, next) => {
      if (req.path.startsWith("/api/") || !req.accepts("html")) return next();
      res.sendFile(resolve(directory, "index.html"));
    });
  }
  app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
  app.use(handleError);
  return app;
}
