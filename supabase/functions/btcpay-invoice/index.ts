import { env, options, reply, requireOrigin } from "../_shared/core.ts";

Deno.serve(async (req) => {
  const preflight = options(req); if (preflight) return preflight;
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, req);
  try {
    requireOrigin(req);
    const body = await req.json();
    const amountCents = Number(body.amountCents);
    if (!Number.isInteger(amountCents) || amountCents < 500 || amountCents > 500000) {
      return reply({ error: "Choose an amount between $5 and $5,000." }, 400, req);
    }
    const base = env("BTCPAY_URL").replace(/\/$/, "");
    const storeId = env("BTCPAY_STORE_ID");
    const response = await fetch(`${base}/api/v1/stores/${encodeURIComponent(storeId)}/invoices`, {
      method: "POST",
      headers: { authorization: `token ${env("BTCPAY_API_KEY")}`, "content-type": "application/json" },
      body: JSON.stringify({
        amount: (amountCents / 100).toFixed(2),
        currency: "USD",
        metadata: { orderId: crypto.randomUUID(), itemDesc: "True Free Will Society donation", campaign: "general" },
        checkout: { speedPolicy: "MediumSpeed" },
      }),
    });
    const invoice = await response.json();
    if (!response.ok || !invoice.id || !invoice.checkoutLink) {
      console.error("BTCPay invoice creation failed", response.status);
      return reply({ error: "Bitcoin checkout is temporarily unavailable." }, 502, req);
    }
    return reply({ checkoutUrl: invoice.checkoutLink, invoiceId: invoice.id }, 200, req);
  } catch (error) {
    console.error("btcpay-invoice failed", error instanceof Error ? error.message : "unknown");
    return reply({ error: "Unable to start Bitcoin checkout." }, 500, req);
  }
});
