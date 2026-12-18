import { clerkMiddleware, getAuth } from "@clerk/express";
import type { Db } from "mongodb";
import type { RequestHandler } from "express";
import type { User } from "./db/schema.js";

export function authenticate(db: Db): RequestHandler {
  if (!process.env.CLERK_SECRET_KEY || !process.env.CLERK_PUBLISHABLE_KEY) {
    return (_req, res) => {
      res.status(503).json({ error: "Configure Clerk to sign in" });
    };
  }
  const clerk = clerkMiddleware({
    authorizedParties: [process.env.FRONTEND_URL || "http://localhost:5173"],
  });
  return (req, res, next) =>
    clerk(req, res, async (error) => {
      if (error) return next(error);
      try {
        const { userId } = getAuth(req);
        if (!userId) return void res.status(401).json({ error: "Please sign in" });
        const user = await db.collection<User>("users").findOne({ clerkUserId: userId });
        if (!user) return void res.status(503).json({ error: "Account sync pending" });
        res.locals.user = user;
        next();
      } catch (err) {
        next(err);
      }
    });
}
