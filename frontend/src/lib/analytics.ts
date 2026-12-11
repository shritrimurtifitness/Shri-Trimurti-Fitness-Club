export type AnalyticsConsentState = "granted" | "denied" | "unset";

export type GaEventName =
  | "page_view"
  | "view_sport"
  | "select_booking_date"
  | "select_time_slot"
  | "begin_checkout"
  | "payment_reference_submitted"
  | "booking_request_submitted"
  | "booking_confirmed"
  | "click_whatsapp"
  | "click_phone"
  | "click_directions";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const CONSENT_STORAGE_KEY = "st_analytics_consent";
const CONFIRMED_TX_STORAGE_KEY = "st_confirmed_tx_ids";
const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,}$/i;

const ALLOWED_PARAM_KEYS = new Set([
  "page_path",
  "page_title",
  "sport_type",
  "facility_name",
  "booking_date",
  "slot_start_time",
  "duration_mins",
  "value",
  "currency",
  "channel",
  "placement",
  "has_coupon",
  "coins_used",
  "booking_status",
  "transaction_id",
]);

const confirmedIdsMemory = new Set<string>();
let gaInitialized = false;

export function getMeasurementId(): string | null {
  const raw = (import.meta.env.VITE_GA_MEASUREMENT_ID || "").trim();
  if (!raw || raw.includes("XXXX")) return null;
  return MEASUREMENT_ID_PATTERN.test(raw) ? raw : null;
}

export function isAnalyticsConfigured(): boolean {
  return getMeasurementId() !== null;
}

export function isPrivacySignalActive(): boolean {
  if (typeof navigator === "undefined") return false;
  const gpc = (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl;
  return navigator.doNotTrack === "1" || gpc === true;
}

export function isExcludedAnalyticsPath(pathname?: string): boolean {
  const p =
    pathname ??
    (typeof window !== "undefined" ? window.location.pathname : "/");
  return (
    p.startsWith("/admin") ||
    p.startsWith("/reset-password") ||
    p.startsWith("/my-bookings")
  );
}

export function getStoredAnalyticsConsent(): AnalyticsConsentState {
  if (typeof window === "undefined") return "unset";
  try {
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === "granted" || val === "denied") return val;
  } catch {
    // ignore storage restriction
  }
  return "unset";
}

function ensureGtagStub(): (...args: unknown[]) => void {
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
  return window.gtag;
}

export function initAnalytics(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const measurementId = getMeasurementId();
  if (!measurementId) return false;
  if (isPrivacySignalActive() || isExcludedAnalyticsPath()) return false;
  if (gaInitialized) return true;

  const gtag = ensureGtagStub();
  const storedConsent = getStoredAnalyticsConsent();

  // Privacy-first Google Consent Mode v2 defaults (never enable ad profiling signals)
  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: storedConsent === "granted" ? "granted" : "denied",
  });

  if (!document.querySelector(`script[data-ga-id="${measurementId}"]`)) {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    script.setAttribute("data-ga-id", measurementId);
    document.head.appendChild(script);
  }

  gtag("js", new Date());
  gtag("config", measurementId, {
    send_page_view: false,
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  gaInitialized = true;
  return true;
}

export function setAnalyticsConsent(choice: "granted" | "denied"): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent("st:analytics-consent", { detail: choice }));

  if (!getMeasurementId() || isPrivacySignalActive()) return;

  if (choice === "granted") {
    initAnalytics();
  }
  if (window.gtag) {
    window.gtag("consent", "update", {
      analytics_storage: choice,
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
  }
}

function isPotentialPiiValue(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  // Block email patterns and long digit sequences (phones / 12-digit UTRs)
  if (trimmed.includes("@")) return true;
  if (/^\+?\d{8,16}$/.test(trimmed.replace(/[\s-]/g, ""))) return true;
  return false;
}

export function sanitizeAnalyticsParams(
  raw?: Record<string, string | number | boolean | undefined | null>
): Record<string, string | number | boolean> {
  if (!raw) return {};
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!ALLOWED_PARAM_KEYS.has(key)) continue;
    if (val === undefined || val === null) continue;
    if (typeof val === "string") {
      if (key !== "transaction_id" && key !== "booking_date" && isPotentialPiiValue(val)) {
        continue;
      }
      safe[key] = val.slice(0, 120);
    } else if (typeof val === "number") {
      if (Number.isFinite(val)) safe[key] = val;
    } else if (typeof val === "boolean") {
      safe[key] = val;
    }
  }
  return safe;
}

export function trackEvent(
  eventName: GaEventName,
  params?: Record<string, string | number | boolean | undefined | null>
): void {
  if (typeof window === "undefined") return;
  if (isPrivacySignalActive() || isExcludedAnalyticsPath()) return;
  if (!initAnalytics() || !window.gtag) return;
  const safeParams = sanitizeAnalyticsParams(params);
  window.gtag("event", eventName, safeParams);
}

export function trackPageView(pagePath: string, pageTitle: string): void {
  if (isExcludedAnalyticsPath(pagePath)) return;
  trackEvent("page_view", {
    page_path: pagePath.split("?")[0],
    page_title: pageTitle,
  });
}

function readConfirmedIds(): Set<string> {
  const combined = new Set(confirmedIdsMemory);
  if (typeof window === "undefined") return combined;
  try {
    const raw = window.sessionStorage.getItem(CONFIRMED_TX_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((id) => {
          if (typeof id === "string") combined.add(id);
        });
      }
    }
  } catch {
    // ignore storage failure
  }
  return combined;
}

export function trackBookingConfirmedOnce(input: {
  bookingId?: string | null;
  status?: string | null;
  sportType: string;
  bookingDate?: string;
  durationMins?: number;
  value?: number;
}): boolean {
  const status = String(input.status || "").toLowerCase();
  const bookingId = String(input.bookingId || "").trim();
  if (status !== "confirmed" || !bookingId) return false;

  const existing = readConfirmedIds();
  if (existing.has(bookingId)) return false;

  confirmedIdsMemory.add(bookingId);
  try {
    const next = Array.from(new Set([...existing, bookingId])).slice(-50);
    window.sessionStorage.setItem(CONFIRMED_TX_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failure
  }

  trackEvent("booking_confirmed", {
    transaction_id: bookingId,
    sport_type: input.sportType,
    booking_date: input.bookingDate,
    duration_mins: input.durationMins,
    value: input.value,
    currency: "INR",
    booking_status: "confirmed",
  });
  return true;
}
