"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Filter,
  Ghost,
  Image as ImageIcon,
  PencilLine,
  StickyNote,
  Ticket,
  TicketCheck,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CopyIconButton } from "@/components/ui/copy-button";
import { DateField } from "@/components/ui/date-field";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import { queryKeys } from "@/lib/query/keys";
import { isGrouponChannel } from "@/lib/source-type";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  BOOKING_VOID_REASONS,
  OTHER_REASON,
  resolveVoidReason,
} from "@/lib/void-reasons";
import { cn } from "@/lib/utils";

import {
  bookingSelect,
  normalizeBookingRow,
  withheldKeys,
  type BookingViewCaps,
} from "./booking-select";
import { PaymentLinkButton } from "./payment-link-button";
import { VoucherCodes } from "./voucher-codes";
import { liveChannelName } from "@/lib/realtime/channel-name";

const PRIVACY_KEY = "pwc.bookings.privacy";
const TOUR_FILTER_KEY = "pwc.bookings.tours";
const TZ = "America/New_York";

const slotTimeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

/** "10:30:00" or "10:30" -> "10:30". */
function normalizeHHMM(t: string): string {
  const m = /^(\d{2}):(\d{2})/.exec(t);
  return m ? `${m[1]}:${m[2]}` : t;
}

/** "10:30" -> "10:30 AM" for display. */
function slotLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h)) return hhmm;
  return slotTimeFormatter.format(new Date(2000, 0, 1, h, m ?? 0));
}

const moneyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** 6000 -> "$60.00". */
function formatCents(cents: number): string {
  return moneyFormatter.format((cents ?? 0) / 100);
}

/** 6000 -> "60.00", for the editable price box. */
function centsToInput(cents: number): string {
  return ((cents ?? 0) / 100).toFixed(2);
}

/** "$1,299.50" -> 129950. null when it isn't a price we can charge. */
function priceInputToCents(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 100_000_00 ? null : cents;
}

type BookingStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "completed"
  | "cancelled";

/**
 * One plain sentence for the desk, with the real error kept in the console.
 * Postgres wording ("violates row-level security policy") tells a staffer
 * nothing they can act on, and it puts our plumbing on a screen guests can see.
 */
function deskError(action: string, error: unknown): string {
  console.error(`[bookings] ${action} failed:`, error);
  return `Could not ${action}. Try again, and tell Prime if it keeps happening.`;
}

/**
 * void_booking() and restore_booking() refuse with a short stable token; the
 * desk gets a sentence. Anything else is the generic wording (logged).
 */
function voidError(action: string, error: { message?: string } | null): string {
  const token = error?.message ?? "";
  if (token.includes("not_allowed")) return "Your account can't void bookings.";
  if (token.includes("reason_required")) return "Enter a reason for voiding this booking.";
  if (token.includes("already_voided")) return "This booking is already voided.";
  if (token.includes("not_voided")) return "This booking is not voided.";
  if (token.includes("not_found")) return "This booking is no longer available.";
  return deskError(action, error);
}

const voidStampFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/**
 * A booking's payment status. Confirmed is the normal state and shows no tag.
 * Only the states that need the operator's attention get a badge. Check-in is a
 * separate concern (its own column, driven by `checked_in_at`), not a status.
 * A void sets status to cancelled as well, so the stamp is checked first and
 * the row reads "Voided" rather than "Cancelled".
 */
/**
 * "Kiosk sale" for a sale made on the desk's tablet, else null. The channels are
 * the ones the kiosk writes (and Xano mirrors back); cash or card is a detail the
 * desk did not want on the row, analytics keeps the split.
 */
function kioskSaleLabel(channel: string | null): string | null {
  switch ((channel ?? "").toLowerCase()) {
    case "kiosk-sale-cash":
    case "kiosk-sale-card":
    case "kiosk-sale-tap":
      return "Kiosk sale";
    default:
      return null;
  }
}

function statusBadge(
  status: BookingStatus,
  voided = false,
): { label: string; tone: "warning" | "danger" } | null {
  if (voided) return { label: "Voided", tone: "danger" };
  if (status === "cancelled") return { label: "Cancelled", tone: "danger" };
  if (status === "pending")
    return { label: "Waiting for payment", tone: "warning" };
  return null; // confirmed (and any legacy checked_in / completed) -> no tag
}

// The payment statuses a user can set. Check-in is toggled separately.
const STATUS_OPTIONS: { value: BookingStatus; label: string }[] = [
  { value: "confirmed", label: "Confirmed" },
  { value: "pending", label: "Waiting for payment" },
  { value: "cancelled", label: "Cancelled" },
];

export type TourOption = {
  id: string; // business_tours.id
  name: string; // variant name (customer-facing)
  businessId: string;
  businessName: string;
  masterTourName: string;
  capacity: number;
  color: string | null;
  tiers: { id: string; label: string; price_cents: number }[]; // sorted by sort_order
  slots: { start_time: string; duration_minutes: number }[]; // sorted by sort_order
};

/** Soft row tint + accent from a tour's hex color (e.g. "#17DB4E"). */
function tourTint(color: string | null | undefined): {
  background?: string;
  borderLeft?: string;
} {
  if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return {};
  return {
    background: `${color}14`, // ~8% alpha
    borderLeft: `3px solid ${color}`,
  };
}

export type BookingRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  /** When the booking reached this platform. Orders a departure newest first. */
  created_at: string;
  status: BookingStatus;
  total_cents: number;
  due_cents: number;
  currency: string;
  business_id: string;
  business_tour_id: string;
  customer_id: string | null;
  checked_in_at: string | null;
  peek: boolean;
  groupon_voucher_urls: string[];
  groupon_voucher_codes: string[];
  source_channel: string | null;
  /** Where the booking came from, as the owner labels it (Viator, Groupon, a website). Computed by the database. */
  source_label: string | null;
  groupon_redeemed_at: string | null;
  /** The void stamp: set when staff void the booking. The row stays. */
  voided_at: string | null;
  voided_by_staff_id: string | null;
  /** Why it was voided. Withheld, like the customer's email, without "See full booking details". */
  void_reason: string | null;
  /** The voider's name, through the staff join; null where staff RLS hides it. */
  voided_by: { full_name: string } | null;
  pax_adult: number;
  pax_child: number;
  pax_infant: number;
  notes: string | null;
  business_tour: {
    id: string;
    name: string;
    tour: { id: string; name: string; capacity: number } | null;
  } | null;
  customer: {
    id: string;
    full_name: string;
    phone: string | null;
    email: string | null;
  } | null;
};

/** Owner-editable per-staff booking permissions (see /admin/staff/[id]). */
export type BookingCaps = {
  canCreateBookings: boolean;
  canEditBookings: boolean;
  canCheckIn: boolean;
  canVoidBookings: boolean;
  canAddToPeek: boolean;
  canViewAttachments: boolean;
  canRedeemGroupon: boolean;
  canViewDetails: boolean;
};

type BookingsListProps = {
  initial: BookingRow[];
  tours: TourOption[];
  /** Where a booking can come from (booking_source_options), in display order. */
  sources: string[];
  date: string; // YYYY-MM-DD
  role: "owner" | "business_manager" | "check_in";
  caps: BookingCaps;
  businessId: string | null; // narrows the realtime subscription to one business
  rangeStartUtc: string;
  rangeEndUtcExclusive: string;
};

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Convert a NY-local YYYY-MM-DD + HH:MM into a UTC ISO string. */
function nyLocalToUtcIso(yyyyMmDd: string, hhmm: string): string {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const parts = hhmm.split(":").map(Number);
  const hh = parts[0] ?? 0;
  const mm = parts[1] ?? 0;
  const candidate = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
  const tzLabel =
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      timeZoneName: "shortOffset",
      hour: "2-digit",
      hour12: false,
    })
      .formatToParts(candidate)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT+0";
  const m2 = tzLabel.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
  const sign = m2?.[1] === "-" ? -1 : 1;
  const offMin = sign * (Number(m2?.[2] ?? 0) * 60 + Number(m2?.[3] ?? 0));
  return new Date(candidate.getTime() - offMin * 60_000).toISOString();
}

/** Format a UTC ISO instant to the NY-local YYYY-MM-DD date input value. */
function toNyDateInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Format a UTC ISO instant to the NY-local HH:MM time input value. */
function toNyTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hh = get("hour") === "24" ? "00" : get("hour");
  return `${hh}:${get("minute")}`;
}

function toNonNegativeInteger(value: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

async function copyTextToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    try {
      return document.execCommand("copy");
    } finally {
      document.body.removeChild(textarea);
    }
  }
}

function maskName(full: string): string {
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  const first = parts[0];
  const lastInitial = parts[parts.length - 1]?.[0] ?? "";
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const last4 = digits.slice(-4).padStart(4, "0");
  return `ooo ooo ${last4}`;
}

function formatPhone(raw: string): string {
  // A foreign number shows as stored: "+4791234567" (Norway) is ten digits too,
  // and masked like a US number it would send staff dialing a stranger.
  if (raw.startsWith("+") && !raw.startsWith("+1")) return raw;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return raw;
}

function describePax(b: Pick<BookingRow, "pax_adult" | "pax_child" | "pax_infant">): string {
  const parts: string[] = [];
  if (b.pax_adult)
    parts.push(`${b.pax_adult} adult${b.pax_adult === 1 ? "" : "s"}`);
  if (b.pax_child)
    parts.push(`${b.pax_child} child${b.pax_child === 1 ? "" : "ren"}`);
  if (b.pax_infant)
    parts.push(`${b.pax_infant} infant${b.pax_infant === 1 ? "" : "s"}`);
  return parts.length ? parts.join(", ") : "no pax";
}

const dateLabelFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  month: "short",
  day: "numeric",
  year: "numeric",
});
const timeLabelFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const slotKeyFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

// ── HoverTooltip (ported from legacy) ────────────────────────────────────────

type HoverTooltipProps = {
  label: string;
  children: ReactNode;
  className?: string;
  onlyWhenTruncated?: boolean;
};

