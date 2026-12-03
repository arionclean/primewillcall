// The Mailroom's front door: inbound OTA booking email -> booking. Two ways in, one
// Mailroom behind them:
//
//   Resend  the `email.received` webhook (signed; the body is fetched afterwards).
//   Make    the "Mailhook-sky trigger" scenario, posting the whole email with the
//           shared secret. Since 2026-09-24: Resend counts every RECEIVED email
//           against its plan, and the free plan's 100 a day is less than one busy
//           day of Bokun mail. Make's mailhook receives for nothing.
//
// Make's value was never the logic (two HTTP calls), it was the execution history:
// somewhere to see that an email arrived and what became of it. So the first thing
// this function does, before it parses anything, is write the inbound_emails row.
// Everything after that can fail and be retried; an email that reached us can never
// vanish.
//
// Flow (either door):
//   1. Check the caller (Resend: Standard Webhooks / Svix signature; Make: the
//      x-webhook-secret the booking sync already takes, so this door can do no more
//      than Make could already do by calling the sync itself).
//   2. Record the row. Unique on (provider, provider email id), so retries and our
//      sweep all converge on one row and one booking. While the mailbox still
//      forwards to both, the same email arrives once per door: the second copy finds
//      the first (same subject and sender, a few hours apart at most) and stops.
//   3. Try a full pass (body -> parse -> booking), the same runPass the sweep uses.
//      A failure here is left on the row for email-inbound-sweep to retry, and the
//      caller still gets a 200: the email is safely ours, and asking for a redelivery
//      would only race the sweep.
//
// The Resend account that receives the Mailroom's domain also receives mail for
// other domains (llamadaspro.com, cleaningwithme.app), and Resend posts all of it to
// this one webhook. Only mail addressed to INBOUND_DOMAIN is read; the rest is
// recorded as set aside (see otherDomain).
//
// Auth: the signature or the secret is the guard, so this is deployed with JWT
// verification off (neither Resend nor Make can send a Supabase token). Missing
// secrets refuse every request: an unauthenticated booking intake is worse than a
// broken one.

import { createClient } from "jsr:@supabase/supabase-js@2";
import { withSentry } from "../_shared/sentry.ts";
import { htmlToText, runPass } from "../_shared/inbound-email.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const WEBHOOK_SECRET = Deno.env.get("RESEND_WEBHOOK_SECRET") ?? "";
const FORWARD_SECRET = Deno.env.get("XANO_WEBHOOK_SECRET") ?? "";

/**
 * The Mailroom's receiving domain. A booking email forwarded here keeps an address
 * on it as its envelope recipient (the webhook's `to`), whatever its original To:.
 */
const INBOUND_DOMAIN = "@updates.primewillcall.com";

/** Replay window. Standard Webhooks' own recommendation. */
const MAX_SKEW_SECONDS = 300;

/** How far apart the two doors' copies of one email can land and still be one. */
const TWIN_WINDOW_MS = 6 * 60 * 60 * 1000;

const ROW_COLUMNS =
  "id, provider, provider_email_id, subject, raw_text, to_addresses, legacy_company_id, attempts, status";

const sb = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

function json(obj: unknown, status: number): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let r = 0;
  for (let i = 0; i < ea.length; i++) r |= ea[i] ^ eb[i];
  return r === 0;
}

async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Standard Webhooks signature check.
 *
 * Signed content is `<id>.<timestamp>.<body>`, HMAC-SHA256 with the secret's base64
 * payload (the part after `whsec_`), compared against any of the space-separated
 * `v1,<sig>` entries. Resend sends the headers under both the `svix-` and the
 * vendor-neutral `webhook-` prefixes depending on age, so both are accepted.
 */
