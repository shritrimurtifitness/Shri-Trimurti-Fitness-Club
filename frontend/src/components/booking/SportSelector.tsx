import { Check, Clock, AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FacilityItem, formatHourShort, getSportImage } from "./types";
import { optimizeCloudinaryUrl, getCloudinarySrcSet } from "@/hooks/useArenaData";

interface SportSelectorProps {
  facilities: FacilityItem[];
  selectedFacilityType: string;
  loading: boolean;
  error: string | null;
  onSelect: (facilityType: string) => void;
  onRetry: () => void;
}

export default function SportSelector({
  facilities,
  selectedFacilityType,
  loading,
  error,
  onSelect,
  onRetry,
}: SportSelectorProps) {
  if (loading) {
    return (
      <section aria-label="Select Sport" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-heading text-base font-bold text-foreground">
            1. Select Sport
          </h2>
          <span className="text-xs text-muted-foreground">Loading facilities…</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-center space-y-3">
        <AlertCircle className="h-6 w-6 text-destructive mx-auto" />
        <div>
          <p className="font-heading text-sm font-semibold text-foreground">
            Unable to load playing facilities
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry} className="gap-1.5">
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      </section>
    );
  }

  if (facilities.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-center">
        <p className="font-heading text-sm font-semibold text-foreground">
          No active sports facilities found
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          Please contact the arena desk to confirm booking availability.
        </p>
      </section>
    );
  }

  const sharedCounts: Record<number, number> = {};
  facilities.forEach((f) => {
    if (f.physical_resource_id != null) {
      sharedCounts[f.physical_resource_id] = (sharedCounts[f.physical_resource_id] || 0) + 1;
    }
  });

  return (
    <section aria-label="Select Sport" className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-heading text-base sm:text-lg font-bold tracking-tight text-foreground">
          1. Select Sport
        </h2>
        <span className="text-xs text-muted-foreground">
          {facilities.length} {facilities.length === 1 ? "facility" : "facilities"} active
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {facilities.map((fac) => {
          const isSelected = fac.facility_type === selectedFacilityType;
          const basePrice = Math.min(
            Number(fac.weekday_day_price || 700),
            Number(fac.weekend_day_price || 700)
          );
          const isSharedPitch =
            fac.physical_resource_id != null && (sharedCounts[fac.physical_resource_id] || 0) > 1;
          const rawImage = getSportImage(fac);
          const imgSrc = optimizeCloudinaryUrl(rawImage, 600, { aspectRatio: "16:10", gravity: "auto" });
          const imgSrcSet = getCloudinarySrcSet(rawImage, [320, 600], { aspectRatio: "16:10", gravity: "auto" });

          return (
            <button
              key={fac.id}
              type="button"
              onClick={() => onSelect(fac.facility_type)}
              aria-pressed={isSelected}
              className={cn(
                "group relative flex sm:flex-col items-center sm:items-stretch gap-3 sm:gap-0 rounded-xl border text-left transition-[border-color,background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.985] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "border-primary bg-primary/[0.06] dark:bg-primary/10 ring-1 ring-primary shadow-sm"
                  : "border-border bg-card hover:border-primary/40"
              )}
            >
              <div className="relative h-20 w-24 sm:h-28 sm:w-full shrink-0 overflow-hidden bg-muted">
                <img
                  src={imgSrc}
                  srcSet={imgSrcSet}
                  sizes="(max-width: 639px) 96px, 280px"
                  width={600}
                  height={375}
                  alt={fac.name}
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallbackApplied) return;
                    img.dataset.fallbackApplied = "1";
                    img.srcset = "";
                    img.src = "/media/arena-koparde-pitch-480.webp";
                  }}
                  className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.015]"
                />
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0 py-2.5 pr-3 sm:p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading text-sm sm:text-base font-bold text-foreground truncate">
                    {fac.name}
                  </span>
                  <span className="text-xs font-semibold text-primary tabular-nums shrink-0">
                    From ₹{basePrice}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3 w-3 shrink-0" />
                    {formatHourShort(fac.opening_hour)} – {formatHourShort(fac.closing_hour)}
                  </span>
                  {isSharedPitch && (
                    <span className="text-[10px] font-medium text-muted-foreground border border-border rounded px-1.5 py-0.5 shrink-0">
                      Shared Turf
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
