import { useState } from "react";
import { format } from "date-fns";
import {
  ArrowRight,
  CalendarDays,
  ChevronUp,
  ChevronDown,
  Clock,
  Edit3,
  Loader2,
  ShieldCheck,
  Tag,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BookingStage, LoyaltyStatus, SlotGroup } from "./types";

interface BookingSummaryPanelProps {
  stage: BookingStage;
  facilityName: string;
  selectedDate: Date | undefined;
  durationMins: number;
  selectedSlotGroup: SlotGroup | null;
  playerName: string;
  playerPhone: string;
  playerEmail: string;
  isOtpVerified: boolean;
  appliedCouponCode?: string | null;
  couponDiscount: number;
  loyaltyStatus: LoyaltyStatus | null;
  redeemCoins: boolean;
  coinsDiscount: number;
  finalPayable: number;
  isSubmitting: boolean;
  canSubmitPayment: boolean;
  onEditSlot: () => void;
  onContinueFromSchedule: () => void;
  onContinueFromDetails: () => void;
  onSubmitPayment: () => void;
}

export default function BookingSummaryPanel({
  stage,
  facilityName,
  selectedDate,
  durationMins,
  selectedSlotGroup,
  playerName,
  playerPhone,
  playerEmail,
  appliedCouponCode,
  couponDiscount,
  coinsDiscount,
  finalPayable,
  isOtpVerified,
  isSubmitting,
  canSubmitPayment,
  onEditSlot,
  onContinueFromSchedule,
  onContinueFromDetails,
  onSubmitPayment,
}: BookingSummaryPanelProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const basePrice = selectedSlotGroup?.price || 0;
  const durationLabel =
    durationMins === 60
      ? "1 hr"
      : durationMins === 90
        ? "1.5 hrs"
        : `${durationMins / 60} hrs`;

  const actionConfig = (() => {
    if (stage === "schedule") {
      return {
        label: selectedSlotGroup ? "Continue to Details" : "Select a Slot to Continue",
        disabled: !selectedSlotGroup,
        onClick: onContinueFromSchedule,
        loading: false,
      };
    }
    if (stage === "details") {
      return {
        label: isOtpVerified ? "Proceed to Payment" : "Verify OTP to Continue",
        disabled: !isOtpVerified,
        onClick: onContinueFromDetails,
        loading: false,
      };
    }
    return {
      label: isSubmitting ? "Submitting Booking…" : `Submit & Lock ₹${finalPayable}`,
      disabled: isSubmitting || !canSubmitPayment,
      onClick: onSubmitPayment,
      loading: isSubmitting,
    };
  })();

  return (
    <>
      {/* Desktop Sticky Right Summary Column */}
      <aside
        aria-label="Booking Summary"
        className="hidden lg:block lg:sticky lg:top-24 rounded-2xl border border-border bg-card shadow-sm overflow-hidden"
      >
        <div className="bg-forest px-5 py-4 text-white flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">
              Booking Summary
            </p>
            <h3 className="font-heading text-lg font-bold leading-snug mt-0.5">
              {facilityName || "Select a Sport"}
            </h3>
          </div>
          {stage !== "schedule" && selectedSlotGroup && (
            <button
              type="button"
              onClick={onEditSlot}
              className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 transition-colors"
            >
              <Edit3 className="h-3 w-3" />
              Edit
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          {/* Schedule Metadata */}
          <div className="space-y-2.5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                Date
              </span>
              <span className="text-xs font-semibold text-foreground text-right tabular-nums">
                {selectedDate ? format(selectedDate, "EEE, d MMM yyyy") : "Not selected"}
              </span>
            </div>

            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                Time Window
              </span>
              <span className="text-xs font-semibold text-foreground text-right tabular-nums">
                {selectedSlotGroup
                  ? `${selectedSlotGroup.time} (${durationLabel})`
                  : "Pick an open slot"}
              </span>
            </div>

            {(playerName || playerPhone || playerEmail) && (
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <User className="h-3.5 w-3.5 shrink-0" />
                  Player
                </span>
                <span className="text-xs font-semibold text-foreground text-right truncate max-w-[190px]">
                  {playerName || "—"}
                  {playerPhone ? ` · ${playerPhone}` : playerEmail ? ` · ${playerEmail}` : ""}
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-border pt-3.5 space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Turf Fee ({durationLabel})</span>
              <span className="font-semibold text-foreground tabular-nums">
                {selectedSlotGroup?.multiHourDiscount && selectedSlotGroup.multiHourDiscount > 0 ? (
                  <>
                    <span className="line-through text-muted-foreground font-normal mr-1.5">
                      ₹{selectedSlotGroup.regularPrice}
                    </span>
                    ₹{basePrice}
                  </>
                ) : selectedSlotGroup ? (
                  `₹${basePrice}`
                ) : (
                  "—"
                )}
              </span>
            </div>

            {selectedSlotGroup?.multiHourDiscount ? (
              <div className="flex justify-between items-center text-success font-medium">
                <span>Multi-Hour Discount</span>
                <span className="tabular-nums">-₹{selectedSlotGroup.multiHourDiscount}</span>
              </div>
            ) : null}

            {couponDiscount > 0 && (
              <div className="flex justify-between items-center text-success font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Tag className="h-3 w-3" />
                  Offer ({appliedCouponCode})
                </span>
                <span className="tabular-nums">-₹{couponDiscount}</span>
              </div>
            )}

            {coinsDiscount > 0 && (
              <div className="flex justify-between items-center text-warning font-semibold">
                <span>Trimurti Coins</span>
                <span className="tabular-nums">-₹{coinsDiscount}</span>
              </div>
            )}

            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">UPI Gateway Fee</span>
              <span className="font-semibold text-success">₹0</span>
            </div>

            <div className="border-t border-border pt-3 flex items-baseline justify-between">
              <span className="font-heading text-sm font-bold text-foreground">
                Total Payable
              </span>
              <span className="font-heading text-xl font-bold text-foreground tabular-nums">
                {selectedSlotGroup ? `₹${finalPayable}` : "—"}
              </span>
            </div>
          </div>

          <Button
            type="button"
            disabled={actionConfig.disabled}
            onClick={actionConfig.onClick}
            className="w-full h-11 font-semibold gap-2"
          >
            {actionConfig.loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            <span>{actionConfig.label}</span>
            {!actionConfig.loading && !actionConfig.disabled && (
              <ArrowRight className="h-4 w-4" />
            )}
          </Button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
            Direct UPI verification · Instant QR gate pass
          </p>
        </div>
      </aside>

      {/* Mobile Sticky Bottom Summary Bar */}
      <div
        aria-label="Mobile Booking Summary Bar"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur-md shadow-[0_-8px_24px_rgba(0,0,0,0.14)]"
      >
        {mobileExpanded && selectedSlotGroup && (
          <div className="border-b border-border bg-muted/40 px-4 py-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Facility &amp; Date</span>
              <span className="font-semibold text-foreground">
                {facilityName} · {selectedDate ? format(selectedDate, "d MMM") : ""}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Slot Window</span>
              <span className="font-semibold text-foreground tabular-nums">
                {selectedSlotGroup.time} ({durationLabel})
              </span>
            </div>
            {couponDiscount > 0 && (
              <div className="flex justify-between text-success font-medium">
                <span>Coupon ({appliedCouponCode})</span>
                <span className="tabular-nums">-₹{couponDiscount}</span>
              </div>
            )}
            {coinsDiscount > 0 && (
              <div className="flex justify-between text-warning font-medium">
                <span>Trimurti Coins</span>
                <span className="tabular-nums">-₹{coinsDiscount}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">UPI Gateway Fee</span>
              <span className="text-success font-medium">₹0</span>
            </div>
          </div>
        )}

        <div className="px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => selectedSlotGroup && setMobileExpanded((prev) => !prev)}
            disabled={!selectedSlotGroup}
            className="min-w-0 text-left flex-1 focus-visible:outline-none"
          >
            {selectedSlotGroup ? (
              <div>
                <div className="flex items-center gap-1">
                  <span className="font-heading text-lg font-bold text-foreground tabular-nums">
                    ₹{finalPayable}
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    · {durationLabel}
                  </span>
                  {mobileExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronUp className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground truncate tabular-nums">
                  {selectedSlotGroup.time}
                </p>
              </div>
            ) : (
              <div>
                <p className="font-heading text-sm font-bold text-foreground">
                  No slot selected
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Tap an open time above
                </p>
              </div>
            )}
          </button>

          <Button
            type="button"
            size="default"
            disabled={actionConfig.disabled}
            onClick={actionConfig.onClick}
            className={cn(
              "shrink-0 h-11 px-4 font-semibold gap-1.5",
              !selectedSlotGroup && "opacity-60"
            )}
          >
            {actionConfig.loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {stage === "schedule"
                ? selectedSlotGroup
                  ? "Continue"
                  : "Pick Slot"
                : stage === "details"
                  ? isOtpVerified
                    ? "Payment"
                    : "Verify OTP"
                  : isSubmitting
                    ? "Submitting…"
                    : "Confirm"}
            </span>
            {!actionConfig.loading && !actionConfig.disabled && (
              <ArrowRight className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </>
  );
}
