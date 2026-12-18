import type { RequestHandler } from "express";
import type { Db } from "mongodb";
import { verifyWebhook } from "@clerk/backend/webhooks";
import { parseRole } from "../lib/roles.js";
import type { User } from "../db/schema.js";

export function clerkWebhookHandler(db: Db): RequestHandler {
  const users = db.collection<User>("users");
  return async (req, res) => {
    const env = process.env;
    try {
      // webhook verification needs a shared secret; without it we cannot trust incoming POSTs.
      if (!env.CLERK_WEBHOOK_SECRET) {
        res.status(503).send("Webhooks secret is not provided");
        return;
      }

      // Clerk's verifier expects a Web Request with the raw body; Express may give Buffer or string.
      const payload = req.body instanceof Buffer ? req.body.toString("utf8") : String(req.body);

      const request = new Request("http://internal/webhooks/clerk", {
        method: "POST",
        headers: new Headers(req.headers as HeadersInit),
        body: payload,
      });

      // throws if signature is wrong or body was tampered with; only then we trust evt.
      const evt = await verifyWebhook(request, { signingSecret: env.CLERK_WEBHOOK_SECRET });

      if (evt.type === "user.created" || evt.type === "user.updated") {
        const u = evt.data;

        const email =
          u.email_addresses?.find((e) => e.id === u.primary_email_address_id)?.email_address ??
          u.email_addresses?.[0]?.email_address;

        const displayName =
          [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || null;

        const role = parseRole(u.public_metadata?.role);

        await users.updateOne(
          { clerkUserId: u.id },
          {
            $set: { email: email ?? "", displayName, role, updatedAt: new Date() },
          },
          { upsert: true },
        );
      }
      if (evt.type === "user.deleted" && evt.data.id) {
        await users.deleteOne({ clerkUserId: evt.data.id });
      }
      res.json({ ok: true });
    } catch (error) {
      if (error instanceof Error && error.name.startsWith("Mongo")) throw error;
      res.status(400).json({ error: "Invalid webhook" });
    }
  };
}
