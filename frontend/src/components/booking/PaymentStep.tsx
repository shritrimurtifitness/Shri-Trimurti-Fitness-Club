import { useState } from "react";
import { format } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  Gift,
  Loader2,
  Lock,
  Tag,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LoyaltyStatus, PublicOffer, SlotGroup, UpiSettings } from "./types";

interface PaymentStepProps {
  facilityName: string;
  selectedDate: Date | undefined;
  durationMins: number;
  selectedSlotGroup: SlotGroup;
  availableOffers: PublicOffer[];
  couponCode: string;
  appliedCoupon: PublicOffer | null;
  couponDiscount: number;
  isApplyingCoupon: boolean;
  loyaltyStatus: LoyaltyStatus | null;
  redeemCoins: boolean;
  maxRedeemableCoins: number;
  coinsDiscount: number;
  finalPayable: number;
  upiSettings: UpiSettings;
  utrNumber: string;
  requiresFullUtr: boolean;
  isSubmitting: boolean;
  isSlotExpired?: boolean;
  conflictError: string | null;
  onChangeCouponCode: (v: string) => void;
  onApplyCoupon: (codeOverride?: string) => void;
  onRemoveCoupon: () => void;
  onToggleRedeemCoins: (v: boolean) => void;
  onChangeUtrNumber: (v: string) => void;
  onBackToDetails: () => void;
  onPickAnotherSlot: () => void;
  onSubmitBooking: () => void;
}

