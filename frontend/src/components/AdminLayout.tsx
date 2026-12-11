import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate, Link, Outlet, useLocation } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  CalendarDays,
  ChevronRight,
  Clock,
  DollarSign,
  DoorClosed,
  ExternalLink,
  Image as LucideImage,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Settings,
  Shield,
  Sun,
  Tag,
  Timer,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useTheme } from "@/components/ThemeProvider";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";
import { cn } from "@/lib/utils";
import api from "@/lib/api";
import { useSocket } from "@/hooks/useSocket";

interface SidebarLink {
  name: string;
  path: string;
  icon: any;
  adminOnly?: boolean;
}

interface SidebarGroup {
  title: string;
  links: SidebarLink[];
}

const sidebarGroups: SidebarGroup[] = [
  {
    title: "Overview",
    links: [
      { name: "Dashboard", path: "/admin", icon: LayoutDashboard },
      { name: "Smart Gate", path: "/admin/gate", icon: DoorClosed },
      { name: "Scan Entry", path: "/admin/scan", icon: QrCode },
      { name: "Live Presence", path: "/admin/presence", icon: Activity },
    ],
  },
  {
    title: "Finance",
    links: [
      { name: "Analytics", path: "/admin/analytics", icon: BarChart3 },
      { name: "WhatsApp Logs", path: "/admin/whatsapp-logs", icon: MessageSquare },
      { name: "Finance", path: "/admin/finance", icon: DollarSign },
      { name: "Coupons & Offers", path: "/admin/coupons", icon: Tag },
    ],
  },
  {
    title: "Management",
    links: [
      { name: "Calendar", path: "/admin/calendar", icon: CalendarDays },
      { name: "Bookings", path: "/admin/bookings", icon: Calendar },
      { name: "Daily Slots", path: "/admin/slots", icon: Clock },
      { name: "Live Tables", path: "/admin/tables", icon: Timer },
      { name: "Weekly Schedule", path: "/admin/schedules", icon: Clock },
      { name: "Pricing Plans", path: "/admin/pricing", icon: DollarSign },
      { name: "Sports Events", path: "/admin/facilities", icon: Layers },
      { name: "Tournaments", path: "/admin/tournaments", icon: Trophy },
      { name: "Dynamic Closures", path: "/admin/closures", icon: Lock },
    ],
  },
  {
    title: "Marketing",
    links: [
      { name: "Squad Retention", path: "/admin/retention", icon: Users },
      { name: "Gallery", path: "/admin/gallery", icon: LucideImage },
      { name: "Testimonials", path: "/admin/testimonials", icon: MessageSquare },
      { name: "Ad Studio", path: "/admin/ads", icon: Megaphone },
    ],
  },
  {
    title: "System",
    links: [
      { name: "Audit Logs", path: "/admin/audit-logs", icon: Shield },
      { name: "Staff Management", path: "/admin/staff", icon: Users, adminOnly: true },
      { name: "Settings Hub", path: "/admin/settings", icon: Settings },
    ],
  },
];

const allSidebarLinks = sidebarGroups.flatMap((g) =>
  g.links.map((l) => ({ ...l, groupTitle: g.title }))
);

