/**
 * Server-only WhatsApp sender (Twilio REST API, no SDK dependency).
 *
 * Prime owns a single Twilio account (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN);
 * each business has its own WhatsApp number registered as a sender under that
 * account, stored in `businesses.whatsapp_number` (digits only, like every
 * other phone field). TWILIO_WHATSAPP_FROM is an optional shared fallback so
 * the Twilio sandbox number can be used in dev before real senders exist.
 *
 * NEVER import this from a client component: the auth token must not reach
 * the browser. Call it from server actions or route handlers only.
 *
 * Note on WhatsApp rules: messages a business starts (outside a 24h customer
 * reply window) must use a Meta-approved template in production. The sandbox
 * and open reply windows accept free-form bodies, which is what we send today;
 * template support (Twilio Content SIDs) can be layered on later without
 * changing callers.
 */

const TWILIO_API_BASE = "https://api.twilio.com/2010-04-01";

export type WhatsAppSendResult =
  | { ok: true; sid: string }
  | { ok: false; error: string };

export function isWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN,
  );
}

/**
 * Converts a stored phone (digits only, US 10-digit by convention) or an
 * E.164 string into the `whatsapp:+1XXXXXXXXXX` address Twilio expects.
 * Returns null when the input cannot be a valid number.
 */
export function toWhatsAppAddress(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("whatsapp:")) return trimmed;
  if (trimmed.startsWith("+")) return `whatsapp:${trimmed}`;
  const digits = trimmed.replace(/\D+/g, "");
  if (digits.length === 10) return `whatsapp:+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) {
    return `whatsapp:+${digits}`;
  }
  // Already includes a non-US country code.
  if (digits.length >= 11 && digits.length <= 15) return `whatsapp:+${digits}`;
  return null;
}

export async function sendWhatsAppMessage(opts: {
  to: string; // whatsapp:+1...
  from: string; // whatsapp:+1...
  body: string;
}): Promise<WhatsAppSendResult> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  if (!accountSid || !authToken) {
    return { ok: false, error: "WhatsApp is not configured on the server." };
  }

  let res: Response;
  try {
    res = await fetch(`${TWILIO_API_BASE}/Accounts/${accountSid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: opts.to,
        From: opts.from,
        Body: opts.body,
      }).toString(),
    });
  } catch {
    return { ok: false, error: "Could not reach the messaging service." };
  }

  const data = (await res.json().catch(() => null)) as {
    sid?: string;
    message?: string;
  } | null;

  if (!res.ok || !data?.sid) {
    return {
      ok: false,
      error: data?.message ?? `Message send failed (HTTP ${res.status}).`,
    };
  }
  return { ok: true, sid: data.sid };
}
