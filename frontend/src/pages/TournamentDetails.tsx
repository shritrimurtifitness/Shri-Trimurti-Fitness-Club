import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Calendar, Users, Trophy, ChevronRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import FooterSection from "@/components/landing/FooterSection";
import SeoHead from "@/components/SeoHead";
import { buildTournamentSeo } from "@/lib/seo";
import api from "@/lib/api";
import { optimizeCloudinaryUrl, getCloudinarySrcSet } from "@/hooks/useArenaData";
import { format, differenceInDays, differenceInHours, differenceInMinutes } from "date-fns";
import TournamentRegistrationDialog from "./TournamentRegistrationDialog";
import { Tournament } from "./admin/AdminTournaments";

interface TournamentDetail extends Tournament {
  registered_teams: number;
}

export default function TournamentDetails() {
  const { id } = useParams();
  const [tournament, setTournament] = useState<TournamentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [regOpen, setRegOpen] = useState(false);
  
  const [timeLeft, setTimeLeft] = useState({ d: 0, h: 0, m: 0 });

  useEffect(() => {
    api.get(`/tournaments/${id}`)
      .then(res => setTournament(res.data))
      .catch(() => setTournament(null))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!tournament) return;
    const interval = setInterval(() => {
      const now = new Date();
      const start = new Date(tournament.start_date);
      if (now >= start) {
        setTimeLeft({ d: 0, h: 0, m: 0 });
      } else {
        const d = differenceInDays(start, now);
        const h = differenceInHours(start, now) % 24;
        const m = differenceInMinutes(start, now) % 60;
        setTimeLeft({ d, h, m });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [tournament]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center text-muted-foreground">Loading details...</div>
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <SeoHead {...buildTournamentSeo(null)} />
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
          <Trophy className="w-16 h-16 text-muted-foreground/30" />
          <h2 className="text-2xl font-bold">Tournament Not Found</h2>
          <p className="text-muted-foreground">This event may have ended or was removed.</p>
          <Link to="/"><Button variant="outline">Back to Home</Button></Link>
        </div>
      </div>
    );
  }

  const isFull = tournament.registered_teams >= tournament.max_teams;
  const isStarted = new Date() >= new Date(tournament.start_date);
  const slotsLeft = tournament.max_teams - tournament.registered_teams;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SeoHead {...buildTournamentSeo(tournament)} />
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-14">
        <div className="mb-6">
          <Link to="/" className="inline-flex min-h-[32px] items-center text-xs sm:text-sm text-muted-foreground hover:text-primary transition-colors rounded">
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Arena
          </Link>
        </div>

        <div className="grid lg:grid-cols-3 gap-8 lg:gap-10">
          {/* Main Info */}
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-xl overflow-hidden border border-border bg-card">
              <div className="aspect-[16/9] w-full bg-muted">
                <img
                  src={
                    tournament.banner_image
                      ? optimizeCloudinaryUrl(tournament.banner_image, 1400, { aspectRatio: "16:9", gravity: "auto" })
                      : "/media/arena-koparde-wide-960.webp"
                  }
                  srcSet={
                    tournament.banner_image
                      ? getCloudinarySrcSet(tournament.banner_image, [640, 1024, 1400], { aspectRatio: "16:9", gravity: "auto" })
                      : "/media/arena-koparde-wide-640.webp 640w, /media/arena-koparde-wide-960.webp 960w, /media/arena-koparde-wide-1440.webp 1440w"
                  }
                  sizes="(max-width: 1023px) 100vw, 66vw"
                  className="w-full h-full object-cover"
                  alt={tournament.name}
                  decoding="async"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="px-2.5 py-0.5 rounded-md border border-primary/30 bg-primary/10 text-primary text-xs font-semibold uppercase tracking-wider">
                  {tournament.sport_type}
                </span>
                {isFull && <span className="px-2.5 py-0.5 rounded-md border border-destructive/30 bg-destructive/10 text-destructive text-xs font-semibold uppercase tracking-wider">Sold Out</span>}
              </div>
              <h1 className="text-3xl sm:text-4xl font-heading font-bold tracking-tight mb-4 text-foreground">{tournament.name}</h1>
              
              <div className="text-muted-foreground text-sm sm:text-base leading-relaxed mb-6 whitespace-pre-wrap">
                {tournament.description}
              </div>

              <div className="bg-card border border-border rounded-xl p-5 sm:p-6 space-y-4">
                <h3 className="text-lg font-heading font-semibold flex items-center gap-2 border-b border-border pb-3">
                  <ShieldCheck className="w-4 h-4 text-primary" /> Rules & Guidelines
                </h3>
                <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                  {tournament.rules || "Standard arena footwear and fair-play rules apply."}
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Sidebar Registration Widget */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 bg-card border border-border rounded-xl p-6 shadow-xs">
              <div className="space-y-5">
                
                {/* Countdown */}
                {!isStarted && (
                  <div className="text-center bg-muted/50 rounded-lg py-3.5 border border-border tabular-nums">
                    <p className="text-[11px] uppercase text-muted-foreground font-semibold tracking-wider mb-1.5">Starts In</p>
                    <div className="flex justify-center gap-4 text-lg font-mono font-bold">
                      <div className="flex flex-col"><span className="text-primary">{timeLeft.d}</span><span className="text-[10px] text-muted-foreground font-sans">DAYS</span></div>
                      <span>:</span>
                      <div className="flex flex-col"><span className="text-primary">{timeLeft.h}</span><span className="text-[10px] text-muted-foreground font-sans">HRS</span></div>
                      <span>:</span>
                      <div className="flex flex-col"><span className="text-primary">{timeLeft.m}</span><span className="text-[10px] text-muted-foreground font-sans">MINS</span></div>
                    </div>
                  </div>
                )}

                <div className="space-y-3.5 py-1 border-b border-border pb-5">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-md border border-border bg-muted flex items-center justify-center shrink-0">
                      <Trophy className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Winner Prize</p>
                      <p className="text-sm font-semibold text-foreground">{tournament.prize}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-md border border-border bg-muted flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Event Schedule</p>
                      <p className="text-sm font-semibold text-foreground">{format(new Date(tournament.start_date), "MMM d - h:mm a")}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Ends: {format(new Date(tournament.end_date), "MMM d")}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-md border border-border bg-muted flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Team Slots ({tournament.max_teams} Total)</p>
                      <p className="text-sm font-semibold text-foreground">
                        {isFull ? <span className="text-destructive">Filled completely</span> : <span className="text-success">{slotsLeft} Slots Remaining</span>}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-1">
                  <div className="flex justify-between items-end mb-4 tabular-nums">
                    <span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Entry Fee</span>
                    <div className="text-2xl font-heading font-bold text-foreground">₹{tournament.entry_fee}</div>
                  </div>

                  {isStarted ? (
                    <Button disabled className="w-full py-5 font-semibold">
                      Event Started
                    </Button>
                  ) : isFull ? (
                    <Button disabled variant="destructive" className="w-full py-5 font-semibold">
                      Sold Out
                    </Button>
                  ) : (
                    <Button 
                      onClick={() => setRegOpen(true)}
                      size="lg"
                      className="w-full font-semibold"
                    >
                      Register Team <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  )}
                </div>

              </div>
            </div>
          </div>
        </div>
      </main>

      <FooterSection />
      
      {/* Registration & Checkout Modal */}
      <TournamentRegistrationDialog
        tournament={tournament}
        isOpen={regOpen}
        onClose={() => setRegOpen(false)}
        onSuccess={() => {
          setRegOpen(false);
          setTournament(prev => prev ? { ...prev, registered_teams: prev.registered_teams + 1 } : null);
        }}
      />
    </div>
  );
}
