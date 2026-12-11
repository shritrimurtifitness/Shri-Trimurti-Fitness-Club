import { format } from "date-fns";
import {
  AlertCircle,
  Check,
  Clock,
  Lock,
  RefreshCw,
  Sun,
  Sunrise,
  Sunset,
  Trophy,
} from "lucide-react";
import { cn, formatTime12Hour } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBlockDate, SlotGroup } from "./types";

interface SlotGridProps {
  facilityName: string;
  pricingModel?: string;
  selectedDate: Date | undefined;
  startInterval: "00" | "30";
  durationMins: 60 | 90 | 120 | 180;
  onChangeStartInterval: (val: "00" | "30") => void;
  onChangeDuration: (val: 60 | 90 | 120 | 180) => void;
  groupedSlots: SlotGroup[];
  selectedSlotGroup: SlotGroup | null;
  onSelectSlotGroup: (group: SlotGroup) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  isArenaClosed: boolean;
  closureReason: string;
  rangeBlockInfo: { from_date: string; end_date: string | null; reason: string } | null;
  blockingTournament: any | null;
  onPickNextOpenDate: () => void;
  multiHourDiscountPerHour?: number;
}

const PERIOD_META = {
  morning: { label: "Morning", sub: "5 AM – 12 PM", icon: Sunrise },
  afternoon: { label: "Afternoon", sub: "12 PM – 5 PM", icon: Sun },
  evening: { label: "Evening & Floodlit Night", sub: "5 PM – Close", icon: Sunset },
} as const;

