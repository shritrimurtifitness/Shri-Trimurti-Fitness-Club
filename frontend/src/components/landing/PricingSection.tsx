import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useFacilities, useContactSettings, formatHourNumber } from "@/hooks/useArenaData";
import { trackEvent } from "@/lib/analytics";
import api from "@/lib/api";

interface Plan {
  id: string;
  name: string;
  subtitle: string;
  price: string;
  unit: string;
  features: string[];
  popular: boolean;
  facility: string;
}

export default function PricingSection() {
  const { data: facilities = [] } = useFacilities();
  const { data: settings } = useContactSettings();

  const { data: plans = [], isLoading } = useQuery<Plan[]>({
    queryKey: ["pricing-plans"],
    queryFn: async () => {
      const res = await api.get("/pricing");
      return Array.isArray(res.data) ? res.data : [];
    },
    staleTime: 60_000,
    retry: 0,
  });

  const cleanPhone = (settings?.phone || "+919595153006").replace(/[^0-9]/g, "");
  const multiHourDiscount = Number(settings?.multi_hour_discount_per_hour || 0);

  if (isLoading && facilities.length === 0) {
    return (
      <section id="pricing" className="py-14 sm:py-16 bg-surface border-y border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-8 w-48 rounded-md mb-6" />
          <Skeleton className="h-52 rounded-lg" />
        </div>
      </section>
    );
  }

  return (
    <section id="pricing" className="py-14 sm:py-18 lg:py-20 bg-surface border-y border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8 lg:mb-10">
          <div>
            <p className="text-overline uppercase tracking-[0.1em] text-brand-ink font-semibold mb-2">
              Hourly Tariffs
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Hourly Rates &amp; Packages
            </h2>
          </div>
          <p className="text-sm text-muted-foreground max-w-md">
            Zero payment gateway surcharge when paying directly via UPI.
            {multiHourDiscount > 0 && (
              <> Save <strong className="text-foreground font-semibold">₹{multiHourDiscount}/hr</strong> on extended multi-hour bookings.</>
            )}
          </p>
        </div>

        {/* Custom Marketing Plans if configured by Admin */}
        {plans.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between rounded-lg border border-border bg-card p-6 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <h3 className="font-heading text-xl font-bold text-foreground">{plan.name}</h3>
                      {plan.subtitle && (
                        <p className="text-xs text-muted-foreground mt-0.5">{plan.subtitle}</p>
                      )}
                    </div>
                    {plan.popular && (
                      <Badge variant="lime" shape="square" className="text-[11px] font-bold">
                        Popular
                      </Badge>
                    )}
                  </div>

                  <div className="mb-5 pb-4 border-b border-border tabular-nums">
                    <span className="font-heading text-3xl font-bold text-foreground">{plan.price}</span>
                    <span className="text-xs text-muted-foreground ml-1.5">{plan.unit}</span>
                  </div>

                  <ul className="space-y-2.5 mb-6">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.facility ? (
                  <Button asChild className="w-full font-semibold">
                    <Link to={`/book?facility=${plan.facility}`}>
                      Book Slot <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                ) : (
                  <Button asChild variant="outline" className="w-full font-semibold">
                    <a
                      href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                        `Hi, I want to inquire about the ${plan.name} plan.`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackEvent("click_whatsapp", { placement: "pricing_plan" })}
                    >
                      Inquire on WhatsApp
                    </a>
                  </Button>
                )}
              </div>
            ))}
          </div>
        ) : facilities.length > 0 ? (
          /* Clean Live Tariff Schedule derived from active facilities */
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left">
                    <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Sport
                    </th>
                    <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Hours
                    </th>
                    <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Weekday Day
                    </th>
                    <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Weekday Night
                    </th>
                    <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Weekend Day
                    </th>
                    <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Weekend Night
                    </th>
                    <th className="py-3.5 px-5 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Reserve
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {facilities.map((fac) => (
                    <tr key={fac.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-4 px-5 font-heading font-bold text-foreground text-base">
                        {fac.name}
                      </td>
                      <td className="py-4 px-4 text-muted-foreground">
                        {fac.opening_hour != null && fac.closing_hour != null
                          ? `${formatHourNumber(Number(fac.opening_hour))} – ${formatHourNumber(Number(fac.closing_hour))}`
                          : "Daily"}
                      </td>
                      <td className="py-4 px-4 font-semibold text-foreground">
                        ₹{Number(fac.weekday_day_price || 0)}
                      </td>
                      <td className="py-4 px-4 font-semibold text-foreground">
                        ₹{Number(fac.weekday_night_price || 0)}
                      </td>
                      <td className="py-4 px-4 font-semibold text-foreground">
                        ₹{Number(fac.weekend_day_price || 0)}
                      </td>
                      <td className="py-4 px-4 font-semibold text-foreground">
                        ₹{Number(fac.weekend_night_price || 0)}
                      </td>
                      <td className="py-4 px-5 text-right">
                        <Button asChild size="sm" variant="outline" className="font-semibold">
                          <Link to={`/book?facility=${fac.facility_type}`}>
                            Book <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Clean Stacked Tariff Rows */}
            <div className="md:hidden divide-y divide-border tabular-nums">
              {facilities.map((fac) => (
                <div key={fac.id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-heading text-base font-bold text-foreground">{fac.name}</h3>
                      <p className="text-xs text-muted-foreground">
                        {fac.opening_hour != null && fac.closing_hour != null
                          ? `${formatHourNumber(Number(fac.opening_hour))} – ${formatHourNumber(Number(fac.closing_hour))}`
                          : "Daily"}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline" className="font-semibold">
                      <Link to={`/book?facility=${fac.facility_type}`}>
                        Book <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
                      <span className="text-muted-foreground">Weekday Day</span>
                      <span className="font-semibold text-foreground">₹{Number(fac.weekday_day_price || 0)}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
                      <span className="text-muted-foreground">Weekday Night</span>
                      <span className="font-semibold text-foreground">₹{Number(fac.weekday_night_price || 0)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Weekend Day</span>
                      <span className="font-semibold text-foreground">₹{Number(fac.weekend_day_price || 0)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Weekend Night</span>
                      <span className="font-semibold text-foreground">₹{Number(fac.weekend_night_price || 0)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <p className="mt-6 text-xs sm:text-sm text-muted-foreground">
          Need full-day group bookings, coaching batches, or knockout tournament slots?{" "}
          <a
            href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
              "Hi Shri Trimurti Sports Arena, I want to inquire about group or bulk turf booking.",
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent("click_whatsapp", { placement: "pricing_bulk" })}
            className="inline-flex min-h-[32px] items-center font-semibold text-brand-ink underline decoration-current/45 underline-offset-4 hover:decoration-current rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Message the arena desk on WhatsApp →
          </a>
        </p>
      </div>
    </section>
  );
}
