// Kiosk booking write for the PrimeKiosk tablet (Xano -> Supabase booking dual-write).
//
// Public entry point the tablet calls (in `dual` / `supabase` mode) to write a booking into
// Supabase. It forwards the booking record to the existing `xano-booking-sync` function
// SERVER-TO-SERVER (adding the shared secret from this function's own env), so the exact same,
// already-proven ingest runs: it upserts the booking on legacy_id and the customer on dedup_key,
// converging with the automatic Xano sync instead of duplicating. No logic is duplicated here.
//
// This keeps XANO_WEBHOOK_SECRET server-side (never shipped in the app). The tablet
// authenticates with the optional KIOSK_SHARED_SECRET header, like the other kiosk functions.
//
// Body: a booking record (or array), the same shape xano-booking-sync accepts. In `dual` mode
// the app posts the Xano booking RESPONSE (so legacy_id = xano-<id>, converging with the
// auto-sync). At cutover (Xano off) it posts a record carrying its own id as `unique_id`, which
// the sync uses as legacy_id (no Xano needed).
//
// Secrets: XANO_WEBHOOK_SECRET (to call the sync; same value as on xano-booking-sync), optional
// KIOSK_SHARED_SECRET. SUPABASE_URL is provided by the platform.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const WEBHOOK_SECRET = Deno.env.get("XANO_WEBHOOK_SECRET") ?? "";
const KIOSK_SHARED_SECRET = Deno.env.get("KIOSK_SHARED_SECRET") ?? "";
const SYNC_URL = `${SUPABASE_URL}/functions/v1/xano-booking-sync`;

function json(obj: unknown, status: number): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (KIOSK_SHARED_SECRET && req.headers.get("x-kiosk-secret") !== KIOSK_SHARED_SECRET) {
    return json({ error: "unauthorized" }, 401);
  }
  if (!WEBHOOK_SECRET) return json({ error: "not_configured" }, 503);

  const body = await req.text();
  if (!body || !body.trim()) return json({ error: "empty body" }, 400);

  try {
    // Forward to the sync with its shared secret (kept server-side, never in the app).
    const r = await fetch(SYNC_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": WEBHOOK_SECRET },
      body,
    });
    const data = await r.json().catch(() => ({}));
    return json(data, r.status);
  } catch (err) {
    const message = err instanceof Error ? err.message : "sync_call_failed";
    return json({ error: "sync_error", message }, 502);
  }
});
