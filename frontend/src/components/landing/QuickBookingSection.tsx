import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { addDays, format, isAfter, parse } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFacilities } from "@/hooks/useArenaData";
import { formatTime12Hour, cn } from "@/lib/utils";
import api from "@/lib/api";

export default function QuickBookingSection() {
  const { data: facilities = [] } = useFacilities();
  const [selectedSport, setSelectedSport] = useState<string>("cricket");
  const [dayOffset, setDayOffset] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (facilities.length > 0 && !facilities.some((f) => f.facility_type === selectedSport)) {
      setSelectedSport(facilities[0].facility_type);
    }
  }, [facilities, selectedSport]);

  const targetDate = addDays(new Date(), dayOffset);
  const formattedDate = format(targetDate, "yyyy-MM-dd");

  const dayOptions = [
    { offset: 0 as const, label: "Today", sub: format(new Date(), "d MMM") },
    { offset: 1 as const, label: "Tomorrow", sub: format(addDays(new Date(), 1), "d MMM") },
    { offset: 2 as const, label: format(addDays(new Date(), 2), "EEE"), sub: format(addDays(new Date(), 2), "d MMM") },
  ];

  const { data: availability, isLoading } = useQuery({
    queryKey: ["quick-slots", formattedDate, selectedSport],
    queryFn: async () => {
      const res = await api.get(`/slots?date=${formattedDate}&facility_type=${selectedSport}`);
      if (res.data?.is_closed) {
        return { closed: true, reason: res.data.reason || "Closed", openSlots: [] as any[] };
      }
      const list = Array.isArray(res.data) ? res.data : [];
      const now = new Date();
      const openSlots = list.filter((s: any) => {
        if (!s.is_available) return false;
        try {
          const dt = parse(`${formattedDate} ${String(s.start_time).slice(0, 5)}`, "yyyy-MM-dd HH:mm", new Date());
          return isAfter(dt, now);
        } catch {
          return false;
        }
      });
      return { closed: false, openSlots };
    },
    staleTime: 30_000,
    retry: 0,
    enabled: Boolean(selectedSport),
  });

  const activeFacility = facilities.find((f) => f.facility_type === selectedSport);
  const sportLabel = activeFacility?.name || (selectedSport.charAt(0).toUpperCase() + selectedSport.slice(1));
  const nextSlot = availability?.openSlots?.[0];
  const openCount = availability?.openSlots?.length ?? 0;

  return (
    <section
      aria-label="Quick slot availability"
      className="bg-card border-b border-border py-5 sm:py-6"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Sport & Date Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 flex-wrap">
            {/* Sport Switcher */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
                Sport
              </span>
              <div className="inline-flex rounded-md border border-border bg-muted p-0.5">
                {(facilities.length > 0
                  ? facilities
                  : [
                      { facility_type: "cricket", name: "Cricket" },
                      { facility_type: "football", name: "Football" },
                    ]
                ).map((f) => {
                  const active = f.facility_type === selectedSport;
                  return (
                    <button
                      key={f.facility_type}
                      type="button"
                      onClick={() => setSelectedSport(f.facility_type)}
                      className={cn(
                        "rounded-sm px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors",
                        active
                          ? "bg-card text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {f.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Day Switcher */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1 flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                Day
              </span>
              <div className="inline-flex rounded-md border border-border bg-muted p-0.5">
                {dayOptions.map((d) => {
                  const active = d.offset === dayOffset;
                  return (
                    <button
                      key={d.offset}
                      type="button"
                      onClick={() => setDayOffset(d.offset)}
                      className={cn(
                        "rounded-sm px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors tabular-nums",
                        active
                          ? "bg-card text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {d.label}{" "}
                      <span suppressHydrationWarning className="text-[11px] text-muted-foreground font-normal hidden sm:inline">
                        {d.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Availability Readout + CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-border">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground tabular-nums">
              {isLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
                  <span>Checking live slots…</span>
                </>
              ) : availability?.closed ? (
                <span className="font-medium text-destructive">
                  Unavailable on {format(targetDate, "d MMM")} ({availability.reason})
                </span>
              ) : openCount > 0 ? (
                <>
                  <Clock className="h-3.5 w-3.5 text-success shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-foreground">{openCount}</strong>{" "}
                    {openCount === 1 ? "slot" : "slots"} open · Next:{" "}
                    <strong className="font-semibold text-foreground">
                      {formatTime12Hour(nextSlot.start_time)}
                    </strong>{" "}
                    (₹{Number(nextSlot.price)})
                  </span>
                </>
              ) : (
                <span className="font-medium text-muted-foreground">
                  No remaining open slots for {format(targetDate, "d MMM")}
                </span>
              )}
            </div>

            <Button asChild size="default" className="font-semibold shrink-0">
              <Link to={`/book?facility=${selectedSport}&date=${formattedDate}`}>
                Book {sportLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