export default function PaymentStep({
  facilityName,
  selectedDate,
  durationMins,
  selectedSlotGroup,
  availableOffers,
  couponCode,
  appliedCoupon,
  couponDiscount,
  isApplyingCoupon,
  loyaltyStatus,
  redeemCoins,
  maxRedeemableCoins,
  coinsDiscount,
  finalPayable,
  upiSettings,
  utrNumber,
  requiresFullUtr,
  isSubmitting,
  isSlotExpired = false,
  conflictError,
  onChangeCouponCode,
  onApplyCoupon,
  onRemoveCoupon,
  onToggleRedeemCoins,
  onChangeUtrNumber,
  onBackToDetails,
  onPickAnotherSlot,
  onSubmitBooking,
}: PaymentStepProps) {
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [qrImgFailed, setQrImgFailed] = useState(false);

  const basePrice = selectedSlotGroup.price;
  const durationLabel =
    durationMins === 60
      ? "1 hr"
      : durationMins === 90
        ? "1.5 hrs"
        : `${durationMins / 60} hrs`;

  const upiPayUrl = `upi://pay?pa=${encodeURIComponent(
    upiSettings.upi_id
  )}&pn=${encodeURIComponent("SHRI TRIMURTI FITNESS CLUB")}&am=${finalPayable}&cu=INR`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(
    upiPayUrl
  )}`;
  const activeQrSrc =
    couponDiscount > 0 || coinsDiscount > 0 || finalPayable !== basePrice
      ? qrCodeUrl
      : upiSettings.upi_qr_url;

  const minUtrLength = requiresFullUtr ? 10 : 4;
  const isUtrReady = utrNumber.trim().length >= minUtrLength;
  const hasBlockingError = Boolean(conflictError || isSlotExpired);

  const handleCopyUpi = () => {
    navigator.clipboard.writeText(upiSettings.upi_id);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  return (
    <section aria-label="Booking Review and Direct UPI Payment" className="space-y-6">
      <div className="space-y-1">
        <button
          type="button"
          onClick={onBackToDetails}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Player Details
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Review &amp; Direct UPI Payment
          </h2>
          <span className="inline-flex items-center rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-success">
            0% Gateway Fee
          </span>
        </div>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Confirm your slot details below, pay the exact amount via UPI, and submit your reference ID to place a verification hold.
        </p>
      </div>

      {/* Slot Conflict or Expired Alert Banner */}
      {hasBlockingError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-heading font-bold text-foreground">
                {isSlotExpired ? "Selected Time Slot Has Passed" : "Slot No Longer Available"}
              </p>
              <p className="text-muted-foreground mt-0.5">
                {conflictError ||
                  "The start time for this slot has passed. Please pick an upcoming open time window."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={onPickAnotherSlot}
            className="shrink-0 font-semibold"
          >
            Pick Another Slot
          </Button>
        </div>
      )}

      {/* Structured Booking Review Summary (Visible across Mobile & Desktop) */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Reservation Review
            </p>
            <h3 className="font-heading text-base font-bold text-foreground mt-0.5">
              {facilityName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onPickAnotherSlot}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Change Slot
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="text-muted-foreground flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" />
              Date
            </span>
            <p className="font-semibold text-foreground tabular-nums">
              {selectedDate ? format(selectedDate, "EEE, d MMM yyyy") : "—"}
            </p>
          </div>
          <div className="space-y-0.5">
            <span className="text-muted-foreground flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              Time Window
            </span>
            <p className="font-semibold text-foreground tabular-nums">
              {selectedSlotGroup.time}
            </p>
          </div>
          <div className="space-y-0.5">
            <span className="text-muted-foreground">Duration</span>
            <p className="font-semibold text-foreground tabular-nums">{durationLabel}</p>
          </div>
          <div className="space-y-0.5">
            <span className="text-muted-foreground">Payable Total</span>
            <p className="font-heading text-sm font-bold text-primary tabular-nums">
              ₹{finalPayable}
            </p>
          </div>
        </div>
      </div>

      {/* Offers & Loyalty Card */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-5 shadow-xs">
        {availableOffers.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Tag className="h-3.5 w-3.5 text-primary" />
                Available Offers ({availableOffers.length})
              </span>
              <span className="text-[11px] text-muted-foreground">Select one coupon</span>
            </div>

            <div className="space-y-2">
              {availableOffers.map((offer) => {
                const isApplied =
                  appliedCoupon?.code?.toUpperCase() === offer.code.toUpperCase();
                const meetsMinAmount =
                  !offer.min_booking_amount || basePrice >= offer.min_booking_amount;

                return (
                  <div
                    key={offer.id || offer.code}
                    className={cn(
                      "rounded-xl border p-3.5 transition-all",
                      isApplied
                        ? "border-success/50 bg-success/10"
                        : offer.is_first_booking_only
                          ? "border-primary/40 bg-primary/[0.04]"
                          : "border-border bg-background"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                            offer.is_first_booking_only
                              ? "bg-lime text-lime-foreground"
                              : "bg-primary/15 text-primary"
                          )}
                        >
                          {offer.is_first_booking_only ? (
                            <>
                              <Gift className="h-3 w-3" /> Welcome Offer
                            </>
                          ) : (
                            <>
                              <Tag className="h-3 w-3" /> Public Offer
                            </>
                          )}
                        </span>
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-muted text-foreground border border-border uppercase">
                          {offer.code}
                        </span>
                      </div>

                      {isApplied ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="inline-flex items-center gap-1 rounded-md bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                            <Check className="h-3 w-3" /> Applied
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={onRemoveCoupon}
                            className="h-6 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                          >
                            Remove
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant={offer.is_first_booking_only ? "default" : "outline"}
                          onClick={() => onApplyCoupon(offer.code)}
                          disabled={isApplyingCoupon || !meetsMinAmount}
                          className="h-7 px-3 text-xs font-semibold shrink-0"
                        >
                          {isApplyingCoupon && couponCode === offer.code ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : !meetsMinAmount ? (
                            `Min ₹${offer.min_booking_amount}`
                          ) : (
                            "Apply"
                          )}
                        </Button>
                      )}
                    </div>

                    <div className="pt-2 text-xs">
                      <p className="font-semibold text-foreground">
                        {offer.discount_type === "percent"
                          ? `Get ${offer.discount_value}% OFF`
                          : `Flat ₹${offer.discount_value} OFF`}
                        {offer.min_booking_amount && offer.min_booking_amount > 0 ? (
                          <span className="font-normal text-muted-foreground ml-1.5">
                            (Min booking ₹{offer.min_booking_amount})
                          </span>
                        ) : null}
                      </p>
                      {offer.description && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {offer.description}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Private / Manual Voucher Code */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="booking-coupon-input"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground"
            >
              <Tag className="h-3.5 w-3.5 text-primary" />
              {availableOffers.length > 0 ? "Have a private voucher?" : "Promo Code / Voucher"}
            </label>
          </div>

          {appliedCoupon ? (
            <div className="flex items-center justify-between rounded-xl border border-success/40 bg-success/10 p-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-success/20 text-success">
                  <Check className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-foreground">
                      {appliedCoupon.code}
                    </span>
                    <span className="text-xs font-bold text-success tabular-nums">
                      -₹{couponDiscount} saved
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Discount applied to total</p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onRemoveCoupon}
                className="h-7 px-2.5 text-xs text-muted-foreground hover:text-destructive gap-1"
              >
                <X className="h-3.5 w-3.5" />
                Remove
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input
                id="booking-coupon-input"
                type="text"
                value={couponCode}
                onChange={(e) => onChangeCouponCode(e.target.value.toUpperCase())}
                placeholder="Promo code"
                maxLength={20}
                className="h-10 font-mono uppercase text-xs font-semibold tracking-wider"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={isApplyingCoupon || !couponCode.trim()}
                onClick={() => onApplyCoupon()}
                className="h-10 px-4 text-xs font-semibold shrink-0"
              >
                {isApplyingCoupon ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Apply"}
              </Button>
            </div>
          )}
        </div>

        {/* Trimurti Coins Loyalty Widget */}
        {loyaltyStatus && loyaltyStatus.loyalty_enabled && (
          <div>
            {loyaltyStatus.can_redeem && loyaltyStatus.spendable_balance > 0 ? (
              <div className="rounded-xl border border-success/35 bg-success/[0.06] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-success/20">
                  <div className="flex items-center gap-2">
                    <Coins className="h-4 w-4 text-success shrink-0" />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-success">
                        Trimurti Vault Unlocked
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        <strong className="text-foreground">{loyaltyStatus.spendable_balance}</strong>{" "}
                        spendable coins (₹{loyaltyStatus.spendable_inr_value} value)
                      </p>
                    </div>
                  </div>
                </div>

                {maxRedeemableCoins > 0 ? (
                  <label className="flex items-center justify-between cursor-pointer select-none">
                    <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <input
                        type="checkbox"
                        checked={redeemCoins}
                        onChange={(e) => onToggleRedeemCoins(e.target.checked)}
                        className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                      />
                      Redeem {maxRedeemableCoins} Trimurti Coins
                    </span>
                    <span className="text-xs font-bold text-success tabular-nums">
                      Save ₹{maxRedeemableCoins * (loyaltyStatus.coin_value_inr || 1)}
                    </span>
                  </label>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Minimum slot floor (₹300) already reached. Your coins stay saved for your next match.
                  </p>
                )}
              </div>
            ) : loyaltyStatus.is_vault_locked ? (
              <div className="rounded-xl border border-warning/30 bg-warning/[0.06] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-warning shrink-0" />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-warning">
                        Trimurti Rewards Vault
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Match {loyaltyStatus.current_cycle_bookings} of{" "}
                        {loyaltyStatus.milestone_target} completed
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-warning">
                    {loyaltyStatus.vault_balance} TC
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-warning rounded-full transition-all duration-500"
                    style={{ width: `${loyaltyStatus.progress_pct || 0}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground flex justify-between">
                  <span>
                    {loyaltyStatus.remaining_for_unlock} more match
                    {loyaltyStatus.remaining_for_unlock === 1 ? "" : "es"} to unlock ₹
                    {(loyaltyStatus.milestone_target || 20) * (loyaltyStatus.coins_per_slot || 10)}
                  </span>
                  <span className="font-mono font-semibold text-foreground">
                    {loyaltyStatus.progress_pct}%
                  </span>
                </p>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* UPI Scan, Instructions & UTR Reference Card */}
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
          {/* QR Box */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white p-4 text-zinc-900">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600 mb-2.5 text-center">
              Scan with GPay · PhonePe · Paytm · BHIM
            </p>
            <div className="h-44 w-44 flex items-center justify-center bg-white">
              {!qrImgFailed && activeQrSrc ? (
                <img
                  src={activeQrSrc}
                  alt={`Arena UPI QR code for ₹${finalPayable}`}
                  onError={() => setQrImgFailed(true)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <QRCodeSVG value={upiPayUrl} size={172} level="M" />
              )}
            </div>
            <p className="mt-2 text-xs text-zinc-600">
              Exact Payable:{" "}
              <strong className="text-zinc-950 font-heading text-sm font-bold tabular-nums">
                ₹{finalPayable}
              </strong>
            </p>
          </div>

          {/* Concise Numbered Payment Instructions + VPA */}
          <div className="space-y-4">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Payment Instructions
              </p>
              <ol className="space-y-2 text-xs text-muted-foreground">
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px] font-bold text-foreground">
                    1
                  </span>
                  <span>
                    Scan the QR code or copy the UPI ID below to transfer{" "}
                    <strong className="text-foreground">₹{finalPayable}</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px] font-bold text-foreground">
                    2
                  </span>
                  <span>
                    Locate the <strong className="text-foreground">UPI Ref ID / UTR</strong> on your payment receipt screen.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px] font-bold text-foreground">
                    3
                  </span>
                  <span>
                    Enter the last 4 digits (or full 12 digits if prompted) and submit to place your 15-minute slot verification hold.
                  </span>
                </li>
              </ol>
            </div>

            {/* UPI ID Copy Row */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/50 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Arena UPI ID (VPA)
                </p>
                <p className="font-mono text-sm font-bold text-foreground truncate">
                  {upiSettings.upi_id}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopyUpi}
                className="h-8 gap-1.5 text-xs font-semibold shrink-0"
              >
                {copiedUpi ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-success" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </Button>
            </div>

            {/* Mobile Direct UPI App Intent */}
            <div className="sm:hidden">
              <a
                href={upiPayUrl}
                className="w-full h-11 rounded-xl border border-border bg-secondary/60 hover:bg-secondary flex items-center justify-center gap-2 text-xs font-semibold text-foreground transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5 text-primary" />
                Open UPI App to Pay ₹{finalPayable}
              </a>
            </div>
          </div>
        </div>

        {/* UTR Ref Input */}
        <div className="border-t border-border pt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="booking-utr-input"
              className="text-xs font-semibold uppercase tracking-wider text-foreground"
            >
              {requiresFullUtr
                ? "Enter Full 12-Digit UPI Ref ID *"
                : "Enter Last 4 Digits of UPI Ref ID *"}
            </label>
            {requiresFullUtr ? (
              <span className="rounded-full border border-warning/40 bg-warning/15 px-2 py-0.5 text-[10px] font-semibold text-warning">
                Full UTR Required
              </span>
            ) : (
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {utrNumber.trim().length}/4 min digits
              </span>
            )}
          </div>

          <div className="relative">
            <Input
              id="booking-utr-input"
              type="text"
              value={utrNumber}
              disabled={isSubmitting || hasBlockingError}
              onChange={(e) =>
                onChangeUtrNumber(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())
              }
              placeholder={requiresFullUtr ? "e.g. 431289018901" : "e.g. 8901"}
              maxLength={22}
              className={cn(
                "h-12 font-mono text-base font-bold tracking-wider pr-20",
                isUtrReady && "border-success focus-visible:ring-success"
              )}
            />
            {isUtrReady && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-xs font-semibold text-success">
                <Check className="h-4 w-4" />
                Ready
              </span>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {requiresFullUtr ? (
              <span className="text-warning font-medium">
                Those last 4 digits matched an earlier transaction. Enter your full 12-digit UPI Ref ID / UTR from your receipt.
              </span>
            ) : (
              <>
                Found under <strong>UPI Ref ID</strong>, <strong>UTR</strong>, or{" "}
                <strong>Transaction ID</strong> in your payment confirmation screen.
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onBackToDetails}
            disabled={isSubmitting}
            className="flex-1 h-11"
          >
            Back
          </Button>
          <Button
            type="button"
            disabled={isSubmitting || !isUtrReady || hasBlockingError}
            onClick={onSubmitBooking}
            className="flex-[2] h-11 font-semibold gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting Verification…
              </>
            ) : (
              "Submit & Reserve Slot"
            )}
          </Button>
        </div>
      </div>
    </section>
  );
}
