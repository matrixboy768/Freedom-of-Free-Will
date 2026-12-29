// Public browser configuration. These values are intentionally public.
// Never place Stripe, BTCPay, or Supabase secret keys in this file.
window.SOCIETY_CONFIG = Object.freeze({
  supabaseUrl: "https://psjwlugxgpdmzlyhnpdc.supabase.co",
  publishableKey: "sb_publishable_lTJ-Yc0hlrN4wJ2ndsumiA_QWPdFkRm"
});

window.societyFunction = async function societyFunction(name, options = {}) {
  const base = window.SOCIETY_CONFIG.supabaseUrl.replace(/\/$/, "");
  const method = options.method || "POST";
  const response = await fetch(`${base}/functions/v1/${encodeURIComponent(name)}`, {
    method,
    headers: {
      "apikey": window.SOCIETY_CONFIG.publishableKey,
      "Authorization": `Bearer ${window.SOCIETY_CONFIG.publishableKey}`,
      ...(method !== "GET" ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    },
    ...(method !== "GET" ? { body: JSON.stringify(options.body || {}) } : {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.message || `Request failed (${response.status})`);
  return data;
};
