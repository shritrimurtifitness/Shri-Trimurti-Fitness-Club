import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { BookingBlock, formatBlockDate } from "./types";

interface HorizontalDateSelectorProps {
  selectedDate: Date | undefined;
  bookingBlocks: BookingBlock[];
  firstOpenDate: Date;
  onSelectDate: (date: Date) => void;
}

export default function HorizontalDateSelector({
  selectedDate,
  bookingBlocks,
  firstOpenDate,
  onSelectDate,
}: HorizontalDateSelectorProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const today = useMemo(() => startOfDay(new Date()), []);
  const tomorrow = useMemo(() => addDays(today, 1), [today]);

  const dateList = useMemo(() => {
    return Array.from({ length: 31 }, (_, idx) => addDays(today, idx));
  }, [today]);

  const getBlockForDate = (date: Date): BookingBlock | null => {
    const dateStr = format(date, "yyyy-MM-dd");
    return (
      bookingBlocks.find(
        (b) => b.from_date <= dateStr && (!b.end_date || b.end_date >= dateStr)
      ) || null
    );
  };

  // Smoothly keep selected date visible when jumping from calendar popover
  useEffect(() => {
    if (!selectedDate || !scrollRef.current) return;
    const key = format(selectedDate, "yyyy-MM-dd");
    const target = scrollRef.current.querySelector<HTMLElement>(`[data-date-key="${key}"]`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [selectedDate]);

  const scrollStrip = (dir: -1 | 1) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 280, behavior: "smooth" });
  };

  return (
    <section aria-label="Select Date" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-base sm:text-lg font-bold tracking-tight text-foreground">
            2. Select Date
          </h2>
          <p className="text-xs text-muted-foreground">
            {selectedDate ? format(selectedDate, "EEEE, d MMMM yyyy") : "Choose a match date (next 30 days)"}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden sm:flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => scrollStrip(-1)}
              aria-label="Scroll earlier dates"
              className="h-8 w-8 rounded-lg"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => scrollStrip(1)}
              aria-label="Scroll later dates"
              className="h-8 w-8 rounded-lg"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-lg text-xs font-medium"
              >
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
                <span>Calendar</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-auto p-2">
              <Calendar
                mode="single"
                selected={selectedDate}
                defaultMonth={selectedDate || firstOpenDate}
                onSelect={(d) => {
                  if (d) {
                    onSelectDate(d);
                    setCalendarOpen(false);
                  }
                }}
                disabled={(date) =>
                  date < today ||
                  date > addDays(today, 30) ||
                  Boolean(getBlockForDate(date))
                }
                initialFocus
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {bookingBlocks.length > 0 && (
        <div className="rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
          <Lock className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="font-semibold text-foreground">Blocked booking window: </span>
            <span className="text-muted-foreground">
              {bookingBlocks[0].end_date
                ? `${formatBlockDate(bookingBlocks[0].from_date)} – ${formatBlockDate(bookingBlocks[0].end_date)} (${bookingBlocks[0].reason}).`
                : `Paused indefinitely from ${formatBlockDate(bookingBlocks[0].from_date)} (${bookingBlocks[0].reason}).`}
            </span>
          </div>
        </div>
      )}

      {/* Horizontal Scrollable Date Strip */}
      <div
        ref={scrollRef}
        role="listbox"
        aria-label="Available booking dates"
        className="flex gap-2 overflow-x-auto pb-1.5 pt-0.5 snap-x [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {dateList.map((dateObj) => {
          const dateKey = format(dateObj, "yyyy-MM-dd");
          const block = getBlockForDate(dateObj);
          const isBlocked = Boolean(block);
          const isSelected = Boolean(selectedDate && isSameDay(dateObj, selectedDate));
          const isToday = isSameDay(dateObj, today);
          const isTomorrow = isSameDay(dateObj, tomorrow);

          const topTag = isToday
            ? "Today"
            : isTomorrow
              ? "Tmrw"
              : format(dateObj, "EEE");

          return (
            <button
              key={dateKey}
              type="button"
              role="option"
              aria-selected={isSelected}
              data-date-key={dateKey}
              disabled={isBlocked}
              onClick={() => !isBlocked && onSelectDate(dateObj)}
              title={isBlocked && block ? `Blocked: ${block.reason}` : format(dateObj, "EEEE, d MMM yyyy")}
              className={cn(
                "snap-start shrink-0 w-[68px] sm:w-[74px] rounded-xl border px-2 py-2.5 flex flex-col items-center justify-center transition-[border-color,background-color,box-shadow,color,transform] duration-150 ease-out enabled:active:scale-[0.98] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isBlocked
                  ? "border-border/60 bg-muted/50 text-muted-foreground/60 cursor-not-allowed"
                  : isSelected
                    ? "border-primary bg-forest text-white shadow-sm ring-2 ring-lime/60"
                    : isToday
                      ? "border-primary/50 bg-primary/[0.06] text-foreground hover:border-primary"
                      : "border-border bg-card text-foreground hover:border-primary/40"
              )}
            >
              <span
                className={cn(
                  "text-[10px] font-semibold uppercase tracking-wider",
                  isBlocked
                    ? "text-muted-foreground/60"
                    : isSelected
                      ? "text-lime"
                      : isToday
                        ? "text-primary"
                        : "text-muted-foreground"
                )}
              >
                {topTag}
              </span>

              <span
                className={cn(
                  "mt-0.5 font-heading text-lg font-bold leading-tight",
                  isBlocked && "line-through"
                )}
              >
                {format(dateObj, "d")}
              </span>

              <span
                className={cn(
                  "text-[10px] font-medium",
                  isSelected ? "text-white/80" : "text-muted-foreground"
                )}
              >
                {isBlocked ? (
                  <Lock className="h-3 w-3 mt-0.5 text-muted-foreground/70" />
                ) : (
                  format(dateObj, "MMM")
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
