import { apiFetch } from "./api";

// Both Stream SDKs request a token on connection and again when it expires.
export async function openSupportSession(orderId, getToken) {
  const request = () =>
    apiFetch(`/api/orders/${orderId}/stream-channel`, { method: "POST", getToken });
  const session = await request();
  let first = true;
  return {
    apiKey: session.apiKey,
    user: { id: session.userId, name: session.name },
    tokenProvider: async () => {
      if (first) {
        first = false;
        return session.token;
      }
      const refreshed = await request();
      if (refreshed.userId !== session.userId || refreshed.apiKey !== session.apiKey) {
        throw new Error("The support session has changed. Reopen this order.");
      }
      return refreshed.token;
    },
  };
}
