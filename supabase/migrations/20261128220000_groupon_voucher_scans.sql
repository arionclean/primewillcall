-- Every number read off an accepted Groupon voucher, so a reused voucher is caught
-- whichever of its numbers was read.
--
-- A Groupon voucher shows two numbers: the Redemption Code (8 digits, what staff
-- redeem by) and the Groupon number (VS-XXXX-XXXX-XXXX-XXXX). A booking keeps one per
-- voucher in `bookings.groupon_voucher_codes`, the Redemption Code when it can be read,
-- else the VS number (13 of 1,755 since September). So a voucher booked once under its
-- Redemption Code and again from a crop that only shows the VS number would not match.
--
-- One row per voucher /gp accepted: the image, the code the booking keeps, and every
-- number read off it. `gp-validate` writes the row when it accepts the upload, and
-- `gp-book` links it to the booking it creates (by the image URL the page sends back).
-- The used-voucher check (`_shared/gp-voucher-used.ts`) reads both this table and the
-- bookings' codes. Kept off `bookings` on purpose: an update there would fire every
-- booking trigger (activity log, analytics, Xano queue) for a number staff never see.
--
-- Written only by the /gp functions (service role). The owner may read it; nobody
-- else, and nothing in the app shows it.

create table if not exists public.groupon_voucher_scans (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  image_url text not null,
  -- The number the booking keeps in groupon_voucher_codes.
  code text not null,
  -- Every number read off the voucher: the code, the Redemption Code, the VS number.
  numbers text[] not null,
  -- The booking it became; null until gp-book creates one (or never, if abandoned).
  booking_id uuid references public.bookings(id) on delete set null
);

comment on table public.groupon_voucher_scans is
  'Each Groupon voucher /gp accepted, with every number read off it, linked to the booking it became. Read by the used-voucher check.';

create index if not exists groupon_voucher_scans_numbers_gin
  on public.groupon_voucher_scans using gin (numbers);
create index if not exists groupon_voucher_scans_image_url_idx
  on public.groupon_voucher_scans (image_url);
create index if not exists groupon_voucher_scans_booking_id_idx
  on public.groupon_voucher_scans (booking_id);

alter table public.groupon_voucher_scans enable row level security;

create policy groupon_voucher_scans_owner_select
  on public.groupon_voucher_scans for select to authenticated
  using (exists (select 1 from public.current_staff() cs where cs.role = 'owner'));

revoke all on public.groupon_voucher_scans from anon;
