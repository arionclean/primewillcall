# Database

Supabase project `qbnizuhozzwkiitfkjee`, schema `public`. The migrations under
`supabase/migrations/` are the source of truth; this file is the human-readable map.
Regenerate types after any schema change into `src/lib/supabase/database.types.ts`.

## Entity model

```
businesses ─┐
            ├─< business_tours >─ tours ─< tour_timeslots
            │        │               └─< tour_slot_closures
            │        │
            │        └─< tour_pax_tiers
            ├─< customers
            ├─< staff ─< staff_tours >─ tours
            └─< bookings >─ business_tours
                     │
                     └─ customers
```

- A `tour` is a Prime-owned master: capacity, timeslots, meeting point, instructions.
- A `business_tour` is one business's copy of a master tour (its own display `name` and
  `is_active`). Unique on `(tour_id, business_id)`.
- `tour_pax_tiers` hold pricing per `business_tour` (adult / child / infant, `price_cents`).
- `tour_timeslots` belong to the master `tour` and are shared by every business copy.
- A `booking` references one `business_tour` and one `customer`, stores `pax_adult/child/infant`,
  a `tour_pax_breakdown` jsonb snapshot, and `total_cents`.

## Tables

### businesses
`id uuid pk, name, slug, address?, phone?, contact_email?, timezone, logo_url?,
created_at, updated_at`
plus Stripe Connect fields: `stripe_account_id?` (the connected account `acct_...`),
`stripe_charges_enabled`, `stripe_payouts_enabled`, `stripe_details_submitted`,
`stripe_requirements_due`, and `stripe_account_synced_at?`. The platform (Prime) fee is a
single global rate, not per-business (env `STRIPE_PLATFORM_FEE_BPS`, default 25 bps =
0.25%). See "Payments (Stripe)" below.
One row per business Prime operates. Logos live in the `business-logos` storage bucket.
`phone` and `contact_email` are the support contacts guests see on the public
booking page (`/booking/<token>`).

### staff
`id uuid pk, user_id? (-> auth.users), business_id? (-> businesses), role enum,
full_name, email, phone?, is_active, created_at, updated_at`
Role enum (`staff_role`): `owner`, `business_manager`, `check_in`. `owner` has no
`business_id`. A trigger links a new `auth.users` row to its `staff` row by email.

### tours (master, Prime-owned)
`id uuid pk, name, kind, capacity, notes?, instructions?, meeting_point_address?,
meeting_point_lat?, meeting_point_lng?, is_active, created_at, updated_at`

### tour_timeslots
`id uuid pk, tour_id (-> tours), start_time time, duration_minutes, sort_order,
is_active, created_at, updated_at` — unique `(tour_id, start_time)`.

### tour_slot_closures (per-date exceptions)
`id uuid pk, tour_id (-> tours), closed_on date, start_time time,
created_by? (-> staff), created_at` — unique `(tour_id, closed_on, start_time)`.
A row means "this departure is closed on this date" (weather, charter, sold out
offline). Open is the default: closing inserts, reopening deletes. Managed on the
`/availability` page; read by the public `/api/gp/*` endpoints so closed times
disappear from the Groupon page. Keyed by `start_time` (not timeslot id) on purpose:
the tour editor replaces timeslot rows wholesale and closures must survive that.
Existing bookings are not affected by a closure.

### business_tours (a business's copy of a tour)
`id uuid pk, tour_id (-> tours), business_id (-> businesses), name, is_active,
created_at, updated_at` — unique `(tour_id, business_id)`.

### tour_pax_tiers (pricing)
`id uuid pk, business_tour_id (-> business_tours), label, description?, price_cents,
currency, sort_order, is_active, created_at, updated_at`

### customers
`id uuid pk, business_id (-> businesses), full_name, email?, phone?,
stripe_customer_id?, notes?, created_at, updated_at`

