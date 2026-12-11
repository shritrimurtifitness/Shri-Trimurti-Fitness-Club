import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Trophy, Calendar, Users, ChevronLeft, ChevronRight, IndianRupee } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useContactSettings, optimizeCloudinaryUrl, getCloudinarySrcSet } from "@/hooks/useArenaData";
import { trackEvent } from "@/lib/analytics";
import api from "@/lib/api";
import { format } from "date-fns";

interface FeaturedTournament {
  id: string;
  name: string;
  sport_type: string;
  banner_image: string;
  start_date: string;
  end_date: string;
  entry_fee: number;
  prize: string;
  max_teams: number;
  registered_teams: number;
}

export default function UpcomingTournaments() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [inView, setInView] = useState(false);
  const { data: settings } = useContactSettings();
  const containerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { data: tournaments = [], isLoading } = useQuery<FeaturedTournament[]>({
    queryKey: ["featured-tournaments"],
    queryFn: async () => {
      const res = await api.get("/tournaments/featured");
      return Array.isArray(res.data) ? res.data : [];
    },
    staleTime: 60_000,
    retry: 0,
  });

  useEffect(() => {
    if (tournaments.length <= 1 || !inView) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % tournaments.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [tournaments.length, inView]);

  const cleanPhone = (settings?.phone || "+919595153006").replace(/[^0-9]/g, "");

  if (isLoading) {
    return (
      <section id="tournaments" ref={containerRef} className="py-10 bg-surface border-y border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-24 rounded-lg" />
        </div>
      </section>
    );
  }

  // Compact horizontal announcement strip when no live tournaments are scheduled
  if (tournaments.length === 0) {
    return (
      <section id="tournaments" ref={containerRef} className="py-10 sm:py-12 bg-surface border-y border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-card text-gold mt-0.5">
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-overline uppercase tracking-[0.1em] text-muted-foreground font-semibold">
                  Events &amp; Leagues
                </p>
                <h2 className="font-heading text-xl sm:text-2xl font-bold text-foreground mt-0.5">
                  Host a Local Cup or Corporate Tournament
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">
                  No open league registrations are active right now. Reserve multi-hour or full-day blocks
                  for knockout cricket and football tournaments directly with the arena desk.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Button asChild variant="outline" size="default" className="font-semibold">
                <a
                  href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                    "Hi Shri Trimurti Sports Arena, I want to inquire about hosting a tournament.",
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent("click_whatsapp", { placement: "tournaments_section" })}
                >
                  Inquire on WhatsApp
                </a>
              </Button>
              <Button asChild size="default" className="font-semibold">
                <Link to="/book">
                  Book Practice Slot
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const safeIdx = currentIndex % tournaments.length;
  const current = tournaments[safeIdx];
  const isFull = current.registered_teams >= current.max_teams;

  return (
    <section id="tournaments" ref={containerRef} className="py-14 sm:py-18 bg-surface border-y border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-overline uppercase tracking-[0.1em] text-gold font-semibold mb-1.5">
              Events &amp; Leagues
            </p>
            <h2 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Upcoming Tournaments
            </h2>
          </div>

          {tournaments.length > 1 && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9"
                onClick={() => setCurrentIndex((p) => (p === 0 ? tournaments.length - 1 : p - 1))}
                aria-label="Previous tournament"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9"
                onClick={() => setCurrentIndex((p) => (p + 1) % tournaments.length)}
                aria-label="Next tournament"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        <div className="relative overflow-hidden rounded-xl border border-border bg-[#101814] text-white min-h-[360px] sm:min-h-[420px] flex items-end">
          {current.banner_image && (
            <img
              src={optimizeCloudinaryUrl(current.banner_image, 1600, { aspectRatio: "16:9", gravity: "auto" })}
              srcSet={getCloudinarySrcSet(current.banner_image, [800, 1200, 1600], { aspectRatio: "16:9", gravity: "auto" })}
              sizes="(max-width: 1279px) 100vw, 1280px"
              alt={current.name}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0C1410]/95 via-[#0C1410]/70 to-[#0C1410]/30"
          />

          <div className="relative z-10 w-full p-6 sm:p-10 max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="lime" shape="square" className="text-[11px] uppercase tracking-wider">
                {current.sport_type}
              </Badge>
              {current.entry_fee > 0 && (
                <Badge variant="outline" shape="square" className="border-white/25 text-white bg-black/30 tabular-nums">
                  <IndianRupee className="h-3 w-3" /> {current.entry_fee} Entry
                </Badge>
              )}
              {isFull && (
                <Badge variant="destructive" shape="square">
                  Sold Out
                </Badge>
              )}
            </div>

            <h3 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-white">
              {current.name}
            </h3>

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs sm:text-sm text-white/85 tabular-nums">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-lime" aria-hidden="true" />
                {format(new Date(current.start_date), "MMM d, yyyy")}
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="h-4 w-4 text-lime" aria-hidden="true" />
                {current.registered_teams || 0} / {current.max_teams} Teams
              </span>
              {current.prize && (
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <Trophy className="h-4 w-4 text-gold" aria-hidden="true" />
                  Prize: {current.prize}
                </span>
              )}
            </div>

            <div className="pt-2">
              <Button asChild variant="athletic" size="lg" className="font-bold">
                <Link to={`/tournaments/${current.id}`}>
                  {isFull ? "View Tournament Details" : "View Details & Register"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
