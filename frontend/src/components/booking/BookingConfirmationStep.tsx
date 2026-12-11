import { useEffect, useMemo, useState } from "react";
import { format, parse } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import { toPng } from "html-to-image";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  PhoneCall,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import TeamSplitModal from "@/components/TeamSplitModal";
import { ARENA_DEFAULT_MAP_URL } from "@/lib/whatsapp";
import { trackEvent } from "@/lib/analytics";
import { ConfirmedBooking, SlotGroup } from "./types";

interface BookingConfirmationStepProps {
  confirmedBooking: ConfirmedBooking | null;
  facilityName: string;
  selectedDate: Date | undefined;
  selectedSlotGroup: SlotGroup | null;
  finalPayable: number;
  name: string;
  phone: string;
  email: string;
  utrNumber: string;
  contactPhone?: string;
  arenaAddress?: string;
  googleMapsUrl?: string;
  onReset: () => void;
}

const HOLD_WINDOW_MS = 15 * 60 * 1000;

export default function BookingConfirmationStep({
  confirmedBooking,
  facilityName,
  selectedDate,
  selectedSlotGroup,
  finalPayable,
  name,
  phone,
  email,
  utrNumber,
  contactPhone = "+91 9595153006",
  arenaAddress = "Near Yashwant Bank, Kuditre Factory, Koparde, Kolhapur",
  googleMapsUrl,
  onReset,
}: BookingConfirmationStepProps) {
  const [showTeamSplit, setShowTeamSplit] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const backendStatus = String(confirmedBooking?.status || "pending_verification").toLowerCase();

  // Compute remaining hold countdown strictly from server created_at when available
  const holdDeadlineMs = useMemo(() => {
    const rawCreated = confirmedBooking?.created_at;
    if (!rawCreated || typeof rawCreated !== "string") return null;
    const parsed = new Date(rawCreated).getTime();
    if (isNaN(parsed)) return null;
    return parsed + HOLD_WINDOW_MS;
  }, [confirmedBooking?.created_at]);

  // Check if slot end time has passed while still unconfirmed
  const slotWindowPassed = useMemo(() => {
    if (!selectedDate || !selectedSlotGroup?.endTime) return false;
    try {
      const dateStr = format(selectedDate, "yyyy-MM-dd");
      const endDt = parse(
        `${dateStr} ${selectedSlotGroup.endTime.slice(0, 5)}`,
        "yyyy-MM-dd HH:mm",
        new Date()
      );
      return Date.now() > endDt.getTime();
    } catch {
      return false;
    }
  }, [selectedDate, selectedSlotGroup?.endTime]);

  useEffect(() => {
    if (backendStatus !== "pending_verification") return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [backendStatus]);

  const remainingHoldMs =
    holdDeadlineMs != null ? Math.max(0, holdDeadlineMs - nowMs) : null;
  const isHoldCountdownExpired =
    remainingHoldMs !== null && remainingHoldMs === 0;

  const uiState: "confirmed" | "failed" | "expired" | "pending_verification" =
    backendStatus === "confirmed"
      ? "confirmed"
      : backendStatus === "rejected" || backendStatus === "cancelled"
        ? "failed"
        : backendStatus === "expired" ||
            (backendStatus === "pending_verification" &&
              (slotWindowPassed || isHoldCountdownExpired))
          ? "expired"
          : "pending_verification";

  const shortId = confirmedBooking?.id
    ? confirmedBooking.id.substring(0, 8).toUpperCase()
    : "PENDING";
  const displayedAmount = confirmedBooking?.paid_amount
    ? Number(confirmedBooking.paid_amount)
    : finalPayable;
  const cleanWaDigits = contactPhone.replace(/\D/g, "") || "919595153006";
  const mapsHref = googleMapsUrl || ARENA_DEFAULT_MAP_URL;

  const formatCountdown = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const handleDownloadReceipt = () => {
    const node = document.getElementById("entry-pass");
    if (!node) return;
    toPng(node).then((dataUrl) => {
      const link = document.createElement("a");
      link.download = `ShriTrimurti-Receipt-${shortId}.png`;
      link.href = dataUrl;
      link.click();
    });
  };

  return (
    <section
      aria-label="Booking Status and Confirmation"
      className="max-w-lg mx-auto space-y-6"
    >
      {/* Top Status Header — strictly keyed to backend state */}
      <div className="text-center space-y-2.5">
        {uiState === "confirmed" ? (
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-success/35 bg-success/12 text-success">
            <CheckCircle2 className="h-7 w-7" />
          </div>
        ) : uiState === "failed" ? (
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-destructive/35 bg-destructive/12 text-destructive">
            <XCircle className="h-7 w-7" />
          </div>
        ) : uiState === "expired" ? (
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground">
            <AlertCircle className="h-7 w-7" />
          </div>
        ) : (
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-warning/35 bg-warning/12 text-warning">
            <Clock className="h-7 w-7" />
          </div>
        )}

        <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {uiState === "confirmed"
            ? "Booking Confirmed"
            : uiState === "failed"
              ? backendStatus === "cancelled"
                ? "Booking Cancelled"
                : "Payment Verification Failed"
              : uiState === "expired"
                ? "Verification Hold Expired"
                : "Booking Submitted · Pending Verification"}
        </h1>

        <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
          {uiState === "confirmed"
            ? "Payment verified by Shri Trimurti Sports Arena. Present your Gate Entry QR Pass on arrival."
            : uiState === "failed"
              ? "This reservation was cancelled or could not be verified. Contact the arena desk if your UPI account was debited."
              : uiState === "expired"
                ? "The verification hold window has elapsed without confirmation. Contact the arena desk or submit a new booking."
                : "Your UPI reference has been logged and your slot is temporarily held while staff or bank SMS verifies payment."}
        </p>
      </div>

      {/* Pending Verification Hold Banner + Live Countdown */}
      {uiState === "pending_verification" && (
        <div className="rounded-xl border border-warning/35 bg-warning/10 p-4 space-y-3">
          <div className="flex items-start gap-3">
            <Lock className="h-5 w-5 text-warning shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-heading text-sm font-bold text-foreground">
                  Slot Temporarily Held
                </h2>
                <span className="rounded-full border border-warning/40 bg-warning/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warning tabular-nums">
                  {remainingHoldMs !== null
                    ? `Hold ${formatCountdown(remainingHoldMs)}`
                    : "15 min hold"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                This time slot is reserved exclusively against your UTR submission so no other squad can book it during verification.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-warning/20 pt-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Clock className="h-3.5 w-3.5 text-warning" />
              Typical approval time
            </span>
            <span className="font-semibold text-foreground">2 – 5 minutes</span>
          </div>
        </div>
      )}

      {/* Urgent Verification Contact Card (for pending, failed, or expired states) */}
      {uiState !== "confirmed" && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
              <PhoneCall className="h-4 w-4 text-primary" />
              {uiState === "pending_verification"
                ? "Need Immediate Gate Approval?"
                : "Arena Support & Payment Help"}
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Desk Support
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Share Booking Reference <strong className="font-mono text-foreground">#{shortId}</strong>{" "}
            directly with the manager on duty:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button asChild size="sm" className="h-10 font-semibold gap-1.5">
              <a
                href={`tel:${contactPhone.replace(/\s+/g, "")}`}
                onClick={() => trackEvent("click_phone", { placement: "confirmation_support" })}
              >
                <Phone className="h-3.5 w-3.5" />
                Call Manager
              </a>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-10 font-semibold gap-1.5">
              <a
                href={`https://wa.me/${cleanWaDigits}?text=${encodeURIComponent(
                  `Hi Shri Trimurti Sports Arena, regarding Booking #${shortId} for ${facilityName} (${
                    selectedSlotGroup?.time || ""
                  }), UTR: ${utrNumber || confirmedBooking?.utr_number || ""}. Please assist with verification.`
                )}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackEvent("click_whatsapp", { placement: "confirmation_support" })}
              >
                <MessageSquare className="h-3.5 w-3.5 text-success" />
                WhatsApp Manager
              </a>
            </Button>
          </div>
        </div>
      )}

      {/* Official Digital Receipt & Gate Pass Card */}
      <div
        id="entry-pass"
        className="rounded-2xl border border-border bg-card overflow-hidden shadow-md"
      >
        <div className="bg-forest px-5 py-4 text-white flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">
              Shri Trimurti Sports Arena
            </p>
            <h3 className="font-heading text-lg font-bold">{facilityName}</h3>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-white/70">
              Match Date
            </p>
            <p className="text-sm font-bold tabular-nums">
              {selectedDate ? format(selectedDate, "dd MMM yyyy") : "—"}
            </p>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <div className="rounded-xl border border-border bg-muted/40 p-4 text-xs space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Booking Reference</span>
              <span className="font-mono font-bold text-foreground">#{shortId}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Player</span>
              <span className="font-semibold text-foreground">{name}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Time Slot</span>
              <span className="font-semibold text-foreground tabular-nums">
                {selectedSlotGroup?.time || "—"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Payment Amount</span>
              <span className="font-bold text-foreground tabular-nums">₹{displayedAmount}</span>
            </div>
            <div className="flex justify-between items-center gap-3">
              <span className="text-muted-foreground shrink-0">UPI Ref ID (UTR)</span>
              <span className="font-mono font-semibold text-foreground break-all text-right">
                {utrNumber || confirmedBooking?.utr_number || "—"}
              </span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-border">
              <span className="text-muted-foreground">Verification Status</span>
              <span
                className={
                  uiState === "confirmed"
                    ? "rounded-full bg-success/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-success"
                    : uiState === "failed"
                      ? "rounded-full bg-destructive/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-destructive"
                      : uiState === "expired"
                        ? "rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
                        : "rounded-full bg-warning/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warning"
                }
              >
                {uiState === "confirmed"
                  ? "Verified & Confirmed"
                  : uiState === "failed"
                    ? backendStatus === "cancelled"
                      ? "Cancelled"
                      : "Verification Failed"
                    : uiState === "expired"
                      ? "Expired"
                      : "Pending Verification"}
              </span>
            </div>
          </div>

          {uiState === "confirmed" && confirmedBooking?.qr_token ? (
            <div className="rounded-xl border border-zinc-200 bg-white p-5 flex flex-col items-center text-center text-zinc-900">
              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 mb-3">
                Official Gate Entry Pass
              </p>
              <QRCodeSVG value={String(confirmedBooking.qr_token)} size={156} level="H" />
              <p className="text-[11px] font-medium text-zinc-600 mt-3">
                Scan this QR code at the turf entrance for check-in
              </p>
            </div>
          ) : uiState === "pending_verification" ? (
            <div className="rounded-xl border border-dashed border-warning/40 bg-warning/[0.06] p-5 flex flex-col items-center text-center">
              <div className="h-11 w-11 rounded-full bg-warning/15 text-warning flex items-center justify-center mb-2.5">
                <Lock className="h-5 w-5" />
              </div>
              <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                Gate Entry Pass Locked
              </p>
              <p className="text-[11px] text-muted-foreground mt-1 max-w-xs leading-relaxed">
                Your entry QR pass unlocks here automatically as soon as bank SMS or arena staff verifies your UPI payment.
              </p>
            </div>
          ) : null}

          <p className="text-xs text-muted-foreground text-center leading-relaxed">
            {uiState === "confirmed" ? (
              <>
                Receipt &amp; QR pass are saved under{" "}
                <strong className="text-foreground">My Bookings</strong> and sent to{" "}
                <strong className="text-foreground">
                  {email || `+91 ${phone}`}
                </strong>
                .
              </>
            ) : (
              <>
                Updates for reference <strong className="font-mono text-foreground">#{shortId}</strong>{" "}
                are sent to{" "}
                <strong className="text-foreground">
                  {email || `+91 ${phone} (WhatsApp)`}
                </strong>
                .
              </>
            )}
          </p>
        </div>

        <div className="border-t border-border bg-muted/40 px-4 py-2.5 flex items-center justify-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          Direct Bank Verification Protected
        </div>
      </div>

      {/* Arena Directions & Support / Cancellation Info */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="font-heading font-bold text-foreground">Arena Directions</p>
              <p className="text-muted-foreground mt-0.5">{arenaAddress}</p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="h-8 shrink-0 gap-1.5 text-xs">
            <a
              href={mapsHref}
              target="_blank"
              rel="noreferrer"
              onClick={() => trackEvent("click_directions", { placement: "confirmation_directions" })}
            >
              Maps
              <ExternalLink className="h-3 w-3" />
            </a>
          </Button>
        </div>

        <div className="border-t border-border pt-3 text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Cancellation &amp; Rescheduling:</strong>{" "}
          Need to adjust or cancel a confirmed slot due to rain or schedule changes? Call or message the arena desk on{" "}
          <a href={`tel:${contactPhone.replace(/\s+/g, "")}`} className="font-semibold text-primary hover:underline">
            {contactPhone}
          </a>{" "}
          with Booking <strong className="font-mono text-foreground">#{shortId}</strong>.
        </div>
      </div>

      {/* Action Stack */}
      <div className="flex flex-col gap-2.5">
        {uiState === "confirmed" && (
          <Button
            type="button"
            onClick={() => setShowTeamSplit(true)}
            className="w-full h-11 font-semibold gap-2 bg-[#25D366] hover:bg-[#1fbd5a] text-white"
          >
            <MessageSquare className="h-4 w-4" />
            Split Cost &amp; Share with Team (WhatsApp)
          </Button>
        )}

        {(uiState === "confirmed" || uiState === "pending_verification") && (
          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadReceipt}
            className="w-full h-11 font-semibold gap-2"
          >
            <Download className="h-4 w-4" />
            {uiState === "confirmed"
              ? "Download Official Gate Pass"
              : "Download Booking Receipt"}
          </Button>
        )}

        <Button
          type="button"
          variant="secondary"
          onClick={onReset}
          className="w-full h-11 font-semibold"
        >
          {uiState === "failed" || uiState === "expired"
            ? "Book Another Slot"
            : "Done & Book Another Slot"}
        </Button>
      </div>

      <TeamSplitModal
        isOpen={showTeamSplit}
        onClose={() => setShowTeamSplit(false)}
        customerName={name || "Player"}
        facilityName={facilityName}
        date={selectedDate ? format(selectedDate, "dd MMM yyyy") : ""}
        timeSlot={selectedSlotGroup?.time || ""}
        totalPrice={displayedAmount}
        defaultUpiOrPhone={phone}
      />
    </section>
  );
}
