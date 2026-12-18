type Env = { POLAR_ACCESS_TOKEN: string; POLAR_API_BASE: string };

type CheckoutCreateBody = {
  products: string[];
  prices?: Record<
    string,
    Array<{
      amount_type: "fixed";
      price_amount: number;
      price_currency: string;
    }>
  >;
  success_url: string;
  return_url?: string;
  external_customer_id?: string;
  customer_email?: string;
  metadata?: Record<string, string | number | boolean>;
};

export async function polarCreateCheckout(env: Env, body: CheckoutCreateBody) {
  const token = env.POLAR_ACCESS_TOKEN;
  if (!token) throw new Error("POLAR_ACCESS_TOKEN is not configured");

  const res = await fetch(`${env.POLAR_API_BASE}/v1/checkouts/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Polar checkout failed: ${res.status}`);
  }

  const data = await res.json();
  if (
    !data ||
    typeof data.id !== "string" ||
    !data.id ||
    typeof data.url !== "string" ||
    !data.url.startsWith("https://")
  ) {
    throw new Error("Invalid Polar checkout response");
  }
  return { id: data.id, url: data.url };
}
