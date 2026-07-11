-- Store every Groupon voucher photo on the booking (not just the last one).
--
-- The /gp page uploads voucher photos to the public `gp-vouchers` storage bucket.
-- Previously only the last photo's URL was kept, buried in the booking `notes`
-- text. This adds a structured array column so all uploaded voucher photos are
-- linked to the booking and can be viewed from the bookings list to redeem later.
--
-- Empty array = no voucher photos (native/OTA bookings). Only /gp bookings
-- populate it. No RLS change: it rides on the existing bookings row policies.

alter table public.bookings
  add column if not exists groupon_voucher_urls text[] not null default '{}'::text[];

comment on column public.bookings.groupon_voucher_urls is
  'Public URLs of the Groupon voucher photos uploaded on /gp (gp-vouchers bucket). Empty for non-Groupon bookings.';
