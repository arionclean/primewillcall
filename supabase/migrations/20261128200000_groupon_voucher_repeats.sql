-- Flag a Groupon voucher that is on more than one booking.
--
-- Guests were reusing a voucher screenshot to book again (2026-11-28: one 6-person
-- voucher on six bookings between Oct 16 and Nov 28). /gp never checked, and the
-- Redeem toggle is only a mark, so nothing caught it before boarding. This is the
-- lookup for a staff-side flag (any booking whose code is also on another live
-- booking). Nothing reads it yet: the owner held the screen change back. /gp now
-- refuses a used code outright (_shared/gp-voucher-used.ts).
--
-- `voucher_repeats(bookings)` is a PostgREST computed column, like `source_label`:
-- null for a booking with no codes or no repeat, else the other live bookings that
-- share a code (id, departure, guest name, checked in). It runs as the caller, so
-- RLS decides which of those other bookings the viewer can see. Cancelled, voided
-- and unpaid-checkout bookings do not count: an abandoned checkout followed by a
-- paid one is the same guest finishing, not a repeat.
--
-- The lookup is `&&` on the codes array, served by a partial GIN index that holds
-- only the ~2k bookings that have codes.

create index if not exists bookings_groupon_voucher_codes_gin
  on public.bookings using gin (groupon_voucher_codes)
  where cardinality(groupon_voucher_codes) > 0;

create or replace function public.voucher_repeats(b public.bookings)
returns jsonb
language sql
stable
set search_path to 'public'
as $$
  select case
    when cardinality(b.groupon_voucher_codes) = 0 then null
    else (
      select jsonb_agg(
               jsonb_build_object(
                 'id', o.id,
                 'starts_at', o.starts_at,
                 'name', c.full_name,
                 'checked_in', o.checked_in_at is not null
               )
               order by o.starts_at
             )
        from bookings o
        left join customers c on c.id = o.customer_id
       where cardinality(o.groupon_voucher_codes) > 0
         and o.groupon_voucher_codes && b.groupon_voucher_codes
         and o.id <> b.id
         and o.status <> 'cancelled'
         and o.voided_at is null
         and not o.awaiting_payment
    )
  end
$$;

comment on function public.voucher_repeats(public.bookings) is
  'PostgREST computed column: the other live bookings that share a Groupon voucher code with this one (null when none).';

grant execute on function public.voucher_repeats(public.bookings) to authenticated;
