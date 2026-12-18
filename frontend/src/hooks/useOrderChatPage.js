import { useEffect, useState } from "react";
import { useOutletContext } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { StreamChat } from "stream-chat";
import { apiFetch } from "../lib/api.js";
import { openSupportSession } from "../lib/supportSession";
import { useAuth } from "@clerk/react";

export function useOrderChatPage() {
  const { getToken, isSignedIn } = useAuth();
  const { paid, order } = useOutletContext();
  const id = order.id;

  const [connection, setConnection] = useState(null);
  const [invited, setInvited] = useState(false);
  const [error, setError] = useState(null);

  const { data: meData } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch("/api/me", { getToken }),
    enabled: isSignedIn,
  });

  const role = meData?.user?.role;

  const inviteMutation = useMutation({
    mutationFn: () => apiFetch(`/api/orders/${id}/video-invite`, { getToken, method: "POST" }),
  });

  useEffect(() => {
    if (!paid || !id) return undefined;

    let cancelled = false;
    let chatClient;
    let subscription;

    function disconnect() {
      subscription?.unsubscribe();
      chatClient?.disconnectUser().catch(() => {});
      chatClient = undefined;
    }

    setConnection(null);
    setError(null);
    setInvited(false);

    async function connectOrderChat() {
      const session = await openSupportSession(id, getToken);
      if (cancelled) return;

      chatClient = new StreamChat(session.apiKey);
      await chatClient.connectUser(session.user, session.tokenProvider);
      if (cancelled) return;

      const channel = chatClient.channel("messaging", `order-${id}`);

      subscription = channel.on("message.new", (event) => {
        if (!cancelled && event.message?.custom?.video_invite) setInvited(true);
      });
      await channel.watch();
      if (cancelled) return;
      setInvited(channel.state.messages.some((message) => message.custom?.video_invite));
      setConnection({ id, client: chatClient, channel });
    }

    connectOrderChat().catch((e) => {
      if (cancelled) return;
      disconnect();
      setError(e instanceof Error ? e.message : "Chat failed to load");
    });

    return () => {
      cancelled = true;
      disconnect();
    };
  }, [paid, id, getToken]);

  const { client, channel } = connection?.id === id ? connection : {};
  const canInvite = role === "support" || role === "admin";

  return { invited, paid, client, error, channel, canInvite, inviteMutation };
}
