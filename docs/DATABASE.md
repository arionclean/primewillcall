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
full_name, email, phone?, is_active, can_create_bookings, can_edit_bookings,
can_check_in, can_void_bookings, can_add_to_peek, can_view_attachments,
can_redeem_groupon, can_view_details, can_use_caja, can_manage_sales, can_manage_team,
can_view_payments, pin_required, created_at, updated_at`
Role enum (`staff_role`): `owner`, `business_manager`, `check_in`. `owner` has no
`business_id`. A trigger links a new `auth.users` row to its `staff` row by email.

The `can_*` booleans are per-staff booking permissions, editable by the owner
on `/admin/staff/[id]` ("Permissions"). Owners ignore them (always allowed); they
gate managers and check-in staff. They come in two kinds.

**Write permissions** (`can_create_bookings`, `can_edit_bookings`, `can_check_in`,
`can_void_bookings`, `can_add_to_peek`, `can_redeem_groupon`) are enforced by the
bookings RLS policies plus the `bookings_enforce_update_capabilities` trigger. The
update policy admits a row to anyone holding any of edit / check-in / peek / redeem /
void; the trigger then checks each stamp against its own switch (`checked_in_at` needs
`can_check_in`, `peek` needs `can_add_to_peek`, `groupon_redeemed_at` needs
`can_redeem_groupon`, the void stamp needs `can_void_bookings`) and, without
`can_edit_bookings`, refuses any other change. `can_void_bookings` was
`can_delete_bookings` until migration `20260907240000_void_not_delete`; see "Void, not
delete" under bookings.
RLS alone cannot express column-level rules, which is why the trigger exists.
Service-role writers have no `current_staff()` row and pass through.

**View switches** (`can_view_details`, `can_view_attachments`) decide what the
bookings page fetches and shows. Off, `can_view_details` leaves the desk with the ID,
name, phone, guest count, note and check-in status (no email, no edit form; the note
stays because the desk needs it to check guests in);
`can_view_attachments` off hides the voucher photos. `can_redeem_groupon` also gates
seeing the Redemption Codes. These are screen-level: RLS is row-level and cannot hide
a column, so `bookingSelect()` in `bookings/list.tsx` leaves the withheld columns out
of both the server read and the browser refetch, and the Realtime patch drops them
from change payloads. A change payload on the wire still carries every column the
row policy allows; treat the view switches as privacy on the device, not a boundary.

**Manager switches** (all default on, so a manager keeps what they had until the owner
turns one off; owners always have them; check-in accounts never do):
`can_manage_sales` gates the `payments` function's money actions (refund a card or cash
sale, void a cash sale, move a sale between kiosks; the passcode is still asked) and the
matching buttons on `/admin/payments`; `can_manage_team` gates the People tab's writes
(add employee, change PIN, pause, remove), in the server actions and in the
`kiosk_employees` insert / update / delete policies, which read the caller's own staff
row; `can_view_payments` hides the Payments link and page (screen-level, the RPCs stay
RLS-scoped by business).

**Caja switch** (`can_use_caja`, default on) decides whether a check-in login gets
`/caja` (the desk's own cash + card for the day and the end-of-night count). The
sidebar hides the link and the page redirects without it, and RLS backs it:
`current_kiosk_slug()` returns NULL for an account without the switch, so the
per-kiosk `cash_sales` / `stripe_transactions` read policies match nothing. Owners
and managers are unaffected (they use `/admin/payments`).

Defaults: create/edit/check-in/peek/attachments/details/caja on, delete and redeem off
(new managers get delete on from the New team member form). Redeem was owner-only
before the switch existed, so the default preserves that.
`bookings.peek` marks a booking as manually entered into Peek (the boat's
reservation system); it is the same field the Xano sync carries, so both stacks
agree during the migration.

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
`/availability` page; read by the public `gp-*` edge functions so closed times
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
due_cents, created_at, updated_at`
`status` is the payment lifecycle the app exposes: `confirmed` (normal, shown with
no tag), `pending` (shown as "Waiting for payment"), and `cancelled`. Bookings created
from `/schedule` start as `confirmed`. The enum (`booking_status`) also contains the
legacy values `checked_in` and `completed`; the app no longer writes them. Check-in is
tracked independently of status via `checked_in_at` (set/cleared by the check-in
toggle and the check-in API), so a guest can be checked in regardless of payment status.

#### Void, not delete

Nobody deletes a booking (there is no DELETE policy, owner included; migration
`20260907240000_void_not_delete`). A booking that should not count is **voided**:
`void_booking(p_booking_id, p_reason)` sets `status = 'cancelled'` and the void stamp,
`voided_at`, `voided_by_staff_id`, `void_reason` (required, as typed) and
`voided_from_status` (what it was, for a restore). The row stays, and the activity log
records the update with its diff, so the owner sees who voided what and why. Building
on `cancelled` is deliberate: every manifest, report, message rule and the tablet
already leave cancelled bookings out, so a voided booking stops counting with no other
query touched. The screens tell the two apart by the stamp ("Voided" versus
"Cancelled"), and `void_reason` is withheld like the customer's email without `can_view_details`.

Guards, in layers: the Void button needs `can_void_bookings` (owners always); the
function re-checks it; RLS scopes which rows it reaches (SECURITY INVOKER); the
`bookings_enforce_update_capabilities` trigger refuses the stamp without the switch and,
for an account without edit, lets a void change nothing but the stamp and the status.
While `voided_at` is set, the `bookings_keep_voided_cancelled` trigger forces `status`
back to `cancelled` on any update (the edit form's status field, a status resend from
Xano), and `bookings_cancel_messages_on_void` cancels every pending `scheduled_messages`
row for the booking. `restore_booking(p_booking_id)` is owner only: status back to
`voided_from_status`, stamp cleared. Both functions raise short tokens (`not_allowed`,
`reason_required`, `already_voided`, `not_voided`, `not_found`) that the bookings list
maps to plain sentences.

Cash sales carry the same stamp (`cash_sales.voided_at / voided_by / void_reason`),
written by the `payments` function's `void_cash` action; see "Payments (Stripe)".

A void is also how **Xano deletions** are reconciled. Xano's booking trigger sends
nothing on a delete, so a booking removed in Bubble lives on here and keeps counting.
`scripts/reconcile_xano_ghosts.py` diffs every Xano-sourced row against Xano's public
booking listing (read-only) and, with `--live`, voids the ones Xano no longer has
(`voided_by_staff_id` null, reason "Deleted in the old system (reconciliation <date>)").
First run 2026-09-07: 278 bookings, all past tours (a first pass also caught 13 bookings
made in the minutes between the two reads; they were restored at once, and the script now
re-reads Xano's newest pages every run and never judges a row created after the Xano read).

`due_cents` (default 0) is what the guest still owes at the desk, separate from the
price in `total_cents`. The desk used to type it into the guest's name ("Alfred B Owes
$36"); now `/schedule` takes it as its own field (`create_booking(p_due_cents)`), the
bookings list shows an "Owes $36" tag to every role, and the edit form clears it once
collected. It also reaches the iPad through the Xano mirror (Xano `payment_status`
"pending" + `price` = the balance), which shows "Payment Pending" and collects it; the
tablet's "completed" comes back through the sync and clears it here (queue field
`due`, see docs/xano-mirror.md).

`public_token` (UNIQUE, NOT NULL, default `generate_booking_token()`) identifies a
booking on the public booking page (`/booking/<token>`, no auth). Native bookings
get a random 10-char token from the column default. Xano-synced bookings carry the
9-char token Xano already emailed to the guest (`bookingConfirmation_id`, the slug
in `bked.io/booking/<token>` links), written by `xano-booking-sync`, so those links
keep working here after cutover. The differing lengths mean the two families can
never collide. No anon RLS: the page reads server-side with the service role, only
ever by exact token (the /gp pattern).

That copy only happens when the sync CREATES the row. 77% of recent bookings were
created here first, from the OTA email (`legacy_id` `ota-...`), and Xano mints the
code after the insert trigger that calls the sync, so the echo never carries it and
`public_token` stays ours (which our own texts already carry, so it cannot be
overwritten later). `xano_confirmation_token` (indexed where not null) holds Xano's
code for those: the `xano-ticket-tokens` sweep (pg_cron, hourly, read-only on Xano,
at most 200 GETs by `xano_internal_id` per run, stamped only when the returned row's
`booking_reference` matches ours) fills it for upcoming bookings born in Xano (a
booking born here reaches Xano with no phone, so Xano never texted it a link). `/booking/[token]`
resolves `public_token`, `xano_confirmation_token` or `xano_internal_id` in one
query and requires exactly one match, since Xano reuses a PW- code now and then.
This is what lets `bked.io/booking/<code>` links (a registrar 301 to
`pro.primewillcall.com`, the Bubble app) keep opening once that subdomain points
here. Column, sweep and cron all retire with Xano.

`legacy_id` (UNIQUE) is the sync dedup key for imported / synced bookings; native
in-app bookings leave it null. The `xano-booking-sync` function derives it as
`ota-<ProductBookingRef>` when an OTA Product booking ref is present (so the SAME
booking dedups to one row whether it arrives via the email connector or the Xano
webhook, and OTA status resends update rather than duplicate), else the Xano
`unique_id`, else `xano-<id>`. `legacy_reference` keeps the raw OTA ref but is NOT
unique (the bulk import also stored channel/payment placeholders like `Groupon` and
`kiosk-sale-card` there), so it is a label, never a dedup key.

The sync treats a booking it already holds differently from a new one: for an
existing row it applies only what Xano owns (status, time, pax, check-in, reference,
channel, token, Peek, photos), never the business's copy of the tour (unless the
master tour changed), the guest row, the price or the breakdown. See "The echo of a
Xano-born booking" in `docs/xano-mirror.md`.