function HoverTooltip({
  label,
  children,
  className,
  onlyWhenTruncated = true,
}: HoverTooltipProps) {
  const trimmedLabel = label.trim();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [tooltipLayout, setTooltipLayout] = useState<{
    arrowLeft: number;
    left: number;
    maxWidth: number;
    placement: "top" | "bottom";
    top: number;
  } | null>(null);

  const updatePlacement = () => {
    const node = contentRef.current;
    if (!node) {
      return;
    }

    const rect = node.getBoundingClientRect();
    const viewportPadding = 12;
    const maxWidth = Math.min(352, window.innerWidth - viewportPadding * 2);
    const targetCenter = rect.left + rect.width / 2;
    const clampedCenter = Math.min(
      Math.max(targetCenter, viewportPadding + maxWidth / 2),
      window.innerWidth - viewportPadding - maxWidth / 2,
    );
    const placement =
      rect.top < 96 && window.innerHeight - rect.bottom > rect.top
        ? "bottom"
        : "top";
    const arrowLimit = Math.max(maxWidth / 2 - 20, 0);
    const arrowLeft = Math.max(
      Math.min(targetCenter - clampedCenter, arrowLimit),
      -arrowLimit,
    );

    setTooltipLayout({
      arrowLeft,
      left: clampedCenter,
      maxWidth,
      placement,
      top: placement === "top" ? rect.top - 12 : rect.bottom + 12,
    });
  };

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Watch for truncation once per label, not on every parent render. This ran
  // on every render before (children is a new object each time), so a busy day
  // rebuilt about a thousand observers per list refresh and chained updates
  // until React threw "Maximum update depth exceeded" (Sentry, 2026-09-12,
  // iPhone). The observer sees every size change of the text, so no window
  // resize listener is needed, and only the boolean is set here: where to draw
  // the bubble is worked out when it opens.
  useEffect(() => {
    if (!trimmedLabel) {
      setIsVisible(false);
      return;
    }

    if (!onlyWhenTruncated) {
      setIsVisible(true);
      return;
    }

    const node = contentRef.current;
    if (!node) {
      setIsVisible(false);
      return;
    }

    const measureOverflow = () => {
      const target = (node.firstElementChild as HTMLElement | null) ?? node;
      setIsVisible(
        target.scrollWidth - target.clientWidth > 1 ||
          target.scrollHeight - target.clientHeight > 1,
      );
    };

    measureOverflow();

    const resizeObserver = new ResizeObserver(measureOverflow);
    resizeObserver.observe(node);
    const target = (node.firstElementChild as HTMLElement | null) ?? null;
    if (target) {
      resizeObserver.observe(target);
    }

    return () => resizeObserver.disconnect();
  }, [onlyWhenTruncated, trimmedLabel]);

  useEffect(() => {
    if (!isOpen || !isVisible) {
      return;
    }

    updatePlacement();

    const handlePositionUpdate = () => updatePlacement();
    window.addEventListener("resize", handlePositionUpdate);
    window.addEventListener("scroll", handlePositionUpdate, true);

    return () => {
      window.removeEventListener("resize", handlePositionUpdate);
      window.removeEventListener("scroll", handlePositionUpdate, true);
    };
  }, [isOpen, isVisible, trimmedLabel]);

  useEffect(() => {
    if (!isVisible) {
      setIsOpen(false);
    }
  }, [isVisible]);

  if (!trimmedLabel) {
    return <>{children}</>;
  }

  return (
    <div
      className={cn("min-w-0", className)}
      onMouseEnter={() => {
        updatePlacement();
        setIsOpen(true);
      }}
      onMouseLeave={() => setIsOpen(false)}
      onFocusCapture={() => {
        updatePlacement();
        setIsOpen(true);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsOpen(false);
        }
      }}
    >
      <div ref={contentRef} className="min-w-0">
        {children}
      </div>
      {isMounted && isVisible && isOpen && tooltipLayout
        ? createPortal(
            <div
              className={cn(
                "pointer-events-none fixed z-[80] w-max -translate-x-1/2",
                tooltipLayout.placement === "top" ? "-translate-y-full" : "",
              )}
              style={{
                left: tooltipLayout.left,
                maxWidth: tooltipLayout.maxWidth,
                top: tooltipLayout.top,
              }}
            >
              <div className="relative rounded-2xl bg-foreground px-4 py-2.5 text-center text-sm leading-snug text-background shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                {trimmedLabel}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute size-3 rotate-45 bg-foreground",
                    tooltipLayout.placement === "top"
                      ? "top-full -translate-y-1/2"
                      : "bottom-full translate-y-1/2",
                  )}
                  style={{ left: `calc(50% + ${tooltipLayout.arrowLeft}px)` }}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

// ── Grouping ─────────────────────────────────────────────────────────────────

type Group = {
  slotKey: string;
  slotLabel: string;
  rows: BookingRow[];
  totalPax: number;
  checkedPax: number;
};

/** Seats: adults + children. Infants ride on a lap and are not counted here. */
function paxOf(b: BookingRow): number {
  return (b.pax_adult ?? 0) + (b.pax_child ?? 0);
}

/**
 * Whether a booking counts toward a departure's seats. A cancelled booking
 * (which is what a voided one is underneath) stays on the list, dimmed, but
 * takes no seat, the same rule bookings_checkin_manifest applies in the
 * database for the sidebar, so the two headers always agree.
 */
function countsTowardSeats(b: BookingRow): boolean {
  return b.status !== "cancelled";
}

function groupByTime(rows: BookingRow[]): Group[] {
  const buckets = new Map<
    string,
    { rows: BookingRow[]; totalPax: number; checkedPax: number; first: string }
  >();

  for (const b of rows) {
    const d = new Date(b.starts_at);
    if (Number.isNaN(d.getTime())) continue;
    const slotKey = slotKeyFormatter.format(d); // HH:MM in NY
    const existing = buckets.get(slotKey) ?? {
      rows: [],
      totalPax: 0,
      checkedPax: 0,
      first: b.starts_at,
    };
    const pax = countsTowardSeats(b) ? paxOf(b) : 0;
    existing.rows.push(b);
    existing.totalPax += pax;
    if (b.checked_in_at != null) {
      existing.checkedPax += pax;
    }
    buckets.set(slotKey, existing);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([slotKey, metrics]) => {
      // Inside a departure, the newest booking first: one that just came in sits
      // at the top of its time instead of wherever the read happened to put it.
      const sortedRows = metrics.rows
        .slice()
        .sort(
          (a, b) =>
            (a.starts_at < b.starts_at ? -1 : a.starts_at > b.starts_at ? 1 : 0) ||
            Date.parse(b.created_at) - Date.parse(a.created_at),
        );
      const d = new Date(metrics.first);
      const slotLabel = `${dateLabelFormatter.format(d)} ${timeLabelFormatter.format(d)}`;
      return {
        slotKey,
        slotLabel,
        rows: sortedRows,
        totalPax: metrics.totalPax,
        checkedPax: metrics.checkedPax,
      };
    });
}

// ── Note popover placement type ──────────────────────────────────────────────

type NotePopoverLayout = {
  arrowLeft: number;
  left: number;
  placement: "top" | "bottom";
  top: number;
  width: number;
};

// ── Main component ───────────────────────────────────────────────────────────

export function BookingsList({
  initial,
  tours,
  sources,
  date,
  role,
  caps,
  businessId,
  rangeStartUtc,
  rangeEndUtcExclusive,
}: BookingsListProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusedBookingId = searchParams.get("booking")?.trim() ?? "";

  const queryClient = useQueryClient();
  const bookingsKey = useMemo(
    () => queryKeys.bookings(rangeStartUtc, rangeEndUtcExclusive),
    [rangeStartUtc, rangeEndUtcExclusive],
  );

  // Pulled out as booleans so the effects below key on the values, not on
  // the props object, which is rebuilt on every server refresh.
  const { canViewDetails, canViewAttachments, canRedeemGroupon } = caps;
  const viewCaps = useMemo<BookingViewCaps>(
    () => ({ canViewDetails, canViewAttachments, canRedeemGroupon }),
    [canViewDetails, canViewAttachments, canRedeemGroupon],
  );

  // The rows live in the shared cache now, not component state, so coming back
  // to this screen paints them immediately instead of waiting on a read. The
  // server props seed the cache the first time a day is opened; after that the
  // cache wins and revalidates behind you.
  const { data: bookings } = useQuery({
    queryKey: bookingsKey,
    queryFn: async () => {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("bookings")
        .select(bookingSelect(viewCaps))
        .gte("starts_at", rangeStartUtc)
        .lt("starts_at", rangeEndUtcExclusive)
        .order("starts_at", { ascending: true });
      if (error) throw error;
      return ((data ?? []) as unknown[]).map(normalizeBookingRow);
    },
    initialData: initial,
    // These rows decide whether a guest boards, so never serve them without
    // checking. The cached copy paints instantly while the check runs.
    staleTime: 0,
  });

  // A permission edit reaches this screen as new props while it stays mounted
  // (StaffClaimsSync refreshes the server tree). The cached rows were read
  // with the old column set, so read them again with the new one.
  const viewCapsRef = useRef(viewCaps);
  useEffect(() => {
    if (viewCapsRef.current === viewCaps) return;
    viewCapsRef.current = viewCaps;
    void queryClient.invalidateQueries({ queryKey: bookingsKey });
  }, [viewCaps, queryClient, bookingsKey]);

  /**
   * Drop-in replacement for the old `useState` setter, so every optimistic
   * update below (check-in, edit, peek, delete) works unchanged while the data
   * itself moved into the cache.
   */
  const setBookings = useCallback(
    (updater: BookingRow[] | ((prev: BookingRow[]) => BookingRow[])) => {
      queryClient.setQueryData<BookingRow[]>(bookingsKey, (prev) => {
        const current = prev ?? [];
        return typeof updater === "function" ? updater(current) : updater;
      });
    },
    [queryClient, bookingsKey],
  );
  const [privacyOn, setPrivacyOn] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const [selectedTourIds, setSelectedTourIds] = useState<string[]>([]);
  const [draftTourIds, setDraftTourIds] = useState<string[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [highlightedBookingId, setHighlightedBookingId] = useState<string | null>(
    null,
  );

  // Edit modal target booking (null when closed).
  const [editBooking, setEditBooking] = useState<BookingRow | null>(null);

  // Photo gallery target booking (null when closed).
  const [photosBooking, setPhotosBooking] = useState<BookingRow | null>(null);

  // Note popover.
  const [openNoteBookingId, setOpenNoteBookingId] = useState<string | null>(null);
  const [openNoteLayout, setOpenNoteLayout] = useState<NotePopoverLayout | null>(
    null,
  );
  const openNoteContainerRef = useRef<HTMLDivElement | null>(null);
  const openNotePanelRef = useRef<HTMLDivElement | null>(null);
  const openNoteTriggerRef = useRef<HTMLElement | null>(null);

  // Hydrate privacy toggle from localStorage (mount only, avoids hydration mismatch).
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(PRIVACY_KEY);
      if (stored === "1") setPrivacyOn(true);
    } catch {
      // ignore
    }
  }, []);

  /**
   * Restore the tour filter. The bookings page renders this list under a
   * <Suspense key={date}>, so picking another date tears the subtree down and
   * builds it again: plain useState comes back empty and the filter looked
   * like it forgot itself. Privacy above survives a date change for the same
   * reason, so the filter is stored the same way.
   */
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(TOUR_FILTER_KEY);
      if (!stored) return;
      const parsed: unknown = JSON.parse(stored);
      if (!Array.isArray(parsed)) return;
      // Keep only tours this staff member can still see. A tour that was
      // turned off (or belongs to a business they no longer work for) would
      // otherwise filter the list down to nothing with nothing to explain it.
      const known = new Set(tours.map((t) => t.id));
      setSelectedTourIds(parsed.filter((id) => known.has(id)));
    } catch {
      // ignore
    }
  }, [tours]);

  function togglePrivacy() {
    setPrivacyOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PRIVACY_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    const refetch = () =>
      startTransition(() => {
        void queryClient.invalidateQueries({ queryKey: bookingsKey });
      });

    // A manager only reacts to their own business's changes, so an unrelated
    // business updating a booking never wakes this screen. The owner, a check-in
    // login (every business's guests on its tours) and a manager the owner shared
    // another business's tour with get the whole stream; RLS is what scopes it.
    const changes = {
      event: "*",
      schema: "public",
      table: "bookings",
      ...(businessId ? { filter: `business_id=eq.${businessId}` } : {}),
    } as const;

    const withheld = withheldKeys(viewCaps);

    const inLoadedDay = (iso: unknown) => {
      if (typeof iso !== "string") return false;
      const t = new Date(iso).getTime();
      return (
        t >= new Date(rangeStartUtc).getTime() &&
        t < new Date(rangeEndUtcExclusive).getTime()
      );
    };

    const channel = supabase
      .channel(liveChannelName("bookings-list"))
      .on("postgres_changes", changes, (payload) => {
        // A change event carries the flat bookings row, never the joined tour
        // or customer this list renders. So anything expressible against a row
        // we already hold is applied in place, with no network and no flicker,
        // and only the cases that genuinely need the joins fall back to a read.
        // That matters most during boarding: a busy departure is a stream of
        // check-ins, and every one of them used to refetch the whole day.
        if (payload.eventType === "DELETE") {
          const goneId = (payload.old as { id?: string })?.id;
          if (!goneId) return refetch();
          setBookings((prev) => prev.filter((b) => b.id !== goneId));
          return;
        }

        const row = payload.new as Partial<BookingRow> & { id?: string };
        if (!row.id) return refetch();

        const known = queryClient
          .getQueryData<BookingRow[]>(bookingsKey)
          ?.find((b) => b.id === row.id);

        // Rescheduled off this day: drop it. Nothing to fetch, it is not ours
        // any more.
        if (!inLoadedDay(row.starts_at)) {
          if (known) setBookings((prev) => prev.filter((b) => b.id !== row.id));
          return;
        }

        // New to this day, or pointed at a different tour or customer: the
        // joined names would be wrong, so read it properly.
        if (
          !known ||
          (row.business_tour_id !== undefined &&
            row.business_tour_id !== known.business_tour_id) ||
          (row.customer_id !== undefined && row.customer_id !== known.customer_id) ||
          (row.voided_by_staff_id !== undefined &&
            row.voided_by_staff_id !== known.voided_by_staff_id) ||
          // The source label is computed by the database and never in a change
          // payload, so a relabelled channel (the Xano round trip renames a
          // Groupon booking) is read again rather than merged stale.
          (row.source_channel !== undefined &&
            row.source_channel !== known.source_channel)
        ) {
          return refetch();
        }

        // The common case: a scalar change on a row we already have. Check-in,
        // peek, a note, a status, a pax count. A change payload carries every
        // column RLS lets this account read, so the ones bookingSelect withholds
        // are dropped before the merge, and the screen never holds them.
        for (const key of withheld) delete row[key];
        setBookings((prev) =>
          prev.map((b) => (b.id === row.id ? { ...b, ...row } : b)),
        );
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    queryClient,
    bookingsKey,
    businessId,
    rangeStartUtc,
    rangeEndUtcExclusive,
    setBookings,
    startTransition,
    viewCaps,
  ]);

  // ── Tour filter ────────────────────────────────────────────────────────────

  const tourById = useMemo(() => {
    const map = new Map<string, TourOption>();
    for (const t of tours) map.set(t.id, t);
    return map;
  }, [tours]);

  const selectedTourSet = useMemo(
    () => new Set(selectedTourIds),
    [selectedTourIds],
  );

  /**
   * One filter row per tour name, not one per business that sells it. Two
   * businesses selling the same tour are two rows in the database but one
   * product to whoever is reading this list, and listing the name twice just
   * read as the list repeating itself. The group keeps every id behind that
   * name, so the booking filter below still matches on business_tour_id and a
   * grouped row covers both businesses' bookings.
   */
  const tourGroups = useMemo(() => {
    const map = new Map<string, { name: string; ids: string[] }>();
    for (const t of tours) {
      const name = t.name || t.masterTourName || "Unnamed tour";
      const group = map.get(name);
      if (group) group.ids.push(t.id);
      else map.set(name, { name, ids: [t.id] });
    }
    return [...map.values()];
  }, [tours]);

  const tourFilterLabel = useMemo(() => {
    if (tours.length === 0) return "No tours";
    if (selectedTourIds.length === 0) return "All tours";
    const names = tourGroups
      .filter((g) => g.ids.some((id) => selectedTourSet.has(id)))
      .map((g) => g.name);
    if (names.length === 1) return names[0];
    return `${names.length} tours`;
  }, [tourGroups, tours.length, selectedTourIds.length, selectedTourSet]);

  function openFilter() {
    setDraftTourIds(selectedTourIds);
    setIsFilterOpen(true);
  }

  function applyFilter() {
    setSelectedTourIds(draftTourIds);
    setIsFilterOpen(false);
    try {
      window.localStorage.setItem(TOUR_FILTER_KEY, JSON.stringify(draftTourIds));
    } catch {
      // ignore
    }
  }

  function toggleDraftGroup(ids: string[]) {
    setDraftTourIds((current) => {
      // No selection means "All tours", so the first tap selects just this one.
      if (current.length === 0) return ids;
      // A group counts as selected when any of its copies is (a saved selection
      // may predate the other business's copy), so a tap always flips it whole.
      const next = ids.some((id) => current.includes(id))
        ? current.filter((x) => !ids.includes(x))
        : [...current, ...ids.filter((id) => !current.includes(id))];
      if (next.length === 0 || next.length === tours.length) return [];
      return next;
    });
  }

  // ── Filtering + grouping ───────────────────────────────────────────────────

  // The selection widened to whole tour names: a saved selection may hold only
  // one business's copy of a tour (from before this login could see the other
  // business's copies), and "Miami City Tour combo" must still mean every
  // business's guests on it.
  const effectiveTourSet = useMemo(() => {
    const set = new Set<string>();
    for (const g of tourGroups) {
      if (g.ids.some((id) => selectedTourSet.has(id))) g.ids.forEach((id) => set.add(id));
    }
    return set;
  }, [tourGroups, selectedTourSet]);

  const filtered = useMemo(() => {
    // Text search lives in the global sidebar search (Cmd/Ctrl+K). Here we only
    // filter by the selected tour; the date is already scoped by the page.
    if (selectedTourIds.length === 0) return bookings;
    return bookings.filter((b) => effectiveTourSet.has(b.business_tour_id));
  }, [bookings, selectedTourIds.length, effectiveTourSet]);

  const groups = useMemo(() => groupByTime(filtered), [filtered]);

  // ── Deep-link highlight (ported) ───────────────────────────────────────────

  // Runs once per deep-linked booking: as soon as the row exists in the DOM,
  // scroll to it and light it up for 3 seconds. The timer is deliberately NOT
  // cleaned up on re-render: realtime refetches change deps constantly, and a
  // cleanup here used to cancel the pending highlight before it ever showed.
  const highlightDoneFor = useRef<string | null>(null);
  useEffect(() => {
    if (!focusedBookingId) return;
    if (highlightDoneFor.current === focusedBookingId) return;
    const row = document.getElementById(`booking-${focusedBookingId}`);
    if (!row) return; // row not rendered yet; retry on the next data render
    highlightDoneFor.current = focusedBookingId;

    row.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedBookingId(focusedBookingId);

    const nextParams = new URLSearchParams(window.location.search);
    nextParams.delete("booking");
    const nextQuery = nextParams.toString();
    window.history.replaceState(
      null,
      "",
      nextQuery
        ? `${window.location.pathname}?${nextQuery}`
        : window.location.pathname,
    );

    window.setTimeout(() => {
      setHighlightedBookingId((current) =>
        current === focusedBookingId ? null : current,
      );
    }, 3000);
  }, [filtered, focusedBookingId]);

  // ── Copy field ─────────────────────────────────────────────────────────────

  const handleCopyField = useCallback(
    async (key: string, value: string, errorMessage: string) => {
      if (await copyTextToClipboard(value)) {
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current));
        }, 1400);
        return;
      }
      setErrorMsg(errorMessage);
    },
    [],
  );

  // ── Check-in toggle (optimistic + browser client) ──────────────────────────

  const handleToggleCheckIn = useCallback(
    async (booking: BookingRow) => {
      // Check-in is independent of payment status. Toggling only stamps or
      // clears checked_in_at; status (confirmed / waiting / cancelled) is left
      // alone.
      const nextCheckedInAt =
        booking.checked_in_at == null ? new Date().toISOString() : null;
      const prevCheckedInAt = booking.checked_in_at;

      setBusyId(booking.id);
      setErrorMsg(null);
      setBookings((current) =>
        current.map((b) =>
          b.id === booking.id ? { ...b, checked_in_at: nextCheckedInAt } : b,
        ),
      );

      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from("bookings")
        .update({ checked_in_at: nextCheckedInAt })
        .eq("id", booking.id);

      if (error) {
        setBookings((current) =>
          current.map((b) =>
            b.id === booking.id
              ? { ...b, checked_in_at: prevCheckedInAt }
              : b,
          ),
        );
        setErrorMsg(deskError("update the check-in", error));
      }
      setBusyId(null);
    },
    [setBookings],
  );

  // ── "Add to Peek" toggle (optimistic) ──────────────────────────────────────

  const handleTogglePeek = useCallback(
    async (booking: BookingRow) => {
      // Records that this booking has been entered into Peek (the boat's
      // reservation system). A manual desk workflow flag, like check-in.
      const nextPeek = !booking.peek;

      setBusyId(booking.id);
      setErrorMsg(null);
      setBookings((current) =>
        current.map((b) => (b.id === booking.id ? { ...b, peek: nextPeek } : b)),
      );

      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from("bookings")
        .update({ peek: nextPeek })
        .eq("id", booking.id);

      if (error) {
        setBookings((current) =>
          current.map((b) =>
            b.id === booking.id ? { ...b, peek: booking.peek } : b,
          ),
        );
        setErrorMsg(deskError("update the Peek mark", error));
      }
      setBusyId(null);
    },
    [setBookings],
  );

  // ── Groupon "redeemed" toggle (permission-gated, optimistic) ───────────────

  const handleToggleRedeem = useCallback(
    async (booking: BookingRow) => {
      // Records that this voucher has been redeemed on Groupon's platform.
      // Independent of check-in and payment status: it only stamps/clears
      // groupon_redeemed_at. The update trigger refuses it without the
      // Redeem Groupon vouchers permission.
      const nextRedeemedAt =
        booking.groupon_redeemed_at == null ? new Date().toISOString() : null;
      const prevRedeemedAt = booking.groupon_redeemed_at;

      setBusyId(booking.id);
      setErrorMsg(null);
      setBookings((current) =>
        current.map((b) =>
          b.id === booking.id ? { ...b, groupon_redeemed_at: nextRedeemedAt } : b,
        ),
      );

      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from("bookings")
        .update({ groupon_redeemed_at: nextRedeemedAt })
        .eq("id", booking.id);

      if (error) {
        setBookings((current) =>
          current.map((b) =>
            b.id === booking.id
              ? { ...b, groupon_redeemed_at: prevRedeemedAt }
              : b,
          ),
        );
        setErrorMsg(deskError("update the voucher", error));
      }
      setBusyId(null);
    },
    [setBookings],
  );

  // ── Note popover placement (ported) ────────────────────────────────────────

  const updateNotePlacement = useCallback((trigger: HTMLElement | null) => {
    if (!trigger) {
      openNoteTriggerRef.current = null;
      setOpenNoteLayout(null);
      return;
    }

    openNoteTriggerRef.current = trigger;

    const triggerRect = trigger.getBoundingClientRect();
    const viewportPadding = 12;
    const width = Math.min(320, window.innerWidth - viewportPadding * 2);
    const left = Math.min(
      Math.max(triggerRect.right - width, viewportPadding),
      window.innerWidth - width - viewportPadding,
    );
    const triggerCenter = triggerRect.left + triggerRect.width / 2;
    const arrowLeft = Math.min(Math.max(triggerCenter - left, 18), width - 18);
    const spaceBelow = window.innerHeight - triggerRect.bottom;
    const spaceAbove = triggerRect.top;
    const placement = spaceBelow < 300 && spaceAbove > spaceBelow ? "top" : "bottom";

    setOpenNoteLayout({
      arrowLeft,
      left,
      placement,
      top: placement === "top" ? triggerRect.top - 12 : triggerRect.bottom + 12,
      width,
    });
  }, []);

  useEffect(() => {
    if (!openNoteBookingId) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        openNoteContainerRef.current &&
        !openNoteContainerRef.current.contains(target) &&
        !openNoteTriggerRef.current?.contains(target) &&
        !openNotePanelRef.current?.contains(target)
      ) {
        setOpenNoteBookingId(null);
        setOpenNoteLayout(null);
        openNoteTriggerRef.current = null;
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenNoteBookingId(null);
        setOpenNoteLayout(null);
        openNoteTriggerRef.current = null;
      }
    };

    const handlePositionUpdate = () => {
      updateNotePlacement(openNoteTriggerRef.current);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handlePositionUpdate);
    window.addEventListener("scroll", handlePositionUpdate, true);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handlePositionUpdate);
      window.removeEventListener("scroll", handlePositionUpdate, true);
    };
  }, [openNoteBookingId, updateNotePlacement]);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="grid gap-2 sm:max-w-[760px] sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Date
          </p>
          <DateField
            value={date}
            onChange={(e) => {
              const v = e.target.value;
              if (v) router.push(`/bookings?date=${v}`);
            }}
            aria-label="Bookings date"
            className="mt-1.5 h-9 w-full rounded-md border bg-background px-2 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        </div>

        <div className="rounded-xl border bg-card p-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Tour
          </p>
          <button
            type="button"
            onClick={openFilter}
            disabled={tours.length === 0}
            aria-haspopup="dialog"
            aria-expanded={isFilterOpen}
            className="mt-1.5 inline-flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-background px-3 text-sm text-foreground/80 transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Filter className="size-4 shrink-0 text-indigo-500" />
              <span className="truncate">{tourFilterLabel}</span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </div>

        <div className="rounded-xl border bg-card p-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Privacy
          </p>
          <button
            type="button"
            onClick={togglePrivacy}
            aria-pressed={privacyOn}
            className="mt-1.5 inline-flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-background px-3 text-sm text-foreground/80 transition hover:bg-muted"
          >
            <span>{privacyOn ? "Privacy on" : "Privacy mode"}</span>
            {privacyOn ? (
              <EyeOff className="size-5 text-indigo-500" />
            ) : (
              <Eye className="size-5 text-indigo-500" />
            )}
          </button>
        </div>
      </div>

      {errorMsg && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </p>
      )}

      {groups.length === 0 ? (
        <EmptyState />
      ) : (
        <section className="relative rounded-xl bg-card">
          <div>
            {groups.map((group) => (
              <div
                key={group.slotKey}
                // Anchor for the sidebar Manifest's time links.
                id={`slot-${group.slotKey.replace(":", "")}`}
                className="scroll-mt-2 border-t pb-4 first:border-t-0 last:pb-0"
              >
                <header className="sticky top-0 z-20 grid grid-cols-[1fr_auto] items-center gap-2 bg-card/95 px-3 py-2.5 backdrop-blur">
                  <p className="text-2xl font-semibold tracking-tight">
                    {group.slotLabel}
                  </p>
                  <p className="text-2xl font-semibold tracking-tight">
                    {group.checkedPax}{" "}
                    <span className="text-muted-foreground">
                      of {group.totalPax}
                    </span>
                  </p>
                </header>

                <div className="mt-2">
                  {group.rows.map((booking) => (
                    <BookingRowItem
                      key={booking.id}
                      booking={booking}
                      role={role}
                      caps={caps}
                      privacyOn={privacyOn}
                      busy={busyId === booking.id}
                      copiedKey={copiedKey}
                      highlighted={highlightedBookingId === booking.id}
                      onCopyField={handleCopyField}
                      onToggleCheckIn={() => void handleToggleCheckIn(booking)}
                      onToggleRedeem={() => void handleToggleRedeem(booking)}
                      onTogglePeek={() => void handleTogglePeek(booking)}
                      onShowPhotos={() => setPhotosBooking(booking)}
                      onEdit={() => setEditBooking(booking)}
                      noteOpen={openNoteBookingId === booking.id}
                      noteLayout={
                        openNoteBookingId === booking.id ? openNoteLayout : null
                      }
                      openNoteContainerRef={
                        openNoteBookingId === booking.id
                          ? openNoteContainerRef
                          : null
                      }
                      openNotePanelRef={openNotePanelRef}
                      businessName={
                        tourById.get(booking.business_tour_id)?.businessName ??
                        ""
                      }
                      color={
                        tourById.get(booking.business_tour_id)?.color ?? null
                      }
                      onToggleNote={(trigger) => {
                        setOpenNoteBookingId((current) => {
                          const nextIsOpen = current !== booking.id;
                          if (nextIsOpen) {
                            updateNotePlacement(trigger);
                          } else {
                            setOpenNoteLayout(null);
                            openNoteTriggerRef.current = null;
                          }
                          return current === booking.id ? null : booking.id;
                        });
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tour filter modal */}
      {isFilterOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 py-6 animate-in fade-in duration-200"
          role="presentation"
          onMouseDown={() => setIsFilterOpen(false)}
        >
          <div
            aria-labelledby="tour-filter-title"
            aria-modal="true"
            className="flex max-h-[88vh] w-full max-w-[28rem] flex-col overflow-hidden rounded-xl border bg-card shadow-2xl animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-300"
            role="dialog"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="border-b px-5 py-4 text-center">
              <h2
                id="tour-filter-title"
                className="text-lg font-semibold tracking-tight"
              >
                Filter by tour
              </h2>
            </div>

            <div className="grid gap-1.5 overflow-y-auto px-5 py-4">
              <button
                type="button"
                onClick={() => setDraftTourIds([])}
                aria-pressed={draftTourIds.length === 0}
                className={cn(
                  "flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm font-medium transition-colors",
                  draftTourIds.length === 0
                    ? "border-indigo-200 bg-indigo-50 text-indigo-600"
                    : "border-transparent text-foreground hover:bg-muted",
                )}
              >
                <span>All tours</span>
                {draftTourIds.length === 0 ? (
                  <Check className="size-5 shrink-0" />
                ) : null}
              </button>

              {tourGroups.map((group) => {
                const isSelected = group.ids.some((id) =>
                  draftTourIds.includes(id),
                );
                return (
                  <button
                    key={group.name}
                    type="button"
                    onClick={() => toggleDraftGroup(group.ids)}
                    aria-pressed={isSelected}
                    className={cn(
                      "flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm font-medium transition-colors",
                      isSelected
                        ? "border-indigo-200 bg-indigo-50 text-indigo-600"
                        : "border-transparent text-foreground hover:bg-muted",
                    )}
                  >
                    <span className="min-w-0 truncate">{group.name}</span>
                    {isSelected ? <Check className="size-5 shrink-0" /> : null}
                  </button>
                );
              })}
            </div>

            <div className="border-t bg-muted/40 px-5 py-4">
              <Button type="button" onClick={applyFilter} className="h-10 w-full">
                Done
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Photo gallery */}
      {photosBooking ? (
        <BookingPhotosModal
          booking={photosBooking}
          onClose={() => setPhotosBooking(null)}
        />
      ) : null}

      {/* Edit modal */}
      {editBooking ? (
        <EditBookingModal
          key={editBooking.id}
          booking={editBooking}
          tours={tours}
          sources={sources}
          role={role}
          caps={caps}
          onClose={() => setEditBooking(null)}
          onSaved={(updated) => {
            setBookings((current) =>
              current.map((b) => (b.id === updated.id ? updated : b)),
            );
            setEditBooking(null);
          }}
        />
      ) : null}
    </div>
  );
}

// ── Row ──────────────────────────────────────────────────────────────────────

const rowActionButtonClass =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-transparent text-indigo-500 transition hover:border-indigo-200 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

function BookingRowItem({
  booking,
  role,
  caps,
  privacyOn,
  busy,
  copiedKey,
  highlighted,
  onCopyField,
  onToggleCheckIn,
  onToggleRedeem,
  onTogglePeek,
  onShowPhotos,
  onEdit,
  businessName,
  color,
  noteOpen,
  noteLayout,
  openNoteContainerRef,
  openNotePanelRef,
  onToggleNote,
}: {
  booking: BookingRow;
  role: "owner" | "business_manager" | "check_in";
  caps: BookingCaps;
  privacyOn: boolean;
  busy: boolean;
  copiedKey: string | null;
  highlighted: boolean;
  onCopyField: (key: string, value: string, errorMessage: string) => void;
  onToggleCheckIn: () => void;
  onToggleRedeem: () => void;
  onTogglePeek: () => void;
  onShowPhotos: () => void;
  onEdit: () => void;
  businessName: string;
  color: string | null;
  noteOpen: boolean;
  noteLayout: NotePopoverLayout | null;
  openNoteContainerRef: React.RefObject<HTMLDivElement | null> | null;
  openNotePanelRef: React.RefObject<HTMLDivElement | null>;
  onToggleNote: (trigger: HTMLElement | null) => void;
}) {
  const shortRef = booking.id.slice(0, 8).toUpperCase();
  // The owner reads where a booking came from, not its ID (the ID is copied,
  // never read). Staff keep the ID: it is what they quote on the desk.
  const showSource = role === "owner";
  const sourceLabel = booking.source_label ?? "Direct";
  const name = booking.customer?.full_name ?? "";
  const displayName = name
    ? privacyOn
      ? maskName(name)
      : name
    : "(walk-up)";
  const phoneRaw = booking.customer?.phone ?? "";
  const displayPhone = phoneRaw
    ? privacyOn
      ? maskPhone(phoneRaw)
      : formatPhone(phoneRaw)
    : "";
  // The desk copies the guest's name off the row all day (into Groupon, an OTA,
  // a message), so the name copies like the phone and the ID do. A masked name
  // has no copy button: privacy mode hides the value, it does not hand it over.
  const nameCopy =
    name && !privacyOn ? (
      <CopyIconButton
        label="Copy guest name"
        copied={copiedKey === `${booking.id}:name`}
        onClick={() =>
          onCopyField(
            `${booking.id}:name`,
            name,
            "Unable to copy the guest name.",
          )
        }
      />
    ) : null;

  const tourName =
    booking.business_tour?.name ??
    booking.business_tour?.tour?.name ??
    "(unknown)";

  const cancelled = booking.status === "cancelled";
  const checkedIn = booking.checked_in_at != null;
  // Groupon vouchers are redeemed on Groupon's platform, then marked here by
  // whoever holds the Redeem Groupon vouchers permission (owners always do).
  // Xano's Groupon page labels its bookings "groupon-surcharge", so the toggle
  // keys on the shared classifier, not on one spelling.
  const canRedeem =
    caps.canRedeemGroupon && isGrouponChannel(booking.source_channel);
  const redeemed = booking.groupon_redeemed_at != null;
  // The codes go with the toggle: the code is what Groupon asks for.
  const voucherCodes = caps.canRedeemGroupon ? booking.groupon_voucher_codes : [];
  const voided = booking.voided_at != null;
  const badge = statusBadge(booking.status, voided);
  const paxBreakdown = describePax(booking);
  // Every account sees the note: the desk needs it to check guests in.
  // What "See full booking details" withholds on this row is the edit form,
  // which shows every field.
  const note = booking.notes?.trim() ?? "";
  const canEdit = caps.canEditBookings && caps.canViewDetails;
  const photoUrls = caps.canViewAttachments ? booking.groupon_voucher_urls : [];

  // Seats (adults + children); the infant count has its own slot in the row.
  const totalPax = booking.pax_adult + booking.pax_child;
  // What the guest still owes at the desk; shown to every role, the desk
  // collects it. Replaces the old "Owes $36" typed into the name.
  const owes = booking.due_cents > 0 ? formatCents(booking.due_cents) : null;
  // A sale rung up on the desk's own tablet, cash or card. The desk needs to tell
  // those from reservations at a glance.
  const kioskTag = kioskSaleLabel(booking.source_channel);
  const tint = tourTint(color);

  return (
    <article
      id={`booking-${booking.id}`}
      style={tint}
      className={cn(
        "scroll-mt-28 border-b border-border/60 transition-all last:border-b-0",
        cancelled && "opacity-75",
        highlighted
          ? "relative z-10 rounded-md bg-indigo-50/80 ring-2 ring-indigo-400 ring-offset-2 ring-offset-background shadow-lg"
          : "",
      )}
    >
      {/* Compact layout for phones and tablets (below lg). */}
      <div className="flex items-start gap-3 px-3 py-3 lg:hidden">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="flex min-w-0 items-center gap-1">
              <HoverTooltip label={name}>
                <p className="truncate font-semibold">{displayName}</p>
              </HoverTooltip>
              {nameCopy}
            </div>
            {badge ? (
              <Badge
                tone={badge.tone}
                title={voided ? (booking.void_reason ?? undefined) : undefined}
              >
                {badge.label}
              </Badge>
            ) : null}
            {owes ? <Badge tone="warning">Owes {owes}</Badge> : null}
            {kioskTag ? <Badge tone="info">{kioskTag}</Badge> : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {showSource ? (
              <span className="truncate">{sourceLabel}</span>
            ) : (
              <span className="font-mono tabular-nums">#{shortRef}</span>
            )}
            {displayPhone ? (
              <>
                <span aria-hidden>·</span>
                <span>{displayPhone}</span>
              </>
            ) : null}
            <span aria-hidden>·</span>
            <span>{totalPax} pax</span>
            <span aria-hidden>·</span>
            <span className="truncate">{tourName}</span>
            {note ? (
              <button
                type="button"
                onClick={(event) => {
                  const trigger =
                    event.currentTarget instanceof HTMLElement
                      ? event.currentTarget
                      : null;
                  onToggleNote(trigger);
                }}
                aria-expanded={noteOpen}
                className={cn(
                  "inline-flex size-6 shrink-0 items-center justify-center rounded-md text-indigo-500 transition hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  noteOpen ? "bg-indigo-50" : "",
                )}
              >
                <span className="sr-only">Show booking note</span>
                <StickyNote className="size-3.5" />
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          {canRedeem ? (
            <GrouponRedeemButton
              redeemed={redeemed}
              busy={busy}
              onToggle={onToggleRedeem}
            />
          ) : null}
          {caps.canAddToPeek ? (
            <PeekButton
            inPeek={booking.peek}
            busy={busy}
            onToggle={onTogglePeek}
            confirmation={booking.business_tour?.tour?.id === KEY_WEST_DAY_TRIPS_TOUR_ID}
          />
          ) : null}
          {photoUrls.length > 0 ? (
            <button
              type="button"
              onClick={onShowPhotos}
              className={rowActionButtonClass}
            >
              <span className="sr-only">Show booking photos</span>
              <ImageIcon className="size-4" />
            </button>
          ) : null}
          <input
            type="checkbox"
            checked={checkedIn}
            onChange={onToggleCheckIn}
            disabled={busy || cancelled || !caps.canCheckIn}
            aria-label="Toggle check-in"
            className="size-5 accent-fuchsia-600 disabled:cursor-not-allowed disabled:opacity-50"
          />
          {canEdit ? (
            <button type="button" onClick={onEdit} className={rowActionButtonClass}>
              <span className="sr-only">Edit booking</span>
              <PencilLine className="size-4" />
            </button>
          ) : null}
        </div>
      </div>

      {voucherCodes.length > 0 ? (
        <div className="-mt-1.5 px-3 pb-3 lg:hidden">
          <VoucherCodes
            bookingId={booking.id}
            codes={voucherCodes}
            privacyOn={privacyOn}
            copiedKey={copiedKey}
            onCopyField={onCopyField}
          />
        </div>
      ) : null}

      {/* Dense grid for desktop (lg and up). */}
      <div
        className={cn(
          "hidden items-center gap-3 px-3 py-3 text-sm lg:grid",
          showSource
            ? "lg:grid-cols-[10rem_minmax(11rem,1.3fr)_minmax(8.5rem,.85fr)_3rem_2.5rem_minmax(10rem,1.1fr)_auto]"
            : "lg:grid-cols-[7rem_minmax(11rem,1.3fr)_minmax(8.5rem,.85fr)_3rem_2.5rem_minmax(10rem,1.1fr)_auto]",
        )}
      >
      {/* Copy the ID, then the ID (staff) or the source (owner) */}
      <div
        className={cn(
          "flex min-w-0 items-center gap-1",
          // The source fills its column so a long name clips inside it; the
          // ID hugs its text as before.
          showSource ? "w-full" : "w-fit justify-self-start",
        )}
      >
        {showSource ? null : (
          <span className="shrink-0 text-xs font-medium text-muted-foreground">
            ID
          </span>
        )}
        {!privacyOn ? (
          <CopyIconButton
            label="Copy booking ID"
            title={shortRef}
            copied={copiedKey === `${booking.id}:id`}
            onClick={() =>
              onCopyField(
                `${booking.id}:id`,
                booking.id,
                "Unable to copy booking ID.",
              )
            }
          />
        ) : null}
        {showSource ? (
          <HoverTooltip label={sourceLabel} className="min-w-0 flex-1">
            <p className="truncate text-xs text-muted-foreground">{sourceLabel}</p>
          </HoverTooltip>
        ) : (
          <span className="hidden font-mono text-xs text-muted-foreground tabular-nums sm:inline">
            {shortRef}
          </span>
        )}
      </div>

      {/* Customer name + copy + status badge */}
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1">
          <HoverTooltip label={name}>
            <p className="truncate font-semibold">{displayName}</p>
          </HoverTooltip>
          {nameCopy}
        </div>
        {badge || owes || kioskTag ? (
          <div className="mt-0.5 flex flex-wrap gap-1">
            {badge ? (
              <Badge
                tone={badge.tone}
                title={voided ? (booking.void_reason ?? undefined) : undefined}
              >
                {badge.label}
              </Badge>
            ) : null}
            {owes ? <Badge tone="warning">Owes {owes}</Badge> : null}
            {kioskTag ? <Badge tone="info">{kioskTag}</Badge> : null}
          </div>
        ) : null}
        {voucherCodes.length > 0 ? (
          <div className="mt-1">
            <VoucherCodes
              bookingId={booking.id}
              codes={voucherCodes}
              privacyOn={privacyOn}
              copiedKey={copiedKey}
              onCopyField={onCopyField}
            />
          </div>
        ) : null}
      </div>

      {/* Phone + copy */}
      <div className="flex min-w-0 w-full items-center justify-between gap-1">
        <HoverTooltip label={displayPhone} className="flex-1">
          <p className="truncate text-muted-foreground">{displayPhone}</p>
        </HoverTooltip>
        {phoneRaw && !privacyOn ? (
          <CopyIconButton
            label="Copy phone number"
            copied={copiedKey === `${booking.id}:phone`}
            onClick={() =>
              onCopyField(
                `${booking.id}:phone`,
                phoneRaw,
                "Unable to copy phone number.",
              )
            }
          />
        ) : null}
      </div>

      {/* Pax */}
      <HoverTooltip label={paxBreakdown} onlyWhenTruncated={false}>
        <div className="flex items-center gap-2 text-base font-semibold">
          <span>{booking.pax_adult}</span>
          {booking.pax_child > 0 ? (
            <span className="text-sky-500">{booking.pax_child}</span>
          ) : null}
          {booking.pax_infant > 0 ? (
            <span className="text-violet-400">/{booking.pax_infant}</span>
          ) : null}
        </div>
      </HoverTooltip>

      {/* Check-in checkbox */}
      <div className="flex justify-center">
        <input
          type="checkbox"
          checked={checkedIn}
          onChange={onToggleCheckIn}
          disabled={busy || cancelled || !caps.canCheckIn}
          aria-label="Toggle check-in"
          className="size-4 accent-fuchsia-600 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      {/* Tour name (hidden on small screens) */}
      <div className="hidden min-w-0 lg:block">
        <HoverTooltip label={tourName}>
          <p className="truncate text-muted-foreground">{tourName}</p>
        </HoverTooltip>
        {role === "owner" && businessName ? (
          <p className="truncate text-[11px] text-muted-foreground/70">
            {businessName}
          </p>
        ) : null}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2">
        {canRedeem ? (
          <GrouponRedeemButton
            redeemed={redeemed}
            busy={busy}
            onToggle={onToggleRedeem}
          />
        ) : null}
        {caps.canAddToPeek ? (
          <PeekButton
            inPeek={booking.peek}
            busy={busy}
            onToggle={onTogglePeek}
            confirmation={booking.business_tour?.tour?.id === KEY_WEST_DAY_TRIPS_TOUR_ID}
          />
        ) : null}
        {note ? (
          <div
            ref={openNoteContainerRef}
            className="relative"
          >
            <button
              type="button"
              onClick={(event) => {
                const trigger =
                  event.currentTarget instanceof HTMLElement
                    ? event.currentTarget
                    : null;
                onToggleNote(trigger);
              }}
              className={cn(
                rowActionButtonClass,
                noteOpen ? "border-indigo-200 bg-indigo-50" : "",
              )}
            >
              <span className="sr-only">Show booking note</span>
              <StickyNote className="size-4" />
            </button>
          </div>
        ) : (
          <span className="size-8" aria-hidden="true" />
        )}
        {photoUrls.length > 0 ? (
          <button
            type="button"
            onClick={onShowPhotos}
            className={rowActionButtonClass}
          >
            <span className="sr-only">Show booking photos</span>
            <ImageIcon className="size-4" />
          </button>
        ) : null}
        {canEdit ? (
          <button type="button" onClick={onEdit} className={rowActionButtonClass}>
            <span className="sr-only">Edit booking</span>
            <PencilLine className="size-4" />
          </button>
        ) : (
          <span className="size-8" aria-hidden="true" />
        )}
      </div>
      </div>

      {/* The note, anchored to whichever layout's button opened it. */}
      {noteOpen && noteLayout && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={openNotePanelRef}
              className={cn(
                "fixed z-[90]",
                noteLayout.placement === "top" ? "-translate-y-full" : "",
              )}
              style={{
                left: noteLayout.left,
                top: noteLayout.top,
                width: noteLayout.width,
              }}
            >
              <div className="relative rounded-2xl bg-foreground px-4 py-3 text-left text-sm leading-snug text-background shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute size-3 rotate-45 bg-foreground",
                    noteLayout.placement === "top"
                      ? "top-full -translate-y-1/2"
                      : "bottom-full translate-y-1/2",
                  )}
                  style={{ left: noteLayout.arrowLeft }}
                />
                <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words">
                  {note}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </article>
  );
}

/** The photos attached to a booking (Groupon voucher screenshots), one at a time. */
function BookingPhotosModal({
  booking,
  onClose,
}: {
  booking: BookingRow;
  onClose: () => void;
}) {
  const urls = booking.groupon_voucher_urls;
  const [active, setActive] = useState(0);
  const current = urls[Math.min(active, urls.length - 1)];

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Booking photos"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-fit min-w-72 max-w-[92vw] flex-col overflow-hidden rounded-xl bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between gap-6 border-b px-5 py-3">
          <p className="text-sm font-semibold">
            Photos &middot; {booking.customer?.full_name ?? "Booking"}
            {urls.length > 1 ? (
              <span className="ml-1 font-normal text-muted-foreground">
                ({active + 1}/{urls.length})
              </span>
            ) : null}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photos"
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* One photo, sized to fit without scrolling. */}
        <div className="flex min-h-0 flex-1 items-center justify-center p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current}
            alt={`Booking photo ${active + 1}`}
            className="max-h-[68vh] w-auto max-w-full rounded-lg border object-contain"
          />
        </div>

        {/* Clickable thumbnail strip to switch photos. */}
        {urls.length > 1 ? (
          <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-t px-4 py-3">
            {urls.map((url, i) => (
              <button
                key={url}
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Show photo ${i + 1}`}
                aria-current={i === active}
                className={cn(
                  "size-14 shrink-0 overflow-hidden rounded-md border transition",
                  i === active
                    ? "border-primary ring-2 ring-primary/40"
                    : "border-input opacity-70 hover:opacity-100",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt=""
                  className="size-full object-cover"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The Key West Day Trips tour (every business's copy). Its guests are not
 * entered into Peek; the desk uses the same yellow mark to record that the
 * confirmation was sent, so the button says so for this tour.
 */
const KEY_WEST_DAY_TRIPS_TOUR_ID = "cb2af7ea-3847-4960-9ab1-1b642f69732d";

function PeekButton({
  inPeek,
  busy,
  onToggle,
  confirmation = false,
}: {
  inPeek: boolean;
  busy: boolean;
  onToggle: () => void;
  /** Label it as "confirmation sent" instead of Peek (Key West Day Trips). */
  confirmation?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-pressed={inPeek}
      title={
        confirmation
          ? inPeek
            ? "The confirmation was sent. Click to undo."
            : "Mark that the confirmation was sent."
          : inPeek
            ? "This booking is in Peek. Click to undo."
            : "Mark this booking as added to Peek."
      }
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
        inPeek
          ? "border-yellow-300 bg-yellow-200 text-yellow-950 hover:bg-yellow-300"
          : "border-input bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {confirmation
        ? inPeek
          ? "Confirmation sent"
          : "Send confirmation"
        : inPeek
          ? "In Peek"
          : "Add to Peek"}
    </button>
  );
}

/**
 * "Mark as redeemed" toggle for Groupon bookings, shown to whoever holds the
 * Redeem Groupon vouchers permission. Amber "Redeem" until the voucher has
 * been redeemed on Groupon, then a green "Redeemed" that can be clicked to
 * undo. Toggles `bookings.groupon_redeemed_at`.
 */
function GrouponRedeemButton({
  redeemed,
  busy,
  onToggle,
}: {
  redeemed: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-pressed={redeemed}
      title={
        redeemed
          ? "Redeemed on Groupon. Click to undo."
          : "Mark this Groupon voucher as redeemed."
      }
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
        redeemed
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
          : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100",
      )}
    >
      {redeemed ? (
        <TicketCheck className="size-4" />
      ) : (
        <Ticket className="size-4" />
      )}
      <span>{redeemed ? "Redeemed" : "Redeem"}</span>
    </button>
  );
}

// ── Edit modal ─────────────────────────────────────────────────────────────

const editInputClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";
const editFieldClass = "grid gap-1 text-sm font-medium";

type PaxLine = {
  tier_id: string | null;
  label: string;
  qty: number;
  unit_price_cents: number;
  line_total_cents: number;
};

function EditBookingModal({
  booking,
  tours,
  sources,
  role,
  caps,
  onClose,
  onSaved,
}: {
  booking: BookingRow;
  tours: TourOption[];
  sources: string[];
  role: "owner" | "business_manager" | "check_in";
  caps: BookingCaps;
  onClose: () => void;
  onSaved: (updated: BookingRow) => void;
}) {
  const [adult, setAdult] = useState(String(booking.pax_adult ?? 0));
  const [child, setChild] = useState(String(booking.pax_child ?? 0));
  const [infant, setInfant] = useState(String(booking.pax_infant ?? 0));
  const [status, setStatus] = useState<BookingStatus>(booking.status);
  const [date, setDate] = useState(toNyDateInput(booking.starts_at));
  const [time, setTime] = useState(toNyTimeInput(booking.starts_at));
  const [businessTourId, setBusinessTourId] = useState(booking.business_tour_id);
  // Where the booking came from. Most bookings arrive with a channel the booking
  // system stamped ("Viator.com", "Default Channel"), which is not in the owner's
  // pick list, so the current value is always offered alongside it. Otherwise
  // opening a Viator booking and saving would silently retag it.
  const [sourceChannel, setSourceChannel] = useState(
    booking.source_channel ?? "",
  );
  const [notes, setNotes] = useState(booking.notes ?? "");
  const [fullName, setFullName] = useState(booking.customer?.full_name ?? "");
  const [email, setEmail] = useState(booking.customer?.email ?? "");
  // Opens on what the booking actually charges (an OTA or Groupon price is not
  // the tier price, and reopening a booking must not quietly rewrite it).
  // Editing guests or the tour re-prices from the tiers, until someone types a
  // price by hand, which then wins.
  const [price, setPrice] = useState(centsToInput(booking.total_cents));
  const [priceTouched, setPriceTouched] = useState(false);
  // What the guest still owes at the desk. Cleared to 0 once collected.
  const [due, setDue] = useState(centsToInput(booking.due_cents));

  const [saving, setSaving] = useState(false);
  // Void replaces delete: the booking stays on record. Void opens an inline
  // question with a required reason; only an owner restores one.
  const [voiding, setVoiding] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(false);
  // A pick from the short list, or Other plus what they typed.
  const [voidChoice, setVoidChoice] = useState("");
  const [voidOther, setVoidOther] = useState("");
  const voidReason = resolveVoidReason(voidChoice, voidOther);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const voided = booking.voided_at != null;

  const formRef = useRef<HTMLFormElement | null>(null);

  // Tours pickable for this booking: same business only.
  /**
   * The owner's list, plus whatever this booking already carries. An OTA channel
   * ("Viator.com") is never in the pick list, so without this the select would
   * open on a different value and a plain Save would retag the booking.
   */
  const sourceOptions = useMemo(() => {
    const current = (booking.source_channel ?? "").trim();
    if (!current || sources.includes(current)) return sources;
    return [current, ...sources];
  }, [sources, booking.source_channel]);

  const businessTours = useMemo(
    () => tours.filter((t) => t.businessId === booking.business_id),
    [tours, booking.business_id],
  );

  const selectedTour = useMemo(
    () =>
      businessTours.find((t) => t.id === businessTourId) ??
      tours.find((t) => t.id === businessTourId) ??
      null,
    [businessTours, tours, businessTourId],
  );

  /** What the tiers say these guests cost. Mirrors the breakdown built on save. */
  function tierTotalCents(
    a: string,
    c: string,
    i: string,
    tour: TourOption | null,
  ): number {
    const priceByLabel = new Map<string, number>();
    for (const t of tour?.tiers ?? []) {
      priceByLabel.set(t.label.toLowerCase(), t.price_cents);
    }
    return (
      toNonNegativeInteger(a) * (priceByLabel.get("adult") ?? 0) +
      toNonNegativeInteger(c) * (priceByLabel.get("child") ?? 0) +
      toNonNegativeInteger(i) * (priceByLabel.get("infant") ?? 0)
    );
  }

  /** Re-price after a guest/tour edit, unless a price was typed by hand. */
  function reprice(a: string, c: string, i: string, tourId: string) {
    if (priceTouched) return;
    const tour =
      businessTours.find((t) => t.id === tourId) ??
      tours.find((t) => t.id === tourId) ??
      null;
    setPrice(centsToInput(tierTotalCents(a, c, i, tour)));
  }

  const tierPriceNow = tierTotalCents(adult, child, infant, selectedTour);

  // Time choices come from the tour's configured timeslots only. The booking's
  // current time is always kept selectable so we never silently move it.
  const slotOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of selectedTour?.slots ?? []) set.add(normalizeHHMM(s.start_time));
    if (time) set.add(time);
    return [...set].sort();
  }, [selectedTour, time]);

  // When the user switches to a different tour, snap the time to that tour's
  // first slot (unless the current time is already one of its slots). On the
  // initial render (tour unchanged) we leave the existing time alone.
  useEffect(() => {
    if (businessTourId === booking.business_tour_id) return;
    const slots = (selectedTour?.slots ?? []).map((s) =>
      normalizeHHMM(s.start_time),
    );
    if (slots.length > 0 && !slots.includes(time)) setTime(slots[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessTourId]);

  const busy = saving || voiding || restoring;

  // US digits, or a foreign number with its "+" (the phone box keeps it: without
  // it a ten-digit foreign number reads as a US one).
  function readPhone(): string {
    const form = formRef.current;
    if (!form) return "";
    const field = form.elements.namedItem("customer_phone") as
      | (Element & { value?: string })
      | RadioNodeList
      | null;
    const value =
      field && "value" in field ? (field as { value?: string }).value : "";
    return String(value ?? "").replace(/[^\d+]/g, "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setSaving(true);
    setError(null);

    const a = toNonNegativeInteger(adult);
    const c = toNonNegativeInteger(child);
    const i = toNonNegativeInteger(infant);

    const safeDate = date || toNyDateInput(booking.starts_at);
    const safeTime = time || "00:00";
    const newStarts = nyLocalToUtcIso(safeDate, safeTime);

    // Preserve original duration; default to 60 minutes when invalid.
    let durationMs =
      new Date(booking.ends_at).getTime() -
      new Date(booking.starts_at).getTime();
    if (!Number.isFinite(durationMs) || durationMs <= 0) {
      durationMs = 60 * 60_000;
    }
    const newEnds = new Date(
      new Date(newStarts).getTime() + durationMs,
    ).toISOString();

    // Recompute totals + breakdown from the selected tour's tiers.
    const tierByLabel = new Map<string, TourOption["tiers"][number]>();
    for (const tier of selectedTour?.tiers ?? []) {
      tierByLabel.set(tier.label.toLowerCase(), tier);
    }

    const breakdown: PaxLine[] = [];
    let totalCents = 0;
    const addLine = (label: string, qty: number) => {
      if (qty <= 0) return;
      const tier = tierByLabel.get(label.toLowerCase());
      const unit = tier?.price_cents ?? 0;
      const lineTotal = qty * unit;
      totalCents += lineTotal;
      breakdown.push({
        tier_id: tier?.id ?? null,
        label: tier?.label ?? label,
        qty,
        unit_price_cents: unit,
        line_total_cents: lineTotal,
      });
    };
    addLine("adult", a);
    addLine("child", c);
    addLine("infant", i);

    // The price box is what we charge. The breakdown keeps the tier prices, so
    // an adjusted total still shows what each guest line was worth.
    const chargedCents = priceInputToCents(price);
    if (chargedCents === null) {
      setError("Enter a price like 60 or 59.99.");
      setSaving(false);
      return;
    }
    totalCents = chargedCents;

    const dueCents = due.trim() ? priceInputToCents(due) : 0;
    if (dueCents === null) {
      setError("Enter the due amount like 36 or 35.50.");
      setSaving(false);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    const { error: bookingError } = await supabase
      .from("bookings")
      .update({
        business_tour_id: businessTourId,
        pax_adult: a,
        pax_child: c,
        pax_infant: i,
        starts_at: newStarts,
        ends_at: newEnds,
        status,
        source_channel: sourceChannel.trim() ? sourceChannel.trim() : null,
        notes: notes.trim() ? notes.trim() : null,
        total_cents: totalCents,
        due_cents: dueCents,
        tour_pax_breakdown: breakdown,
      })
      .eq("id", booking.id);

    if (bookingError) {
      setError(deskError("save the booking", bookingError));
      setSaving(false);
      return;
    }

    const trimmedName = fullName.trim();
    const phone = readPhone();
    const trimmedEmail = email.trim();
    let nextCustomerId = booking.customer_id;
    let nextCustomer = booking.customer;

    if (booking.customer_id) {
      const { error: custError } = await supabase
        .from("customers")
        .update({
          full_name: trimmedName,
          email: trimmedEmail || null,
          phone: phone || null,
        })
        .eq("id", booking.customer_id);
      if (custError) {
        setError(deskError("save the guest's details", custError));
        setSaving(false);
        return;
      }
      nextCustomer = {
        id: booking.customer_id,
        full_name: trimmedName,
        email: trimmedEmail || null,
        phone: phone || null,
      };
    } else if (trimmedName) {
      const { data: inserted, error: insertError } = await supabase
        .from("customers")
        .insert({
          business_id: booking.business_id,
          full_name: trimmedName,
          email: trimmedEmail || null,
          phone: phone || null,
        })
        .select("id, full_name, phone, email")
        .single();
      if (insertError || !inserted) {
        setError(deskError("add the guest", insertError));
        setSaving(false);
        return;
      }
      nextCustomerId = inserted.id;
      nextCustomer = inserted as BookingRow["customer"];

      const { error: linkError } = await supabase
        .from("bookings")
        .update({ customer_id: nextCustomerId })
        .eq("id", booking.id);
      if (linkError) {
        setError(deskError("link the guest to the booking", linkError));
        setSaving(false);
        return;
      }
    }

    const updatedTour =
      tours.find((t) => t.id === businessTourId) ?? null;
    const updated: BookingRow = {
      ...booking,
      business_tour_id: businessTourId,
      pax_adult: a,
      pax_child: c,
      pax_infant: i,
      starts_at: newStarts,
      ends_at: newEnds,
      status,
      source_channel: sourceChannel.trim() ? sourceChannel.trim() : null,
      // The display name is computed in the database, so show the raw channel
      // until the realtime refetch (which a source change always triggers)
      // brings the labelled one back.
      source_label: sourceChannel.trim() ? sourceChannel.trim() : null,
      notes: notes.trim() ? notes.trim() : null,
      total_cents: totalCents,
      due_cents: dueCents,
      customer_id: nextCustomerId,
      customer: nextCustomer,
      business_tour: updatedTour
        ? {
            id: updatedTour.id,
            name: updatedTour.name,
            tour: {
              id: booking.business_tour?.tour?.id ?? "",
              name: updatedTour.masterTourName,
              capacity: updatedTour.capacity,
            },
          }
        : booking.business_tour,
    };

    setSaving(false);
    onSaved(updated);
  }

  // Void, never delete. The booking keeps its row, stamped with who, when and
  // why, and stops counting (status goes to cancelled underneath). Two steps,
  // both inside the modal: Void opens the question with a reason field, and
  // the second click sends it. Not window.confirm(): embedded browsers (the
  // desktop app's preview pane, kiosk webviews) swallow native dialogs. The
  // write is the void_booking() function, so the actor and the time are
  // stamped by the database, and RLS still scopes which bookings it reaches.
  async function handleVoid() {
    if (busy) return;
    const reason = voidReason;
    if (!reason) {
      setError("Pick a reason for voiding this booking.");
      return;
    }

    setVoiding(true);
    setError(null);

    const supabase = getSupabaseBrowserClient();
    const { data, error: rpcError } = await supabase.rpc("void_booking", {
      p_booking_id: booking.id,
      p_reason: reason,
    });

    if (rpcError) {
      setError(voidError("void the booking", rpcError));
      setVoiding(false);
      return;
    }

    const stamp = data?.[0];
    const updated: BookingRow = {
      ...booking,
      status: "cancelled",
      voided_at: stamp?.voided_at ?? new Date().toISOString(),
      voided_by_staff_id: stamp?.voided_by_staff_id ?? booking.voided_by_staff_id,
      void_reason: reason,
      voided_by: stamp?.voided_by_name ? { full_name: stamp.voided_by_name } : null,
    };

    setVoiding(false);
    onSaved(updated);
  }

  // Owner only (the function refuses anyone else): the status goes back to what
  // it was and the stamp is cleared. Both moves stay in the activity log.
  async function handleRestore() {
    if (busy) return;
    setRestoring(true);
    setError(null);

    const supabase = getSupabaseBrowserClient();
    const { data, error: rpcError } = await supabase.rpc("restore_booking", {
      p_booking_id: booking.id,
    });

    if (rpcError) {
      setError(voidError("restore the booking", rpcError));
      setRestoring(false);
      return;
    }

    const updated: BookingRow = {
      ...booking,
      status: data?.[0]?.status ?? "confirmed",
      voided_at: null,
      voided_by_staff_id: null,
      void_reason: null,
      voided_by: null,
    };

    setRestoring(false);
    onSaved(updated);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 py-6 animate-in fade-in duration-200"
      role="presentation"
      onMouseDown={() => {
        if (!busy) onClose();
      }}
    >
      <form
        ref={formRef}
        aria-labelledby="booking-edit-title"
        aria-modal="true"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border bg-card shadow-2xl animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-300"
        role="dialog"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2
            id="booking-edit-title"
            className="flex items-center gap-2 text-lg font-semibold tracking-tight"
          >
            Edit booking
            {voided ? <Badge tone="danger">Voided</Badge> : null}
          </h2>
          <button
            type="button"
            onClick={() => {
              if (!busy) onClose();
            }}
            aria-label="Close edit booking"
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid gap-6 overflow-y-auto px-5 py-4 lg:grid-cols-2">
          <section className="min-w-0">
            <h3 className="mb-3 text-base font-semibold">Booking information</h3>
            <div className="grid gap-2.5">
              <div className="flex flex-wrap items-end gap-2.5">
                <label className="grid w-16 gap-1 text-sm font-medium">
                  Adult
                  <input
                    type="number"
                    min="0"
                    value={adult}
                    disabled={busy}
                    onChange={(e) => {
                      setAdult(e.target.value);
                      reprice(e.target.value, child, infant, businessTourId);
                    }}
                    className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-center text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
                  />
                </label>
                <label className="grid w-16 gap-1 text-sm font-medium">
                  Child
                  <input
                    type="number"
                    min="0"
                    value={child}
                    disabled={busy}
                    onChange={(e) => {
                      setChild(e.target.value);
                      reprice(adult, e.target.value, infant, businessTourId);
                    }}
                    className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-center text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
                  />
                </label>
                <label className="grid w-16 gap-1 text-sm font-medium">
                  Infant
                  <input
                    type="number"
                    min="0"
                    value={infant}
                    disabled={busy}
                    onChange={(e) => {
                      setInfant(e.target.value);
                      reprice(adult, child, e.target.value, businessTourId);
                    }}
                    className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-center text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
                  />
                </label>
              </div>

              <label className={cn(editFieldClass, "max-w-xs")}>
                Price
                <span className="relative block">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    $
                  </span>
                  <input
                    inputMode="decimal"
                    value={price}
                    disabled={busy}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      setPriceTouched(true);
                    }}
                    onFocus={(e) => e.currentTarget.select()}
                    className={cn(editInputClass, "pl-6 text-right tabular-nums")}
                  />
                </span>
                {priceTouched &&
                  priceInputToCents(price) !== tierPriceNow && (
                    <span className="text-xs font-normal text-muted-foreground">
                      Custom price.{" "}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setPrice(centsToInput(tierPriceNow));
                          setPriceTouched(false);
                        }}
                        className="underline underline-offset-2 hover:text-foreground"
                      >
                        Reset to {formatCents(tierPriceNow)}
                      </button>
                    </span>
                  )}
              </label>

              <label className={cn(editFieldClass, "max-w-xs")}>
                Due at the desk
                <span className="relative block">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    $
                  </span>
                  <input
                    inputMode="decimal"
                    value={due}
                    disabled={busy}
                    onChange={(e) => setDue(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    placeholder="0.00"
                    className={cn(editInputClass, "pl-6 text-right tabular-nums")}
                  />
                </span>
                <span className="text-xs font-normal text-muted-foreground">
                  Still to collect from the guest. 0 when paid.
                </span>
              </label>

              <label className={cn(editFieldClass, "max-w-xs")}>
                Status
                <select
                  value={status}
                  disabled={busy || voided}
                  onChange={(e) => setStatus(e.target.value as BookingStatus)}
                  className={editInputClass}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                {voided ? (
                  <span className="text-xs font-normal text-muted-foreground">
                    A voided booking stays cancelled until an owner restores it.
                  </span>
                ) : null}
              </label>

              <div className="grid max-w-xs gap-2.5 sm:grid-cols-[minmax(0,1fr)_9rem]">
                <label className={editFieldClass}>
                  Date
                  <DateField
                    required
                    value={date}
                    disabled={busy}
                    onChange={(e) => setDate(e.target.value)}
                    className={editInputClass}
                  />
                </label>
                <label className={editFieldClass}>
                  Time
                  <select
                    required
                    value={time}
                    disabled={busy || slotOptions.length === 0}
                    onChange={(e) => setTime(e.target.value)}
                    className={editInputClass}
                  >
                    {slotOptions.length === 0 ? (
                      <option value="">No times available</option>
                    ) : (
                      slotOptions.map((s) => (
                        <option key={s} value={s}>
                          {slotLabel(s)}
                        </option>
                      ))
                    )}
                  </select>
                </label>
              </div>

              <label className={cn(editFieldClass, "max-w-xs")}>
                Tour
                <select
                  required
                  value={businessTourId}
                  disabled={busy}
                  onChange={(e) => {
                    setBusinessTourId(e.target.value);
                    reprice(adult, child, infant, e.target.value);
                  }}
                  className={editInputClass}
                >
                  {businessTours.length === 0 ? (
                    <option value={businessTourId}>
                      {booking.business_tour?.name ?? "(current tour)"}
                    </option>
                  ) : (
                    businessTours.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name || t.masterTourName || "Unnamed tour"}
                      </option>
                    ))
                  )}
                </select>
              </label>

              <label className={cn(editFieldClass, "max-w-xs")}>
                Source
                <select
                  value={sourceChannel}
                  disabled={busy}
                  onChange={(e) => setSourceChannel(e.target.value)}
                  className={editInputClass}
                >
                  <option value="">Not set</option>
                  {sourceOptions.map((sourceName) => (
                    <option key={sourceName} value={sourceName}>
                      {sourceName}
                    </option>
                  ))}
                </select>
              </label>

              <label className={cn(editFieldClass, "max-w-sm")}>
                Notes
                <Textarea
                  value={notes}
                  disabled={busy}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
            </div>
          </section>

          <section className="min-w-0">
            <h3 className="mb-3 text-base font-semibold">Customer</h3>
            <fieldset className="grid gap-2.5" disabled={busy}>
              <label className={cn(editFieldClass, "max-w-sm")}>
                Full name
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={editInputClass}
                />
              </label>

              <label className={cn(editFieldClass, "max-w-sm")}>
                Phone
                <PhoneInput
                  name="customer_phone"
                  defaultValue={booking.customer?.phone ?? ""}
                  className="h-9"
                />
              </label>

              <label className={cn(editFieldClass, "max-w-sm")}>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={editInputClass}
                />
              </label>
            </fieldset>
          </section>
        </div>

        {confirmVoid && !voided ? (
          <div className="mx-5 mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-3">
            <p className="text-sm font-medium">Void this booking?</p>
            <label className="mt-2 grid max-w-sm gap-1 text-xs font-medium">
              Reason
              <select
                value={voidChoice}
                onChange={(e) => setVoidChoice(e.target.value)}
                autoFocus
                disabled={busy}
                className={editInputClass}
              >
                <option value="" disabled>
                  Pick a reason...
                </option>
                {BOOKING_VOID_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
                <option value={OTHER_REASON}>Other</option>
              </select>
            </label>
            {voidChoice === OTHER_REASON ? (
              <label className="mt-2 grid max-w-sm gap-1 text-xs font-medium">
                What happened
                <input
                  type="text"
                  value={voidOther}
                  onChange={(e) => setVoidOther(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter here means "void", not the form's Save.
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleVoid();
                    }
                  }}
                  placeholder="A few words"
                  maxLength={500}
                  autoFocus
                  disabled={busy}
                  className={editInputClass}
                />
              </label>
            ) : null}
            <div className="mt-2 flex items-center gap-2">
              <Button
                type="button"
                variant="destructive"
                onClick={() => void handleVoid()}
                disabled={busy || !voidReason}
              >
                {voiding ? "Voiding..." : "Void booking"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmVoid(false)}
                disabled={busy}
              >
                Keep
              </Button>
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="mx-5 mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t bg-muted/40 px-5 py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {voided ? (
              <>
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Voided</span>{" "}
                  {voidStampFormatter.format(new Date(booking.voided_at ?? 0))}
                  {booking.voided_by?.full_name
                    ? ` by ${booking.voided_by.full_name}`
                    : ""}
                  {booking.void_reason ? `. ${booking.void_reason}` : ""}
                </p>
                {role === "owner" ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleRestore()}
                    disabled={busy}
                  >
                    {restoring ? "Restoring..." : "Restore"}
                  </Button>
                ) : null}
              </>
            ) : (
              <>
                {caps.canVoidBookings && !confirmVoid ? (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setConfirmVoid(true)}
                    disabled={busy}
                  >
                    Void
                  </Button>
                ) : null}
                {role !== "check_in" ? (
                  <PaymentLinkButton
                    bookingId={booking.id}
                    amountCents={booking.total_cents}
                    status={booking.status}
                    disabled={busy}
                  />
                ) : null}
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                if (!busy) onClose();
              }}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <Card>
      <CardContent className="px-4 py-12">
        <div className="mx-auto flex max-w-md flex-col items-center gap-4 text-center">
          <div className="relative flex size-36 items-center justify-center">
            <span className="absolute bottom-3 h-8 w-28 rounded-full bg-muted blur-2xl" />
            <Ghost
              className="relative size-24 text-muted-foreground/35"
              strokeWidth={1.5}
            />
          </div>
          <div className="space-y-1">
            <p className="text-lg font-semibold tracking-tight">
              No bookings for this view
            </p>
            <p className="text-sm text-muted-foreground">
              Try another date or adjust the tour filter.
            </p>
          </div>
          <Link
            href="/schedule"
            className={cn(buttonVariants({ variant: "default" }))}
          >
            + Add booking
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
