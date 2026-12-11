import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Clock, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useFacilities,
  useContactSettings,
  optimizeCloudinaryUrl,
  getCloudinarySrcSet,
  formatHourNumber,
  type ArenaFacility,
} from "@/hooks/useArenaData";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";

const sportCopyMap: Record<string, { tagline: string; fallbackDesc: string; formatHint: string }> = {
  cricket: {
    tagline: "Box Cricket & Net Practice",
    fallbackDesc:
      "Synthetic grass turf enclosed with high perimeter safety netting and overhead LED floodlights for day and late-evening box cricket matches.",
    formatHint: "Ideal for 6v6 to 8v8 box cricket",
  },
  football: {
    tagline: "8-a-side / 9-a-side Turf",
    fallbackDesc:
      "Even, shock-absorbing synthetic turf with clear boundary markings and goalposts designed for 8v8 and 9v9 football matches.",
    formatHint: "Ideal for 8v8 match",
  },
  volleyball: {
    tagline: "Outdoor Turf Volleyball",
    fallbackDesc:
      "Dedicated evening and morning turf setup with overhead floodlights for friendly and competitive 6v6 volleyball sessions.",
    formatHint: "Ideal for 6v6 team play",
  },
};

function getSportCopy(facility: ArenaFacility) {
  const key = (facility.facility_type || "").toLowerCase();
  const mapped = sportCopyMap[key];
  const rawDesc = (facility.description || "").trim();
  const isStub = !rawDesc || /^best\s+/i.test(rawDesc);

  return {
    tagline: mapped?.tagline || `${facility.name} Court`,
    description: !isStub
      ? rawDesc
      : mapped?.fallbackDesc || `Book dedicated ${facility.name} sessions with hourly floodlit access.`,
    formatHint: mapped?.formatHint || "Hourly turf reservation",
  };
}

function getStartingRate(f: ArenaFacility): number | null {
  const rates = [
    Number(f.weekday_day_price),
    Number(f.weekday_night_price),
    Number(f.weekend_day_price),
    Number(f.weekend_night_price),
  ].filter((n) => !Number.isNaN(n) && n > 0);
  return rates.length > 0 ? Math.min(...rates) : null;
}

