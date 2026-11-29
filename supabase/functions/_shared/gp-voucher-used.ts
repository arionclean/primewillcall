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
 * A voucher shows two numbers, the Redemption Code and the Groupon number
 * (VS-XXXX-...), and a booking keeps only one of them. So every number read off an
 * accepted voucher is recorded in `groupon_voucher_scans` and linked to the booking it
 * becomes, and the check matches a number against both that table and the bookings'
 * own codes (which also covers every booking made before the table existed).
 *
 * A number counts as used when it is on a live booking: not cancelled, not voided,
 * and not an unpaid checkout (`awaiting_payment`), so a guest who abandoned the
 * Stripe page can come back and finish. Numbers are stored exactly as read (always
 * upper case), so the match is exact, served by GIN indexes on both arrays.
 */

import { findVoucherCodes } from "./gp-voucher-code.ts";
import { db } from "./gp.ts";

const SUPPORT_PHONE_DISPLAY = "+1 (786) 714-1314";

/** What the guest reads when a voucher is refused. */
export const VOUCHER_USED_MESSAGE =
  `This voucher was already used for a reservation. Questions? Call ${SUPPORT_PHONE_DISPLAY}.`;

const clean = (list: (string | null | undefined)[]): string[] => [
  ...new Set(list.map((n) => (n ?? "").trim().toUpperCase()).filter(Boolean)),
];

/**
 * Every number on a voucher: the code the booking keeps, plus the Redemption Code
 * and the Groupon (VS) number when the OCR text shows them. A bare line of digits is
 * left out unless it is the kept code: on a printed voucher it is the code, but on
 * any other layout it could be anything.
 */
export function voucherNumbers(code: string, ocrText: string): string[] {
  const found = findVoucherCodes(ocrText);
  return clean([code, found.redemption, found.groupon]);
}

/** The numbers in `numbers` that are already on a live booking. Throws on a read error. */
export async function usedVoucherNumbers(numbers: string[]): Promise<string[]> {
  const wanted = clean(numbers);
  if (wanted.length === 0) return [];

  const [onBookings, onScans] = await Promise.all([
    db
      .from("bookings")
      .select("groupon_voucher_codes")
      .overlaps("groupon_voucher_codes", wanted)
      .neq("status", "cancelled")
      .is("voided_at", null)
      .eq("awaiting_payment", false)
      .limit(50),
    db
      .from("groupon_voucher_scans")
      .select("numbers, booking:bookings!inner(id)")
      .overlaps("numbers", wanted)
      .neq("booking.status", "cancelled")
      .is("booking.voided_at", null)
      .eq("booking.awaiting_payment", false)
      .limit(50),
  ]);
  if (onBookings.error) throw new Error(`usedVoucherNumbers bookings: ${onBookings.error.message}`);
  if (onScans.error) throw new Error(`usedVoucherNumbers scans: ${onScans.error.message}`);

  const onFile = new Set([
    ...(onBookings.data ?? []).flatMap((r) => (r.groupon_voucher_codes as string[] | null) ?? []),
    ...(onScans.data ?? []).flatMap((r) => (r.numbers as string[] | null) ?? []),
  ]);
  return wanted.filter((n) => onFile.has(n));
}

/** Record an accepted voucher. Never throws: the check on the codes still stands. */
export async function recordVoucherScan(imageUrl: string, code: string, numbers: string[]): Promise<void> {
  const { error } = await db
    .from("groupon_voucher_scans")
    .insert({ image_url: imageUrl, code: code.trim().toUpperCase(), numbers: clean(numbers) });
  if (error) console.error("[gp] recordVoucherScan:", error.message);
}

/** The numbers recorded for each of these images, one list per image that has a row (linked or not). */
export async function scannedNumbers(imageUrls: string[]): Promise<string[][]> {
  if (imageUrls.length === 0) return [];
  const { data, error } = await db
    .from("groupon_voucher_scans")
    .select("image_url, numbers")
    .in("image_url", imageUrls);
  if (error) throw new Error(`scannedNumbers: ${error.message}`);
  return (data ?? []).map((r) => (r.numbers as string[] | null) ?? []);
}

/**
 * Link the scans of these images to the booking they became. Never throws.
 *
 * Overwrites an earlier link on purpose: a guest who abandoned the Stripe page and
 * books again sends the same images, already linked to the unpaid booking. That is
 * safe because gp-book only gets here after the check passed, which means none of
 * these numbers is on a live booking.
 */
export async function linkVoucherScans(imageUrls: string[], bookingId: string): Promise<void> {
  if (imageUrls.length === 0) return;
  const { error } = await db
    .from("groupon_voucher_scans")
    .update({ booking_id: bookingId })
    .in("image_url", imageUrls);
  if (error) console.error("[gp] linkVoucherScans:", error.message);
}
