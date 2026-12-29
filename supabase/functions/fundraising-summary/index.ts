import { env, options, reply, supabaseRequest } from "../_shared/core.ts";

Deno.serve(async (req) => {
  const preflight = options(req); if (preflight) return preflight;
  if (req.method !== "GET") return reply({ error: "Method not allowed" }, 405, req);
  try {
    const response = await supabaseRequest("donations?select=provider,amount_cents&status=eq.settled&currency=eq.USD");
    if (!response.ok) throw new Error(`Donation summary query failed (${response.status})`);
    const rows = await response.json() as Array<{provider:string;amount_cents:number}>;
    const card = rows.filter(x => x.provider === "stripe").reduce((s,x) => s + x.amount_cents, 0);
    const crypto = rows.filter(x => x.provider === "btcpay").reduce((s,x) => s + x.amount_cents, 0);
    return reply({
      settledTotalCents: card + crypto,
      settledCardCents: card,
      settledCryptoCents: crypto,
      cardConfigured: Boolean(Deno.env.get("STRIPE_SECRET_KEY") && Deno.env.get("STRIPE_WEBHOOK_SECRET")),
      cryptoConfigured: Boolean(Deno.env.get("BTCPAY_URL") && Deno.env.get("BTCPAY_STORE_ID") && Deno.env.get("BTCPAY_API_KEY") && Deno.env.get("BTCPAY_WEBHOOK_SECRET")),
    }, 200, req);
  } catch (error) {
    console.error("fundraising-summary failed", error instanceof Error ? error.message : "unknown");
    return reply({ error: "Unable to load fundraising totals." }, 500, req);
  }
});
