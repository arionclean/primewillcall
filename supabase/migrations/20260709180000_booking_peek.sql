-- "Peek" is a per-booking staff marker carried over from the legacy Bubble/Xano
-- app: staff flag bookings they want to keep an eye on (a shortlist), toggled from
-- the bookings list. The schema redesign dropped it; this restores it as a plain
-- boolean so every role (owner, manager, and especially check-in desk staff) can
-- mark bookings again.
--
-- No RLS change: it rides on the existing bookings row policies (check-in can
-- already update bookings on their assigned tours, which is how the check-in
-- toggle works, so they can toggle peek too).

alter table public.bookings
  add column if not exists peek boolean not null default false;

comment on column public.bookings.peek is
  'Staff shortlist marker (legacy "Peek"). Toggled from the bookings list by any role.';
