import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { apiFetch } from "../lib/api";
import { CallingState, StreamVideoClient } from "@stream-io/video-react-sdk";
import { openSupportSession } from "../lib/supportSession";

function useOrderVideoPage() {
  const { id } = useParams();
  const { getToken, isSignedIn } = useAuth();

  const [connection, setConnection] = useState(null);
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
  const orderId = order?.id;
  const paid = order?.status === "paid";

  useEffect(() => {
    if (!paid || !orderId || !isSignedIn) return undefined;

    let cancelled = false;
    let videoClient;
    let activeCall;
    setConnection(null);
    setError(null);

    async function disconnect() {
      const client = videoClient;
      videoClient = undefined;
      if (!client) return;
      if (activeCall && activeCall.state.callingState !== CallingState.LEFT) {
        await activeCall.leave().catch(() => {});
      }
      await client.disconnectUser().catch(() => {});
    }

    async function connectOrderVideo() {
      const session = await openSupportSession(orderId, getToken);
      if (cancelled) return;
      videoClient = new StreamVideoClient(session.apiKey);
      await videoClient.connectUser(session.user, session.tokenProvider);
      if (cancelled) return;

      activeCall = videoClient.call("default", `order-${orderId}`);
      await activeCall.join({ create: true });
      if (!cancelled) setConnection({ orderId, client: videoClient, call: activeCall });
    }

    connectOrderVideo().catch((e) => {
      if (cancelled) return;
      void disconnect();
      setError(e instanceof Error ? e.message : "Video failed to start");
    });

    // clean-up
    return () => {
      cancelled = true;
      void disconnect();
    };
  }, [paid, orderId, getToken, isSignedIn]);

  const { client, call } = connection && connection.orderId === orderId ? connection : {};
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
