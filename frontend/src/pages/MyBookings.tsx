import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  Clock,
  Coins,
  ExternalLink,
  History,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  QrCode,
  Search,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";
import api from "@/lib/api";
import { formatTime12Hour, normalizeTo10Digits, cn } from "@/lib/utils";
import { useContactSettings, optimizeCloudinaryUrl } from "@/hooks/useArenaData";
import { ARENA_DEFAULT_MAP_URL } from "@/lib/whatsapp";
import Navbar from "@/components/Navbar";
import FooterSection from "@/components/landing/FooterSection";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function MyBookings() {
  const { data: contact } = useContactSettings();
  const arenaPhone = contact?.phone || "+91 9595153006";
  const arenaAddress =
    contact?.address || "Near Yashwant Bank, Kuditre Factory, Koparde, Kolhapur";
  const mapsUrl = contact?.google_maps_url || ARENA_DEFAULT_MAP_URL;
  const cleanWaPhone = arenaPhone.replace(/\D/g, "") || "919595153006";

  const [phone, setPhone] = useState(() => {
    try {
      const saved = localStorage.getItem("trimurti_player_phone");
      const lastActive = localStorage.getItem("trimurti_player_last_active");
      const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
      if (saved && lastActive && Date.now() - parseInt(lastActive, 10) < thirtyDaysMs) {
        return saved;
      }
      return "";
    } catch {
      return "";
    }
  });
  const [inputError, setInputError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{ active: any[]; history: any[] } | null>(null);
  const [loyalty, setLoyalty] = useState<any | null>(null);
  const [searched, setSearched] = useState(false);
  const [selectedPass, setSelectedPass] = useState<any | null>(null);

  const fetchBookings = useCallback(async (targetPhone: string) => {
    const cleanPhone = normalizeTo10Digits(targetPhone);
    if (cleanPhone.length !== 10) return;

    setLoading(true);
    setFetchError(null);
    try {
      const [bookingsRes, loyaltyRes] = await Promise.all([
        api.get(`/bookings/my-bookings/${cleanPhone}`),
        api.get(`/loyalty/status/${cleanPhone}`).catch(() => null),
      ]);
      setData(bookingsRes.data);
      setLoyalty(loyaltyRes?.data || null);
      setSearched(true);
      try {
        localStorage.setItem("trimurti_player_phone", cleanPhone);
        localStorage.setItem("trimurti_player_last_active", Date.now().toString());
      } catch {}
    } catch (error: any) {
      const msg = error.response?.data?.error || "Failed to fetch bookings. Please try again.";
      setFetchError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("trimurti_player_phone");
      const lastActive = localStorage.getItem("trimurti_player_last_active");
      const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
      if (saved && lastActive) {
        if (Date.now() - parseInt(lastActive, 10) < thirtyDaysMs) {
          fetchBookings(saved);
        } else {
          localStorage.removeItem("trimurti_player_phone");
          localStorage.removeItem("trimurti_player_last_active");
          setPhone("");
        }
      }
    } catch {}
  }, [fetchBookings]);

  const handleClearSession = () => {
    try {
      localStorage.removeItem("trimurti_player_phone");
      localStorage.removeItem("trimurti_player_last_active");
    } catch {}
    setPhone("");
    setData(null);
    setLoyalty(null);
    setSearched(false);
    setInputError(null);
    setFetchError(null);
    toast.info("Cleared saved phone on this device");
  };

  const handlePhoneChange = (val: string) => {
    setInputError(null);
    const rawDigits = val.replace(/\D/g, "");
    if (rawDigits.length === 12 && rawDigits.startsWith("91")) {
      setPhone(rawDigits.substring(2));
    } else if (rawDigits.length === 11 && rawDigits.startsWith("0")) {
      setPhone(rawDigits.substring(1));
    } else {
      setPhone(rawDigits.slice(0, 10));
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanPhone = normalizeTo10Digits(phone);
    if (cleanPhone.length !== 10) {
      setInputError("Enter a valid 10-digit mobile number.");
      return;
    }
    setInputError(null);
    await fetchBookings(cleanPhone);
  };

  const renderStatusBadge = (rawStatus: string) => {
    const st = String(rawStatus || "").toLowerCase();
    if (st === "confirmed") {
      return (
        <span className="inline-flex items-center rounded-full border border-success/30 bg-success/12 px-2.5 py-0.5 text-[11px] font-semibold text-success">
          Confirmed
        </span>
      );
    }
    if (st === "pending_verification" || st === "pending") {
      return (
        <span className="inline-flex items-center rounded-full border border-warning/35 bg-warning/15 px-2.5 py-0.5 text-[11px] font-semibold text-warning">
          Pending Verification
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-0.5 text-[11px] font-semibold text-destructive capitalize">
        {st || "Cancelled"}
      </span>
    );
  };

  const BookingCard = ({ booking, isUpcoming = false }: { booking: any; isUpcoming?: boolean }) => {
    const canShowQrPass =
      isUpcoming && booking.status === "confirmed" && Boolean(booking.qr_token || booking.id);
    const displayPayable =
      Math.max(0, Number(booking.paid_amount || 0) + Number(booking.remaining_amount || 0)) ||
      Number(booking.total_amount || 0);
    const shortId = String(booking.id || "").slice(0, 8).toUpperCase();
    const imgSrc =
      optimizeCloudinaryUrl(booking.facility_image, 600, { aspectRatio: "4:3", gravity: "auto" }) ||
      "/media/arena-koparde-pitch-480.webp";

    const supportWaUrl = `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(
      `Hi Shri Trimurti Sports Arena, I need assistance with Booking #${shortId} (${booking.facility_name}, ${format(
        new Date(booking.date),
        "d MMM yyyy"
      )} ${formatTime12Hour(booking.start_time)}).`
    )}`;

    return (
      <article className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs hover:border-primary/40 transition-colors">
        <div className="flex flex-col sm:flex-row">
          <div className="sm:w-36 h-32 sm:h-auto relative overflow-hidden shrink-0 bg-muted">
            <img
              src={imgSrc}
              alt={booking.facility_name || "Turf venue"}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="p-4 sm:p-5 flex-1 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-heading text-base sm:text-lg font-bold text-foreground leading-tight">
                    {booking.facility_name}
                    {booking.table_number > 1 ? ` #${booking.table_number}` : ""}
                  </h3>
                  <span className="font-mono text-[11px] text-muted-foreground">#{shortId}</span>
                </div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground mt-0.5">
                  {booking.facility_type}
                </p>
              </div>
              {renderStatusBadge(booking.status)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary shrink-0" />
                <span className="font-medium text-foreground">
                  {format(new Date(booking.date), "EEE, d MMM yyyy")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                <span className="font-medium text-foreground tabular-nums">
                  {formatTime12Hour(booking.start_time)} – {formatTime12Hour(booking.end_time)}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-heading text-base font-bold text-foreground tabular-nums">
                  ₹{Math.round(displayPayable)}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 font-medium",
                    booking.payment_status === "paid" ? "text-success" : "text-warning"
                  )}
                >
                  {booking.payment_status === "paid" ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Paid
                    </>
                  ) : (
                    `Balance ₹${Number(booking.remaining_amount || 0)}`
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isUpcoming && booking.status !== "cancelled" && booking.status !== "rejected" && (
                  <Button asChild size="sm" variant="outline" className="h-8 text-xs gap-1.5">
                    <a href={supportWaUrl} target="_blank" rel="noreferrer">
                      <MessageSquare className="h-3.5 w-3.5 text-success" />
                      Support / Cancel Help
                    </a>
                  </Button>
                )}

                {canShowQrPass && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setSelectedPass(booking)}
                    className="h-8 text-xs font-semibold gap-1.5"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    View QR Pass
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-x-hidden">
      <SeoHead {...STATIC_ROUTE_SEO.myBookings} />
      <Navbar />

      <main className="flex-1 pt-24 lg:pt-28 pb-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Header */}
          <header className="text-center max-w-xl mx-auto space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              Player Bookings &amp; Entry Passes
            </p>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              My Arena Bookings
            </h1>
            <p className="text-sm text-muted-foreground">
              Look up your upcoming matches, QR entry passes, and booking history with your registered 10-digit mobile number.
            </p>
          </header>

          {/* Phone Lookup Form */}
          <section aria-label="Track bookings by mobile number" className="max-w-md mx-auto space-y-2.5">
            <form onSubmit={handleSearch} className="space-y-1.5" noValidate>
              <Label htmlFor="track-phone-input" className="sr-only">
                10-digit mobile number
              </Label>
              <div className="relative flex items-center">
                <Search className="absolute left-3.5 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="track-phone-input"
                  type="tel"
                  inputMode="numeric"
                  placeholder="Enter 10-digit mobile number"
                  value={phone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  aria-invalid={Boolean(inputError)}
                  className={cn(
                    "pl-10 pr-28 h-12 rounded-xl text-base tabular-nums",
                    inputError && "border-destructive focus-visible:ring-destructive"
                  )}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={loading}
                  className="absolute right-1.5 h-9 px-4 font-semibold"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                      Searching
                    </>
                  ) : (
                    "Track"
                  )}
                </Button>
              </div>
              {inputError && (
                <p role="alert" className="text-xs font-medium text-destructive pl-1">
                  {inputError}
                </p>
              )}
            </form>

            {searched && phone && (
              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <span>Session saved on this device (30 days)</span>
                <span>·</span>
                <button
                  type="button"
                  onClick={handleClearSession}
                  className="font-semibold text-primary hover:underline"
                >
                  Switch Number
                </button>
              </div>
            )}
          </section>

          {fetchError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                <span className="text-foreground">{fetchError}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchBookings(phone)}
              >
                Retry
              </Button>
            </div>
          )}

          {/* Loyalty Rewards Pass */}
          {searched && loyalty && loyalty.loyalty_enabled && (
            <section
              aria-label="Trimurti Rewards Pass"
              className="rounded-2xl bg-forest text-white p-5 sm:p-6 space-y-4 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/15 pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-white/10 text-lime flex items-center justify-center shrink-0">
                    <Coins className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-heading text-lg font-bold text-white">
                        Trimurti Rewards Pass
                      </h2>
                      <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-white/15 text-lime">
                        {loyalty.completed_milestones > 0
                          ? `VIP · ${loyalty.completed_milestones} Milestone${
                              loyalty.completed_milestones === 1 ? "" : "s"
                            }`
                          : "Club Athlete"}
                      </span>
                    </div>
                    <p className="text-xs text-white/75 mt-0.5">
                      +91 {loyalty.phone} · {loyalty.lifetime_bookings_count} Lifetime Matches
                    </p>
                  </div>
                </div>

                <div className="sm:text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-white/70">
                    Spendable Coins
                  </p>
                  <p className="font-heading text-2xl font-bold text-lime tabular-nums">
                    {loyalty.spendable_balance} TC
                  </p>
                  <p className="text-[11px] text-white/75">
                    ₹{loyalty.spendable_inr_value} discount value
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-medium text-white/90">
                    Milestone Vault: Match {loyalty.current_cycle_bookings} /{" "}
                    {loyalty.milestone_target}
                  </span>
                  <span className="font-mono font-semibold text-lime">
                    {loyalty.vault_balance} TC Locked
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-lime rounded-full transition-all duration-500"
                    style={{ width: `${loyalty.progress_pct || 0}%` }}
                  />
                </div>
                <div className="flex justify-between items-center text-[11px] text-white/75">
                  <span>
                    {loyalty.remaining_for_unlock > 0
                      ? `Complete ${loyalty.remaining_for_unlock} more match${
                          loyalty.remaining_for_unlock === 1 ? "" : "es"
                        } to unlock ₹${loyalty.milestone_target * loyalty.coins_per_slot} reward.`
                      : "Milestone reached. Spendable coins are unlocked."}
                  </span>
                  <span className="font-mono font-semibold text-white">
                    {loyalty.progress_pct}%
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Active & History Bookings */}
          {searched && data && (
            <Tabs defaultValue="active" className="w-full space-y-6">
              <TabsList className="grid w-full grid-cols-2 max-w-sm mx-auto">
                <TabsTrigger value="active">
                  Upcoming ({data.active.length})
                </TabsTrigger>
                <TabsTrigger value="history">
                  History ({data.history.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="active" className="space-y-4">
                {data.active.length > 0 ? (
                  data.active.map((b) => <BookingCard key={b.id} booking={b} isUpcoming />)
                ) : (
                  <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-4">
                    <Ticket className="h-8 w-8 text-muted-foreground mx-auto" />
                    <div className="space-y-1">
                      <h3 className="font-heading text-lg font-bold text-foreground">
                        No upcoming bookings
                      </h3>
                      <p className="text-xs sm:text-sm text-muted-foreground max-w-xs mx-auto">
                        You don&apos;t have any active upcoming turf slots under this number.
                      </p>
                    </div>
                    <Button asChild className="font-semibold gap-2">
                      <Link to="/book">
                        Book a Turf Slot
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="history" className="space-y-4">
                {data.history.length > 0 ? (
                  data.history.map((b) => <BookingCard key={b.id} booking={b} />)
                ) : (
                  <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
                    <History className="h-8 w-8 text-muted-foreground mx-auto" />
                    <p className="text-sm font-medium text-foreground">
                      No past bookings recorded
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Completed and cancelled matches for this phone number appear here.
                    </p>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}

          {/* Support & Cancellation Guidance Card */}
          <section
            aria-label="Booking support and cancellation guidance"
            className="rounded-2xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <h2 className="font-heading text-sm font-bold text-foreground">
                Need to Cancel, Reschedule, or Check Payment Status?
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Contact the arena desk directly at{" "}
                <strong className="text-foreground">{arenaPhone}</strong> with your 8-character Booking Reference ID.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
                <a href={`tel:${arenaPhone.replace(/\s+/g, "")}`}>
                  <Phone className="h-3.5 w-3.5" />
                  Call Desk
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
                <a href={mapsUrl} target="_blank" rel="noreferrer">
                  <MapPin className="h-3.5 w-3.5" />
                  Directions
                </a>
              </Button>
            </div>
          </section>
        </div>
      </main>

      <FooterSection />

      {/* Official Gate Entry QR Pass Dialog */}
      <Dialog
        open={Boolean(selectedPass)}
        onOpenChange={(open) => {
          if (!open) setSelectedPass(null);
        }}
      >
        <DialogContent className="sm:max-w-[390px] max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-heading text-lg font-bold">
              <QrCode className="h-5 w-5 text-primary" />
              Official Turf Entry Pass
            </DialogTitle>
          </DialogHeader>

          {selectedPass && (
            <div className="space-y-4 pt-1 text-center">
              <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-left space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading font-bold text-sm text-foreground">
                    {selectedPass.facility_name}
                    {selectedPass.table_number > 1 ? ` #${selectedPass.table_number}` : ""}
                  </span>
                  <span className="rounded-full bg-success/12 px-2 py-0.5 text-[10px] font-bold uppercase text-success">
                    Confirmed
                  </span>
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {format(new Date(selectedPass.date), "EEE, d MMM yyyy")} ·{" "}
                  {formatTime12Hour(selectedPass.start_time)} –{" "}
                  {formatTime12Hour(selectedPass.end_time)}
                </p>
              </div>

              <div className="inline-flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white p-4 text-zinc-900">
                <QRCodeSVG
                  value={selectedPass.qr_token || selectedPass.id}
                  size={188}
                  level="H"
                />
                <p className="mt-2 font-mono text-[11px] font-bold tracking-widest text-zinc-700 uppercase">
                  PASS #{String(selectedPass.id).slice(0, 8)}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs space-y-1.5 text-left">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Payment Status</span>
                  <span
                    className={
                      selectedPass.payment_status === "paid"
                        ? "font-semibold text-success"
                        : "font-semibold text-warning"
                    }
                  >
                    {selectedPass.payment_status === "paid"
                      ? "Verified & Paid"
                      : `Balance Due at Turf: ₹${selectedPass.remaining_amount}`}
                  </span>
                </div>
                {selectedPass.coupon_code && Number(selectedPass.discount_amount) > 0 && (
                  <div className="flex justify-between font-semibold text-success">
                    <span>Coupon ({selectedPass.coupon_code})</span>
                    <span className="tabular-nums">-₹{selectedPass.discount_amount}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-left text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">Venue</p>
                  <p className="text-muted-foreground truncate">{arenaAddress}</p>
                </div>
                <Button asChild size="sm" variant="outline" className="h-8 shrink-0 gap-1">
                  <a href={mapsUrl} target="_blank" rel="noreferrer">
                    Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