### bookings
`id uuid pk, business_id, business_tour_id, customer_id, starts_at, ends_at,
status enum, total_cents, currency, pax_adult, pax_child, pax_infant,
tour_pax_breakdown jsonb, notes?, stripe_payment_intent_id?, created_by_staff_id?,
checked_in_at?, checked_in_by_staff_id?, source_channel?, groupon_redeemed_at?,
created_at, updated_at`
`status` is the payment lifecycle the app exposes: `confirmed` (normal, shown with
no tag), `pending` (shown as "Waiting for payment"), and `cancelled`. Bookings created
from `/schedule` start as `confirmed`. The enum (`booking_status`) also contains the
legacy values `checked_in` and `completed`; the app no longer writes them. Check-in is
tracked independently of status via `checked_in_at` (set/cleared by the check-in
toggle and the check-in API), so a guest can be checked in regardless of payment status.

`public_token` (UNIQUE, NOT NULL, default `generate_booking_token()`) identifies a
booking on the public booking page (`/booking/<token>`, no auth). Native bookings
get a random 10-char token from the column default. Xano-synced bookings carry the
9-char token Xano already emailed to the guest (`bookingConfirmation_id`, the slug
in `bked.io/booking/<token>` links), written by `xano-booking-sync`, so those links
keep working here after cutover. The differing lengths mean the two families can
never collide. No anon RLS: the page reads server-side with the service role, only
ever by exact token (the /gp pattern).

`legacy_id` (UNIQUE) is the sync dedup key for imported / synced bookings; native
in-app bookings leave it null. The `xano-booking-sync` function derives it as
`ota-<ProductBookingRef>` when an OTA Product booking ref is present (so the SAME
booking dedups to one row whether it arrives via the email connector or the Xano
webhook, and OTA status resends update rather than duplicate), else the Xano
`unique_id`, else `xano-<id>`. `legacy_reference` keeps the raw OTA ref but is NOT
unique (the bulk import also stored channel/payment placeholders like `Groupon` and
`kiosk-sale-card` there), so it is a label, never a dedup key.

### staff_tours
`staff_id, tour_id, created_at` — which tours a `check_in` staffer is assigned to.

### audit_log
`id bigint pk, occurred_at, actor_staff_id?, actor_kiosk_id?, entity, entity_id?,
action, payload jsonb` — append-only audit trail.

### Legacy / unused
`kiosk_tours` remains from the original schema but nothing in the app reads it. Slated for
removal once confirmed dead. Do not build on it. (`kiosks` is now used: it maps each
PrimeKiosk tablet to a business + Stripe Connect account. See "Kiosk POS (Stripe Terminal)".)

## OTA email connector

The `email-booking-parse` edge function turns a raw OTA notification email (Bokun supplier
emails) into structured booking fields and resolves the product to a tour, without creating
a booking. See `supabase/functions/email-booking-parse` and migration
`20260610120000_email_connector.sql`.

### tour_name_aliases
`id, tour_id -> tours, normalized_name (unique), raw_name, source ('xano_seed' | 'ai' |
'manual'), created_at`. Maps a normalized OTA product title to a master tour for the
deterministic matcher (O(1) lookup on `normalized_name`). Seeded from Xano's
`products_variation.name_variations`; grows as the owner resolves queue rows. Read by any
active staff (the matcher itself runs as service role and bypasses RLS).

### email_match_queue
`id, status ('verify' | 'urgent' | 'resolved' | 'ignored'), reason ('ai_classified' |
'no_match' | 'needs_assignment'), original_product_name, supplier, booking_channel,
legacy_company_id, business_id? -> businesses, suggested_tour_id? -> tours, ai_confidence,
parsed jsonb, resolved_tour_id?, resolved_by_staff_id?, resolved_at, created_at`. Review
queue for emails the matcher could not place. The service-role function inserts (no insert
policy); owner sees all, manager sees their business. Surfaced on the owner-only
`/admin/unmatched` page.

### Functions
- `app_norm(text)` — shared normalizer (lowercase, strip non-alphanumeric); mirrors the JS
  `norm()` in the edge functions.
- `match_ota_tour(p_product, p_supplier, p_channel, p_company)` — deterministic resolver:
  product/supplier/channel -> master tour (alias table), email company -> operator business,
  `business_tour = (operator, tour)`. `business_tour_id` is null when the operator is not
  assigned the tour (the edge function then queues a `needs_assignment` row). SECURITY INVOKER.