`xano_internal_id` and `xano_booking_id` say where the booking lives in Xano: its
`internal_id` (what `booking/v12` adds or edits by, and what Xano's echo is matched
on) and its numeric row id (what the iPad's PATCH addresses). The sync stamps both
from every echo; the mirrors stamp the internal id BEFORE calling Xano. A booking
born here therefore keeps `legacy_id` null (every "is this ours" rule reads that)
and is still recognised when Xano echoes it back. See "Xano mirror" below.

`inbound_email_id` (-> `inbound_emails`, since 2026-09-23) is the second "ours" mark:
the Mailroom email a booking was **created** from. The sync sets it on insert only, when
the Mailroom calls it, never on an update. An OTA booking keeps its `ota-<ref>` key (that
is what makes an amended email land on the one row), so without this mark the messaging
rules would read it as Xano's; since Make stopped posting OTA email into Xano, nobody
else texts those guests. `trg_native_booking_automations` fires for
`legacy_id IS NULL AND status <> 'pending'` **or** `inbound_email_id IS NOT NULL AND
status = 'confirmed' AND starts_at > now()`, and `enqueue-review-asks` takes it. Partial
index `bookings_inbound_email_idx`. See [`docs/mailroom.md`](mailroom.md).

### Xano mirror (bookings -> Xano)

The reverse of `xano-booking-sync`: every booking change made in this app is copied
into Xano through an outbox (`docs/xano-mirror.md`). Migration `20260908100000_xano_mirror.sql`.

- `xano_mirror_settings` (single row): `enabled` (default false). Owner select/update.
- `xano_mirror_queue`: `booking_id`, `op` (`create`/`update`), `fields` (the mirrored
  fields that changed, merged across edits), `status` (`pending`/`sending`/`sent`/`failed`),
  `attempts`, `next_attempt_at`, `last_error`. Partial unique index: one pending row
  per booking. RLS: owner select only; nothing writes through the API. No screen
  reads it either (the owner's choice); it is read by SQL.
- `enqueue_xano_mirror()` (AFTER INSERT OR UPDATE on bookings, SECURITY DEFINER):
  skips writes whose `x-sync-origin` request header is `xano` (the sync, the ghost
  script) or `mirror` (the kiosk sale flow, the worker); on INSERT queues a `create`
  only for a booking born here that no other mirror owns (`legacy_id` null, not
  Groupon, not awaiting payment); on UPDATE queues an `update` when time, product,
  status, pax, check-in or note changed and the booking has a Xano row to address.
  `xano_mirror_origin()` reads the header; `text_array_union()` merges the fields.
- `claim_xano_mirror_rows(batch)` (SECURITY DEFINER, service_role only): the worker's
  `FOR UPDATE SKIP LOCKED` claim; a row stuck in `sending` for ten minutes goes back
  to pending first.
- pg_cron job `xano-mirror-dispatch`, every minute, same shape as the messaging
  dispatcher (vault `dispatch_cron_secret`).

### create_booking() (the one way a booking is created)

`create_booking(p_business_tour_id, p_date, p_slot_start, p_customer_name, ...)` inserts
the customer and the booking **in one transaction** and returns
`(booking_id, public_token, total_cents, starts_at, ends_at)`. Migration
`20260816120000_create_booking_rpc.sql`.

Both callers go through it:

| Caller | Mode | Guards |
|---|---|---|
| `/schedule` staff form (`schedule/actions.ts`) | `p_pricing => 'tiers'` | closures and inactive slots allowed (staff override) |
| public `gp-book` edge function | `p_pricing => 'groupon'` | `p_respect_closures`, `p_active_slots_only` both true |

What the database decides, not the caller:

- **The slot duration.** Read from `tour_timeslots`, so `ends_at` is always the tour's
  real duration. `/schedule` used to post `slot_duration` from the form and trust it.
- **The prices.** `tiers` mode reads `tour_pax_tiers`; `groupon` mode reads
  `business_tours.groupon_fee_cents`. The caller sends quantities only. The single
  exception is `p_total_override_cents`, the deliberate desk-side adjustment, which moves
  the charged total and leaves the breakdown at list prices.
- **The UTC timestamps.** `(date + time) AT TIME ZONE 'America/New_York'` resolves the
  real offset for that date, DST included. This replaced a hand-rolled offset parse that
  had been copied into three TypeScript files.

`SECURITY INVOKER`, so **RLS still decides**: the staff form runs as the signed-in user
and is governed by the `customers` / `bookings` policies; `gp-book` runs as the service
role and bypasses them, exactly as before. A policy denial arrives as SQLSTATE `42501`.
Failures raise a short stable token the callers map to their own wording:
`tour_not_available`, `bad_slot`, `slot_closed`, `no_prices`, `no_guests`,
`groupon_not_available`.

The `on_native_booking_created` trigger still fires from the insert inside the function
(`legacy_id` is NULL at insert time), so the messaging automations are unaffected.

### staff_tours
`staff_id, tour_id, created_at` — tours a staffer sees from every business. For a
`check_in` login these are its assigned tours (the only ones it sees). For a
`business_manager` they are extra: the manager keeps their own business and also sees
every business's bookings on these tours (since 2026-10-13, `manager_shared_tours`;
first use: Miami Skyline's manager and the Jet Ski, whose bookings sometimes land under
Key West or Miami Jet Ski Tours). Set by the owner on `/admin/staff/[id]` ("Tours they
see from every business"). Only the owner writes a manager's rows: `staff_tours_write`
lets a manager write rows for their own business's check-in logins only, since a row
on themselves would widen their own access.

### audit_log
`id bigint pk, occurred_at, actor_staff_id?, actor_kiosk_id?, business_id?, employee_id?,
employee_name?, entity, entity_id? (text), action, changed text[], payload jsonb, source`
— what staff did in the web app, written by the `log_staff_change` trigger on every
table staff edit (only for a real staff session; system writes are skipped) and by the
`payments` function for its own writes. `employee_id` is the person behind a shared
login (`staff.pin_required`), read from the `x-employee-id` request header. Read with
`kiosk_events` through `activity_feed()` on `/admin/staff` (Team, People tab). Owner reads all; a
manager their business's rows and their own; check-in their own. See
docs/kiosk-employees.md "The web app".

### kiosk_closings (the end-of-night close)
`id uuid pk, kiosk_id, kiosk_slug, business_id, business_date date, date_label?,
sales_count, card_count, cash_count, total_cents, card_cents, cash_cents,
commission_cents?, commission_cents_corrected?, corrected_at?, corrected_by?,
correction_note?, total_cash_cents (generated), closed_by_name?, employee_id?,
products jsonb, app_build?, device_id?, emailed, emailed_to?, printed_at?, closed_at,
created_at, updated_at` — one row per kiosk per business day. Written by the
`kiosk-closing-report` edge function through `record_kiosk_closing()`, before the email
is attempted: the close is the record, the email is a copy of it.

The commission staff type at the desk is money that leaves the till, so it needs a row
that can be totalled and corrected. Two columns, never one: `commission_cents` is what
the tablet reported and is never edited in place, `commission_cents_corrected` holds an
owner's fix with `corrected_at` / `corrected_by`, and
`total_cash_cents` (cash less the effective commission) is generated, never typed. It
can go negative when a commission exceeds the night's cash, which is worth seeing.

From tablet build 27 nobody types the commission. It is each seller's, worked out by
`seller_commissions()` (see below), and `kiosk-closing-report` records
the sum of that night's sellers in `commission_cents` when the tablet sends
`commission_auto: true`. Builds 21 to 26 still send a typed figure and are recorded as
before. The column, the owner's correction and Cash close are unchanged either way.

### seller_commissions() and team_commissions() (the desk commission, per seller)
`seller_commissions(p_from date, p_to date, p_kiosk_slug text = NULL)` returns one row
per seller, per kiosk, per New York day in the range: `business_date, kiosk_slug,
business_id, employee_id, employee_name, sales, sales_cents, commission_cents`. The rule
lives here and nowhere else: a seller whose sales at a kiosk for the day reach the kiosk's
`commission_from_cents` (default $500) earns 10% of ALL of that day's sales, rounded to
whole dollars ($550 earns $55, $499 earns nothing). A kiosk with `commission_step_cents`
pays by milestones instead: the sales are rounded DOWN to that step before the 10%.
kiosk1 (Key West) is the one that does, from $1,000 in $500 steps: $1,000 earns $100,
$1,385 still $100, $1,500 earns $150 (2026-10-26, checked against every kiosk1 night
since 2026-09-12). Both are columns on `kiosks`, set by SQL; no screen edits them, and
nothing on the tablet changes when they do. Team -> Sales works past days out again
from the sales, so a change rewrites that kiosk's history there, while a recorded close
keeps the commission it was saved with. Sales are the kiosk's `cash_sales` rows, cash and card alike, net of refunds,
voided and failed ones left out (the same rows the tablet's sales screen totals). Each
kiosk counts on its own, because the commission is paid from that kiosk's cash. Who sold
it is the PIN on the sale (`cash_sales.employee_id`); a sale with no PIN earns nobody a
commission. `business_id` is the kiosk's. SECURITY INVOKER, so `cash_sales` RLS decides
what a caller sees; the rule needs every sale of a kiosk-day, which only the service role
and the owner see, so those are its readers.

Readers: `kiosk-read` (`action: 'commission'`, the tablet's Commission button on the sales
screen) and `kiosk-closing-report` (the close), one kiosk and one day, both through
`_shared/kiosk-commission.ts`, so what a seller sees during the day is what the close pays
out. And `team_commissions(p_from date, p_to date, p_business uuid = NULL)`, each
person's `commission_cents` over a range (a business filter keeps that
business's kiosks), the Commission column on Team -> Sales. Owner only, with the check
inside the function like `team_sales`: anyone else gets no rows.

`correction_note` is the owner's free-text note on the night (the "Add note" link under
the kiosk name on `/admin/payments/cash`, written by `saveNightNote`). Despite the name it
is not tied to a correction: it is the one place to say what the figures cannot ("Alex
owes $20, paying Monday"). A reprint from the tablet never touches it, saving it leaves a
completed night completed, and only a night with a close has a row to carry one.

`business_date` is the day the tablet says it is reporting, parsed from its date label,
not the clock when it posted: kiosk3 closes after 8pm ET and kiosk1 sometimes past
midnight, and both belong to the day they sold on. `UNIQUE (kiosk_id, business_date)` is
what makes a reprint or a re-send correct that night's row instead of adding a second,
so counting closings counts nights. A re-send clears an existing correction only when
the tablet's commission actually changed; reprinting the same figures leaves the fix
alone.

RLS: owner all, `business_manager` SELECT on their own business. No staff INSERT policy
(the tablet writes through the service role) and only the owner may correct a row.
`kiosk_events` still gets its `closing_report` line per attempt; that is the activity
feed, this is the ledger. Backfilled from those events for 2026-09-09 onward, where the
card/cash sale COUNTS and the product breakdown were not recorded and stay at their
defaults.

### Legacy / unused
`kiosk_tours` remains from the original schema but nothing in the app reads it. Slated for
removal once confirmed dead. Do not build on it. (`kiosks` is no longer dead: it now maps
each PrimeKiosk tablet to a business + Stripe Connect account. See "Payments (Stripe)" →
"Kiosk POS".)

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

### inbound_emails
The Mailroom's log. `id, provider ('resend'), provider_email_id, received_at,
from_address, to_addresses[], subject, raw_text, legacy_company_id, status ('received' |
'parsed' | 'booked' | 'failed' | 'ignored'), attempts, last_attempt_at, error, booking_id?
-> bookings, business_tour_id? -> business_tours, match_queue_id, steps (jsonb), warnings
(text[]), alert_sent_at, ignored_at, ignored_by? -> staff, created_at, updated_at`. Unique
on `(provider, provider_email_id)`.

One row per inbound OTA email, written by `email-inbound` **before** any parsing, so an
email that reached us can never disappear without a trace. This is the migration of Make's
execution history, and it is the intake's whole safety net: `status` + `attempts` drive the
`email-inbound-sweep` cron, which retries anything still `received` (the parse writes
nothing twice and the booking upsert is keyed on the OTA reference, so a retry is free).
`parsed` means "read fine, not a reservation" (a bounce, a newsletter), deliberately not a
failure. `failed` means a person owns it (out of attempts, or an email that looks like a
booking but reads as nothing); only `mailroom_retry` sends it round again. `steps` is what
the latest pass did (fetch, read, book: outcome, timing, what it read or answered), kept
when a pass fails. `warnings` holds codes for details a booked email lacked
(`no_guest_count`, `guest_count_mismatch`, both alerted; `no_guest_name`, `no_channel`,
screen only). Owner-only select; no write policy at all, because every write is a
service-role edge function or one of the owner functions below, and the log is worthless
if staff can edit it. In the `supabase_realtime` publication for `/admin/mailroom`.

Functions: `mailroom_claim_pending(limit, max_attempts, retry_after_minutes)` and
`mailroom_claim_alerts()` (service role only; the sweep's retries under `FOR UPDATE SKIP
LOCKED`, and every row a person has not been told about, stamped `alert_sent_at` in the
same statement); `mailroom_summary()` (SECURITY INVOKER, the screen's health line over the
whole log); `mailroom_retry(id)` and `mailroom_set_aside(id)` (SECURITY DEFINER with an
owner check inside; they change only the processing state, never the email, and Retry
kicks a sweep run through `pg_net`).

### inbound_email_settings
Single row (`id boolean primary key`). `alerts_enabled, silence_minutes (180),
quiet_from_hour (22), quiet_to_hour (8), max_attempts (5), last_silence_alert_at,
updated_at`. Owner select + update.

`silence_minutes` is the one that matters: the sweep compares it against the newest
`received_at` and alerts when the intake goes quiet, which is the failure no row can report
(a deleted forwarding rule, an edited MX record). It only fires once an email has ever
arrived, and sleeps through the quiet hours. See
[`docs/mailroom.md`](mailroom.md).

## Groupon convenience fee (public /gp page)

`/gp` is a public, unauthenticated page where a Groupon customer uploads a voucher
photo, the product is matched, and a `pending` ("waiting for payment") booking is
created on the `groupon` channel. It is the Supabase-native rebuild of the legacy
Bubble/Xano voucher widget. Payment now runs through Stripe (see "Payments (Stripe)"):
the pending booking is created, then a Checkout Session collects the convenience fee. If
the business is not yet onboarded to Stripe, it gracefully falls back to the pre-Stripe
behavior (booking held, fee collected manually).

**A $0 fee skips Stripe entirely.** Stripe will not take a payment under $0.50, so a
product whose `groupon_fee_cents` is `0` (Jet Ski, today) used to sit `pending` forever:
never paid, so never texted and never mirrored to Xano. There is nothing to charge, so
`gp-book` creates the booking `confirmed` and mirrors it to Xano itself, since the webhook
that normally does the mirroring never fires for it.

**An abandoned checkout is not a booking.** The booking has to exist before payment (the
Checkout Session carries its id in metadata), so a guest who opens the payment page and
walks away leaves an unpaid `pending` row that Xano never hears about. `gp-book` therefore
sets `bookings.awaiting_payment` when it hands the guest a Checkout page, and the
`bookings_select` policy hides any row that is `awaiting_payment AND paid_at IS NULL AND
status = 'pending'`. The webhook clears the flag in the same write that confirms the
booking. All three conditions must hold for a row to be hidden, so a missed webhook leaves
the booking visible rather than lost. Bookings never handed a payment page are unaffected:
the $0 path, the manual-collection fallback, and `pending` bookings synced from Xano all
stay visible. Service-role callers bypass RLS, so the guest's own `/booking/<token>` page
still shows it and they can come back and pay.

### Schema
- `bookings.awaiting_payment` (bool, default false) — set while a /gp guest holds an
  unpaid Stripe Checkout page. Hidden from staff by `bookings_select`; cleared by
  `stripe-webhook` on payment. Nothing else in the app writes it.
- `business_tours.groupon_fee_cents` (int, nullable) — the owner-managed per-passenger
  convenience fee for that product. `NULL` = the product does not accept Groupon;
  `0` = offered free. Owners edit this on the owner-only `/admin/groupon` page.
- `gp-vouchers` storage bucket (public read) — the uploaded voucher photos. Writes are
  done server-side with the service role, so there is no anon insert policy.
- `businesses.groupon_merchant_names` (`text[]`, default `{}`) — extra Groupon storefront
  names this business sells under, beyond `businesses.name`. Groupon lists one operator
  under several storefronts, and only some of them are real businesses: Miami Skyline
  Cruises also sells as "Miami Star Island Cruises" and "Miami Tour Bus". Drives the
  merchant gate below. No admin UI yet; set it in SQL.
- `groupon_candidates()` — SECURITY DEFINER RPC returning the Groupon-enabled
  `business_tours` (fee not null, active) joined to business + tour, with each tour's
  `tour_name_aliases` as a `text[]` and the business's storefront names as
  `merchant_names`. The validator feeds this small candidate set to the vision model; the
  fee always comes from this row, never from the model.

### Request flow (all server-side, service role; no anon DB access)
- `gp-validate` (edge function): uploads the photo to `gp-vouchers`, then hands the public URL
  to the `gp-voucher-vision` edge function and returns
  `{ valid, businessTourId, productName, feeCents, passengers, voucherCode, imageUrl }`.
  The edge function ports the Xano vision chain (~1.5s avg there): Google Cloud Vision
  TEXT_DETECTION OCR (`GOOGLE_API_KEY`), Groq llama-4-scout vision as OCR fallback, the
  product match below (zero AI in the common case), and Groq `openai/gpt-oss-120b` for
  passenger + redemption-code extraction (the "1 of 1 = one voucher, not one passenger"
  trap is handled in the prompt; OpenAI is the extraction fallback). AI keys live as
  **Supabase function secrets**, not app env. Deployed with verify_jwt on; the route calls
  it with the service role key. If the function is unreachable the route degrades to a
  graceful "couldn't read the voucher".
  **The voucher code is read from the OCR text first** (`_shared/gp-voucher-code.ts`: the
  labelled Redemption Code, a printed voucher's bare code line, then the Groupon `VS-`
  number), and the model's code only counts when the text had none and it is shaped like a
  code. **A voucher with no readable code is refused** (`error: "missing_code"`): staff
  redeem by the Redemption Code, and the screenshot guests send most is the app's voucher
  card, where the code sits behind a "View Voucher" tap. Graded on 156 stored uploads
  (120 most recent plus 36 shadow rows), 13 of 108 accepted uploads had no code anywhere
  and every one was that card, the "My Groupons" list, the purchase confirmation or an
  unrelated page; zero vouchers with a visible code were refused. Real OCR text for each
  layout is replayed in `_shared/gp-voucher-code.test.ts`.

  **Product match** runs three deterministic tiers over `groupon_candidates()`, most
  precise first, before the model is asked to decide:
  1. **title** — a product name or `tour_name_aliases` entry appears verbatim in the OCR
     text (compared with punctuation and case stripped). Longest hit wins, since a longer
     title is a more specific one; an equal-length tie goes to the title with more words,
     so the answer never depends on the order the catalog rows came back in. A title must
     be at least **two words**: a one-word product name is a category, not a title, and
     it appears inside other products' titles. "Transportation" (the fee-bucket product)
     sat verbatim in "Everglades Tour with Transportation from Miami" and tied
     "Everglades Tour" on length, so Everglades guests were booked onto Transportation and
     shown its 8am-8pm departures. The matcher lives in
     `supabase/functions/_shared/gp-match.ts`; `gp-match.test.ts` replays the real OCR
     text of the vouchers that broke it.
  2. **fuzzy** — the title's words appear together inside a short window of the OCR text,
     so one dropped, inserted, or misread word no longer loses the match. This is the tier
     Xano bought with its scoring lambda and the one the first port was missing. Two
     guards keep it honest: a title whose *distinguishing* word (boat, combo, sunset,
     island, …) is absent from the voucher is rejected outright, and a window carrying a
     *splitter* the title does not claim is skipped, so a "City Tour and Boat Combo"
     voucher cannot land on the plain city tour. If two products score within 0.1 of each
     other the match is treated as ambiguous and handed to the model.
  3. **merchant** — the storefront name alone, and only when that business has exactly one
     Groupon-enabled product. The storefront says who sold the voucher, not what it is
     for: "Miami Skyline Cruises" is printed on that business's city-tour vouchers too, so
     it must never outrank a title match, and when the business sells several products the
     tier stays silent rather than coin-flip the product and its fee.

  Anything still unmatched falls to the model, which picks from the same candidate list,
  **gated on the merchant**: the model's answer is only accepted when the voucher text
  names one of the `merchant_names`. Asked to choose from a catalog the model returns the
  closest entry even when nothing fits, and a real voucher for "Skyline & Coast Cruise"
  sold by *N.Y.C Skyline Tours & Cruises* came back as Miami Skyline Cruises, which would
  have booked a Miami tour and charged the fee. The deterministic tiers are deliberately
  exempt from the gate: they already require one of our own product titles in the voucher,
  and gating them would drop real vouchers whose photo is too poor to read the storefront
  line. The fee always comes from the matched row, never from the model.
- `gp-slots` (edge function; body `{ business_tour_id, date }`): active `tour_timeslots` for the matched
  product's master tour, past times hidden for today (NY), minus any
  `tour_slot_closures` for that date. Replaces Xano `manage_slots`.
- `gp-book` (edge function): re-validates the product + fee (and rejects a time closed for
  that date), creates the customer
  (`legacy_source = 'groupon'`) and a `pending` booking (`source_channel = 'groupon'`,
  `legacy_reference = <codes, comma-joined>`, `groupon_voucher_codes = <one per voucher>`,
  `total_cents = fee × passengers`, the fee as a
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

**Account shape.** New accounts are created with controller properties
(`connectControllerParams()` in `supabase/functions/_shared/stripe.ts`), never
`type: "express"`. The shorthand sets `controller.fees.payer = application_express`, which
bills Stripe's Connect fees ($2 per monthly active account + 0.25% of payout volume) to
PRIME. New accounts are Standard (`stripe_dashboard.type: full`, `fees.payer: account`,
`losses.payments: stripe`, since 2026-10-26): the business has its own Stripe login, Stripe
runs onboarding and bills the business, and the platform pays nothing. Stripe refuses an
Express dashboard with `fees.payer: account`. Accounts made between 2026-08-19 and
2026-10-26 have no dashboard at all (Key West's current one, Skyline's and Jet Ski's
waiting ones); the type is permanent, so they need replacing. Each business migrates using
the three columns below; the owner sees every account as a card on
`/admin/businesses/[id]` (`stripe-connect` action `accounts`). Full runbook, including the kiosk
Terminal step that is deliberately not built yet, in
[`docs/stripe-fee-free-accounts.md`](stripe-fee-free-accounts.md).

- `businesses.stripe_account_id_pending` (text, unique): a new fee-free account while it
  onboards. Takes no charges; the live account keeps every charge until the switch.
- `businesses.stripe_account_id_legacy` (text[]): retired accounts, oldest first.
  Reference only, so the old account stays findable while its balance pays out.
- `businesses.stripe_fees_payer` (text): `controller.fees.payer` of the live account,
  synced from Stripe. `account` = Prime pays no Connect fees. `application*` = Prime is
  billed. NULL until the first status refresh.

Switching accounts never strands a refund: the refund action routes by
`stripe_transactions.connected_account_id` (the account the charge settled on), not by the
business's current account.

### Tables
- `stripe_transactions` — the payment ledger, one row per Stripe charge / payment_intent,
  deduped on `stripe_id`. Columns include `business_id`, `connected_account_id`,
  `charge_type` (`direct` | `destination`), `amount`/`application_fee`/`stripe_fee`/`net`/
  `amount_refunded` (all cents), `status`, `dispute_status`, `source`, `booking_id` +
  `booking_ref` (from `metadata.booking_id`), `receipt_url`, `stripe_created`, and the full
  `raw` jsonb. Populated by the webhook from `charge.*` events; `net`/`stripe_fee` come from
  the charge's balance transaction (a gap the Xano webhook left at 0).
- `stripe_refunds` — refund ledger (`stripe_refund_id`, `transaction_id`, `business_id`,
  `booking_id`, `amount`, `reason`, `status`, `created_by_staff_id`, `raw`). Written by the
  refund action (below); the webhook `charge.refunded` reconciles the transaction totals.
- `stripe_events` — webhook idempotency + audit (`id` = Stripe `evt_...`, `type`, `account`,
  `payload`, `received_at`, `processed_at`, `error`).
- `stripe_payouts`: one row per Stripe payout to a business's bank, deduped on
  `stripe_payout_id`: `business_id`, `connected_account_id`, `amount` (cents), `currency`,
  `status` (Stripe's `pending` | `in_transit` | `paid` | `failed` | `canceled`),
  `arrival_date` (a plain DATE: Stripe sends the arrival day as midnight UTC, so it is never
  shifted to New York), `automatic`, `method`, `destination_id` + `bank_name` + `bank_last4`
  (from the payout's expanded `destination`, so no second Stripe call), `failure_code` /
  `failure_message`, `stripe_created`. Three writers converge on the row: the webhook's
  `payout.*` events, `stripe-reports`' `overview` (re-reads each account's latest 30 every
  time the Payouts tab opens) and its one-time `backfill` (811 payouts on 2026-10-06, back
  to 2024-04). Older payouts to a since-replaced bank have no bank name (Stripe returns the
  deleted account as an id only). What went INTO a payout is not stored; it is read live.
  In the realtime publication.
- `stripe_disputes`: one row per Stripe dispute (chargeback or inquiry), deduped on
  `stripe_dispute_id`: `business_id`, `connected_account_id`, `charge_id`, the links to our
  ledger (`transaction_id`, `booking_id`, `customer_name`, from `stripe_transactions` by
  charge id), `amount`, `currency`, `status` (Stripe's eight values), `bucket` (GENERATED from
  status: `needs_response` | `under_review` | `won` | `lost` | `closed`, the one grouping the
  list filter, the summary and the tab count share), `reason`, `network_reason_code`,
  `card_brand`, `is_charge_refundable`, `evidence_due_by`, `has_evidence`,
  `evidence_past_due`, `submission_count`, `stripe_created`. Writers: the webhook's
  `charge.dispute.*` events (re-read from Stripe, like payouts), `stripe-disputes`' `sync`
  (every account's whole history, each time the Disputes tab opens; 19 disputes on
  2026-10-06, all 18 closed ones lost without an answer), and its `save` / `accept`. The
  evidence itself is never stored here: it lives in Stripe and is read live, so a draft can
  never disagree with what the bank will see. In the realtime publication.
- `cash_sales` — the PrimeKiosk tablet's cash ledger (`business_id`, `kiosk_id`,
  `booking_id`/`booking_ref`, `amount_cents`, `type`, `product`, `status`, `kiosk_slug`,
  the refund columns, and the void stamp `voided_at` / `voided_by` / `void_reason`). A
  cash sale is never deleted: the `payments` function's `void_cash` action (owner or the
  business's manager, refund passcode, reason required) stamps it, `payments_scope`
  lists it with `effective_status = 'voided'` (the search word "voided" finds it) and
  `payments_summary` and Caja leave it out of the cash total and count. A sale with a
  refund on it was real and cannot be voided, and a voided sale cannot be refunded
  (`cash_sales_void_xor_refund`). Card sales are not voided: a captured charge is
  refunded instead.
  Card kiosk sales need no table: a Terminal PaymentIntent is a direct charge, so the webhook
  records it into `stripe_transactions` with `source='kiosk'`.
- `kiosks` (Kiosk POS columns) — `business_id`, `slug` (the tablet's login tag; unique),
  `stripe_account_id` (optional per-kiosk Connect override), `terminal_location_id`
  (superseded, no longer read), `simulated`. Maps a tablet to the connected account its
  sales settle on.
- `kiosk_terminal_locations` (2026-10-13): the Stripe Terminal Location (`location_id`,
  `tml_...`) a kiosk's card readers use on each account (`stripe_account_id`) it has charged
  on; primary key (`kiosk_id`, `stripe_account_id`). A Location belongs to one account, so
  `kiosk-connection-token` returns the one for the account the kiosk charges on NOW, and a
  business's switch to its new Stripe account moves its readers with it. The internal
  `stripe-account-switch` function creates the target account's rows (copying the old
  Location's name and address) before it switches, and refuses to switch if it cannot.
  Backfilled from `kiosks.terminal_location_id`. Owner may read; only the edge functions
  write. See docs/stripe-fee-free-accounts.md.

- `kiosk_sales` — kiosk **card flow v2** (docs/kiosk-card-flow-v2.md): one row per card
  sale, written by `kiosk-sale-start` BEFORE the reader is asked for the card (`ref` = the KS
  code, `amount_cents`, `customer_name`, `payment_intent_id`, `stripe_account_id`, the hidden
  pending `booking_id`, the `xano_payload` the server mirrors to Xano once paid). `status`
  pending -> paid (by `completed_by` tablet, sweep or reuse) or abandoned; `tablet_acked_at`
  marks that a tablet showed the paid outcome, which is what stops a captured payment from
  ever being attached twice. Service role writes only; staff read by business.
- `kiosk_events` — append-only stream from the tablets (`kiosk-log`) and the kiosk sale
  functions: reader connected/dropped/battery, sale started, card result with the SDK error,
  sale completed, Xano mirror results. `kiosk_slug`, `app_build`, `device_id`, and `ref` (the
  KS code) on every row. In the realtime publication. Same read policy as `cash_sales`.
- `kiosk_employees` — the people who use the tablets (docs/kiosk-employees.md), one pool
  shared by every business (no business column, by the owner's choice): `name`,
  `staff_id?` (the same person's website login, unique; not used by the screens yet),
  `pin_hash` + `pin_salt` (`sha256(salt:pin)`, unique across all active employees via the
  `kiosk_pin_in_use` definer function), `is_active`, `last_seen_at` / `last_seen_kiosk`.
  Any active staff reads; owner and business managers write. Referenced by
  `kiosk_events.employee_id` (+ `employee_name`), `kiosk_sales.employee_id`,
  `cash_sales.employee_id` and `bookings.kiosk_employee_id`, all `on delete set null`.
- `kiosks.pin_required` (default false): the PIN switch. `pin_idle_lock_seconds` (120) is
  unused: the app no longer auto-locks, by the owner's choice.
- `kiosks.card_flow` (`v1` default, `v2`), `reader_low_battery_pct` (25),
  `reader_block_battery_pct` (10) — the per-kiosk rollout switch and battery thresholds the
  tablet reads through `kiosk-config`. An old build ignores them.

### RPC
- `stripe_payments_summary(p_start, p_end)` — gross / net / stripe_fees / application_fees /
  refunded / count for a date range, `SUM`'d in the DB. `SECURITY INVOKER`, so
  `stripe_transactions` RLS still scopes the totals by business. Superseded for
  `/admin/payments` by `payments_summary` (card + cash), kept until the deploy that stops
  calling it.
- `payments_summary(p_start, p_end, p_business, p_source)` — the same totals plus kiosk cash
  (`cash_sales` where `type='cash'` only; its `card` rows mirror Stripe charges and would
  double count). Backs the `/admin/payments` summary cards (never sum the ledger in JS: the
  1000-row read cap would truncate). `card_gross` / `cash_total` are what was taken and
  `card_refunded` / `cash_refunded` what went back (`refunded` is their sum, kept for older
  callers). The cards show each tender less its own refunds, with "$x refunded" under it:
  refunded cash left the drawer, so the Cash card must match what the desk holds.
- `team_sales(p_start, p_end, p_business)`: Team -> Sales. One row per person who took
  money on a tablet (`sales`, `cash_cents`, `card_cents`, each net of refunds; a sale
  refunded in full stops counting), from the same ledger as `payments_summary`: charges
  whose `source` is a kiosk slug, and `cash_sales` where `type = 'cash'`, voided left out.
  Credit comes from the sale, never from `bookings.kiosk_employee_id` (a tablet check-in
  overwrites that): `cash_sales.employee_id`, and for a charge the `kiosk_sales` row whose
  unique `ref` is the charge's `booking_ref`. Sales nobody can be credited with are one
  row with a null `employee_id`, so the rows add up to the tablets' total. Half-open range
  `[p_start, p_end)`. **Owner only**: an owner check inside the function (a manager can
  read the ledger for Payments, so no policy would stop them) returns no rows to anyone
  else. `SECURITY INVOKER`.
- `payments_feed(p_start, p_end, p_business, p_source, p_q, p_limit, p_offset)` — one page of
  the merged card + cash feed, newest first, with the whole-range row count in `total_count`
  (a `count(*) over ()` computed before the LIMIT). The union, sort, paging and count all
  happen in the DB: merging two tables in JS cannot be paged, because an offset applied to
  each source separately does not offset the merged list. `SECURITY INVOKER`. Backs the
  `/admin/payments` table and its pagination (50 rows per page).

### RLS
`stripe_transactions` / `stripe_refunds`: SELECT for `owner` (all) and `business_manager`
(own `business_id`); no INSERT/UPDATE/DELETE policies (the webhook + server actions write
with the service role, which bypasses RLS). `cash_sales`: SELECT for `owner` (all) and
`business_manager` + `check_in` (own `business_id`); the kiosk route writes with the service
role. `stripe_events`: RLS on, no policies (service-role only). `stripe_payouts` and
`stripe_disputes`: SELECT for `owner` only (the owner's call, 2026-10-06: managers do not see
payouts or disputes); no write policies, the functions write with the service role.

### Flow
- **Connect onboarding** (`/admin/businesses/[id]`, owner): the **Stripe accounts** cards,
  one per account the business has (Active, New in grey, Previous), read live from Stripe
  through `stripe-connect` (`accounts`): Open Stripe Express (login link) or Sign in to
  Stripe on an account with a dashboard, Finish setup with Stripe (hosted onboarding link)
  when Stripe needs details, and an **Add Stripe account** card that opens a Standard
  account (`create` for the first, `start_migration` beside a live one, which sets a
  no-login waiting account aside into `_legacy`). Each card also shows the payout **Bank**
  (last 4). When the bank turned down a transfer, Stripe marks it `errored` and sends
  nothing more there until the business enters it again (not a requirement, so it never
  shows in `currently_due`): the card says payouts are on hold. An account with a Stripe
  login fixes the bank there. One with no login gets **Update bank**: Stripe's embedded
  account-management form in a dialog (`stripe-bank-form.tsx`, `@stripe/connect-js`),
  fed by `stripe-connect` `account_session` (owner only, own accounts only, logged as
  "Opened Stripe's bank form"; needs the `STRIPE_PUBLISHABLE_KEY` secret). It is the only
  way: an onboarding link only collects outstanding requirements, `account_update` links
  are refused when Stripe collects requirements, and Stripe's docs say such accounts
  "must use embedded components". Stripe signs the account's contact in with a code
  first, and that cannot be turned off while Stripe collects requirements.
  Found 2026-11-13: one bounce also halted payouts on the business's other account paying
  into the same bank. There is no separate status box: the
  Active badge is the status. Coming back from Stripe's form (`?stripe=return`) runs
  `refresh`; webhook `account.updated` keeps the status flags in sync. The platform fee is a single global rate
  (`STRIPE_PLATFORM_FEE_BPS`, default 25 bps = 0.25%), applied as the application fee on
  every direct charge.
- **Webhook** (`stripe-webhook` Supabase edge function, `supabase/functions/stripe-webhook/`):
  one endpoint for both platform and Connect deliveries (two dashboard endpoints, two signing
  secrets: `STRIPE_WEBHOOK_SECRET` + `STRIPE_WEBHOOK_SECRET_CONNECTED`, set as Supabase
  function secrets). Deployed with JWT off; the Stripe signature is the auth. Uses the
  official `constructEventAsync` verifier (Deno has no Node crypto).
  Handles `checkout.session.completed` / `payment_intent.succeeded`
  (flip booking to `confirmed`, set `paid_at` + `stripe_payment_intent_id`), `charge.*`
  (upsert the ledger), `charge.dispute.*`, `payout.*` (upsert `stripe_payouts`; the payout is
  re-read from Stripe, not taken from the event, so an out-of-order `payout.updated` cannot
  turn a paid payout back into "in transit"), and `account.updated`. The Connect endpoint
  (`we_1TsTkvFK2DDqkJsmzF6KSCak`) has listened to `payout.created/updated/paid/failed/
  canceled` and `charge.dispute.funds_withdrawn/funds_reinstated` since 2026-10-06, next to
  the dispute and charge events it already had; the Payouts and Disputes tabs also sync
  on open, so a missed event only delays a row.
  On `checkout.session.completed` it also **emails the Stripe receipt** by setting
  `receipt_email` on the charge (the address Checkout collected) and copies that address
  onto the booking's customer when the row has none. Stripe does not send a receipt on its
  own for a direct charge unless the connected account has "Successful payments" emails
  on, and these accounts have no Dashboard page to switch it on, so without this step the
  /gp success page's "a receipt was emailed" was untrue for every payment.
- **Booking link**: every charge carries `metadata.booking_id` + `metadata.source` (set on
  both the session and `payment_intent_data` so the CHARGE carries it). The webhook resolves
  `booking_id` and `business_id` (via `connected_account_id`) into the ledger row. `bookings`
  gains `paid_at`; the existing `stripe_payment_intent_id` is set on payment.
- **Payments dashboard** (`/admin/payments`, owner + `business_manager`; `check_in` is
  redirected out since it has no ledger read): a merged card + cash table (date range,
  source and owner business filters, search, paged 50 at a time via `payments_feed`) plus
  summary cards from `payments_summary` (Total, Card, Cash, each net of its refunds). The
  range defaults to the current month to date.
- **Payouts** (`/admin/payments/payouts`, owner only): per business, account health in
  plain words (paused charges or payouts, what Stripe needs and by when, with a link to the
  business settings), one total "coming to the bank" (balance `pending` + `available`, plus
  payouts already sent and not yet arrived), split into the next payout (date and amount)
  and "later". Every number is summed over ALL the business's Stripe accounts, current and
  retired (`retiredAccountMoney` in `stripe-reports`), and the next payout is the earliest
  day across them: moving a business to a new account is internal and never shows on the
  card (the owner's call, 2026-10-13; it used to add a "left on the old account" line). The
  health badge is the current account's. The next payout comes from
  Stripe, which has no "upcoming payout" object (a payout exists only once it is sent): a
  sent payout not yet arrived wins (exact); otherwise the balance transactions still
  clearing are summed by `available_on`, and the earliest day (plus anything already
  available) is the next payout, since on these accounts a payout arrives the day its funds
  clear. The scan reads newest first and stops at the first charge already cleared, so it
  only reads what is pending (checked against Stripe on 2026-10-06: Key West $2,220.69 on
  Oct 7 and $418.54 on Oct 8, exactly its $2,639.23 pending); a banner pointing at Disputes when one waits for an answer; then the
  payout history from `stripe_payouts`, paged 50 at a time. Opening a payout lists every sale, refund, dispute and fee in it (Stripe fee
  and the payout volume fee split out), each matched to `stripe_transactions` for the guest's name
  and booking link. All Stripe reads go through the `stripe-reports` edge function (JWT on,
  owner or the service role only, never writes to Stripe). The browser calls it pinned to
  `us-west-2`, next to the database: from the default region the ledger lookups crossed the
  country and opening a payout took about a second longer.
- **Disputes** (`/admin/payments/disputes`, owner only; the tab's pill counts the ones
  waiting for an answer). Everything on the tab counts the last 30 days (the owner's call,
  2026-10-06: card networks and Stripe judge the rate month by month), except disputes
  still waiting for an answer, which always show. The dispute rate is disputes opened in
  the period over card payments in the same days (`stripe_dispute_rate(p_business,
  p_days)`; the window never starts before the first charge in our ledger, 2026-07-12, so
  both counts cover the same days; green under two thirds of Stripe's 0.75% limit, amber
  near it, red over it), then summary cards (needs an answer, waiting on the bank, won,
  lost, from `stripe_disputes_summary(p_business, p_since)`; both SECURITY INVOKER), a status filter and a business
  filter, and the list (soonest deadline first when filtered to "needs an answer"). Each
  dispute opens at `/admin/payments/disputes/<du_...>`: where it stands and the deadline,
  the money taken and the fee, the payment (card, wallet, how it was read at the desk, the
  security checks, Stripe's risk level), our booking (tour, guests, the check-in) and the
  guest. While the bank waits, the owner can do what Stripe's dashboard allows:
  fight it (every evidence field Stripe takes except shipping and Visa's enhanced evidence;
  the ones Stripe recommends for the dispute's reason first; files are PDF, PNG or JPEG,
  4.5 MB in total; save drafts freely, then send once after a confirm), accept it, or,
  while it is still an inquiry, refund instead through the `payments` function's
  `refund_card` (same passcode, same ledger). Empty fields arrive drafted from our records
  (guest, tour, date, a line of facts including the check-in), marked as such, and never
  over what is already saved in Stripe (Stripe itself pre-fills a chip-card note on
  card-present disputes). All of it runs in the `stripe-disputes` edge function (JWT on,
  owner only; `sync` also takes the service role), which writes `audit_log` for every save,
  submission and acceptance. Closed disputes show what was sent, read-only.
  **The rules that guard the one submission** live in `_shared/dispute-evidence.ts`:
  `submit` is always sent explicitly (Stripe's default for it is TRUE, so an update that
  leaves it out goes to the bank), only known fields are sent, Stripe's limits are checked
  first, and the status is re-read from Stripe right before any write (409 if it is no
  longer waiting). Once Stripe accepts a change, our copy and the activity log are
  best-effort: a failure there never turns a submission into an error on screen. Inquiries
  (`warning_needs_response`) cannot be accepted: Stripe leaves them as they are when closed,
  so the screen offers an answer or a refund, and a refund closes them (`warning_closed`).
  Tests: `deno test --node-modules-dir=none --allow-read
  supabase/functions/_shared/dispute-evidence.test.ts` (rules, and that the screen's field
  list matches the server's); `dispute-evidence.sandbox.test.ts` runs the whole answer in
  Stripe TEST mode (disputed payment, file upload and read-back, draft, clearing a field,
  one submission and a refused second one, accept, inquiry refund) and refuses to run
  without a test key: `STRIPE_SECRET_KEY=<sk_test_...> STRIPE_SANDBOX_ACCOUNT=<test acct>
  deno test --node-modules-dir=none --allow-env --allow-net --allow-read <file>`. Passed on
  2026-10-06 against test account `acct_1Q7lm92al3z20Yx8`.
- **Move a sale to another kiosk** (`moveSaleSource` in `admin/payments/actions.ts`): a
  tablet sometimes rings up a sale that belongs to another kiosk, so owner and the
  business's own manager can re-tag it. No money moves, so there is no passcode. It writes
  the new kiosk into the SAME column the totals already read (`stripe_transactions.source`,
  `cash_sales.kiosk_slug`), so every reader stays correct with no change: the feed, the
  totals, the Source filter, and that kiosk's `/caja` (whose RLS is `source =
  current_kiosk_slug()`). A card sale has a second copy in `cash_sales` (keyed
  `<ref>:card`), which is what the tablet totals its day's money and its close from, so
  moving a card sale moves that row too (until 2026-10-28 it did not, and a moved card
  sale kept counting on the old kiosk's iPad). The pre-move value is kept in `source_original` /
  `kiosk_slug_original`, with `source_moved_at` + `source_moved_by` for the trail, and the
  row shows "moved from Kiosk N".
  **The trigger is the point**: the webhook re-upserts a charge on every later Stripe event
  for it and recomputes `source` from the tablet's metadata, so a plain edit would silently
  revert. `pin_moved_transaction_source` / `pin_moved_cash_source` (BEFORE UPDATE) pin the
  kiosk once a sale has been moved, refusing every writer including the webhook. Only a
  write that also changes `source_moved_at` (the move action itself) may set it.
- **Refund** (`admin/payments/actions.ts`): owner or the charge's `business_manager`; creates
  the refund on the connected account (direct charge), records `stripe_refunds` with the
  acting staff, and optimistically updates the transaction (the `charge.refunded` webhook
  reconciles). `source='online'|'groupon'|'kiosk'` charges are all refundable here.
- **Customer payment link** (`POST /api/bookings/[id]/payment-link`): staff mint a Checkout
  link for a booking (RLS authorizes the read, direct charge on the business's account with
  the platform fee) and send it to the customer; surfaced by the "Payment link" button in the
  booking edit modal.
- **Kiosk POS (Stripe Terminal)**: the `kiosk-connection-token` (Terminal connection
  token) + `kiosk-payment-intent` (`card_present` direct charge with the platform
  fee) for the PrimeKiosk tablet. Both resolve the connected account server-side from the
  tablet's `kiosk` tag (`kiosks.slug`, via `src/lib/kiosk/resolve.ts`), so the caller can
  never pick the account. Card sales land in `stripe_transactions` (`source='kiosk'`) through
  the webhook; cash sales write `cash_sales`. Still needs go-live config (real Terminal
  Locations + kiosk->business mappings) and the tablet pointed here.

### Out of scope (follow-ups; schema already laid)
Taking payment inline in the internal `/schedule` new-booking flow, and saved-customer flows
(`customers.stripe_customer_id` is still a placeholder). Go-live config (platform key,
register the two webhook endpoints, connect each business, Terminal Locations) is the
remaining operational step.

### Marking a voucher redeemed
Each voucher is still redeemed on Groupon's own platform, by its Redemption Code
(`groupon_voucher_codes`, below; the guest's screenshots are in
`groupon_voucher_urls`). Once done, it is recorded here via
`bookings.groupon_redeemed_at` (nullable timestamp, mirrors `checked_in_at`): the
bookings list shows a "Redeem" / "Redeemed" toggle on `source_channel = 'groupon'`
rows to the owner and to staff with `can_redeem_groupon`. Independent of check-in
and payment status. The `bookings_enforce_update_capabilities` trigger refuses a
`groupon_redeemed_at` change from any non-owner without the permission.

### Redemption codes on the row
`bookings.groupon_voucher_codes` (`text[]`, one Redemption Code per voucher, in upload
order) is written by `create_booking()` from `gp-book`, and was backfilled from
`legacy_reference` for the /gp bookings made before the column existed (only entries
shaped like a code: the 6-10 digit Redemption Code or the older `VS-XXXX-...` voucher
number). The bookings list shows the codes to whoever may redeem (the owner, plus staff
with `can_redeem_groupon`), as a chip under the guest's name in both the desktop and phone layouts: one code
copies on click; several show the first plus a count and open a small list with a copy
button per code (Groupon redeems one code at a time) and a check on each code already
copied, plus "Copy all". Privacy mode masks them. The codes deliberately do not rely on
`legacy_reference`: `xano-booking-sync` overwrites that field with Xano's
`booking_reference` (the `GP-...` mirror reference) on every round trip, and it never
maps `groupon_voucher_codes`, so the column survives the mirror. The booking **note** is
a plain "Groupon redemption": every role reads notes, so it carries neither the code nor
the voucher URL (migration `groupon_voucher_codes_from_notes` scrubbed the old ones and
recovered the codes of the mirrored rows from them). The Xano mirror composes the fuller
"code X · voucher URL" note Bubble staff read from the two columns.

### Repeated vouchers
Guests reused a voucher screenshot to book again (found 2026-11-28: one 6-person voucher
on six bookings from Oct 16 to Nov 28, 17 repeats in all, every one checked in). The
`/gp` page stopped the same voucher twice inside one reservation, but only in the
browser, and nothing looked at bookings already made. Now both public steps refuse a code
that is already on a **live** booking (not cancelled, not voided, not an unpaid checkout,
so a guest who abandoned Stripe can come back and finish): `gp-validate` at upload, so the
guest is told before filling the form, and `gp-book` before it writes, which also refuses
the same code twice in one request. Both go through `usedVoucherCodes()` in
`_shared/gp-voucher-used.ts`, and the guest reads `VOUCHER_USED_MESSAGE` in the page's
existing error box.

A voucher shows two numbers, the Redemption Code and the Groupon number (`VS-XXXX-...`),
and a booking keeps only one in `groupon_voucher_codes`. So `gp-validate` records every
number read off an accepted voucher in **`groupon_voucher_scans`** (image URL, kept code,
`numbers[]`; it asks `gp-voucher-vision` with `debug: true` for the OCR text and runs
`findVoucherCodes` on it), and `gp-book` links those rows to the booking it creates (by
the image URLs the page sends back), so a later copy is caught whichever number is read.
The check matches against both that table and the bookings' codes. Kept off `bookings`
so recording a number fires no booking trigger. Owner-readable, nothing shows it.
Bookings made before 2026-11-28 have no row there: they are matched on their stored code
only (one row was added by hand for the Oct 16 voucher reused five times). It is a hard refusal: a guest who must change a booking calls, and
staff book it on `/schedule`. The lookup is `&&` on the GIN index
`bookings_groupon_voucher_codes_gin` (0.15 ms) and `groupon_voucher_scans_numbers_gin`.

`voucher_repeats(bookings)` is a PostgREST computed column (like `source_label`) that
returns the other live bookings sharing one of a row's codes, or null. Nothing reads it
yet: it is there for a staff-side flag on the bookings list, held back by the owner's
call (no visual change for now). The "Redeem" toggle is still only a mark and never asks
Groupon.

## Analytics source labels

`/analytics` groups bookings by `bookings.source_channel`, which holds whatever the
booking system sent: Bokun stamps its own channel names ("Default Channel", "Miami
Skyline", "www.miamicelebrityboattours.com - Website"), the Xano mirror renames /gp
bookings from `groupon` to `groupon-surcharge`, staff entries arrive as "Manual". The same
website showed under four names and "Default Channel" (the Bayside site's Bokun widget,
which is where the jet ski sells) meant nothing to staff.

### booking_source_labels

`channel (pk, raw source_channel, matched case-insensitively), label, updated_at`. The
`analytics_source_tour` RPC left-joins it and shows `coalesce(label, raw, 'Direct')`. A
channel with no row shows as is. The same rule is `booking_source_label(text)`, and
`source_label(bookings)` exposes it as a PostgREST computed column: the bookings list
adds `source_label` to its select (`bookingSelect()`), and the owner's rows show it in
place of the ID (the copy button stays; staff still see the ID). A Realtime change
payload never carries it, so the list reads the row again when `source_channel` changes. The raw value on the booking is never rewritten: RLS
(unpaid /gp rows), the Redeem chip and the Xano mirror all key on `source_channel`. Read by
every active staffer (the RPC is SECURITY INVOKER), edited by the owner only. There is no
screen for it yet; edit rows in SQL. One format: an OTA is its brand name, a website
widget is "<Site> - Website", the kiosk is "Kiosk - Card" / "Kiosk - Cash". Seeded
2026-09-07:

| Raw channel | Label |
| --- | --- |
| `groupon`, `groupon-surcharge` | Groupon |
| `kiosk-sale-card`, `kiosk-sale-tap` | Kiosk - Card |
| `kiosk-sale-cash` | Kiosk - Cash |
| `Viator.com`, `Viator`, `Viator.com<http://viator.com/>` | Viator |
| `civitatis.com`, `Civitatis`, `civitatis.com<http://civitatis.com/>` | Civitatis |
| `www.tiqets.com/en/`, `www.tiqets.com` | Tiqets |
| `www.klook.com` | Klook |
| `headout.com` | Headout |
| `www.tripshock.com` | TripShock |
| `Miami Skyline`, `Miami Skyline Cruises`, `Miami Skyline Cruisees` | Miami Skyline Cruises - Website |
| `Default Channel`, `Miami Star Island`, `Miami Star Island Cruises`, `Miami Boat Tours - Website`, `Miami Boat Tours/ Bayside Kiosk - Website`, `Miami Bayside Boat Tour`, `www.miamicelebrityboattours.com - Website` | Miami Bayside Boat Tour - Website |
| `Miami Sunset Boat`, `Miami Sunset Boat Cruises`, `Miami Sunset Boat Cruises - Website` | Miami Sunset Boat - Website |
| `Key West Sightseeing Tours`, `Key West Sightseeing` | Key West Sightseeing Tours - Website |
| `Prime-combo-sale`, `Prime combo-sale`, `Prime-combo sale` | Prime Combo Sale |
| `www.ineedtours.com` | I Need Tours |
| `miami architecture cruise`, `Miami Architecture cruises`, `architecture cruises` | Miami Architecture Cruise |

Bokun account per website, from the booking reference prefix: `4TH-` Skyline, `BOAT-`
Bayside and jet ski, `MIA-` Star Island, `SUN-` Sunset Boat.

### booking_source_options (what the desk can pick)

`channel (pk), sort_order, is_active, updated_at`. The `/schedule` form requires a
source and only accepts an active row; the value is stored verbatim as
`bookings.source_channel`, so a desk booking never lands blank ("Direct") again. Seeded
with the desk's real cases: Manual, Phone reservation, Miami Tour Bus, Big Dave, the
OTAs phoned in (Viator, GetYourGuide, Groupon, Civitatis) and the five website labels.
Owner-edited on the **Booking sources** tab of `/admin/businesses` (add, hide, reorder,
remove; no rename, since the name is stored on every booking that picked it, so a
misspelt source is hidden and a fresh one added); read by every active staffer.

### analytics_bookings (drill-down)

`analytics_bookings(p_start, p_end, p_source, p_tour, p_business_id)` returns the
bookings behind one source x tour cell (id, starts_at, customer, pax, status, created_at,
source, tour, business), capped at 300 and ordered by start time. It applies the same
range, non-cancelled filter and label mapping as `analytics_source_tour`, so the list
always matches the number that was clicked. SECURITY INVOKER: `bookings_select` scopes the
rows and the customers policy decides whether the name is readable (else "Guest"). Called
from the browser when a right-list item is clicked on `/analytics`; each row links to
`/bookings?date=<day>&booking=<id>`, the deep link the bookings page already honours.

## Time clock (`time_clock_shifts`)

Desk staff clock in and out on the tablets with their PIN; the owner reads the hours on
Team -> Hours. Full design in [`time-clock.md`](time-clock.md).

### time_clock_shifts
`id uuid pk, employee_id? (-> kiosk_employees, on delete set null), employee_name,
clock_in_at, clock_in_kiosk_id?, clock_in_kiosk_slug?, photo_path?,
clock_out_at?, clock_out_kiosk_id?, clock_out_kiosk_slug?,
auto_closed_at?, reviewed_at?, edited_at?, created_at, updated_at`

One row per worked shift, not one per punch: "who is on the clock" is
`clock_out_at is null`, and a week of hours is a sum over a handful of rows. The name is
copied onto the row (like `kiosk_events.employee_name`) so removing an employee never
deletes their hours.

- **`time_clock_shifts_open_idx`**, unique on `employee_id` where `clock_out_at is null`:
  one open shift per person, whichever tablet they used. The kiosk-clock function treats
  a 23505 here as "already clocked in", never an error.
- **`auto_closed_at`** is set by the nightly job, not by a person. `auto_closed_at is not
  null and reviewed_at is null` is what the screen flags as "Forgot to clock out".
- **`photo_path`** points into the PRIVATE `time-clock-photos` bucket. Only the owner can
  read an object there (storage policy `time_clock_photos_select`), through a signed URL
  the page mints per request; the tablet's upload is service-role and bypasses RLS.
- Published to `supabase_realtime`, so the owner's screen is live.
- `trg_log_staff_change` is attached: every owner correction lands in `audit_log` and on
  the Activity tab. The kiosk function's writes carry no `auth.uid()` and are skipped.

**RLS: owner only**, one `for all` policy (`time_clock_shifts_owner_all`). No manager,
no desk, no kiosk login can read a row. The tablets never touch the table directly; the
`kiosk-clock` edge function does, with the service role, after checking the PIN itself.

### time_clock_hours(p_start, p_end)
Per-person totals for the Hours screen: `shifts`, `days` (distinct New York days),
`minutes`, `open_shifts`, `needs_review`. `stable`, SECURITY INVOKER, so the owner-only
policy still decides what it can see. An open shift counts up to `now()`, which is what
makes "this week" read as the week so far. Shifts are filed under the day they started.

### time_clock_auto_close()
`security definer`, executable by nobody but the cron job (`revoke ... from public, anon,
authenticated`). Closes every shift still open from an earlier New York day at that
person's last `pin_ok` event of the day (else the clock-in time) and stamps
`auto_closed_at`. Scheduled as `time-clock-auto-close`, `0 8 * * *` (4 AM New York).
Returns how many it closed, so it can be run by hand and read.

### kiosks.time_clock
`boolean not null default false`. The rollout switch: `kiosk-config` serves it to the
tablet (which shows the button) and `kiosk-clock` checks it on every call (so a tablet
cannot clock anyone in on a kiosk that is off). Builds before 23 ignore it.

## Access control (RLS)

RLS is enabled on all app tables. Every policy is expressed through the
`current_staff()` SECURITY DEFINER function, which returns the caller's
`(staff_id, role, business_id)`. This avoids recursive policy lookups on `staff`.

**Messages are scoped by the customer's business.** `sms_messages` and
`whatsapp_messages` carry `business_id`, and that is what a manager's SELECT policy
matches. The column is filled by the `link_message_customer` BEFORE INSERT trigger:
`message_link_customer()` resolves the counterpart phone through
`customers.phone_last10`, preferring the customer whose latest booking precedes the
message when a phone belongs to customers in several businesses. It runs for every
writer, including the Twilio history sync that copies in the messages Xano sends,
which is what used to leave a manager seeing only the guest's replies. A row whose
phone matches no customer stays NULL and is visible to the owner only.

Two costs of RLS to design around (both bit the Messages list, see
`messaging_conversations`):

- **A policy runs once per row scanned, not per row returned.** `current_staff()` is
  SECURITY DEFINER, so it cannot be inlined, and a query that touches 93k `customers`
  rows calls it 93k times even when it keeps 50. Settle the page first, then look the
  rows on it up by key. And write the policy so `current_staff()` sits in an
  uncorrelated scalar subquery, `(select role from current_staff()) = 'owner' or
  business_id = (select business_id from current_staff())`: the planner evaluates that
  once per statement (an InitPlan). The older `EXISTS (select 1 from current_staff() cs
  where ... cs.business_id = t.business_id)` form mentions the row, so it runs per row.
  The messaging tables use the InitPlan form; the rest still use EXISTS and are worth
  converting when one of them shows up slow.
- **An index is only usable under RLS if the WHERE clause is leakproof.** Postgres
  refuses to evaluate a clause containing a non-LEAKPROOF function before the policy,
  because such a function could expose hidden rows through its error messages, and an
  index condition is exactly that. `regexp_replace` is not leakproof; `=` on a plain
  column is. So an expression index on `regexp_replace(phone, ...)` is used by the
  table owner and silently ignored for `authenticated`: the same query took 0.5 s in
  the SQL editor and timed out at 8 s for a staff member. Materialise the key instead
  (`customers.phone_last10` is a stored generated column) and compare it with `=`.

General shape:

- **owner**: full access to everything.
- **business_manager**: read + write rows belonging to their `business_id`
  (`bookings`, `customers`, `business_tours`, `tour_pax_tiers` via the parent business).
  Plus, for a tour the owner put in their `staff_tours` (since 2026-10-13,
  `manager_shared_tours`): read and update every business's `bookings` on it (same
  capability gates as a check-in desk; insert stays own business), read the other
  businesses' copies of the tour, their tiers and names, and read the guests on those
  bookings only (`manager_shared_guest_ids()`, SECURITY DEFINER, called uncorrelated
  so it runs once per query), never the other business's whole customer list.
  Screens that list "my tours" (`/availability`, the `/analytics` chips, `/schedule`,
  `/admin/tours`) filter by `business_id` explicitly for that reason.
- **check_in**: read `business_tours` / `tour_pax_tiers` for their business AND every
  business's copy of a tour they are assigned to (plus those businesses' rows in
  `businesses` and their `customers`), since 2026-09-08 (`checkin_sees_all_copies`,
  `checkin_reads_visible_guests`): one desk checks in
  Key West's and Miami Skyline's guests alike, and the bookings screen needs the
  other copy's name, tiers and filter entry. Read only; writes stay on their own
  business. Read, insert and update `bookings` only for tours they are assigned to via `staff_tours`
  (each write also gated by the `staff.can_*` capability columns). Can insert
  `customers` for their business. Void (never delete) only when `can_void_bookings` is on.

Table-specific notes:

- `tours` / `tour_timeslots`: all roles can read; only `owner` can write. (Timeslots are
  shared, so managers never edit schedules.)
- `tour_slot_closures`: all roles can read; insert/delete is owner, or a manager whose
  business is assigned to the tour (`business_tours`). Closing affects every business
  sharing the departure, which mirrors reality: the boat itself is not going out.
- `customers`: owner + manager + check-in of the business can insert and read; update is
  owner + manager; delete is owner only. A manager also reads the guests booked on
  their shared tours.
- `bookings`: all non-owner writes are capability-gated by the `staff.can_*` columns.
  Insert: owner; manager (own business); check-in (own business + assigned tour), each
  needing `can_create_bookings`. Update: the read scopes (a manager's own business and
  their shared tours; a check-in login's assigned tours), needing any of
  `can_edit_bookings` / `can_check_in` / `can_add_to_peek` / `can_redeem_groupon` /
  `can_void_bookings` (the trigger limits an account without edit to its stamps).
  Delete: nobody, owner included (no policy). Void through `void_booking()` instead.
- `bookings_checkin_manifest(p_start, p_end)` — SECURITY INVOKER RPC: per-`starts_at`
  remaining-to-check-in pax + total pax for a day window, cancelled excluded, aggregated
  in the DB. RLS scopes it (check-in staff count only their assigned tours). Backs the
  sidebar Manifest that check-in accounts see (`components/app/sidebar-manifest.tsx`),
  which live-refreshes off a bookings Realtime subscription.
- `business_tours` / `tour_pax_tiers`: owner full; manager read + write for their
  business; check-in read only.

When something returns no rows or a write silently fails, it is almost always RLS.
Verify the caller's role/business by querying `current_staff()` and compare against the
policy.

### The staff row in the access token

`getCurrentStaff()` (`lib/auth.ts`) does not query `staff`. The
`custom_access_token_hook` function (migration `staff_claims_hook`) copies the row into
the JWT as an `app_staff` claim when Auth issues a token, so the layout answers "who is
this and what may they do?" locally on every navigation instead of paying a 140 to
200ms round trip. The hook runs as `supabase_auth_admin`, which has its own SELECT policy
on `staff` for that purpose. The claim is missing on tokens that predate the hook, and
the app falls back to the query in that case.

This is a UI cache and nothing more. Every policy and the bookings trigger call
`current_staff()`, which reads the live table, so a revoked permission is refused on
the very next statement whatever the token says.

What it cannot do on its own is tell the person. A token lives about an hour, and Auth
only reruns the hook when it reissues one, so an edit the owner saves would keep showing
the old buttons on that person's screen until then. That is what happened to a check-in
account that signed in 25 seconds before its permissions were changed: the database
refused every click, the buttons stayed. The fix is `StaffClaimsSync`
(`components/app/staff-claims-sync.tsx`), mounted once by the `(app)` layout: it
subscribes to the account's own `staff` row over Realtime (`staff` is in the
publication for this; `staff_select` already lets an account read its own row) and, on
UPDATE, calls `auth.refreshSession()`. Refreshing reruns the hook, the new claims land
in the auth cookie, and `router.refresh()` re-renders the server tree from them. Each
time the subscription joins (first load, or after a reconnect) it also compares the
row's `updated_at` with the token's `iat` and refreshes if the row is newer, so a
change that landed while the laptop was asleep is caught too.

## Realtime

Screens that staff watch (bookings, messages, the payments ledger, a kiosk's caja)
update over a Realtime `postgres_changes` subscription instead of a reload. Two things
have to be true in the database for that to work.

**Published tables.** Postgres only emits changes for tables in the `supabase_realtime`
publication. Currently: `bookings`, `kiosks`, `sms_messages`, `whatsapp_messages`,
`stripe_transactions`, `stripe_refunds`, `cash_sales`, `staff`, `time_clock_shifts`. A new live screen needs
its table added in a migration, or the client subscribes to silence. `staff` is not
there for a screen: each signed-in account watches its own row so a permission edit can
refresh its access token (see "The staff row in the access token" above).

**Replica identity.** `bookings`, `stripe_transactions`, `stripe_refunds` and
`cash_sales` are `REPLICA IDENTITY FULL`. At the default identity a DELETE writes only
the primary key to the WAL, which is not enough to match a subscription filter such as
`business_id=eq.<id>`, so filtered subscribers never hear about deletions. That was a
real bug: managers and check-in staff kept showing a booking another desk had deleted,
while owners (who subscribe unfiltered) saw it go. INSERT and UPDATE were never
affected, their payloads are complete either way.

**Scoping is RLS, same as a read.** A subscription runs the table's SELECT policy per
subscriber, so an owner streams every business, a manager only their own, a kiosk only
its own. Client-side `filter:` arguments are an efficiency (they stop one business's
traffic from waking another's screen), never a security boundary.

**Policy functions must run as `anon` too.** Realtime evaluates that policy as the
subscriber's JWT role, and a browser whose session has lapsed keeps its channels as
`anon`. One subscriber the policy cannot even evaluate (it calls a function `anon` may
not execute) throws inside `realtime.apply_rls`, which aborts the whole batch of changes
for every subscriber on that table: the Realtime log fills with `permission denied for
function current_staff` and staff have to refresh to see a kiosk sale (2026-09-14). So
`current_staff()` grants EXECUTE to `anon` (migration
`realtime_anon_can_execute_current_staff`). Nothing leaks: `auth.uid()` is NULL for
`anon`, the function returns no row, and every policy built on it evaluates false. Any
new function a policy on a published table calls needs the same grant, and that error in
the Realtime log is the symptom to look for.

**On the client**, prefer `useLiveRefresh` (`src/lib/realtime/use-live-refresh.ts`) for
server-rendered screens: it subscribes for the signal and lets `router.refresh()` fetch
the answer, so the query stays in Postgres and there is no second copy of the filter and
paging logic in the browser. Screens that hold their rows in client state (the bookings
list, messages) subscribe directly and patch their own state.

`kiosk_events` (kiosk card flow v2) is published too, inserts only, for a future live kiosks
screen; nothing subscribes to it yet.

## Conventions

- UUID primary keys (`gen_random_uuid()`); `bigint identity` only for `audit_log`.
- Timestamps are `timestamptz`; `created_at` / `updated_at` on every table.
- Money is integer `*_cents`; never floats.
- Business operating timezone is `America/New_York` (see `businesses.timezone`).

## Analytics rollup (`analytics_daily`)

Every report aggregate reads this table, never `bookings`. Migration
`20260913234500_analytics_daily_rollup.sql`.

**Why.** On 2026-09-13 the four report functions scanned the bookings table on every
call (98,000 rows; the "sale" basis had no usable index). The sidebar's "Sold this
year" did it on every owner page. Under Saturday-peak load, and re-run up to three
times by a retry wrapper, they stalled the database for fifteen minutes. A report must
not cost more as the business grows.

**Shape.** One row per `(basis, day, business_id, business_tour_id, source, kiosk_id)`
with `pax` and `bookings`. `basis` is `departure` (the day of `starts_at`) or `sale`
(the day of `coalesce(booked_at, created_at)`); `day` is the New York calendar day.
`source` is the trimmed `source_channel` (empty string when none); `kiosk_id` is
`bookings.kiosk_id`, null for anything that is not a kiosk sale. Only bookings that
count are in it: not cancelled, not an unpaid checkout (`awaiting_payment`). About
34,000 rows and 8 MB for 98,000 bookings. The unique key is `nulls not distinct`, so
rows without a kiosk still collapse into one.

**Kept current.** The `analytics_daily_sync` trigger (after insert, update, delete on
`bookings`) removes the old row's contribution and adds the new one, through
`analytics_daily_apply(booking, sign)`. An update that changes nothing counted (a
check-in, a note, a balance) writes nothing. `analytics_daily_rebuild()` truncates and
recomputes the table from bookings; pg_cron runs it at 08:30 UTC (4:30 AM New York),
and it is the answer whenever the rollup is in doubt. The rebuild also resolves the
kiosk of the few legacy rows whose `kiosk_id` is null, through the ledgers
(`cash_sales`, `kiosk_sales`, `stripe_transactions`), the way the old report did per
call. Both functions are `SECURITY DEFINER` and revoked from the app roles: the
trigger fires inside a staffer's own write, and the rebuild is the cron's.

**Reads.** `analytics_source_tour`, `analytics_kiosk_source_tour`,
`analytics_daily_by_tour` and `bookings_sales_ytd` keep their signatures and row
shapes. They convert the `timestamptz` window to New York days, so callers must keep
passing New York day boundaries (`getLocalDateRange`, `monthStartUtc`), as they do.
`p_tz` on `analytics_daily_by_tour` is accepted and ignored: the rollup is New York
only, which is the only zone the app reports in. Labels (`booking_source_labels`,
`tour_analytics_labels`) join at read time, so a rename needs no rebuild. The source
spelling shown for an unlabelled channel is the one with the most bookings in the
window. `analytics_bookings` (the drill-down list, capped at 300 rows) still reads
bookings directly, by design: it lists rows, it does not aggregate.

**RLS.** `analytics_daily_select`: owner reads all, business manager reads own
business, check-in nothing. The read functions stay `SECURITY INVOKER`, so the
policy scopes them.

**One behaviour change.** The monthly chart (`analytics_daily_by_tour`) used to count
unpaid checkouts; it no longer does, like every other report.

**Checking it.** Compare the rollup to bookings for a day:

```sql
select (select sum(bookings) from analytics_daily where basis = 'departure' and day = current_date),
       (select count(*) from bookings
         where (starts_at at time zone 'America/New_York')::date = current_date
           and status <> 'cancelled' and not awaiting_payment);
```

If they differ, `select analytics_daily_rebuild();` as the `postgres` role.

