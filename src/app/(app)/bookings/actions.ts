"use server";

import { BUSINESS_TZ } from "@/lib/dates";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  isWhatsAppConfigured,
  sendWhatsAppMessage,
  toWhatsAppAddress,
} from "@/lib/whatsapp/send";

export type SendWhatsAppState = {
  error?: string;
  sent?: true;
};

/**
 * Sends a WhatsApp booking confirmation to the booking's customer, from the
 * business's own WhatsApp number, and records the attempt in
 * `whatsapp_messages` (success or failure).
 *
 * Runs as the signed-in user: RLS scopes which bookings are visible and who
 * may insert into the log. On top of that we re-check the role here (layered
 * gating): owner and business_manager can send, check_in cannot.
 */
export async function sendBookingWhatsAppAction(
  bookingId: string,
): Promise<SendWhatsAppState> {
  const supabase = await getSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const { data: staff } = await supabase
    .from("staff")
    .select("id, role, business_id, is_active")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!staff || !staff.is_active) {
    return { error: "Your account isn't set up to send messages." };
  }
  if (staff.role !== "owner" && staff.role !== "business_manager") {
    return { error: "You don't have permission to send messages." };
  }

  const { data: booking } = await supabase
    .from("bookings")
    .select(
      `
      id,
      business_id,
      starts_at,
      status,
      pax_adult,
      pax_child,
      pax_infant,
      customer:customers!bookings_customer_id_fkey(id, full_name, phone),
      business_tour:business_tours!bookings_business_tour_id_fkey(
        id,
        name,
        tour:tours!business_tours_tour_id_fkey(id, name, meeting_point_address)
      ),
      business:businesses!bookings_business_id_fkey(id, name, whatsapp_number)
      `,
    )
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking) return { error: "Booking not found." };

  const row = booking as unknown as {
    id: string;
    business_id: string;
    starts_at: string;
    status: string;
    pax_adult: number;
    pax_child: number;
    pax_infant: number;
    customer: { id: string; full_name: string; phone: string | null } | null;
    business_tour: {
      id: string;
      name: string;
      tour: {
        id: string;
        name: string;
        meeting_point_address: string | null;
      } | null;
    } | null;
    business: { id: string; name: string; whatsapp_number: string | null } | null;
  };

  if (staff.role !== "owner" && row.business_id !== staff.business_id) {
    return { error: "You can't send messages for that business." };
  }
  if (row.status === "cancelled") {
    return { error: "This booking is cancelled." };
  }
  if (!row.customer?.phone) {
    return { error: "This booking's customer has no phone number." };
  }

  if (!isWhatsAppConfigured()) {
    return { error: "WhatsApp isn't set up yet. Ask Prime to configure it." };
  }
  const fromRaw =
    row.business?.whatsapp_number || process.env.TWILIO_WHATSAPP_FROM || "";
  const from = toWhatsAppAddress(fromRaw);
  if (!from) {
    return {
      error: "This business has no WhatsApp number yet. Set it in Admin.",
    };
  }
  const to = toWhatsAppAddress(row.customer.phone);
  if (!to) {
    return { error: "The customer's phone number doesn't look valid." };
  }

  const businessName = row.business?.name ?? "our team";
  const tourName =
    row.business_tour?.name ?? row.business_tour?.tour?.name ?? "your tour";
  const when = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TZ,
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(row.starts_at));
  const guests = row.pax_adult + row.pax_child + row.pax_infant;
  const firstName = row.customer.full_name.trim().split(/\s+/)[0] ?? "there";
  const meetingPoint = row.business_tour?.tour?.meeting_point_address;

  const body = [
    `Hi ${firstName}, this is ${businessName}. Your booking is confirmed!`,
    "",
    tourName,
    when,
    `${guests} ${guests === 1 ? "guest" : "guests"}`,
    ...(meetingPoint ? ["", `Meeting point: ${meetingPoint}`] : []),
    "",
    "Reply to this message if you have any questions.",
  ].join("\n");

  const result = await sendWhatsAppMessage({ to, from, body });

  // Log the attempt either way; the log insert must not mask the send result.
  const { error: logError } = await supabase.from("whatsapp_messages").insert({
    business_id: row.business_id,
    booking_id: row.id,
    customer_id: row.customer.id,
    to_phone: row.customer.phone,
    from_phone: fromRaw,
    body,
    status: result.ok ? "sent" : "failed",
    twilio_sid: result.ok ? result.sid : null,
    error: result.ok ? null : result.error,
    sent_by_staff_id: staff.id,
  });
  if (logError) {
    console.error("[whatsapp] failed to log message:", logError);
  }

  if (!result.ok) {
    return { error: `Message failed to send: ${result.error}` };
  }
  return { sent: true };
}
