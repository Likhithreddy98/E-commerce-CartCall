import { useEffect, useState } from "react";
import { useOutletContext, useParams } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { StreamChat } from "stream-chat";
import { apiFetch } from "../lib/api.js";
import { useAuth } from "@clerk/react";

export function useOrderChatPage() {
  const { id } = useParams();
  const { getToken, isSignedIn } = useAuth();
  const { paid } = useOutletContext();

  const [client, setClient] = useState(null);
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

    async function connectOrderChat() {
      const token = await apiFetch(`/api/orders/${id}/stream-channel`, {
        method: "POST",
        getToken,
      });
      if (cancelled) return;

      chatClient = new StreamChat(token.apiKey);

      await chatClient.connectUser({ id: token.userId, name: token.name }, token.token);

      const channel = chatClient.channel("messaging", `order-${id}`);

      channel.on("message.new", (event) => {
        if (event.message?.custom?.video_invite) setInvited(true);
      });
      await channel.watch();
      setInvited(channel.state.messages.some((message) => message.custom?.video_invite));
      if (!cancelled) setClient(chatClient);
    }

    connectOrderChat().catch((e) => {
      setError(e instanceof Error ? e.message : "Chat failed to load");
    });

    return () => {
      cancelled = true;
      if (chatClient) {
        chatClient.disconnectUser();
      }
    };
  }, [paid, id, getToken]);

  const channel = client && id ? client.channel("messaging", `order-${id}`) : null;
  const canInvite = role === "support" || role === "admin";

  return { invited, paid, client, error, channel, canInvite, inviteMutation };
}
