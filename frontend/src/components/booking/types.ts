import { format, parse, isAfter } from "date-fns";
import { formatTime12Hour } from "@/lib/utils";
import arenaKopardeWide from "@/assets/arena-koparde-wide.jpg";
import arenaKopardePitch from "@/assets/arena-koparde-pitch.jpg";

export type BookingStage = "schedule" | "details" | "payment" | "confirmation";

export type SlotStatus =
  | "available"
  | "selected"
  | "booked"
  | "reserved"
  | "unavailable"
  | "expired";

export interface FacilityItem {
  id: string;
  name: string;
  facility_type: string;
  description?: string;
  image_url?: string;
  opening_hour?: number;
  closing_hour?: number;
  weekday_day_price?: number;
  weekday_night_price?: number;
  weekend_day_price?: number;
  weekend_night_price?: number;
  pricing_model?: string;
  physical_resource_id?: number | null;
  table_count?: number;
  min_booking_amount?: number;
  is_active?: boolean;
}

export interface BookingBlock {
  id: number;
  from_date: string;
  end_date: string | null;
  reason: string;
}

export interface RawSlotItem {
  id: string;
  turf_id?: string;
  start_time: string;
  end_time: string;
  price: number | string;
  is_available?: boolean;
  is_booked?: boolean;
  payment_status?: string | null;
  shared_booking_facility?: string | null;
  booking_id?: string | null;
  table_number?: number;
  customRange?: {
    turf_id: string;
    date: string;
    start_time: string;
    end_time: string;
  };
}

export interface SlotGroup {
  time: string;
  startTime: string;
  endTime: string;
  price: number;
  regularPrice: number;
  multiHourDiscount: number;
  slots: RawSlotItem[];
  availableSlots: RawSlotItem[];
  status: Exclude<SlotStatus, "selected">;
  isAvailable: boolean;
  isTournamentBlocked: boolean;
  sharedFacilityLabel?: string | null;
  period: "morning" | "afternoon" | "evening";
}

export interface PublicOffer {
  id?: string;
  code: string;
  title?: string;
  description?: string;
  discount_type: "percent" | "flat";
  discount_value: number;
  min_booking_amount?: number;
  is_first_booking_only?: boolean;
}

export interface LoyaltyStatus {
  loyalty_enabled: boolean;
  can_redeem?: boolean;
  spendable_balance: number;
  spendable_inr_value?: number;
  coin_value_inr?: number;
  is_vault_locked?: boolean;
  vault_balance?: number;
  current_cycle_bookings?: number;
  milestone_target?: number;
  remaining_for_unlock?: number;
  coins_per_slot?: number;
  progress_pct?: number;
}

export interface UpiSettings {
  upi_id: string;
  upi_qr_url: string;
}

export interface ConfirmedBooking {
  id: string;
  status: string;
  payment_status?: string;
  paid_amount?: number | string;
  remaining_amount?: number | string;
  utr_number?: string;
  qr_token?: string;
  [key: string]: unknown;
}

export const FALLBACK_SPORT_IMAGES: Record<string, string> = {
  cricket: arenaKopardeWide,
  football: arenaKopardePitch,
  volleyball: arenaKopardeWide,
};

export function getSportImage(facility?: FacilityItem | null): string {
  if (!facility) return arenaKopardeWide;
  if (facility.image_url) return facility.image_url;
  const key = facility.facility_type?.toLowerCase() || "";
  return FALLBACK_SPORT_IMAGES[key] || arenaKopardeWide;
}

export function formatHourShort(h?: number | null): string {
  if (h === undefined || h === null) return "";
  if (h === 0 || h === 24) return "12 AM";
  if (h === 12) return "12 PM";
  return h > 12 ? `${h - 12} PM` : `${h} AM`;
}

export function formatBlockDate(dateStr?: string): string {
  if (!dateStr || typeof dateStr !== "string") return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return format(new Date(y, m - 1, d), "d MMM yyyy");
}

