-- Cash-sale dedup key for the kiosk cash-sale write (kiosk-cash-sale function).
--
-- Cash sales are NOT mirrored by any Xano sync, so the app is the sole writer. The only
-- duplicate risk is the app retrying a fire-and-forget shadow write, so the app passes an
-- idempotency key (the booking id) and the function upserts on dedup_key. cash_sales is empty
-- today, so a plain (non-partial) unique index is safe: multiple NULLs stay distinct, and every
-- new write sets dedup_key.

alter table public.cash_sales
  add column if not exists dedup_key text;

comment on column public.cash_sales.dedup_key is
  'Idempotency key for the kiosk cash-sale write: the app''s idempotency_key (booking id), else kiosk:booking_ref:amount_cents. Upsert target so a retried shadow write cannot double-insert.';

create unique index if not exists cash_sales_dedup_key_key
  on public.cash_sales (dedup_key);
