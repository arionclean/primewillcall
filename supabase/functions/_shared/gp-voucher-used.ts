/**
 * Refuse a Groupon voucher that is already on a booking.
 *
 * Guests reused a voucher screenshot to book again (found 2026-11-28: one 6-person
 * voucher on six bookings from Oct 16 to Nov 28, every one checked in). The page
 * stopped the same voucher twice inside one reservation, but only in the browser,
 * and nothing looked at bookings already made. So both public steps ask here:
 * gp-validate when the voucher is uploaded (the guest learns before filling the
 * form) and gp-book before the booking is written (a caller that skips the page).
 *
 * A code counts as used when it is on a live booking: not cancelled, not voided,
 * and not an unpaid checkout (`awaiting_payment`), so a guest who abandoned the
 * Stripe page can come back and finish. Codes are stored exactly as read (always
 * upper case), so the match is exact, served by the partial GIN index
 * `bookings_groupon_voucher_codes_gin`.
 */

import { db } from "./gp.ts";

const SUPPORT_PHONE_DISPLAY = "+1 (786) 714-1314";

/** What the guest reads when a voucher is refused. */
export const VOUCHER_USED_MESSAGE =
  `This voucher was already used for a reservation. Questions? Call ${SUPPORT_PHONE_DISPLAY}.`;

/** The codes in `codes` that are already on a live booking. Throws on a read error. */
export async function usedVoucherCodes(codes: string[]): Promise<string[]> {
  const wanted = [...new Set(codes.map((c) => c.trim()).filter(Boolean))];
  if (wanted.length === 0) return [];

  const { data, error } = await db
    .from("bookings")
    .select("groupon_voucher_codes")
    .overlaps("groupon_voucher_codes", wanted)
    .neq("status", "cancelled")
    .is("voided_at", null)
    .eq("awaiting_payment", false)
    .limit(50);
  if (error) throw new Error(`usedVoucherCodes: ${error.message}`);

  const onFile = new Set(
    (data ?? []).flatMap((r) => (r.groupon_voucher_codes as string[] | null) ?? []),
  );
  return wanted.filter((c) => onFile.has(c));
}