export default function SlotGrid({
  facilityName,
  pricingModel = "slot",
  selectedDate,
  startInterval,
  durationMins,
  onChangeStartInterval,
  onChangeDuration,
  groupedSlots,
  selectedSlotGroup,
  onSelectSlotGroup,
  loading,
  error,
  onRetry,
  isArenaClosed,
  closureReason,
  rangeBlockInfo,
  blockingTournament,
  onPickNextOpenDate,
  multiHourDiscountPerHour = 100,
}: SlotGridProps) {
  const isTableSport = pricingModel === "hourly";
  const isFlexibleView = !isTableSport && (startInterval === "30" || durationMins !== 60);

  const openCount = groupedSlots.filter((g) => g.isAvailable).length;

  const getReopenDateStr = (endDateStr: string) => {
    const [y, m, d] = endDateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d + 1);
    return format(dt, "d MMM yyyy");
  };

  return (
    <section aria-label="Select Time Slot" className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-heading text-base sm:text-lg font-bold tracking-tight text-foreground">
            3. Choose Time &amp; Duration
          </h2>
          <p className="text-xs text-muted-foreground">
            {facilityName} · {selectedDate ? format(selectedDate, "EEE, d MMM yyyy") : "Select a date above"}
          </p>
        </div>

        {!loading && !error && !isArenaClosed && !(blockingTournament?.is_full_day) && (
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            <strong className="text-foreground">{openCount}</strong>{" "}
            {openCount === 1 ? "slot" : "slots"} open
          </span>
        )}
      </div>

      {/* Start Interval & Duration Controls */}
      {!isTableSport && !isArenaClosed && !(blockingTournament?.is_full_day) && (
        <div className="rounded-xl border border-border bg-card p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Start Offset */}
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Start At
            </span>
            <div className="inline-flex rounded-lg border border-border bg-muted p-0.5">
              {(
                [
                  { value: "00", label: "On Hour (:00)" },
                  { value: "30", label: "Half Hour (:30)" },
                ] as const
              ).map((item) => {
                const active = startInterval === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => onChangeStartInterval(item.value)}
                    className={cn(
                      "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "bg-card text-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duration Pills */}
          <div className="flex items-center justify-between sm:justify-end gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Duration
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { mins: 60, label: "1 hr", save: 0 },
                  { mins: 90, label: "1.5 hrs", save: 0 },
                  { mins: 120, label: "2 hrs", save: multiHourDiscountPerHour },
                  { mins: 180, label: "3 hrs", save: multiHourDiscountPerHour * 2 },
                ] as const
              ).map((d) => {
                const active = durationMins === d.mins;
                return (
                  <button
                    key={d.mins}
                    type="button"
                    onClick={() => onChangeDuration(d.mins)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all tabular-nums",
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-xs"
                        : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    )}
                  >
                    <span>{d.label}</span>
                    {d.save > 0 && (
                      <span
                        className={cn(
                          "text-[10px] font-bold px-1 rounded",
                          active
                            ? "bg-lime text-lime-foreground"
                            : "bg-success/15 text-success"
                        )}
                      >
                        -₹{d.save}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Partial-day Tournament Banner */}
      {blockingTournament && !blockingTournament.is_full_day && (
        <div className="rounded-xl border border-warning/35 bg-warning/10 p-3.5 flex items-start gap-3">
          <Trophy className="h-5 w-5 text-warning shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <p className="font-heading font-bold text-foreground">
              {blockingTournament.name} · Tournament Hours Reserved
            </p>
            <p className="text-muted-foreground mt-0.5">
              Matches run{" "}
              <strong className="text-foreground">
                {formatTime12Hour(blockingTournament.daily_start_time || "18:00")} –{" "}
                {formatTime12Hour(blockingTournament.daily_end_time || "23:00")}
              </strong>
              . Remaining morning and afternoon windows are open to book.
            </p>
          </div>
        </div>
      )}

      {/* State Legend (always shown when grid is visible) */}
      {!loading && !error && !isArenaClosed && !(blockingTournament?.is_full_day) && groupedSlots.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-primary/60 bg-card inline-block" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-forest border border-lime inline-block" />
            Selected
          </span>
          {!isFlexibleView && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-muted border border-border inline-block" />
                Already Booked
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-warning/25 border border-warning/50 inline-block" />
                Temporarily Reserved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-muted/50 border border-dashed border-border inline-block" />
                Unavailable
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-muted/30 border border-border/50 opacity-50 inline-block" />
                Expired
              </span>
            </>
          )}
        </div>
      )}

      {/* Main Content States */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5" aria-busy="true">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-[88px] rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center space-y-3">
          <AlertCircle className="h-7 w-7 text-destructive mx-auto" />
          <div>
            <p className="font-heading text-sm font-bold text-foreground">
              Failed to load slots
            </p>
            <p className="text-xs text-muted-foreground mt-1">{error}</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onRetry} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Loading Slots
          </Button>
        </div>
      ) : blockingTournament && blockingTournament.is_full_day ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center space-y-3">
          <Trophy className="h-9 w-9 text-warning mx-auto" />
          <h3 className="font-heading text-lg font-bold text-foreground">
            Turf Reserved for {blockingTournament.name}
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
            Tournament matches run from{" "}
            <strong className="text-foreground">
              {format(new Date(blockingTournament.start_date), "d MMM yyyy")}
            </strong>{" "}
            to{" "}
            <strong className="text-foreground">
              {format(new Date(blockingTournament.end_date), "d MMM yyyy")}
            </strong>
            . Choose another date above to book regular turf sessions.
          </p>
        </div>
      ) : isArenaClosed ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center space-y-3">
          <Lock className="h-9 w-9 text-destructive mx-auto" />
          <h3 className="font-heading text-lg font-bold text-foreground">
            {rangeBlockInfo ? "Bookings Paused for Selected Date" : "Arena Closed on Selected Date"}
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
            {closureReason || "Maintenance or private arena closure."}
          </p>
          {rangeBlockInfo && (
            <p className="text-xs font-medium text-foreground">
              {rangeBlockInfo.end_date
                ? `Blocked ${formatBlockDate(rangeBlockInfo.from_date)} – ${formatBlockDate(
                    rangeBlockInfo.end_date
                  )} · Reopens ${getReopenDateStr(rangeBlockInfo.end_date)}`
                : `Blocked indefinitely from ${formatBlockDate(rangeBlockInfo.from_date)}`}
            </p>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onPickNextOpenDate}>
            Jump to Next Open Date
          </Button>
        </div>
      ) : groupedSlots.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center space-y-3">
          <Clock className="h-8 w-8 text-muted-foreground mx-auto" />
          <div>
            <p className="font-heading text-base font-bold text-foreground">
              No {isFlexibleView ? `${durationMins / 60}-hour` : ""} slots available on this date
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              {isFlexibleView
                ? "Try switching back to 1-hour slots, switching start interval, or picking tomorrow."
                : `All slots for ${facilityName} on this date have either passed or been reserved.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {durationMins !== 60 && (
              <Button type="button" variant="outline" size="sm" onClick={() => onChangeDuration(60)}>
                Switch to 1 hr Slots
              </Button>
            )}
            {startInterval === "30" && (
              <Button type="button" variant="outline" size="sm" onClick={() => onChangeStartInterval("00")}>
                Show :00 Slots
              </Button>
            )}
            <Button type="button" variant="secondary" size="sm" onClick={onPickNextOpenDate}>
              Check Next Day
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {(["morning", "afternoon", "evening"] as const).map((periodKey) => {
            const periodSlots = groupedSlots.filter((g) => g.period === periodKey);
            if (periodSlots.length === 0) return null;
            const meta = PERIOD_META[periodKey];
            const PeriodIcon = meta.icon;

            return (
              <div key={periodKey} className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <PeriodIcon className="h-3.5 w-3.5 text-primary" />
                    {meta.label}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{meta.sub}</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {periodSlots.map((group) => {
                    const isSelected = selectedSlotGroup?.time === group.time;
                    const effectiveStatus = isSelected ? "selected" : group.status;

                    const statusBadge =
                      effectiveStatus === "selected"
                        ? { text: "Selected", cls: "bg-lime text-lime-foreground" }
                        : effectiveStatus === "available"
                          ? {
                              text:
                                group.availableSlots.length > 1
                                  ? `${group.availableSlots.length} open`
                                  : "Open",
                              cls: "bg-success/12 text-success",
                            }
                          : effectiveStatus === "reserved"
                            ? { text: "Reserved", cls: "bg-warning/15 text-warning" }
                            : effectiveStatus === "booked"
                              ? { text: "Booked", cls: "bg-muted text-muted-foreground" }
                              : effectiveStatus === "expired"
                                ? { text: "Expired", cls: "bg-muted/70 text-muted-foreground" }
                                : {
                                    text: group.isTournamentBlocked ? "Tournament" : "Unavailable",
                                    cls: "bg-muted text-muted-foreground",
                                  };

                    return (
                      <button
                        key={group.time}
                        type="button"
                        disabled={!group.isAvailable}
                        onClick={() => group.isAvailable && onSelectSlotGroup(group)}
                        aria-pressed={isSelected}
                        title={
                          group.sharedFacilityLabel
                            ? `Shared turf in use: ${group.sharedFacilityLabel}`
                            : group.time
                        }
                        className={cn(
                          "relative rounded-xl border p-3 text-left transition-[border-color,background-color,box-shadow,color,transform] duration-150 ease-out enabled:active:scale-[0.985] flex flex-col justify-between min-h-[92px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          effectiveStatus === "selected" &&
                            "border-primary bg-forest text-white shadow-sm ring-2 ring-lime/75",
                          effectiveStatus === "available" &&
                            "border-border bg-card hover:border-primary/60 hover:shadow-xs cursor-pointer",
                          effectiveStatus === "reserved" &&
                            "border-warning/35 bg-warning/[0.06] cursor-not-allowed opacity-85",
                          effectiveStatus === "booked" &&
                            "border-border/60 bg-muted/60 cursor-not-allowed opacity-70",
                          effectiveStatus === "unavailable" &&
                            "border-dashed border-border bg-muted/35 cursor-not-allowed opacity-65",
                          effectiveStatus === "expired" &&
                            "border-border/40 bg-muted/25 cursor-not-allowed opacity-45"
                        )}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span
                            className={cn(
                              "font-heading text-sm font-bold leading-tight tabular-nums",
                              effectiveStatus === "selected"
                                ? "text-white"
                                : group.isAvailable
                                  ? "text-foreground"
                                  : "text-muted-foreground",
                              effectiveStatus === "expired" && "line-through"
                            )}
                          >
                            {group.time.split(" – ")[0]}
                          </span>

                          <span
                            className={cn(
                              "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none shrink-0",
                              statusBadge.cls
                            )}
                          >
                            {effectiveStatus === "selected" && <Check className="h-2.5 w-2.5" />}
                            {effectiveStatus === "reserved" && <Clock className="h-2.5 w-2.5" />}
                            {statusBadge.text}
                          </span>
                        </div>

                        <p
                          className={cn(
                            "text-[11px] tabular-nums mt-0.5",
                            effectiveStatus === "selected" ? "text-white/75" : "text-muted-foreground"
                          )}
                        >
                          {group.time}
                        </p>

                        <div className="mt-2 pt-1.5 border-t border-current/10 flex items-baseline justify-between gap-1.5">
                          <span
                            className={cn(
                              "text-xs font-bold tabular-nums",
                              effectiveStatus === "selected"
                                ? "text-lime"
                                : group.isAvailable
                                  ? "text-primary"
                                  : "text-muted-foreground"
                            )}
                          >
                            ₹{group.price}
                          </span>

                          {group.multiHourDiscount > 0 && group.isAvailable ? (
                            <span
                              className={cn(
                                "text-[10px] font-semibold tabular-nums",
                                effectiveStatus === "selected" ? "text-lime/90" : "text-success"
                              )}
                            >
                              Save ₹{group.multiHourDiscount}
                            </span>
                          ) : group.sharedFacilityLabel && effectiveStatus === "booked" ? (
                            <span className="text-[10px] text-muted-foreground truncate max-w-[90px]">
                              Shared Pitch
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