export default function FacilitiesSection() {
  const { data: facilities = [], isLoading } = useFacilities();
  const { data: settings } = useContactSettings();
  const [selectedId, setSelectedId] = useState<string>("");

  useEffect(() => {
    if (facilities.length > 0 && !facilities.some((f) => f.id === selectedId)) {
      setSelectedId(facilities[0].id);
    }
  }, [facilities, selectedId]);

  const activeFacility = facilities.find((f) => f.id === selectedId) || facilities[0];
  const cleanPhone = (settings?.phone || "+919595153006").replace(/[^0-9]/g, "");

  if (isLoading) {
    return (
      <section id="facilities" className="py-14 sm:py-16 lg:py-20 bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-8 w-56 rounded-md mb-8" />
          <div className="grid lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-24 rounded-lg" />
              ))}
            </div>
            <Skeleton className="lg:col-span-7 h-[360px] rounded-xl" />
          </div>
        </div>
      </section>
    );
  }

  if (!activeFacility) return null;

  const activeCopy = getSportCopy(activeFacility);
  const photoUrl = activeFacility.image_url
    ? optimizeCloudinaryUrl(activeFacility.image_url, 1400, { aspectRatio: "16:10", gravity: "auto" })
    : "/media/arena-koparde-wide-960.webp";
  const photoSrcSet = activeFacility.image_url
    ? getCloudinarySrcSet(activeFacility.image_url, [640, 1024, 1400], { aspectRatio: "16:10", gravity: "auto" })
    : "/media/arena-koparde-wide-640.webp 640w, /media/arena-koparde-wide-960.webp 960w, /media/arena-koparde-wide-1440.webp 1440w";

  const hoursLabel =
    activeFacility.opening_hour != null && activeFacility.closing_hour != null
      ? `${formatHourNumber(Number(activeFacility.opening_hour))} – ${formatHourNumber(Number(activeFacility.closing_hour))}`
      : "Daily Arena Hours";

  return (
    <section id="facilities" className="py-14 sm:py-18 lg:py-24 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Left-Aligned Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8 lg:mb-12">
          <div className="max-w-2xl">
            <p className="text-overline uppercase tracking-[0.1em] text-brand-ink font-semibold mb-2">
              Sports &amp; Playing Surfaces
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Arena Sports &amp; Hourly Tariffs
            </h2>
          </div>
          <p className="text-sm text-muted-foreground max-w-md">
            Select a sport below to review turf configuration, operating hours, and live hourly rates.
          </p>
        </div>

        {/* Asymmetric 12-Column Editorial Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Column: Sport Selector Stack (Clean hairline dividers, not bloated cards) */}
          <div className="lg:col-span-5 divide-y divide-border border-y border-border">
            {facilities.map((fac) => {
              const isSelected = fac.id === activeFacility.id;
              const copy = getSportCopy(fac);
              const startingRate = getStartingRate(fac);

              return (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(fac.id);
                    trackEvent("view_sport", {
                      sport_type: fac.facility_type,
                      facility_name: fac.name,
                      placement: "landing_facilities",
                    });
                  }}
                  aria-pressed={isSelected}
                  className={cn(
                    "w-full text-left py-4 sm:py-5 px-3 sm:px-4 transition-colors flex flex-col gap-1.5 border-l-2",
                    isSelected
                      ? "border-l-primary bg-muted/50"
                      : "border-l-transparent hover:bg-muted/30",
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <h3 className="font-heading text-lg sm:text-xl font-bold text-foreground truncate">
                        {fac.name}
                      </h3>
                      {fac.physical_resource_id != null && (
                        <span className="text-[11px] font-medium text-muted-foreground shrink-0">
                          · Shared Pitch
                        </span>
                      )}
                    </div>
                    {startingRate !== null && (
                      <span className="text-sm font-semibold text-foreground tabular-nums shrink-0">
                        From ₹{startingRate}
                        <span className="text-xs font-normal text-muted-foreground">/hr</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    {copy.tagline} · {copy.formatHint}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Column: Large Authentic Photograph + Grounded Spec Sheet */}
          <div className="lg:col-span-7 space-y-5">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border bg-forest">
              <img
                src={photoUrl}
                srcSet={photoSrcSet}
                sizes="(max-width: 1023px) 100vw, 58vw"
                width={800}
                height={500}
                alt={`${activeFacility.name} playing turf at Shri Trimurti Sports Arena in Koparde`}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0E1712]/90 via-[#0E1712]/25 to-transparent"
              />
              <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-white">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime">
                    {activeCopy.tagline}
                  </p>
                  <h3 className="font-heading text-2xl sm:text-3xl font-bold mt-0.5">
                    {activeFacility.name} Turf
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-white/85 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
                  <span>{hoursLabel}</span>
                </div>
              </div>
            </div>

            {/* Active Sport Description & Rate Strip */}
            <div className="space-y-4">
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                {activeCopy.description}
              </p>

              {activeFacility.physical_resource_id != null && (
                <p className="flex items-start gap-2 text-xs text-muted-foreground">
                  <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Cricket and Football share the main synthetic pitch — reserving an hour automatically
                    locks overlapping slots across both sports to prevent double-booking.
                  </span>
                </p>
              )}

              {/* Hourly Rate Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-border py-3.5 tabular-nums">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Weekday Day</p>
                  <p className="font-heading text-base font-bold text-foreground mt-0.5">
                    ₹{Number(activeFacility.weekday_day_price || 0)}
                    <span className="text-xs font-normal text-muted-foreground">/hr</span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Weekday Night</p>
                  <p className="font-heading text-base font-bold text-foreground mt-0.5">
                    ₹{Number(activeFacility.weekday_night_price || 0)}
                    <span className="text-xs font-normal text-muted-foreground">/hr</span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Weekend Day</p>
                  <p className="font-heading text-base font-bold text-foreground mt-0.5">
                    ₹{Number(activeFacility.weekend_day_price || 0)}
                    <span className="text-xs font-normal text-muted-foreground">/hr</span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Weekend Night</p>
                  <p className="font-heading text-base font-bold text-foreground mt-0.5">
                    ₹{Number(activeFacility.weekend_night_price || 0)}
                    <span className="text-xs font-normal text-muted-foreground">/hr</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild size="lg" className="font-semibold">
                  <Link to={`/book?facility=${activeFacility.facility_type}`}>
                    Book {activeFacility.name}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <a
                    href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                      `Hi Shri Trimurti Sports Arena, I want to inquire about ${activeFacility.name} slots.`,
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent("click_whatsapp", { placement: "facilities_section" })}
                  >
                    Ask on WhatsApp
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
