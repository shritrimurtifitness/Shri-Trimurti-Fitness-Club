import { Link } from "react-router-dom";
import { ArrowRight, Clock, MapPin, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import arenaKopardeWide from "@/assets/arena-koparde-wide.jpg";
import {
  useContactSettings,
  useFacilities,
  optimizeCloudinaryUrl,
  getCloudinarySrcSet,
  formatHourNumber,
  formatSportsList,
  type ArenaFacility,
  type ContactSettings,
} from "@/hooks/useArenaData";

function getFacilitySchedule(
  facilities: ArenaFacility[],
  settings?: ContactSettings,
): { display: string; isOpen: boolean | null } {
  const activeFacs = (facilities || []).filter(
    (f) => f.is_active !== false && f.opening_hour != null && f.closing_hour != null,
  );

  if (activeFacs.length > 0) {
    const minOpen = Math.min(...activeFacs.map((f) => Number(f.opening_hour)));
    const maxClose = Math.max(...activeFacs.map((f) => Number(f.closing_hour)));

    if (!Number.isNaN(minOpen) && !Number.isNaN(maxClose) && minOpen < maxClose) {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const openMinutes = minOpen * 60;
      const closeMinutes = maxClose * 60;
      const isOpen = currentMinutes >= openMinutes && currentMinutes < closeMinutes;

      return {
        display: `${formatHourNumber(minOpen)} – ${formatHourNumber(maxClose)}`,
        isOpen,
      };
    }
  }

  if (settings?.working_hours) {
    return {
      display: settings.working_hours.replace(/^Mon[–-]Sun:\s*/i, ""),
      isOpen: null,
    };
  }

  return {
    display: "Daily Arena Hours",
    isOpen: null,
  };
}

function formatShortLocation(address?: string): string {
  if (!address) return "Kuditre Factory, Koparde";
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return parts.slice(-2).join(", ");
  }
  return address.trim();
}

export default function HeroSection() {
  const { data: settings } = useContactSettings();
  const { data: activeFacilities = [] } = useFacilities();
  const sportsList = activeFacilities.map((f) => f.name).filter(Boolean);
  const sportsSummary = sportsList.length > 0 ? sportsList.join(" · ") : "Cricket · Football · Volleyball";

  const realPhotoUrl = activeFacilities.find((f) => f.image_url)?.image_url;
  const heroPhotoSrc = realPhotoUrl
    ? optimizeCloudinaryUrl(realPhotoUrl, 1600, { aspectRatio: "16:9", gravity: "auto" })
    : arenaKopardeWide;
  const heroPhotoSrcSet = realPhotoUrl
    ? getCloudinarySrcSet(realPhotoUrl, [768, 1280, 1600], { aspectRatio: "16:9", gravity: "auto" })
    : undefined;

  const schedule = getFacilitySchedule(activeFacilities, settings);
  const locationText = formatShortLocation(settings?.address);

  return (
    <section className="relative bg-gradient-to-br from-[#0F2319] via-[#111B16] to-[#151A17] text-white pt-16 lg:pt-[72px] border-b border-border overflow-hidden">
      {/* Desktop & Tablet Full-Bleed Arena Photography Layer */}
      <div className="hidden md:block absolute inset-0 top-16 lg:top-[72px]">
        <img
          src={heroPhotoSrc}
          srcSet={heroPhotoSrcSet}
          sizes="100vw"
          alt="Shri Trimurti Sports Arena synthetic turf pitch, netting, and floodlights in Koparde"
          // @ts-expect-error fetchpriority attribute
          fetchpriority="high"
          loading="eager"
          decoding="async"
          className="h-full w-full object-cover object-center"
        />
        {/* Directional Scrim for Crisp Left-Aligned Typography Contrast */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0D1A13]/95 via-[#102018]/80 to-[#102018]/25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#101814] via-transparent to-[#0D1A13]/40"
        />
      </div>

      {/* Mobile Dedicated Unobstructed Arena Photo Frame */}
      <div className="md:hidden relative h-44 w-full bg-[#0D1A13] overflow-hidden border-b border-white/10">
        <img
          src={heroPhotoSrc}
          srcSet={heroPhotoSrcSet}
          sizes="100vw"
          alt="Shri Trimurti Sports Arena synthetic turf pitch, netting, and floodlights in Koparde"
          // @ts-expect-error fetchpriority attribute
          fetchpriority="high"
          loading="eager"
          decoding="async"
          className="h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#101814] via-transparent to-black/25"
        />
      </div>

      {/* Left-Aligned Editorial Composition */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="py-6 sm:py-10 md:py-16 lg:py-24 max-w-2xl animate-hero-enter">
          {/* Eyebrow */}
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-lime mb-2.5 sm:mb-4">
            Koparde, Kolhapur · Shri Trimurti Fitness Club
          </p>

          {/* Oversized Editorial Headline */}
          <h1 className="font-heading text-[2.25rem] sm:text-5xl lg:text-6xl xl:text-[4rem] font-bold tracking-[-0.03em] leading-[1.04] text-white mb-3.5 sm:mb-5">
            Floodlit Turf.
            <br />
            Built for Matchday.
          </h1>

          {/* Concise Sports Copy */}
          <p className="text-sm sm:text-base lg:text-lg text-white/80 leading-relaxed max-w-xl mb-5 sm:mb-8">
            Reserve {formatSportsList(sportsList)} hours on enclosed synthetic turf in Koparde.
            Check live availability and confirm directly via UPI.
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-4 mb-6 sm:mb-10">
            <Button
              asChild
              variant="athletic"
              size="xl"
              className="w-full sm:w-auto px-7 font-bold"
            >
              <Link to="/book">
                Book Your Turf
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              size="xl"
              className="w-full sm:w-auto border-white/30 bg-white/5 text-white hover:bg-white/15 hover:text-white"
            >
              <a href="#facilities">Explore Facilities</a>
            </Button>
          </div>

          {/* Factual Arena Metadata Bar (Only Verified Live Data) */}
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 sm:gap-6 border-t border-white/15 pt-4 sm:pt-5">
            <div className="flex items-start gap-2">
              <Clock className="h-4 w-4 text-lime shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <dt className="text-[10px] sm:text-[11px] uppercase tracking-wider text-white/60 font-medium">
                  Arena Hours
                </dt>
                <dd className="text-xs sm:text-sm font-semibold text-white tabular-nums mt-0.5 flex flex-wrap items-center gap-x-1.5">
                  <span>{schedule.display}</span>
                  {schedule.isOpen !== null && (
                    <span
                      className={
                        schedule.isOpen
                          ? "text-[11px] font-semibold text-lime"
                          : "text-[11px] font-semibold text-white/60"
                      }
                    >
                      · {schedule.isOpen ? "Open" : "Closed"}
                    </span>
                  )}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Layers className="h-4 w-4 text-lime shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <dt className="text-[10px] sm:text-[11px] uppercase tracking-wider text-white/60 font-medium">
                  Sports
                </dt>
                <dd className="text-xs sm:text-sm font-semibold text-white mt-0.5">{sportsSummary}</dd>
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 flex items-start gap-2">
              <MapPin className="h-4 w-4 text-lime shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-[10px] sm:text-[11px] uppercase tracking-wider text-white/60 font-medium">
                  Venue Location
                </dt>
                <dd className="text-xs sm:text-sm font-semibold text-white mt-0.5 truncate">
                  {locationText}
                </dd>
              </div>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
