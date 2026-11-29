-- Make the voucher-code index usable by a plain `&&`.
--
-- 20261128200000 made it partial (`where cardinality(groupon_voucher_codes) > 0`),
-- which only voucher_repeats() could use: its query repeats that predicate. The
-- public /gp steps now refuse a code already on a booking (_shared/gp-voucher-used.ts)
-- through PostgREST's `overlaps`, which cannot add the predicate, so the planner fell
-- back to a sequential scan of every booking (~48 ms). A full GIN index serves both;
-- the ~110k empty arrays cost it almost nothing.

drop index if exists public.bookings_groupon_voucher_codes_gin;

create index if not exists bookings_groupon_voucher_codes_gin
  on public.bookings using gin (groupon_voucher_codes);