async function signatureOk(
  req: Request,
  body: string,
): Promise<{ ok: boolean; why?: string }> {
  const h = (name: string) =>
    req.headers.get(`svix-${name}`) ?? req.headers.get(`webhook-${name}`) ?? "";
  const id = h("id");
  const ts = h("timestamp");
  const sigHeader = h("signature");
  if (!id || !ts || !sigHeader) {
    return { ok: false, why: "missing signature headers" };
  }

  const sent = Number(ts);
  if (!Number.isFinite(sent)) return { ok: false, why: "bad timestamp" };
  if (Math.abs(Date.now() / 1000 - sent) > MAX_SKEW_SECONDS) {
    return { ok: false, why: "timestamp outside the replay window" };
  }

  const secret = WEBHOOK_SECRET.startsWith("whsec_")
    ? WEBHOOK_SECRET.slice("whsec_".length)
    : WEBHOOK_SECRET;
  let keyBytes: Uint8Array;
  try {
    keyBytes = Uint8Array.from(atob(secret), (c) => c.charCodeAt(0));
  } catch {
    // A secret that is not base64 is taken literally rather than refused: better a
    // working webhook than a silent 401 because the value was pasted unwrapped.
    keyBytes = new TextEncoder().encode(secret);
  }

  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${id}.${ts}.${body}`),
  );
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));

  for (const part of sigHeader.split(" ")) {
    const [version, value] = part.split(",");
    if (version === "v1" && value && timingSafeEqual(value, expected)) {
      return { ok: true };
    }
  }
  return { ok: false, why: "signature mismatch" };
}

/**
 * The same email already recorded through the OTHER door. The mailbox can forward to
 * Resend and to Make at once, and the two copies share nothing but what the email
 * says, so they are matched on sender and subject (an OTA subject names the booking
 * and what happened to it). Only the other provider is searched: a door's own
 * retries are already caught by the unique key, and keep their old handling.
 */
async function findTwin(
  provider: string,
  subject: string | null,
  from: string | null,
): Promise<{ id: string; status: string } | null> {
  if (!subject || !from) return null;
  const { data } = await sb
    .from("inbound_emails")
    .select("id, status")
    .neq("provider", provider)
    .eq("subject", subject)
    .eq("from_address", from)
    .gte("received_at", new Date(Date.now() - TWIN_WINDOW_MS).toISOString())
    .order("received_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

type Row = {
  id: string;
  provider: string;
  provider_email_id: string;
  subject: string | null;
  raw_text: string | null;
  to_addresses: string[] | null;
  legacy_company_id: string | null;
  attempts: number;
  status: string;
};

/**
 * Record an email (a conflict means it is already ours and the existing row wins),
 * then run the first pass on it unless it is already finished.
 */
async function recordAndRun(
  insert: Record<string, unknown>,
  provider: string,
  providerEmailId: string,
): Promise<Response> {
  const { error: insertError } = await sb.from("inbound_emails").insert({
    ...insert,
    provider,
    provider_email_id: providerEmailId,
    // NOT decided here. The first pass resolves the business from the original To:
    // header. See companyFor.
    legacy_company_id: null,
    // The first pass starts now. The sweep leaves a row alone for five minutes after
    // its last attempt, so stamping this keeps it from running a second pass on an
    // email this one is still reading.
    last_attempt_at: new Date().toISOString(),
  });
  if (insertError && insertError.code !== "23505") {
    // The log itself failed. This is the one error worth a redelivery, since without
    // the row nothing downstream would ever look at this email again.
    return json(
      { error: `could not record the email: ${insertError.message}` },
      500,
    );
  }

  const { data } = await sb
    .from("inbound_emails")
    .select(ROW_COLUMNS)
    .eq("provider", provider)
    .eq("provider_email_id", providerEmailId)
    .single();
  const row = data as Row | null;
  if (!row) return json({ error: "row vanished after insert" }, 500);

  // Already finished on an earlier delivery, or handed to a person (failed): the
  // Mailroom's Retry is the way back in. Acknowledge and touch nothing.
  if (
    row.status === "booked" || row.status === "parsed" ||
    row.status === "ignored" || row.status === "failed"
  ) {
    return json(
      { ok: true, id: row.id, status: row.status, duplicate: true },
      200,
    );
  }

  // The first pass never gives up by itself (null): the sweep owns the retries.
  const status = await runPass(sb, row, null);
  return json({ ok: true, id: row.id, status }, 200);
}

/**
 * Mail for another domain on the same Resend account (a DMARC report, a support
 * email). Recorded, so the Mailroom still shows it and Retry can bring it back, but
 * set aside: never read, never retried by the sweep (it only takes 'received'), and
 * never texted to the owner as a failure.
 */
async function otherDomain(
  insert: Record<string, unknown>,
  providerEmailId: string,
): Promise<Response> {
  const now = new Date().toISOString();
  const { error } = await sb.from("inbound_emails").insert({
    ...insert,
    provider: "resend",
    provider_email_id: providerEmailId,
    legacy_company_id: null,
    status: "ignored",
    ignored_at: now,
    steps: [{
      step: "fetch",
      ok: true,
      at: now,
      ms: 0,
      note: "Not addressed to the Mailroom, set aside without reading",
    }],
  });
  if (error && error.code !== "23505") {
    return json({ error: `could not record the email: ${error.message}` }, 500);
  }
  return json({ ok: true, ignored: "other domain" }, 200);
}

/**
 * Door 2: an email forwarded by the Make mailhook.
 *
 * The body is the email itself, as Make received it: the plain-text part, or the HTML
 * part when there is none. Everything else rides in the query string, where Make
 * encodes it: `from`, `to` (the original To: addresses, comma separated, IN ORDER,
 * because the business rule is positional), `subject`, and `message_id` when the
 * mailhook has one. Without a Message-ID the email is keyed by a hash of what it
 * says, so a Make retry of the same email still lands on the same row.
 */
async function forwarded(req: Request): Promise<Response> {
  if (!FORWARD_SECRET) {
    return json({ error: "server not configured: set XANO_WEBHOOK_SECRET" }, 503);
  }
  if (!timingSafeEqual(req.headers.get("x-webhook-secret") ?? "", FORWARD_SECRET)) {
    return json({ error: "unauthorized" }, 401);
  }

  const url = new URL(req.url);
  const q = (name: string) => (url.searchParams.get(name) ?? "").trim();
  const body = (await req.text()).trim();
  const isHtml = /^</.test(body) || /<(html|body|!doctype)\b/i.test(body);
  const text = isHtml ? htmlToText(body) : body;
  if (!text) return json({ error: "email has no readable body" }, 400);

  const subject = q("subject") || null;
  // As the header has it, like Resend's copy, so the twin check can match the two.
  const from = q("from") || null;
  const recipients = q("to")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const emailId = q("message_id") ||
    `sha256:${await sha256Hex(`${from}\n${subject}\n${text}`)}`;

  const twin = await findTwin("make", subject, from);
  if (twin) {
    return json({ ok: true, id: twin.id, status: twin.status, duplicate: true }, 200);
  }

  return await recordAndRun(
    {
      from_address: from,
      to_addresses: recipients,
      subject,
      // The body came with the email, so the first pass reads it from the row and
      // never asks Resend.
      raw_text: text,
    },
    "make",
    emailId,
  );
}

type ResendEvent = {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[];
    cc?: string[];
    subject?: string;
    headers?: Record<string, string>;
  };
};

Deno.serve(withSentry("email-inbound", async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  // Make sends the shared secret; Resend never does, it signs.
  if (req.headers.has("x-webhook-secret")) return await forwarded(req);

  if (!WEBHOOK_SECRET) {
    return json(
      { error: "server not configured: set RESEND_WEBHOOK_SECRET" },
      503,
    );
  }

  const body = await req.text();
  const sig = await signatureOk(req, body);
  if (!sig.ok) return json({ error: `unauthorized: ${sig.why}` }, 401);

  let event: ResendEvent;
  try {
    event = JSON.parse(body) as ResendEvent;
  } catch {
    return json({ error: "invalid json body" }, 400);
  }

  // Resend can send other event types on the same endpoint (delivery, bounce). They
  // are not ours; acknowledge so it stops retrying.
  if (event.type !== "email.received") {
    return json({ ok: true, ignored: event.type ?? null }, 200);
  }

  const emailId = event.data?.email_id;
  if (!emailId) return json({ error: "event has no data.email_id" }, 400);

  const recipients = [
    ...(event.data?.to ?? []),
    ...(event.data?.cc ?? []),
    ...Object.entries(event.data?.headers ?? {})
      .filter(([k]) =>
        ["to", "cc", "delivered-to", "x-forwarded-to"].includes(k.toLowerCase())
      )
      .map(([, v]) => String(v)),
  ].map((s) => s.toLowerCase());

  const insert = {
    from_address: event.data?.from ?? null,
    // NOT the business decision. The webhook carries the ENVELOPE recipient, which
    // after a forward is only our own inbound address; the first pass reads the
    // real To: header from the fetched email. See companyFor.
    to_addresses: recipients,
    subject: event.data?.subject ?? null,
  };

  // An empty recipient list proves nothing, so that case is read as before.
  if (
    recipients.length > 0 && !recipients.some((r) => r.includes(INBOUND_DOMAIN))
  ) {
    return await otherDomain(insert, emailId);
  }

  const twin = await findTwin(
    "resend",
    event.data?.subject ?? null,
    event.data?.from ?? null,
  );
  if (twin) {
    return json({ ok: true, id: twin.id, status: twin.status, duplicate: true }, 200);
  }

  return await recordAndRun(insert, "resend", emailId);
}));
