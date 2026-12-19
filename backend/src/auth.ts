import { clerkClient, clerkMiddleware, getAuth } from "@clerk/express";
import type { Db } from "mongodb";
import type { RequestHandler } from "express";
import type { User } from "./db/schema.js";
import { parseRole } from "./lib/roles.js";

class ProfileLookupError extends Error {}

const getClerkProfile = (id: string) => clerkClient.users.getUser(id);

export async function resolveAccount(
  db: Db,
  userId: string,
  loadProfile = getClerkProfile,
) {
  const users = db.collection<User>("users");
  const filter = { clerkUserId: userId };
  const existing = await users.findOne(filter);
  if (existing) return existing;

  // A verified session can arrive before the creation webhook, or predate its setup.
  const profile = await loadProfile(userId).catch((error) => {
    if (error?.status === 404) return null;
    throw new ProfileLookupError("Unable to verify your account with Clerk. Please try again.");
  });
  if (!profile || profile.id !== userId || profile.banned || profile.locked || profile.deprovisioned) {
    return null;
  }
  const role = parseRole(profile.publicMetadata?.role);
  const account: User = {
    clerkUserId: userId,
    email: profile.primaryEmailAddress?.emailAddress ?? profile.emailAddresses[0]?.emailAddress ?? "",
    displayName:
      [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.username || null,
    role,
    updatedAt: new Date(),
  };
  // Keep any newer record written by a concurrent webhook or request.
  return users.findOneAndUpdate(
    filter,
    { $setOnInsert: account },
    { upsert: true, returnDocument: "after" },
  );
}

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
        const user = await resolveAccount(db, userId);
        if (!user) return void res.status(403).json({ error: "Account unavailable" });
        res.locals.user = user;
        next();
      } catch (err) {
        if (err instanceof ProfileLookupError) {
          return void res.status(503).json({ error: err.message });
        }
        next(err);
      }
    });
}
