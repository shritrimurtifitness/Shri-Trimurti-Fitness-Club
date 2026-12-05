import { useState, useEffect, useCallback } from "react";
import { Search, Calendar, Clock, ArrowRight, History, ShieldCheck, Ticket, QrCode } from "lucide-react";
import { format } from "date-fns";
import { formatTime12Hour, normalizeTo10Digits } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import api from "@/lib/api";

export default function MyBookings() {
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
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{ active: any[], history: any[] } | null>(null);
  const [loyalty, setLoyalty] = useState<any | null>(null);
  const [searched, setSearched] = useState(false);
  const [selectedPass, setSelectedPass] = useState<any | null>(null);

  const fetchBookings = useCallback(async (targetPhone: string) => {
    const cleanPhone = normalizeTo10Digits(targetPhone);
    if (cleanPhone.length !== 10) return;

    setLoading(true);
    try {
      const [bookingsRes, loyaltyRes] = await Promise.all([
        api.get(`/bookings/my-bookings/${cleanPhone}`),
        api.get(`/loyalty/status/${cleanPhone}`).catch(() => null),
      ]);
      setData(bookingsRes.data);
      if (loyaltyRes?.data) {
        setLoyalty(loyaltyRes.data);
      } else {
        setLoyalty(null);
      }
      setSearched(true);
      // Sliding Session Renewal: Update persistent activity timestamp
      localStorage.setItem("trimurti_player_phone", cleanPhone);
      localStorage.setItem("trimurti_player_last_active", Date.now().toString());
    } catch (error) {
      toast.error("Failed to fetch bookings. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Automatic PWA session restoration on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("trimurti_player_phone");
      const lastActive = localStorage.getItem("trimurti_player_last_active");
      const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
      if (saved && lastActive) {
        if (Date.now() - parseInt(lastActive, 10) < thirtyDaysMs) {
          fetchBookings(saved);
        } else {
          // Expired after 30 days of inactivity
          localStorage.removeItem("trimurti_player_phone");
          localStorage.removeItem("trimurti_player_last_active");
          setPhone("");
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [fetchBookings]);

  const handleClearSession = () => {
    localStorage.removeItem("trimurti_player_phone");
    localStorage.removeItem("trimurti_player_last_active");
    setPhone("");
    setData(null);
    setLoyalty(null);
    setSearched(false);
    toast.info("Cleared saved phone on this device");
  };

  const handlePhoneChange = (val: string) => {
    const rawDigits = val.replace(/\D/g, "");
    // If user enters/pastes 12 digits starting with 91, extract the 10 digits after 91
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
      toast.error("Please enter a valid 10-digit phone number");
      return;
    }
    await fetchBookings(cleanPhone);
  };

  const BookingCard = ({ booking, isUpcoming = false }: { booking: any; isUpcoming?: boolean }) => {
    const canShowQrPass = isUpcoming && booking.status === "confirmed" && Boolean(booking.qr_token || booking.id);
    const displayPayable = Math.max(0, Number(booking.paid_amount || 0) + Number(booking.remaining_amount || 0)) || Number(booking.total_amount || 0);

    return (
    <Card className="overflow-hidden border-border bg-card shadow-sm hover:shadow-md transition-shadow">
      <div className="flex flex-col sm:flex-row">
        <div className="sm:w-32 h-24 sm:h-auto relative overflow-hidden shrink-0">
          <img 
            src={booking.facility_image || "/placeholder-turf.jpg"} 
            alt={booking.facility_name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end p-2 sm:hidden">
             <Badge className="bg-primary/90 text-[10px] uppercase">{booking.facility_type}</Badge>
          </div>
        </div>
        <CardContent className="p-4 flex-1">
          <div className="flex justify-between items-start mb-2">
            <div>
              <h4 className="font-heading font-bold text-foreground text-lg leading-tight">
                {booking.facility_name} {booking.table_number > 1 ? `#${booking.table_number}` : ""}
              </h4>
              <p className="text-xs text-muted-foreground uppercase tracking-widest font-semibold mt-0.5 hidden sm:block">
                {booking.facility_type}
              </p>
            </div>
            <Badge variant={booking.status === 'confirmed' ? 'default' : 'secondary'} className="capitalize">
              {booking.status}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-y-3 gap-x-4 mt-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Calendar className="w-4 h-4 text-primary" />
              <span>{format(new Date(booking.date), "MMM d, yyyy")}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="w-4 h-4 text-primary" />
              <span>{formatTime12Hour(booking.start_time)} - {formatTime12Hour(booking.end_time)}</span>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-border/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs font-medium">
              <span className="text-muted-foreground">Payment:</span>
              <span className={booking.payment_status === 'paid' ? 'text-emerald-500' : 'text-amber-500'}>
                {booking.payment_status === 'paid' ? (
                  <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> Full Paid</span>
                ) : (
                  `Pending ₹${booking.remaining_amount}`
                )}
              </span>
            </div>
            <div className="flex items-center gap-3 ml-auto">
              <p className="text-sm font-bold text-foreground">₹{displayPayable.toFixed(2)}</p>
              {canShowQrPass && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setSelectedPass(booking)}
                  className="bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30 h-8 px-3 text-xs font-bold"
                >
                  <QrCode className="w-3.5 h-3.5 mr-1.5" />
                  View QR Pass
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </div>
    </Card>
    );
  };

  return (
    <div className="min-h-screen pt-24 pb-20 bg-background">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="text-center mb-10">
          <Badge className="mb-4 bg-primary/10 text-primary hover:bg-primary/20 border-primary/20 px-3 py-1">
            Booking History
          </Badge>
          <h1 className="font-heading text-4xl md:text-5xl font-bold mb-4 tracking-tight">
             My <span className="text-gradient-turf">Arena Records</span>
          </h1>
          <p className="text-muted-foreground max-w-lg mx-auto">
            Review your upcoming slots and past game history by entering your registered contact number.
          </p>
        </div>

        {/* Search Bar */}
        <div className="max-w-md mx-auto mb-12">
          <form onSubmit={handleSearch} className="relative group">
            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
            </div>
            <Input
              type="tel"
              placeholder="Enter your 10-digit phone number"
              value={phone}
              onChange={(e) => handlePhoneChange(e.target.value)}
              className="pl-12 pr-32 h-14 rounded-2xl border-2 border-border bg-card shadow-lg focus-visible:ring-0 focus-visible:border-primary transition-all text-lg font-medium"
            />
            <Button 
              type="submit" 
              disabled={loading || phone.length < 10}
              className="absolute right-2 top-2 bottom-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl px-6"
            >
              {loading ? "Searching..." : "Track"}
            </Button>
          </form>
          {searched && phone && (
            <div className="mt-3 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <span>📱 Mobile session active (auto-remembers for 30 days)</span>
              <span>•</span>
              <button
                type="button"
                onClick={handleClearSession}
                className="text-primary hover:underline font-medium"
              >
                Switch Phone
              </button>
            </div>
          )}
        </div>

        {/* Digital Trimurti Loyalty Rewards Pass */}
        {searched && loyalty && loyalty.loyalty_enabled && (
          <div className="mb-8 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-zinc-900 via-card to-zinc-950 p-6 shadow-xl relative overflow-hidden text-left">
            <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-border/50">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-turf text-primary-foreground flex items-center justify-center text-2xl shadow-turf shrink-0">
                  🪙
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-heading font-bold text-xl text-foreground">Trimurti Rewards Pass</h3>
                    {loyalty.completed_milestones > 0 ? (
                      <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px]">
                        VIP ELITE &bull; {loyalty.completed_milestones} MILESTONE{loyalty.completed_milestones === 1 ? '' : 'S'}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">
                        CLUB ATHLETE
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">+91 {loyalty.phone} &bull; {loyalty.lifetime_bookings_count} Lifetime Matches Played</p>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Spendable Coins</span>
                <p className="text-2xl font-black text-emerald-400 font-mono">{loyalty.spendable_balance} TC</p>
                <p className="text-[10px] text-muted-foreground font-semibold">₹{loyalty.spendable_inr_value} Discount Value</p>
              </div>
            </div>

            <div className="pt-4">
              <div className="flex justify-between items-center mb-1.5 text-xs">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <span>🔒</span> Milestone Vault: Match {loyalty.current_cycle_bookings} / {loyalty.milestone_target}
                </span>
                <span className="font-mono font-bold text-amber-400">
                  {loyalty.vault_balance} TC Locked
                </span>
              </div>
              <div className="w-full bg-secondary/80 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-amber-500 to-[#39FF14] h-full rounded-full transition-all duration-500"
                  style={{ width: `${loyalty.progress_pct}%` }}
                />
              </div>
              <div className="flex justify-between items-center mt-2 text-[11px] text-muted-foreground">
                <span>
                  {loyalty.remaining_for_unlock > 0
                    ? `Play ${loyalty.remaining_for_unlock} more match${loyalty.remaining_for_unlock === 1 ? '' : 'es'} to unlock ₹${loyalty.milestone_target * loyalty.coins_per_slot} reward into your wallet!`
                    : "🎉 Milestone reached! Spendable coins are unlocked."}
                </span>
                <span className="font-bold text-foreground font-mono">{loyalty.progress_pct}%</span>
              </div>
            </div>
          </div>
        )}

        {searched && data && (
          <Tabs defaultValue="active" className="w-full">
            <TabsList className="grid w-full grid-cols-2 max-w-[400px] mx-auto mb-8 h-12 p-1.5 rounded-xl bg-card border border-border">
              <TabsTrigger value="active" className="rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Upcoming ({data.active.length})
              </TabsTrigger>
              <TabsTrigger value="history" className="rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                 History ({data.history.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="active" className="space-y-4 outline-none">
              {data.active.length > 0 ? (
                data.active.map(b => <BookingCard key={b.id} booking={b} isUpcoming />)
              ) : (
                <div className="text-center py-20 bg-card/50 rounded-3xl border-2 border-dashed border-border p-8">
                  <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
                    <Ticket className="w-8 h-8 text-primary opacity-40" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">No active slots found</h3>
                  <p className="text-muted-foreground mb-8 text-sm max-w-xs mx-auto">
                    You don't have any upcoming bookings. Ready for a game?
                  </p>
                  <Link to="/">
                    <Button className="bg-primary text-primary-foreground rounded-xl h-12 px-8 font-bold">
                      Book a Slot Now <ArrowRight className="ml-2 w-4 h-4" />
                    </Button>
                  </Link>
                </div>
              )}
            </TabsContent>

            <TabsContent value="history" className="space-y-4 outline-none">
              {data.history.length > 0 ? (
                data.history.map(b => <BookingCard key={b.id} booking={b} />)
              ) : (
                <div className="text-center py-16 text-muted-foreground">
                  <History className="w-10 h-10 mx-auto mb-4 opacity-10" />
                  <p>No past booking history found for this number.</p>
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>

      {/* Digital Gate Entry QR Pass Modal */}
      <Dialog open={!!selectedPass} onOpenChange={(open) => { if (!open) setSelectedPass(null); }}>
        <DialogContent className="sm:max-w-[380px] max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-heading">
              <QrCode className="w-5 h-5 text-primary" />
              Official Turf Entry Pass
            </DialogTitle>
          </DialogHeader>
          {selectedPass && (
            <div className="space-y-4 pt-1 text-center">
              <div className="rounded-xl bg-muted/40 border border-border p-3 text-left space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground text-sm">
                    {selectedPass.facility_name} {selectedPass.table_number > 1 ? `#${selectedPass.table_number}` : ""}
                  </span>
                  <Badge variant="default" className="text-[10px] uppercase">Confirmed</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {format(new Date(selectedPass.date), "EEE, MMM d, yyyy")} • {formatTime12Hour(selectedPass.start_time)} – {formatTime12Hour(selectedPass.end_time)}
                </p>
              </div>

              <div className="inline-flex flex-col items-center justify-center bg-white p-4 rounded-2xl shadow-md border border-zinc-200 mx-auto">
                <QRCodeSVG
                  value={selectedPass.qr_token || selectedPass.id}
                  size={192}
                  level="H"
                />
                <p className="mt-2 font-mono text-[11px] font-bold tracking-widest text-zinc-700 uppercase">
                  PASS #{String(selectedPass.id).slice(0, 8)}
                </p>
              </div>

              <div className="rounded-xl bg-muted/30 border border-border/60 p-3 text-xs space-y-1 text-left">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Payment Status:</span>
                  <span className={selectedPass.payment_status === "paid" ? "text-emerald-500 font-bold" : "text-amber-500 font-bold"}>
                    {selectedPass.payment_status === "paid"
                      ? "Full Paid ✅"
                      : `Balance Due at Turf: ₹${selectedPass.remaining_amount}`}
                  </span>
                </div>
                {selectedPass.coupon_code && Number(selectedPass.discount_amount) > 0 && (
                  <div className="flex justify-between text-emerald-500 font-semibold">
                    <span>Coupon ({selectedPass.coupon_code}):</span>
                    <span>-₹{selectedPass.discount_amount}</span>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Show this QR pass at the arena gate 15 minutes before your scheduled slot for quick check-in.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
