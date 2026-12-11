import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  sanitizeAnalyticsParams,
  isExcludedAnalyticsPath,
  trackBookingConfirmedOnce,
} from "@/lib/analytics";

describe("privacy-safe analytics helpers", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.dataLayer = [];
    window.gtag = vi.fn();
  });

  it("strips disallowed keys and PII-like values (phone, email, UTR)", () => {
    const clean = sanitizeAnalyticsParams({
      sport_type: "cricket",
      duration_mins: 60,
      value: 800,
      currency: "INR",
      // disallowed keys:
      phone: "9595153006",
      email: "player@example.com",
      utr_number: "123456789012",
      name: "Test Player",
      // disallowed values placed in allowed keys:
      facility_name: "player@example.com",
      slot_start_time: "9876543210",
    });

    expect(clean).toEqual({
      sport_type: "cricket",
      duration_mins: 60,
      value: 800,
      currency: "INR",
    });
  });

  it("excludes private, auth, customer lookup, and admin routes", () => {
    expect(isExcludedAnalyticsPath("/admin")).toBe(true);
    expect(isExcludedAnalyticsPath("/admin/bookings")).toBe(true);
    expect(isExcludedAnalyticsPath("/reset-password")).toBe(true);
    expect(isExcludedAnalyticsPath("/my-bookings")).toBe(true);
    expect(isExcludedAnalyticsPath("/")).toBe(false);
    expect(isExcludedAnalyticsPath("/book")).toBe(false);
  });

  it("tracks booking_confirmed strictly when status is confirmed and deduplicates by bookingId", () => {
    const pendingRes = trackBookingConfirmedOnce({
      bookingId: "bk-pending-1",
      status: "pending_verification",
      sportType: "cricket",
      value: 700,
    });
    expect(pendingRes).toBe(false);

    const rejectedRes = trackBookingConfirmedOnce({
      bookingId: "bk-rejected-1",
      status: "rejected",
      sportType: "cricket",
      value: 700,
    });
    expect(rejectedRes).toBe(false);

    const firstConfirmed = trackBookingConfirmedOnce({
      bookingId: "bk-ok-123",
      status: "confirmed",
      sportType: "football",
      bookingDate: "2026-12-12",
      durationMins: 60,
      value: 900,
    });
    expect(firstConfirmed).toBe(true);

    // Duplicate call for the exact same booking must return false
    const duplicateConfirmed = trackBookingConfirmedOnce({
      bookingId: "bk-ok-123",
      status: "confirmed",
      sportType: "football",
      bookingDate: "2026-12-12",
      durationMins: 60,
      value: 900,
    });
    expect(duplicateConfirmed).toBe(false);
  });
});