- `resolve_email_match(p_queue_id, p_tour_id)` — owner/manager resolution: adds a name alias
  (teaches the matcher), assigns the tour to the operator if missing (creates the
  `business_tour` + clones pricing from an existing copy), marks the row resolved. SECURITY
  DEFINER with an internal owner / manager-by-business check.
- `ignore_email_match(p_queue_id)` — dismiss a queued row. Same auth check.

## Groupon convenience fee (public /gp page)

`/gp` is a public, unauthenticated page where a Groupon customer uploads a voucher
photo, the product is matched, and a `pending` ("waiting for payment") booking is
created on the `groupon` channel. It is the Supabase-native rebuild of the legacy
Bubble/Xano voucher widget. Payment now runs through Stripe (see "Payments (Stripe)"):
the pending booking is created, then a Checkout Session collects the convenience fee. If
the business is not yet onboarded to Stripe, it gracefully falls back to the pre-Stripe
behavior (booking held, fee collected manually).

### Schema
- `business_tours.groupon_fee_cents` (int, nullable) — the owner-managed per-passenger
  convenience fee for that product. `NULL` = the product does not accept Groupon;
  `0` = offered free. Owners edit this on the owner-only `/admin/groupon` page.
- `gp-vouchers` storage bucket (public read) — the uploaded voucher photos. Writes are
  done server-side with the service role, so there is no anon insert policy.
- `groupon_candidates()` — SECURITY DEFINER RPC returning the Groupon-enabled
  `business_tours` (fee not null, active) joined to business + tour, with each tour's
  `tour_name_aliases` as a `text[]`. The validator feeds this small candidate set to the
  vision model; the fee always comes from this row, never from the model.

### Request flow (all server-side, service role; no anon DB access)
- `POST /api/gp/validate` — uploads the photo to `gp-vouchers`, then hands the public URL
  to the `gp-voucher-vision` edge function and returns
  `{ valid, businessTourId, productName, feeCents, passengers, voucherCode, imageUrl }`.
  The edge function ports the Xano vision_v3 chain (~1.5s avg there): Google Cloud Vision
  TEXT_DETECTION OCR (`GOOGLE_API_KEY`), Groq llama-4-scout vision as OCR fallback, a
  deterministic alias/product-name substring match (zero AI in the common case), and Groq
  `openai/gpt-oss-120b` for passenger + redemption-code extraction (the "1 of 1 = one
  voucher, not one passenger" trap is handled in the prompt; OpenAI is the extraction
  fallback). AI keys live as **Supabase function secrets**, not app env. Deployed with
  verify_jwt on; the route calls it with the service role key. If the function is
  unreachable the route degrades to a graceful "couldn't read the voucher".
- `GET /api/gp/slots?business_tour_id&date` — active `tour_timeslots` for the matched
  product's master tour, past times hidden for today (NY), minus any
  `tour_slot_closures` for that date. Replaces Xano `manage_slots`.
- `POST /api/gp/book` — re-validates the product + fee (and rejects a time closed for
  that date), creates the customer
  (`legacy_source = 'groupon'`) and a `pending` booking (`source_channel = 'groupon'`,
  `legacy_reference = <voucher code>`, `total_cents = fee × passengers`, the fee as a
  `tour_pax_breakdown` line), then (when the business is Stripe-onboarded) creates a
  Checkout Session and returns its URL; otherwise returns the manual-collection fallback.

## Payments (Stripe)

