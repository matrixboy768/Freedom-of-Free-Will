const encoder = new TextEncoder();

export function env(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Missing server secret: ${name}`);
  return value;
}

export function reply(body: unknown, status = 200, req?: Request): Response {
  const origin = req?.headers.get("origin") ?? "";
  const allowed = (Deno.env.get("SITE_ORIGIN") ?? "").split(",").map(v => v.trim()).filter(Boolean);
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "vary": "Origin",
  });
  if (origin && allowed.includes(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
    headers.set("access-control-allow-headers", "authorization, apikey, content-type, stripe-signature, btcpay-sig");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export function options(req: Request): Response | null {
  if (req.method !== "OPTIONS") return null;
  const response = reply({}, 200, req);
  return new Response(null, { status: 204, headers: response.headers });
}

export function requireOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  const allowed = (Deno.env.get("SITE_ORIGIN") ?? "").split(",").map(v => v.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) throw new Error("Origin not allowed");
}

export async function supabaseRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const base = env("SUPABASE_URL").replace(/\/$/, "");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("authorization", `Bearer ${key}`);
  headers.set("content-type", "application/json");
  return fetch(`${base}/rest/v1/${path}`, { ...init, headers });
}

export async function saveDonation(row: Record<string, unknown>, conflict = "provider,external_id"): Promise<void> {
  const response = await supabaseRequest(`donations?on_conflict=${conflict}`, {
    method: "POST",
    headers: { "prefer": "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row),
  });
  if (!response.ok) throw new Error(`Donation database write failed (${response.status})`);
}

export async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return [...new Uint8Array(signature)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
