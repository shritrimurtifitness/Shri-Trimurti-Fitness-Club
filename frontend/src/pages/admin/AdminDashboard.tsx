import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  DollarSign,
  Plus,
  TrendingUp,
} from "lucide-react";
import api from "@/lib/api";
import { formatTime12Hour } from "@/lib/utils";
import { getFacilityLabel } from "@/lib/mock-data";
import { useSocket } from "@/hooks/useSocket";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LiveOccupancyPulse } from "@/components/admin/LiveOccupancyPulse";
import {
  AdminEmptyState,
  AdminKpiCard,
  AdminPageHeader,
  AdminStatusPill,
} from "@/components/admin/AdminPrimitives";

export default function AdminDashboard() {
  const [statsData, setStatsData] = useState({
    totalBookings: 0,
    dailyRevenue: 0,
    monthlyRevenue: 0,
    upcomingBookings: 0,
  });
  const [recentBookings, setRecentBookings] = useState<any[]>([]);
  const [pendingUpiCount, setPendingUpiCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isBookingsExpanded, setIsBookingsExpanded] = useState(true);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [statsRes, bookingsRes, pendingRes] = await Promise.all([
        api.get("/admin/stats"),
        api.get("/bookings?limit=8&upcoming=true"),
        api.get("/bookings?status=pending_verification").catch(() => ({ data: [] })),
      ]);

      setStatsData({
        totalBookings: statsRes.data.totalBookings || 0,
        dailyRevenue: statsRes.data.todayRevenue || 0,
        monthlyRevenue: statsRes.data.totalRevenue || 0,
        upcomingBookings: statsRes.data.upcomingBookings || 0,
      });

      const mapped = (Array.isArray(bookingsRes.data) ? bookingsRes.data : []).map(
        (b: any) => ({
          id: b.id,
          customerName: b.customer_name,
          phone: b.phone,
          facility: b.facility_type || "cricket",
          date: format(new Date(b.date), "d MMM yyyy"),
          startTime: b.start_time ? formatTime12Hour(b.start_time) : "",
          endTime: b.end_time ? formatTime12Hour(b.end_time) : "",
          status: b.status,
          amount: Number(b.total_amount || 0),
          isManual: Boolean(b.is_manual),
        })
      );
      setRecentBookings(mapped);
      setPendingUpiCount(Array.isArray(pendingRes.data) ? pendingRes.data.length : 0);
    } catch (err) {
      console.error("Dashboard error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  useSocket("booking_updated", fetchDashboardData);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-full rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Arena Overview"
        description="Live revenue, active bookings, and real-time ground telemetry."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/calendar">View Calendar</Link>
            </Button>
            <Button asChild size="sm" className="gap-1.5">
              <Link to="/admin/bookings">
                <Plus className="h-4 w-4" />
                Manage Bookings
              </Link>
            </Button>
          </>
        }
      />

      {/* Real-time UPI Review Queue Callout */}
      {pendingUpiCount > 0 && (
        <div className="rounded-xl border border-warning/35 bg-warning/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                {pendingUpiCount} UPI Payment{pendingUpiCount > 1 ? "s" : ""} Awaiting Review
              </p>
              <p className="text-xs text-muted-foreground">
                Verify customer UTR references in Bookings to unlock QR gate passes.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="shrink-0 gap-1.5 bg-card">
            <Link to="/admin/bookings">
              Review Queue
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      )}

      {/* KPI Strip — strictly from /api/admin/stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <AdminKpiCard
          label="Total Bookings"
          value={statsData.totalBookings}
          sublabel="All recorded reservations"
          icon={Calendar}
          to="/admin/bookings?filter=all"
        />
        <AdminKpiCard
          label="Today's Revenue"
          value={`₹${statsData.dailyRevenue.toLocaleString("en-IN")}`}
          sublabel="Collected today"
          icon={DollarSign}
          tone="success"
        />
        <AdminKpiCard
          label="Total Revenue"
          value={`₹${statsData.monthlyRevenue.toLocaleString("en-IN")}`}
          sublabel="Cumulative ledger"
          icon={TrendingUp}
        />
        <AdminKpiCard
          label="Upcoming"
          value={statsData.upcomingBookings}
          sublabel="Scheduled sessions ahead"
          icon={Clock}
          to="/admin/bookings?filter=upcoming"
          tone="info"
        />
      </div>

      {/* Live Turf Occupancy */}
      <LiveOccupancyPulse />

      {/* Upcoming Bookings Table */}
      <section className="rounded-xl border border-border bg-card overflow-hidden">
        <button
          type="button"
          onClick={() => setIsBookingsExpanded((prev) => !prev)}
          className="w-full px-5 py-3.5 border-b border-border flex items-center justify-between text-left hover:bg-muted/40 transition-colors"
        >
          <div className="flex items-center gap-2">
            <h2 className="font-heading text-sm font-bold text-foreground">
              Upcoming Sessions
            </h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
              {recentBookings.length}
            </span>
          </div>
          {isBookingsExpanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          )}
        </button>

        {isBookingsExpanded && (
          <>
            {recentBookings.length === 0 ? (
              <div className="p-4">
                <AdminEmptyState
                  icon={Calendar}
                  title="No upcoming sessions scheduled"
                  description="New online and manual turf reservations will appear here automatically."
                />
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-left">
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Ref
                        </th>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Player
                        </th>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Sport
                        </th>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Date &amp; Time
                        </th>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Status
                        </th>
                        <th className="px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {recentBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-5 py-3 font-mono text-xs text-muted-foreground uppercase">
                            #{String(b.id).slice(0, 8)}
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-foreground">
                                {b.customerName}
                              </span>
                              <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-muted-foreground">
                                {b.isManual ? "Manual" : "Online"}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {b.phone}
                            </p>
                          </td>
                          <td className="px-5 py-3 text-xs font-medium text-foreground">
                            {getFacilityLabel(b.facility)}
                          </td>
                          <td className="px-5 py-3 tabular-nums">
                            <p className="text-xs font-semibold text-foreground">{b.date}</p>
                            <p className="text-xs text-muted-foreground">
                              {b.startTime} – {b.endTime}
                            </p>
                          </td>
                          <td className="px-5 py-3">
                            <AdminStatusPill status={b.status} />
                          </td>
                          <td className="px-5 py-3 text-right font-semibold text-foreground tabular-nums">
                            ₹{b.amount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-border">
                  {recentBookings.map((b) => (
                    <div key={b.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-sm text-foreground">
                              {b.customerName}
                            </p>
                            <span className="rounded border border-border px-1.5 py-0.5 text-[9px] font-semibold uppercase text-muted-foreground">
                              {b.isManual ? "Manual" : "Online"}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">{b.phone}</p>
                        </div>
                        <AdminStatusPill status={b.status} />
                      </div>
                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-muted-foreground tabular-nums">
                          {getFacilityLabel(b.facility)} · {b.date} · {b.startTime}
                        </span>
                        <span className="font-bold text-foreground tabular-nums">
                          ₹{b.amount}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