Supabase-native replication of the live Xano Stripe model, so we are ready to migrate off
Xano (Xano itself is never written to). Model: **Stripe Connect with direct charges**. Each
business is a connected account (`businesses.stripe_account_id`); a charge is created
**on** that account with a platform `application_fee_amount` (Prime's cut). The business is
merchant of record; Prime skims the fee. This matches how the existing (Xano-era) accounts
were onboarded. Use Prime's PLATFORM secret key (env `STRIPE_SECRET_KEY`), the same account
whose connected accounts back each business.

### Tables
- `stripe_transactions` — the payment ledger, one row per Stripe charge / payment_intent,
  deduped on `stripe_id`. Columns include `business_id`, `connected_account_id`,
  `charge_type` (`direct` | `destination`), `amount`/`application_fee`/`stripe_fee`/`net`/
  `amount_refunded` (all cents), `status`, `dispute_status`, `source`, `booking_id` +
  `booking_ref` (from `metadata.booking_id`), `receipt_url`, `stripe_created`, and the full
  `raw` jsonb. Populated by the webhook from `charge.*` events; `net`/`stripe_fee` come from
  the charge's balance transaction (a gap the Xano webhook left at 0).
- `stripe_refunds` — refund ledger (`stripe_refund_id`, `transaction_id`, `business_id`,
  `booking_id`, `amount`, `reason`, `status`, `created_by_staff_id`, `raw`). Foundation for
  the refunds follow-up.
- `stripe_events` — webhook idempotency + audit (`id` = Stripe `evt_...`, `type`, `account`,
  `payload`, `received_at`, `processed_at`, `error`).

### RLS
`stripe_transactions` / `stripe_refunds`: SELECT for `owner` (all) and `business_manager`
(own `business_id`); no INSERT/UPDATE/DELETE policies (the webhook + server actions write
with the service role, which bypasses RLS). `stripe_events`: RLS on, no policies
(service-role only).

### Flow
- **Connect onboarding** (`/admin/businesses/[id]`, owner): create the connected account,
  hosted onboarding link, Express-dashboard login link, refresh status, an owner-only
  "link existing `acct_...`" field (attaches already-onboarded businesses with no
  re-onboarding, no Xano access). Server actions in `[id]/payments-actions.ts`; webhook
  `account.updated` keeps the status flags in sync. The platform fee is a single global rate
  (`STRIPE_PLATFORM_FEE_BPS`, default 25 bps = 0.25%), applied as the application fee on
  every direct charge.
- **Webhook** (`/api/stripe/webhook`, Next.js route, `nodejs` runtime): one endpoint for
  both platform and Connect deliveries (two dashboard endpoints, two signing secrets:
  `STRIPE_WEBHOOK_SECRET` + `STRIPE_WEBHOOK_SECRET_CONNECTED`). Uses the official
  `constructEvent` verifier. Handles `checkout.session.completed` / `payment_intent.succeeded`
  (flip booking to `confirmed`, set `paid_at` + `stripe_payment_intent_id`), `charge.*`
  (upsert the ledger), `charge.dispute.*`, and `account.updated`.
- **Booking link**: every charge carries `metadata.booking_id` + `metadata.source` (set on
  both the session and `payment_intent_data` so the CHARGE carries it). The webhook resolves
  `booking_id` and `business_id` (via `connected_account_id`) into the ledger row. `bookings`
  gains `paid_at`; the existing `stripe_payment_intent_id` is set on payment.

### Out of scope (follow-ups; schema already laid)
Internal `/schedule` payments + send-a-payment-link, the refunds UI/action, and the
transactions dashboard. Kiosk Stripe Terminal is now built server-side (see "Kiosk POS"
below); wiring the PrimeKiosk tablet to it is the last migration step.

### Marking a voucher redeemed
The owner still redeems each voucher on Groupon's own platform (the photo/code the
guest uploaded is kept in the booking's `notes`). Once done, they record it here via
`bookings.groupon_redeemed_at` (nullable timestamp, mirrors `checked_in_at`): the
bookings list shows an owner-only "Redeem" / "Redeemed" toggle on `source_channel =
'groupon'` rows. Independent of check-in and payment status; no RLS change (owner
already has full booking access).

## Kiosk POS (Stripe Terminal)

Supabase-native replication of the live Xano kiosk flow (Xano endpoints `connection-token_v6`
+ `payment-intent_v2`), so the PrimeKiosk tablet can migrate off Xano. The tablet does **card**
sales (Stripe Terminal) and **cash** sales. Builds on "Payments (Stripe)": a Terminal charge is
just a Connect **direct charge**, so the webhook already records it into `stripe_transactions`
(`source='kiosk'`) with no extra table.

### Tables
- `kiosks` — one row per physical tablet. New columns: `business_id?` (owning business),
  `slug` (the `kiosk` tag the tablet sends, its login username in the legacy app; unique),
  `stripe_account_id?` (per-kiosk Connect-account override), `terminal_location_id?`
  (`tml_...`, returned to scope readers), `simulated`. The connected account a kiosk charges =
  `kiosks.stripe_account_id` if set, else its business's `businesses.stripe_account_id`.
- `cash_sales` — the tablet's cash ledger (mirrors Xano `cash_sales`, but `amount_cents` is an
  integer, not Xano's text): `business_id`, `kiosk_id?`, `booking_id?` + `booking_ref` (raw id
  the tablet sends until it sends Supabase uuids), `amount_cents`, `type`, `product`, `status`,
  `source` (default `kiosk`), `kiosk_slug`, `created_at`. RLS: SELECT for owner (all) +
  business_manager / check_in (own business). Writes go through the service role (no write
  policy), like the Stripe ledger.

