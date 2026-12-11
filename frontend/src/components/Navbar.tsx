import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, Phone, MessageCircle, Sun, Moon, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/ThemeProvider";
import { useContactSettings } from "@/hooks/useArenaData";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";

const navLinks = [
  { name: "Home", path: "/", hash: "" },
  { name: "Facilities", path: "/#facilities", hash: "facilities" },
  { name: "Tournaments", path: "/#tournaments", hash: "tournaments" },
  { name: "Pricing", path: "/#pricing", hash: "pricing" },
  { name: "Contact", path: "/#contact-section", hash: "contact-section" },
  { name: "My Bookings", path: "/my-bookings", hash: "" },
];

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const { data: settings } = useContactSettings();
  const phone = settings?.phone || "+919595153006";
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();

  // Close mobile/tablet drawer automatically on route or hash navigation
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname, location.hash]);

  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const isDark = theme === "dark";

  const isLinkActive = (link: (typeof navLinks)[0]) => {
    if (link.hash) {
      return location.pathname === "/" && location.hash === `#${link.hash}`;
    }
    if (link.path === "/") {
      return location.pathname === "/" && !location.hash;
    }
    return location.pathname === link.path;
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-background/95 transition-colors">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="flex h-16 lg:h-[72px] items-center justify-between gap-2 sm:gap-4">
          {/* Brand Logo + Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          >
            <img
              src="/media/logo-96.webp"
              alt="Shri Trimurti Sports Arena crest"
              width={40}
              height={40}
              decoding="async"
              className="h-8 w-8 sm:h-10 sm:w-10 object-contain shrink-0"
            />
            <div className="flex flex-col leading-none min-w-0">
              <span className="font-heading text-[13px] sm:text-base font-bold tracking-tight text-foreground truncate">
                Shri Trimurti
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground hidden sm:block">
                Sports Arena
              </span>
            </div>
          </Link>

          {/* Desktop Navigation (>= 1024px to prevent tablet overflow) */}
          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => {
              const active = isLinkActive(link);
              return (
                <Link
                  key={link.name}
                  to={link.path}
                  className={cn(
                    "relative px-3 py-2 text-sm font-medium transition-colors rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
                  )}
                >
                  {link.name}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0.5 left-3 right-3 h-0.5 bg-primary rounded-full"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <a
              href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                "Hi Shri Trimurti Sports Arena, I would like to inquire about turf booking in Koparde.",
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent("click_whatsapp", { placement: "navbar_desktop" })}
              aria-label="Chat on WhatsApp"
              title="Chat on WhatsApp"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MessageCircle className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Switch to Daylight mode" : "Switch to Floodlit Dark mode"}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Button asChild size="sm" className="px-5 font-semibold">
              <Link to="/book">Book Now</Link>
            </Button>
          </div>

          {/* Mobile & Tablet Quick Actions (< 1024px) */}
          <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Button asChild size="sm" className="h-9 px-2.5 sm:px-3.5 text-xs sm:text-sm font-semibold">
              <Link to="/book">Book Now</Link>
            </Button>

            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-expanded={isOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Navigation Drawer */}
      {isOpen && (
        <div
          id="mobile-navigation-drawer"
          className="lg:hidden border-t border-border bg-background shadow-elevated max-h-[calc(100dvh-4rem)] overflow-y-auto animate-in fade-in-0 slide-in-from-top-1 duration-200 ease-out"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-4 space-y-4">
            <nav aria-label="Mobile navigation" className="divide-y divide-border/60">
              {navLinks.map((link) => {
                const active = isLinkActive(link);
                return (
                  <Link
                    key={link.name}
                    to={link.path}
                    onClick={() => setIsOpen(false)}
                    className={cn(
                      "flex min-h-[44px] items-center justify-between py-2.5 text-sm font-medium transition-colors",
                      active ? "text-primary font-semibold" : "text-foreground hover:text-primary",
                    )}
                  >
                    <span>{link.name}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                );
              })}
            </nav>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <a
                href={`tel:${phone}`}
                onClick={() => trackEvent("click_phone", { placement: "navbar_mobile" })}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <Phone className="h-4 w-4 text-primary" />
                <span>Call Desk</span>
              </a>
              <a
                href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                  "Hi Shri Trimurti Sports Arena, I want to book a turf slot.",
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent("click_whatsapp", { placement: "navbar_mobile" })}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <MessageCircle className="h-4 w-4 text-primary" />
                <span>WhatsApp</span>
              </a>
            </div>

            <Button asChild size="lg" className="w-full font-semibold">
              <Link to="/book" onClick={() => setIsOpen(false)}>
                Book Your Turf
              </Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
