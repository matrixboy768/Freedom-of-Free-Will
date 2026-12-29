import { constantTimeEqual, env, hmacHex, options, reply, saveDonation } from "../_shared/core.ts";

Deno.serve(async (req) => {
  const preflight = options(req); if (preflight) return preflight;
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, req);
  try {
    const raw = await req.text();
    const signature = req.headers.get("stripe-signature") ?? "";
    const parts = Object.fromEntries(signature.split(",").map(p => p.split("=", 2)));
    const timestamp = parts.t;
    const supplied = parts.v1;
    if (!timestamp || !supplied || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
      return reply({ error: "Invalid signature" }, 400, req);
    }
    const expected = await hmacHex(env("STRIPE_WEBHOOK_SECRET"), `${timestamp}.${raw}`);
    if (!constantTimeEqual(expected, supplied)) return reply({ error: "Invalid signature" }, 400, req);
    const event = JSON.parse(raw);
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data?.object;
      if (session?.payment_status === "paid" && session.currency === "usd" && Number.isInteger(session.amount_total) && session.amount_total > 0) {
        await saveDonation({
          provider: "stripe",
          external_id: String(session.id),
          amount_cents: session.amount_total,
          currency: "USD",
          status: "settled",
          campaign: String(session.metadata?.campaign ?? "general"),
          settled_at: new Date().toISOString(),
        });
      }
    }
    return reply({ received: true });
  } catch (error) {
    console.error("stripe-webhook failed", error instanceof Error ? error.message : "unknown");
    return reply({ error: "Webhook processing failed" }, 500);
  }
});
