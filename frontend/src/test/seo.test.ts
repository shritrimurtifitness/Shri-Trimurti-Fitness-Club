import { describe, it, expect } from "vitest";
import {
  STATIC_ROUTE_SEO,
  LOCAL_BUSINESS_SCHEMA,
  WEBSITE_SCHEMA,
  DEFAULT_OG_IMAGE,
  renderSeoTagsHtml,
} from "@/lib/seo";

describe("SEO metadata & Schema integrity", () => {
  it("uses unique titles and descriptions across all indexable static routes", () => {
    const indexable = [
      STATIC_ROUTE_SEO.home,
      STATIC_ROUTE_SEO.book,
      STATIC_ROUTE_SEO.privacy,
      STATIC_ROUTE_SEO.terms,
    ];
    const titles = new Set(indexable.map((r) => r.title));
    const descriptions = new Set(indexable.map((r) => r.description));
    expect(titles.size).toBe(indexable.length);
    expect(descriptions.size).toBe(indexable.length);
    indexable.forEach((r) => {
      expect(r.robots).toBe("index, follow");
      expect(r.canonicalPath).toBeTruthy();
    });
  });

  it("marks private, auth, customer lookup, admin, and 404 routes as noindex", () => {
    const nonIndexable = [
      STATIC_ROUTE_SEO.myBookings,
      STATIC_ROUTE_SEO.adminLogin,
      STATIC_ROUTE_SEO.staffLogin,
      STATIC_ROUTE_SEO.forgotPassword,
      STATIC_ROUTE_SEO.resetPassword,
      STATIC_ROUTE_SEO.adminConsole,
      STATIC_ROUTE_SEO.notFound,
    ];
    nonIndexable.forEach((r) => {
      expect(r.robots).toBe("noindex, nofollow");
    });
  });

  it("references the authentic arena Open Graph JPEG image without Fitness Club schema branding", () => {
    expect(DEFAULT_OG_IMAGE).toBe("https://shritrimurtifitnessclub.in/og-image.jpg");
    expect(LOCAL_BUSINESS_SCHEMA["@type"]).toBe("SportsActivityLocation");
    expect(JSON.stringify(LOCAL_BUSINESS_SCHEMA)).not.toMatch(/fitness club/i);
    expect(JSON.stringify(WEBSITE_SCHEMA)).not.toMatch(/fitness club/i);

    const headHtml = renderSeoTagsHtml(STATIC_ROUTE_SEO.home);
    expect(headHtml).toContain("https://shritrimurtifitnessclub.in/og-image.jpg");
    expect(headHtml).toContain('rel="canonical"');
    expect(headHtml).toContain("application/ld+json");
  });
});
