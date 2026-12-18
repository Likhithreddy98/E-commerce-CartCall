import type { RequestHandler } from "express";
import type { Db } from "mongodb";
import type { User } from "../db/schema.js";
import { getStreamChatServer, streamChatDisplayName, streamUserId } from "../lib/stream.js";

export const connectSupport: RequestHandler = async (_req, res, next) => {
  const { STREAM_API_KEY, STREAM_API_SECRET } = process.env;
  if (!STREAM_API_KEY || !STREAM_API_SECRET) {
    return void res.status(503).json({ error: "Stream is not configured" });
  }
  const server = getStreamChatServer({ STREAM_API_KEY, STREAM_API_SECRET });
  const user: User = res.locals.user;
  const userId = streamUserId(user.clerkUserId);
  const name = streamChatDisplayName(user.role, user.displayName, user.email);
  await server.upsertUser({ id: userId, name });
  const channelId = "order-" + res.locals.order.id;
  const channelData = {
    name: "Support · order " + res.locals.order.id.slice(-8),
    created_by_id: userId,
  };
  const channel = server.channel("messaging", channelId, channelData);
  await channel.create();
  await channel.addMembers([userId]);
  res.locals.support = { channel, userId, name, server, apiKey: STREAM_API_KEY };
  next();
};

export const createStreamToken: RequestHandler = (_req, res) => {
  const { server, userId, name, apiKey } = res.locals.support;
  const token = server.createToken(userId, Math.floor(Date.now() / 1000) + 3600);
  res.json({ token, apiKey, userId, name });
};

export function inviteToCall(db: Db): RequestHandler {
  return async (_req, res) => {
    const { channel, userId, server } = res.locals.support;
    const clerkUserId = res.locals.order.userId;
    const customerId = streamUserId(clerkUserId);
    // Staff can initiate support before the buyer has opened the conversation.
    if (customerId !== userId) {
      const owner = await db.collection<User>("users").findOne({ clerkUserId });
      if (!owner) return void res.status(404).json({ error: "Customer account unavailable" });
      await server.upsertUser({
        id: customerId,
        name: streamChatDisplayName(owner.role, owner.displayName, owner.email),
      });
      await channel.addMembers([customerId]);
    }
    const origin = process.env.FRONTEND_URL || "http://localhost:5173";
    const joinUrl = new URL("/orders/" + res.locals.order.id + "/call", origin).href;
    await channel.sendMessage({
      user_id: userId,
      text: "Join the support video call: " + joinUrl,
      custom: { video_invite: true, join_url: joinUrl },
    });
    res.json({ ok: true, joinUrl });
  };
}
