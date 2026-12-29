import { constantTimeEqual, env, hmacHex, options, reply, saveDonation } from "../_shared/core.ts";

Deno.serve(async (req) => {
  const preflight = options(req); if (preflight) return preflight;
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, req);
  try {
    const raw = await req.text();
    const supplied = (req.headers.get("btcpay-sig") ?? "").replace(/^sha256=/i, "");
    if (!supplied) return reply({ error: "Missing signature" }, 400, req);
    const expected = await hmacHex(env("BTCPAY_WEBHOOK_SECRET"), raw);
    if (!constantTimeEqual(expected, supplied.toLowerCase())) return reply({ error: "Invalid signature" }, 400, req);
    const event = JSON.parse(raw);
    const invoiceId = event.invoiceId;
    if (event.type === "InvoiceSettled" && invoiceId) {
      const base = env("BTCPAY_URL").replace(/\/$/, "");
      const storeId = env("BTCPAY_STORE_ID");
      const check = await fetch(`${base}/api/v1/stores/${encodeURIComponent(storeId)}/invoices/${encodeURIComponent(invoiceId)}`, {
        headers: { authorization: `token ${env("BTCPAY_API_KEY")}` },
      });
      const invoice = await check.json();
      if (!check.ok || invoice.status !== "Settled" || invoice.currency !== "USD") {
        return reply({ error: "Invoice is not confirmed settled" }, 400, req);
      }
      const cents = Math.round(Number(invoice.amount) * 100);
      if (!Number.isSafeInteger(cents) || cents < 1) return reply({ error: "Invalid invoice amount" }, 400, req);
      await saveDonation({
        provider: "btcpay",
        external_id: String(invoice.id),
        amount_cents: cents,
        currency: "USD",
        status: "settled",
        campaign: String(invoice.metadata?.campaign ?? "general"),
        settled_at: new Date().toISOString(),
      });
    }
    return reply({ received: true });
  } catch (error) {
    console.error("btcpay-webhook failed", error instanceof Error ? error.message : "unknown");
    return reply({ error: "Webhook processing failed" }, 500);
  }
});