export function getPeriodForTime(startTime: string): "morning" | "afternoon" | "evening" {
  const hour = parseInt(String(startTime).split(":")[0], 10) || 0;
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

export function isTournamentOverlap(
  tournament: any,
  startTime: string,
  endTime: string
): boolean {
  if (!tournament || tournament.is_full_day) return Boolean(tournament?.is_full_day);
  const tStart = String(tournament.daily_start_time || "18:00").slice(0, 5);
  const tEnd = String(tournament.daily_end_time || "23:00").slice(0, 5);
  const slotStart = String(startTime).slice(0, 5);
  const slotEnd = String(endTime).slice(0, 5);
  if (tStart <= tEnd) {
    return slotStart < tEnd && slotEnd > tStart;
  }
  return slotStart >= tStart || slotEnd <= tEnd;
}

export function groupStandardSlots(
  rows: RawSlotItem[],
  formattedDate: string,
  activeTournament: any | null
): SlotGroup[] {
  const groups: Record<string, RawSlotItem[]> = {};
  rows.forEach((s) => {
    const time = `${formatTime12Hour(s.start_time)} – ${formatTime12Hour(s.end_time)}`;
    if (!groups[time]) groups[time] = [];
    groups[time].push(s);
  });

  const now = new Date();

  return Object.entries(groups).map(([time, arr]) => {
    const first = arr[0];
    const tournamentBlocked = Boolean(
      activeTournament &&
        !activeTournament.is_full_day &&
        isTournamentOverlap(activeTournament, first.start_time, first.end_time)
    );

    const slotDateTime = parse(
      `${formattedDate} ${first.start_time.substring(0, 5)}`,
      "yyyy-MM-dd HH:mm",
      new Date()
    );
    const isPast = !isAfter(slotDateTime, now);

    const availableSlots = arr.filter(
      (s) => s.is_available && !tournamentBlocked && !isPast
    );

    const hasPendingHold = arr.some(
      (s) => s.is_booked && s.payment_status === "pending"
    );
    const hasConfirmedBooking = arr.some(
      (s) => s.is_booked && s.payment_status !== "pending"
    );
    const sharedFacilityLabel =
      arr.find((s) => s.shared_booking_facility)?.shared_booking_facility || null;

    let status: Exclude<SlotStatus, "selected"> = "available";
    if (isPast) {
      status = "expired";
    } else if (tournamentBlocked) {
      status = "unavailable";
    } else if (availableSlots.length > 0) {
      status = "available";
    } else if (hasPendingHold) {
      status = "reserved";
    } else if (hasConfirmedBooking) {
      status = "booked";
    } else {
      status = "unavailable";
    }

    return {
      time,
      startTime: first.start_time,
      endTime: first.end_time,
      price: Number(first.price),
      regularPrice: Number(first.price),
      multiHourDiscount: 0,
      slots: arr,
      availableSlots,
      status,
      isAvailable: availableSlots.length > 0,
      isTournamentBlocked: tournamentBlocked,
      sharedFacilityLabel,
      period: getPeriodForTime(first.start_time),
    };
  });
}

export function calculateBookingPricing({
  basePrice,
  couponDiscount,
  loyaltyStatus,
  redeemCoins,
}: {
  basePrice: number;
  couponDiscount: number;
  loyaltyStatus: LoyaltyStatus | null;
  redeemCoins: boolean;
}) {
  const maxRedeemableCoins =
    loyaltyStatus?.can_redeem && (loyaltyStatus.spendable_balance || 0) > 0
      ? Math.min(
          loyaltyStatus.spendable_balance,
          Math.max(0, basePrice - couponDiscount - 300)
        )
      : 0;
  const coinsDiscount = redeemCoins
    ? maxRedeemableCoins * (loyaltyStatus?.coin_value_inr || 1.0)
    : 0;
  const finalPayable =
    basePrice > 0
      ? Math.max(300, basePrice - couponDiscount - coinsDiscount)
      : 0;

  return {
    maxRedeemableCoins,
    coinsDiscount,
    finalPayable,
  };
}
