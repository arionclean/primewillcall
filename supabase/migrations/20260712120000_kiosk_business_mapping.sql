-- Kiosk -> business mapping + the Jet Ski business.
-- The tablet sends its login username as the `kiosk` tag (= kiosks.slug). Physical mapping:
--   kiosk1 -> Key West Sightseeing Tours
--   kiosk2 -> Miami Skyline Cruises
--   kiosk3 -> Miami Skyline Cruises
--   kiosk4 -> Jet Ski (new business, created here)
--
-- Each kiosk charges its business's Stripe Connect account (the per-kiosk
-- kiosks.stripe_account_id override is left null, so the kiosk follows
-- businesses.stripe_account_id). That value is per-environment (a test acct in dev, the live
-- acct in prod), so it is NOT hardcoded here. Known account ids from the legacy Xano kiosk
-- routing, for the go-live swap:
--   Key West   live acct_1QuZjq2Uc3XcGRQI    (dev test acct_1TrJdfFG6SH1o6E1)
--   Miami      live acct_1P8isqFZNGWYE5Hg     (dev test acct_1TrJdlFFktr0oO00)
--   Jet Ski    live acct_1TivVS2W1HLRl4Mr     (dev test: none yet -> seed a test connected acct)

-- 1. The Jet Ski business. Minimal row; its tours, pax tiers, staff and Stripe onboarding are
--    set up separately. Rename via the admin if the customer-facing name differs.
insert into public.businesses (name, slug, timezone)
values ('Jet Ski', 'jet-ski', 'America/New_York')
on conflict (slug) do nothing;

-- 2. Kiosk -> business rows (referenced by slug so this is environment-safe). No per-kiosk
--    account override: each kiosk follows its business's connected account.
insert into public.kiosks (name, pairing_code, status, slug, business_id, simulated)
select 'Key West kiosk (kiosk1)', 'KIOSK1', 'active', 'kiosk1', b.id, false
from public.businesses b where b.slug = 'key-west-sightseeing-tours'
on conflict (pairing_code) do nothing;

insert into public.kiosks (name, pairing_code, status, slug, business_id, simulated)
select 'Miami kiosk (kiosk2)', 'KIOSK2', 'active', 'kiosk2', b.id, false
from public.businesses b where b.slug = 'miami-skyline'
on conflict (pairing_code) do nothing;

insert into public.kiosks (name, pairing_code, status, slug, business_id, simulated)
select 'Miami kiosk (kiosk3)', 'KIOSK3', 'active', 'kiosk3', b.id, false
from public.businesses b where b.slug = 'miami-skyline'
on conflict (pairing_code) do nothing;

-- 3. kiosk4 was seeded to Miami Skyline in 20260709161604_kiosk_pos.sql; repoint it to Jet Ski.
update public.kiosks k
set business_id = b.id, name = 'Jet Ski kiosk (kiosk4)'
from public.businesses b
where k.slug = 'kiosk4' and b.slug = 'jet-ski';
