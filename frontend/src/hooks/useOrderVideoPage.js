import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { apiFetch } from "../lib/api";
import { StreamVideoClient } from "@stream-io/video-react-sdk";

function useOrderVideoPage() {
  const { id } = useParams();
  const { getToken, isSignedIn } = useAuth();

  const [client, setClient] = useState(null);
  const [call, setCall] = useState(null);
  const [error, setError] = useState(null);

  const {
    data,
    isLoading,
    error: loadError,
  } = useQuery({
    queryKey: ["order", id],
    queryFn: () => apiFetch(`/api/orders/${id}`, { getToken }),
    enabled: Boolean(id) && isSignedIn,
  });

  const order = data?.order;
  const paid = order?.status === "paid";

  useEffect(() => {
    if (!paid || !id || !isSignedIn) return undefined;

    let cancelled = false;
    let videoClient;
    let activeCall;

    async function connectOrderVideo() {
      const token = await apiFetch(`/api/orders/${id}/stream-channel`, { getToken, method: "POST" });

      if (cancelled) return;
      videoClient = new StreamVideoClient({
        apiKey: token.apiKey,
        user: { id: token.userId, name: token.name },
        token: token.token,
      });

      activeCall = videoClient.call("default", `order-${id}`);
      await activeCall.join({ create: true });
      if (cancelled) {
        await activeCall.leave();
        return;
      }
      setClient(videoClient);
      setCall(activeCall);
    }

    connectOrderVideo().catch((e) => {
      setError(e instanceof Error ? e.message : "Video failed to start");
    });

    // clean-up
    return () => {
      cancelled = true;
      activeCall?.leave().catch(() => {});
      videoClient?.disconnectUser().catch(() => {});
    };
  }, [paid, id, getToken, isSignedIn]);

  return {
    id,
    order,
    paid,
    isLoading,
    loadError,
    client,
    call,
    error,
  };
}

export default useOrderVideoPage;
