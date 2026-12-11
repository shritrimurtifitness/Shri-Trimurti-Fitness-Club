import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface PlayerDetailsStepProps {
  name: string;
  phone: string;
  email: string;
  otp: string;
  otpSent: boolean;
  isOtpVerified: boolean;
  verificationChannel: "whatsapp" | "email";
  verifiedChannel: "whatsapp" | "email" | null;
  waLink: string;
  otpSending: boolean;
  otpVerifying: boolean;
  onChangeName: (v: string) => void;
  onChangePhone: (v: string) => void;
  onChangeEmail: (v: string) => void;
  onChangeOtp: (v: string) => void;
  onChangeChannel: (ch: "whatsapp" | "email") => void;
  onSendOtp: (ch?: "whatsapp" | "email") => void;
  onVerifyOtp: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export default function PlayerDetailsStep({
  name,
  phone,
  email,
  otp,
  otpSent,
  isOtpVerified,
  verificationChannel,
  verifiedChannel,
  waLink,
  otpSending,
  otpVerifying,
  onChangeName,
  onChangePhone,
  onChangeEmail,
  onChangeOtp,
  onChangeChannel,
  onSendOtp,
  onVerifyOtp,
  onBack,
  onContinue,
}: PlayerDetailsStepProps) {
  return (
    <section aria-label="Player Details and Verification" className="space-y-6">
      <div className="space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sport &amp; Slot
        </button>
        <h2 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          Player Details &amp; Verification
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Verify once via WhatsApp or Email OTP so we can send your QR gate pass and receipts.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-xs">
        {/* Full Name */}
        <div className="space-y-1.5">
          <Label htmlFor="booking-player-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Full Name *
          </Label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="booking-player-name"
              value={name}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="e.g. Rohan Deshmukh"
              className="pl-10 h-11"
            />
          </div>
        </div>

        {/* Channel Switcher */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            OTP Verification Channel *
          </Label>
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted p-1">
            <button
              type="button"
              onClick={() => !isOtpVerified && onChangeChannel("whatsapp")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-2 px-3 text-xs font-semibold transition-all",
                verificationChannel === "whatsapp"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <MessageCircle className="h-3.5 w-3.5 text-success" />
              <span>WhatsApp OTP</span>
              {isOtpVerified && verifiedChannel === "whatsapp" && (
                <Check className="h-3.5 w-3.5 text-success" />
              )}
            </button>
            <button
              type="button"
              onClick={() => !isOtpVerified && onChangeChannel("email")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-2 px-3 text-xs font-semibold transition-all",
                verificationChannel === "email"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Mail className="h-3.5 w-3.5 text-primary" />
              <span>Email OTP</span>
              {isOtpVerified && verifiedChannel === "email" && (
                <Check className="h-3.5 w-3.5 text-success" />
              )}
            </button>
          </div>
        </div>

        {/* Phone Number */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="booking-player-phone" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Mobile Number {verificationChannel === "whatsapp" ? "*" : "(Optional)"}
            </Label>
            {isOtpVerified && verifiedChannel === "whatsapp" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-semibold text-success">
                <Check className="h-3 w-3" />
                Verified
              </span>
            )}
          </div>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="booking-player-phone"
              type="tel"
              value={phone}
              disabled={isOtpVerified && verifiedChannel === "whatsapp"}
              onChange={(e) => onChangePhone(e.target.value)}
              placeholder="10-digit number"
              className={cn(
                "pl-10 h-11 tabular-nums",
                verificationChannel === "whatsapp" && !isOtpVerified && "pr-28"
              )}
            />
            {verificationChannel === "whatsapp" && !isOtpVerified && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={otpSending || phone.length !== 10}
                onClick={() => onSendOtp("whatsapp")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 px-3 text-xs font-semibold"
              >
                {otpSending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : otpSent ? (
                  "Resend"
                ) : (
                  "Send OTP"
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Email Address */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="booking-player-email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Email Address {verificationChannel === "email" ? "*" : "(Optional)"}
            </Label>
            {isOtpVerified && verifiedChannel === "email" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-semibold text-success">
                <Check className="h-3 w-3" />
                Verified
              </span>
            )}
          </div>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="booking-player-email"
              type="email"
              value={email}
              disabled={isOtpVerified && verifiedChannel === "email"}
              onChange={(e) => onChangeEmail(e.target.value)}
              placeholder="you@example.com"
              className={cn(
                "pl-10 h-11",
                verificationChannel === "email" && !isOtpVerified && "pr-28"
              )}
            />
            {verificationChannel === "email" && !isOtpVerified && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={otpSending || !email || !email.includes("@")}
                onClick={() => onSendOtp("email")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 px-3 text-xs font-semibold"
              >
                {otpSending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : otpSent ? (
                  "Resend"
                ) : (
                  "Send OTP"
                )}
              </Button>
            )}
          </div>
        </div>

        {/* OTP Verification Panel */}
        {otpSent && !isOtpVerified && (
          <div className="rounded-xl border border-primary/30 bg-primary/[0.04] p-4 space-y-3">
            <p className="text-xs text-muted-foreground leading-relaxed">
              {verificationChannel === "whatsapp" ? (
                <>
                  4-digit verification code sent via WhatsApp to{" "}
                  <strong className="text-foreground">+91 {phone}</strong>. Valid for 5 minutes.
                </>
              ) : (
                <>
                  4-digit verification code sent to{" "}
                  <strong className="text-foreground">{email}</strong>. Valid for 5 minutes.
                </>
              )}
            </p>

            <div className="flex gap-2">
              <Input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={otp}
                onChange={(e) => onChangeOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="4-digit OTP"
                aria-label="4-digit OTP code"
                className="h-11 font-mono text-center tracking-widest text-lg font-bold"
              />
              <Button
                type="button"
                disabled={otpVerifying || otp.length !== 4}
                onClick={onVerifyOtp}
                className="h-11 px-5 font-semibold shrink-0"
              >
                {otpVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify Code"}
              </Button>
            </div>

            {verificationChannel === "whatsapp" && waLink && (
              <div className="pt-2 border-t border-border/60 text-center">
                <a
                  href={waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Didn&apos;t receive it? Verify in 1 tap via WhatsApp
                </a>
              </div>
            )}
          </div>
        )}

        {isOtpVerified && (
          <div className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 flex items-center gap-2.5 text-xs text-foreground">
            <ShieldCheck className="h-4 w-4 text-success shrink-0" />
            <span>
              Contact verified via{" "}
              <strong className="capitalize">{verifiedChannel || verificationChannel}</strong>. You can now review offers and complete UPI payment.
            </span>
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <Button type="button" variant="outline" onClick={onBack} className="flex-1 h-11">
            Back
          </Button>
          <Button
            type="button"
            onClick={onContinue}
            className="flex-[2] h-11 font-semibold gap-2"
          >
            <span>Continue to Payment</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}