### Routes (Next.js, server-side; reuse `src/lib/stripe/server.ts`)
- `POST /api/kiosk/connection-token` — body `{ kiosk }`. Resolves the connected account from
  the kiosk (service role), creates a Terminal connection token on it. Returns
  `{ secret, location, account, simulated }` (Xano's shape).
- `POST /api/kiosk/payment-intent` — body `{ kiosk, amount, application_fee_amount?,
  booking_id?, idempotency_key? }`. Creates a `card_present` PaymentIntent as a direct charge on
  the account with the platform application fee (global rate, override honored), metadata
  `source=kiosk` + `booking_id` + `business_id`. Returns `{ payment_intent (= client_secret),
  id, account, amount, application_fee_amount }`. The charge records itself via the webhook.

Account resolution lives in `src/lib/kiosk/resolve.ts` (shared by both routes).

### Open before go-live
Only `kiosk4 -> Miami Skyline Cruises` is seeded (from Xano's mapping). Remaining kiosk ->
business assignments, and a real Terminal **Location** (`tml_...`) under each charged account
(readers register to a Location), are confirmed when the tablet is wired up (the last step).
A cash-sale write/read route and the tablet re-point are intentionally not built yet.

## Access control (RLS)

RLS is enabled on all app tables. Every policy is expressed through the
`current_staff()` SECURITY DEFINER function, which returns the caller's
`(staff_id, role, business_id)`. This avoids recursive policy lookups on `staff`.

General shape:

- **owner**: full access to everything.
- **business_manager**: read + write rows belonging to their `business_id`
  (`bookings`, `customers`, `business_tours`, `tour_pax_tiers` via the parent business).
- **check_in**: read `business_tours` / `tour_pax_tiers` for their business; read +
  update `bookings` only for tours they are assigned to via `staff_tours`. Can insert
  `customers` for their business. Cannot delete bookings.

Table-specific notes:

- `tours` / `tour_timeslots`: all roles can read; only `owner` can write. (Timeslots are
  shared, so managers never edit schedules.)
- `tour_slot_closures`: all roles can read; insert/delete is owner, or a manager whose
  business is assigned to the tour (`business_tours`). Closing affects every business
  sharing the departure, which mirrors reality: the boat itself is not going out.
- `customers`: owner + manager + check-in of the business can insert and read; update is
  owner + manager; delete is owner only.
- `bookings`: insert/delete is owner + manager (by business); check-in can read + update
  (check guests in) for assigned tours only.
- `business_tours` / `tour_pax_tiers`: owner full; manager read + write for their
  business; check-in read only.

When something returns no rows or a write silently fails, it is almost always RLS.
Verify the caller's role/business with `/dashboard/debug` and compare against the policy.

## Conventions

- UUID primary keys (`gen_random_uuid()`); `bigint identity` only for `audit_log`.
- Timestamps are `timestamptz`; `created_at` / `updated_at` on every table.
- Money is integer `*_cents`; never floats.
- Business operating timezone is `America/New_York` (see `businesses.timezone`).
