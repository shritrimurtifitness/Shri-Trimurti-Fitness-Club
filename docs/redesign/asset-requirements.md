# Shri Trimurti Sports Arena — Authentic Photography & Content Requirements

**Prepared:** December 2026  
**Venue:** Shri Trimurti Fitness Club / Sports Arena — Near Yashwant Bank, Kuditre Factory, Koparde, Kolhapur

---

## 1. Existing Asset Audit Summary

### What Was Removed
During the authenticity audit, the following generic AI-generated or placeholder assets were permanently removed from the public site:
- `frontend/src/assets/hero-turf.jpg` — AI-generated isometric stadium illustration
- `frontend/src/assets/hero-arena.jpg` — AI-generated sunset net hall illustration
- `frontend/src/assets/football-turf.jpg` — duplicate of AI-generated `hero-arena.jpg` (incorrectly depicted cricket stumps for football)
- `frontend/src/assets/cricket-turf.jpg` — AI-generated indoor cricket hall
- `frontend/src/assets/turf-gallery-1.jpg` — AI-generated grandstand crowd scene
- `frontend/src/assets/turf-gallery-2.jpg` — generic synthetic turf macro
- `frontend/src/components/CursorGlow.tsx`, `frontend/src/components/landing/HowItWorksSection.tsx`, `frontend/public/placeholder.svg`, and unused `revenueData` / `peakHoursData` chart mocks in `frontend/src/lib/mock-data.ts`

### What Real Photography Currently Exists
Inspection of live `/api/facilities` Cloudinary URLs confirmed that Cricket, Football, and Volleyball currently share a single daytime portrait camera photograph (`2268 × 4032`, 3.4 MB) taken at the actual Koparde venue (`2026-12-03`).

To eliminate every AI-generated asset and ensure fast loading and clean framing until additional real photos are uploaded:
- Generated three optimized local JPEG compositions derived strictly from the real Koparde venue photograph:
  - `frontend/src/assets/arena-koparde-wide.jpg` (`1600×900`, progressive JPEG) — full venue horizon, netting, floodlights, goalpost, and Koparde treeline
  - `frontend/src/assets/arena-koparde-pitch.jpg` (`1200×900`, progressive JPEG) — two-tone synthetic turf stripes, white circle, and boundary perimeter
  - `frontend/src/assets/arena-koparde-vertical.jpg` (`900×1200`, progressive JPEG) — vertical framing for desktop admin/staff login split panel
- Configured responsive Cloudinary image optimization (`f_auto,q_auto`, smart aspect cropping `c_fill`, `g_south`/`g_auto`, and `srcSet` widths) across all public sections.

---

## 2. Photography Required From Arena Owner

To complete authentic visual coverage across all sports, sections, and time-of-day moods, please capture high-resolution real photographs (landscape orientation preferred unless noted) on-site at Koparde:

### Priority 1 — Hero & Per-Sport Differentiation
1. **Dusk / Floodlit Hero Wide Shot** (`16:9` landscape, minimum `1920 × 1080`)
   - **Subject:** Wide corner-to-corner shot of the turf taken at dusk or night with overhead LED floodlights turned ON and players warming up or in play.
   - **Usage:** Public Hero section (`HeroSection.tsx`) and Facility lead cover.
2. **Box Cricket Photo** (`16:10` landscape, minimum `1400 × 875`)
   - **Subject:** Active box cricket setup or match play with batting crease/mat, stumps, bats, and perimeter safety netting visible.
   - **Usage:** Admin › Sports Events (`cricket` facility `image_url`).
3. **Football Match Action Photo** (`16:10` landscape, minimum `1400 × 875`)
   - **Subject:** 5v5 or 6v6 football session in progress or ball/players near the white goalpost.
   - **Usage:** Admin › Sports Events (`football` facility `image_url`).
4. **Volleyball Court Setup Photo** (`16:10` landscape, minimum `1400 × 875`)
   - **Subject:** Installed volleyball net and marked court area on the turf (day or evening).
   - **Usage:** Admin › Sports Events (`volleyball` facility `image_url`).

### Priority 2 — Arena Photo Gallery & Amenities (`/admin/gallery`)
5. **Evening Floodlight Atmosphere** (`4:3` or `16:10`, minimum `1200px` wide)
6. **Perimeter Netting & Enclosure Detail** (`4:3` landscape)
7. **On-Site Equipment Desk** (bats, tennis balls, stumps, footballs, bibs cleanly arranged)
8. **Dugout Seating & Player Rest Area**
9. **Dedicated Vehicle Parking Area** (showing two-wheeler / four-wheeler space beside the venue)
10. **Match Action Clips / Short Vertical or Landscape Reels** (optional MP4s supported by `GallerySection.tsx`)

### Priority 3 — Events & Tournaments (`/admin/tournaments`)
11. **Real Tournament Banner Photos** (`16:9`, minimum `1600 × 900`) — Past cup/trophy photos, winning squad team photos, or official tournament poster artwork without placeholder stock graphics.

---

## 3. Genuine Content & Settings Verification Needed

1. **Verified Customer Reviews (`/admin/testimonials`)**
   - Currently `/api/testimonials` returns `[]` and `show_testimonials` is disabled (`false`), so no reviews are shown on the landing page.
   - Please collect **4 to 8 genuine reviews** from regular Koparde/Kolhapur squads with:
     - Player or team captain name (with permission to publish)
     - Regular sport played (e.g., `Weekend Box Cricket`, `5v5 Football`)
     - Exact quote in their own words
     - Or enable Google Maps review sync (`4.6 / 5` across `35` Google reviews already returned by `/api/settings/contact`).

2. **Operating Hours Setting (`Admin Settings › Website`)**
   - `/api/settings/contact` currently stores `working_hours: "Mon–Sun: 5:00 AM – 11:00 AM"`, whereas all three active facilities in `/api/facilities` have `opening_hour: 5` and `closing_hour: 24` (`5:00 AM – 12:00 AM`).
   - Although public sections compute hours cleanly from active facilities, updating `working_hours` in Admin Settings › Website to `"Mon–Sun: 5:00 AM – 12:00 AM"` keeps stored metadata consistent.

3. **Facility Descriptions (`Admin › Sports Events`)**
   - `cricket` and `football` currently have placeholder strings (`"Best Cricket Turf"`, `"Best Football Turf"`) and `volleyball` is empty `""`.
   - Currently the public UI replaces stub descriptions with accurate factual arena descriptions; please enter your official pitch dimensions, surface spec, and rules directly in Admin › Sports Events if you want bespoke text displayed.

4. **Official Social Media URLs (`Admin Settings › Website`)**
   - `facebook_url`, `instagram_url`, and `twitter_url` are currently empty strings (`""`), so only verified WhatsApp links are shown in the footer. Add verified profile URLs whenever active.

---

## 4. Technical Photography Guidelines for Uploads

- **Orientation:** Shoot landscape (`4:3` or `16:9`) for hero, facility cards, tournament banners, and gallery tiles. Avoid shooting excessive empty sky in the upper half of the frame.
- **Compression:** Keep local/raw uploads clean without filters, heavy saturation, or text watermarks; Cloudinary automatically converts uploaded images via `f_auto,q_auto` and responsive `srcSet` sizing.
- **Privacy & Consent:** Obtain verbal or written consent before publishing clear close-up portraits of visiting players or minors.
