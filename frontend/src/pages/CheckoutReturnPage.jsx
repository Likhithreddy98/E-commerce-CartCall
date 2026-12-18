import { Link, useSearchParams } from "react-router";
import { useCart } from "../store/cart";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { apiFetch } from "../lib/api";
import { useEffect } from "react";
import { CheckCircle2Icon, PackageIcon } from "lucide-react";

function CheckoutReturnPage() {
  const clearCart = useCart((s) => s.clear);

  const [params] = useSearchParams();
  const checkoutId = params.get("checkout_id");

  const { getToken, userId } = useAuth();
  const { data, error } = useQuery({
    queryKey: ["orders"],
    queryFn: () => apiFetch("/api/orders", { getToken }),
    enabled: Boolean(checkoutId),
    refetchInterval: (query) =>
      query.state.data?.orders.some(
        (order) => order.polarCheckoutId === checkoutId && order.userId === userId,
      )
        ? false
        : 3000,
  });
  const paid = data?.orders.some(
    (order) => order.polarCheckoutId === checkoutId && order.userId === userId,
  );

  useEffect(() => {
    if (!paid) return;
    if (sessionStorage.getItem("cartcall-checkout") === JSON.stringify(useCart.getState().items))
      clearCart();
    sessionStorage.removeItem("cartcall-checkout");
  }, [paid, clearCart]);

  if (!paid)
    return (
      <div className="text-center">
        <p>
          {error || !checkoutId ? "Unable to verify payment." : "Waiting for payment confirmation…"}
        </p>
        <Link className="link" to="/orders">
          View orders
        </Link>
      </div>
    );

  return (
    <div className="mx-auto max-w-lg text-center">
      <div className="avatar placeholder mx-auto mb-4">
        <div className="w-16 rounded-full bg-success/20 text-success flex items-center justify-center">
          <CheckCircle2Icon className="size-10" aria-hidden />
        </div>
      </div>

      <h1 className="text-2xl font-bold text-base-content">Thanks for your order</h1>

      <p className="mt-4 text-base-content/70">
        Your order is created after payment is confirmed. Open it from your orders list for{" "}
        <strong className="text-base-content">support chat</strong> (it appears there as{" "}
        <strong className="text-base-content">paid</strong>). We&apos;ll send video invites in that
        thread when needed.
      </p>

      {checkoutId ? (
        <p className="mt-2 font-mono text-xs text-base-content/50">Checkout: {checkoutId}</p>
      ) : null}

      <Link to="/orders" className="btn btn-primary mt-8 gap-2">
        <PackageIcon className="size-4" aria-hidden />
        View orders
      </Link>
    </div>
  );
}

export default CheckoutReturnPage;
