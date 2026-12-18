import { StreamChat } from "stream-chat";
type Env = { STREAM_API_KEY: string; STREAM_API_SECRET: string };
import type { UserRole } from "../db/schema.js";

export function streamChatDisplayName(
  role: UserRole,
  displayName: string | null,
  email: string,
): string {
  const base = displayName ?? email.split("@")[0];
  if (role === "admin") return `Admin · ${base}`;
  if (role === "support") return `Support · ${base}`;
  return base;
}

export function getStreamChatServer(env: Env) {
  return StreamChat.getInstance(env.STREAM_API_KEY, env.STREAM_API_SECRET);
}

export function streamUserId(clerkUserId: string) {
  return `clerk_${clerkUserId}`;
}
