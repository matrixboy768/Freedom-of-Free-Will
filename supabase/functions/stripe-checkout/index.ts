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
    const origin = env("SITE_ORIGIN").split(",")[0].trim().replace(/\/$/, "");
    const form = new URLSearchParams({
      mode: "payment",
      success_url: `${origin}/fundraising.html?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/fundraising.html?payment=cancelled`,
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": String(amountCents),
      "line_items[0][price_data][product_data][name]": "True Free Will Society donation",
      "line_items[0][quantity]": "1",
      "metadata[campaign]": "general",
    });
    const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`, "content-type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const session = await response.json();
    if (!response.ok || !session.url || !session.id) {
      console.error("Stripe session creation failed", response.status);
      return reply({ error: "Card checkout is temporarily unavailable." }, 502, req);
    }
    return reply({ checkoutUrl: session.url, sessionId: session.id }, 200, req);
  } catch (error) {
    console.error("stripe-checkout failed", error instanceof Error ? error.message : "unknown");
    return reply({ error: "Unable to start card checkout." }, 500, req);
  }
});
