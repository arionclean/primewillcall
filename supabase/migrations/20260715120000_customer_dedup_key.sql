-- Customer dedup key for the Xano -> Supabase booking dual-write.
--
-- During the parallel phase two writers create the same customer in Supabase: the app's
-- direct write and the xano-booking-sync mirror. Without a shared key they duplicate. This
-- adds a deterministic dedup_key so both writers UPSERT onto one row instead of blind-inserting.
--
-- Key = `${business_id}:${norm(full_name)}:${norm(phone)}` where norm = lowercase then strip
-- non-alphanumeric (the same norm the sync already uses). Both the sync and the app compute it
-- identically, so they converge on one customer row.
--
-- The unique index is PARTIAL (where dedup_key is not null): the ~1000 pre-existing duplicate
-- customer groups keep dedup_key null and are untouched, so they do not block the index. Only
-- new writers (which set dedup_key) are deduped atomically. See docs/booking-dual-write.md.

alter table public.customers
  add column if not exists dedup_key text;

comment on column public.customers.dedup_key is
  'Deterministic dedup key for parallel writers: business_id:norm(full_name):norm(phone) (norm = lowercase + strip non-alphanumeric). New writers upsert on this; legacy rows stay null. See docs/booking-dual-write.md.';

create unique index if not exists customers_dedup_key_key
  on public.customers (dedup_key)
  where dedup_key is not null;
