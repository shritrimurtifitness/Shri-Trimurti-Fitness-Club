import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  getStoredAnalyticsConsent,
  isAnalyticsConfigured,
  isExcludedAnalyticsPath,
  isPrivacySignalActive,
  setAnalyticsConsent,
} from "@/lib/analytics";
import { Button } from "@/components/ui/button";

export default function AnalyticsConsentBanner() {
  const location = useLocation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (
      !isAnalyticsConfigured() ||
      isPrivacySignalActive() ||
      isExcludedAnalyticsPath(location.pathname)
    ) {
      setVisible(false);
      return;
    }

    const syncVisibility = () => {
      setVisible(getStoredAnalyticsConsent() === "unset");
    };
    syncVisibility();
    window.addEventListener("st:analytics-consent", syncVisibility);
    return () => window.removeEventListener("st:analytics-consent", syncVisibility);
  }, [location.pathname]);

  if (!visible) return null;

  return (
    <aside
      aria-label="Analytics consent"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-40 rounded-lg border border-border bg-card p-4 shadow-elevated text-xs text-foreground"
    >
      <p className="font-heading font-semibold text-sm text-foreground">
        Privacy-Friendly Site Analytics
      </p>
      <p className="mt-1 text-muted-foreground leading-relaxed">
        We use aggregated analytics to measure turf booking performance. No phone numbers, names,
        emails, or UPI references are shared.{" "}
        <Link to="/privacy" className="text-brand-ink underline underline-offset-4">
          Privacy Policy
        </Link>
      </p>
      <div className="mt-3 flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => setAnalyticsConsent("granted")}
          className="font-semibold"
        >
          Allow Analytics
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setAnalyticsConsent("denied")}
        >
          Essential Only
        </Button>
      </div>
    </aside>
  );
}