function parseJwt(token: string): any {
  try {
    const base64 = token.split(".")[1];
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
}

export default function AdminLayout() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("adminSidebarCollapsed") === "true";
    } catch {
      return false;
    }
  });
  const [pendingVerifyCount, setPendingVerifyCount] = useState(0);

  const tokenData = useMemo(() => {
    const token = localStorage.getItem("adminToken");
    return token ? parseJwt(token) : null;
  }, []);

  const isAdmin = tokenData?.role === "admin";
  const allowedTabs: string[] = tokenData?.allowed_tabs || [];
  const canViewBookings = isAdmin || allowedTabs.includes("/admin/bookings");

  const fetchPendingCount = useCallback(() => {
    if (!canViewBookings) return;
    api
      .get("/bookings?status=pending_verification")
      .then((res) => {
        setPendingVerifyCount(Array.isArray(res.data) ? res.data.length : 0);
      })
      .catch(() => {});
  }, [canViewBookings]);

  useEffect(() => {
    fetchPendingCount();
  }, [fetchPendingCount]);

  useSocket("booking_updated", fetchPendingCount);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("adminSidebarCollapsed", String(next));
      } catch {}
      return next;
    });
  };

  const handleLogout = () => {
    localStorage.removeItem("adminToken");
    sessionStorage.setItem("adminJustLoggedOut", "true");
    navigate("/admin/login");
  };

  const currentMeta = useMemo(() => {
    return (
      allSidebarLinks.find((l) => l.path === location.pathname) || {
        name: "Dashboard",
        groupTitle: "Overview",
        path: "/admin",
      }
    );
  }, [location.pathname]);

  const isBlocked =
    !isAdmin &&
    location.pathname !== "/admin" &&
    !allowedTabs.includes(location.pathname);

  const userDisplayName =
    tokenData?.name ||
    (tokenData?.email ? String(tokenData.email).split("@")[0] : isAdmin ? "Admin" : "Staff");

  return (
    <TooltipProvider>
    <MotionConfig reducedMotion="user">
    <SeoHead
      {...STATIC_ROUTE_SEO.adminConsole}
      title={`${currentMeta.name} | Arena Console — Shri Trimurti Sports Arena`}
    />
    <div className="h-screen bg-background flex overflow-hidden">
      {/* Sidebar Rail / Drawer */}
      <aside
        aria-label="Admin sidebar navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 bg-card border-r border-border flex flex-col transition-all duration-200 lg:static lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
          collapsed ? "w-64 lg:w-[72px]" : "w-64"
        )}
      >
        {/* Brand Header */}
        <div
          className={cn(
            "flex items-center h-16 border-b border-border shrink-0",
            collapsed ? "px-4 lg:justify-center lg:px-2" : "px-4 justify-between"
          )}
        >
          <Link
            to="/admin"
            className={cn(
              "flex items-center gap-2.5 min-w-0",
              collapsed && "lg:justify-center"
            )}
          >
            <img
              src="/media/logo-96.webp"
              width={32}
              height={32}
              alt="Shri Trimurti Sports Arena"
              className="h-8 w-8 object-contain shrink-0"
            />
            {(!collapsed || sidebarOpen) && (
              <div className={cn("min-w-0", collapsed && "lg:hidden")}>
                <p className="font-heading text-sm font-bold leading-tight text-foreground truncate">
                  Shri Trimurti
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                  {isAdmin ? "Arena Console" : "Staff Console"}
                </p>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          {sidebarGroups.map((group) => {
            const filteredLinks = group.links.filter(
              (link) =>
                isAdmin ||
                link.path === "/admin" ||
                (!link.adminOnly && allowedTabs.includes(link.path))
            );
            if (filteredLinks.length === 0) return null;

            return (
              <div key={group.title} className="space-y-1">
                <h4
                  className={cn(
                    "px-2.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70 mb-1.5",
                    collapsed && "lg:hidden"
                  )}
                >
                  {group.title}
                </h4>

                {filteredLinks.map((link) => {
                  const isActive = location.pathname === link.path;
                  const showBadge =
                    link.path === "/admin/bookings" && pendingVerifyCount > 0;

                  const linkEl = (
                    <Link
                      key={link.path}
                      to={link.path}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        "relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors",
                        collapsed && "lg:justify-center lg:px-0 lg:py-2.5",
                        isActive
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/70 font-medium"
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-primary"
                        />
                      )}
                      <link.icon className="h-4 w-4 shrink-0" />
                      <span className={cn("truncate flex-1", collapsed && "lg:hidden")}>
                        {link.name}
                      </span>
                      {showBadge && (
                        <span
                          className={cn(
                            "inline-flex items-center justify-center rounded-full bg-warning/20 text-warning font-mono text-[10px] font-bold px-1.5 py-0.5 tabular-nums",
                            collapsed && "lg:hidden"
                          )}
                        >
                          {pendingVerifyCount}
                        </span>
                      )}
                    </Link>
                  );

                  if (collapsed) {
                    return (
                      <Tooltip key={link.path} delayDuration={150}>
                        <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                        <TooltipContent side="right" className="hidden lg:block text-xs">
                          {link.name}
                          {showBadge ? ` (${pendingVerifyCount} pending)` : ""}
                        </TooltipContent>
                      </Tooltip>
                    );
                  }
                  return linkEl;
                })}
              </div>
            );
          })}
        </nav>

        {/* Bottom Account & Sign Out Footer */}
        <div className="border-t border-border p-3 space-y-2 shrink-0">
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-lg bg-muted/50 px-2.5 py-2",
              collapsed && "lg:justify-center lg:px-0"
            )}
          >
            <div className="h-7 w-7 rounded-full bg-forest text-lime flex items-center justify-center text-xs font-bold shrink-0">
              {String(userDisplayName).charAt(0).toUpperCase()}
            </div>
            <div className={cn("min-w-0 flex-1", collapsed && "lg:hidden")}>
              <p className="text-xs font-semibold text-foreground truncate capitalize">
                {userDisplayName}
              </p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                {isAdmin ? "Administrator" : "Staff"}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className={cn(
              "w-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-9",
              collapsed ? "lg:px-0 lg:justify-center justify-start" : "justify-start"
            )}
          >
            <LogOut className={cn("h-4 w-4 shrink-0", !collapsed && "mr-2")} />
            <span className={cn(collapsed && "lg:hidden")}>Sign Out</span>
          </Button>
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-background/70 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        {/* Enterprise Top Header Bar */}
        <header className="h-16 bg-card/85 backdrop-blur-md border-b border-border flex items-center justify-between px-4 lg:px-6 gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar navigation"
              className="lg:hidden rounded-lg border border-border p-2 text-muted-foreground hover:text-foreground hover:bg-muted"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleCollapse}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:inline-flex rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
              <Link
                to="/admin"
                className="hidden sm:inline-flex min-h-[28px] items-center text-muted-foreground hover:text-foreground transition-colors shrink-0 rounded"
              >
                Arena OS
              </Link>
              <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
              <span className="hidden md:inline text-muted-foreground shrink-0">
                {currentMeta.groupTitle}
              </span>
              <ChevronRight className="hidden md:inline h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
              <span className="font-heading text-sm font-semibold text-foreground truncate">
                {currentMeta.name}
              </span>
            </nav>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {canViewBookings && (
              <Link
                to="/admin/bookings"
                title={
                  pendingVerifyCount > 0
                    ? `${pendingVerifyCount} UPI payment${
                        pendingVerifyCount === 1 ? "" : "s"
                      } awaiting verification`
                    : "All UPI payments verified"
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  pendingVerifyCount > 0
                    ? "border-warning/40 bg-warning/12 text-warning hover:bg-warning/20"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                <Bell className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {pendingVerifyCount > 0 ? `${pendingVerifyCount} Pending UPI` : "Queue Clear"}
                </span>
                {pendingVerifyCount > 0 && (
                  <span className="sm:hidden font-mono font-bold">{pendingVerifyCount}</span>
                )}
              </Link>
            )}

            <Button
              asChild
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex h-8 gap-1.5 text-xs font-medium"
            >
              <Link to="/" target="_blank" rel="noreferrer">
                Live Site
                <ExternalLink className="h-3 w-3" />
              </Link>
            </Button>

            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Switch to Daylight mode" : "Switch to Floodlit Dark mode"}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 bg-background">
          <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
            {isBlocked ? (
              <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/10 text-destructive">
                  <Shield className="h-6 w-6" />
                </div>
                <h2 className="font-heading text-xl font-bold text-foreground">
                  Access Restricted
                </h2>
                <p className="text-muted-foreground text-sm max-w-md">
                  Your staff role does not include permission for this module. Request access from the arena administrator.
                </p>
                <Button variant="outline" onClick={() => navigate("/admin")}>
                  Return to Dashboard
                </Button>
              </div>
            ) : (
              <Outlet />
            )}
          </div>
        </main>
      </div>
    </div>
    </MotionConfig>
    </TooltipProvider>
  );
}
