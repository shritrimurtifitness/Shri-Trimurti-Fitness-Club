# Shri Trimurti Sports Arena / Shri Trimurti Fitness Club — UI/UX Audit & Redesign Plan

**Status:** Discovery & Architecture Audit (No application code modified)  
**Target Artifact:** `docs/redesign/ui-audit.md`  
**Audit Scope:** Full-stack inspection of `frontend/` and `backend/`, static brand assets (`frontend/src/assets/`, `frontend/public/`), live local API responses (`http://localhost:5000/api`), and live headless Chromium rendering across Desktop (`1440×900` Dark & Light), Tablet (`768×1024`), and Mobile (`390×844`) viewports.

---

## Executive Summary

The platform has **impressive backend depth** — JIT slot generation, shared physical resource collision locks (`physical_resource_id`), `:00`/`:30` flexible multi-hour bookings, Bank SMS auto-verification, Dual-Channel WhatsApp/Email OTP, coupon + Trimurti Coins stacking with a ₹300 price floor, real-time Socket.IO pass unlocking, Smart Gate hardware logs, Staff 6-digit PIN + HTML5 QR check-in, and Gemini-powered BI/retention workflows.

However, the **frontend experience looks unmistakably AI-generated** (built atop a Lovable/Shadcn starter template with `lovable-tagger` still active in `frontend/vite.config.ts`) and suffers from critical visual, structural, responsive, and content-integrity defects observed directly in the rendered app:
- **Tablet Navigation Failure (`768px`):** `Navbar.tsx` switches to desktop flex layout at `md:` (`768px`), causing the 6 nav links and right CTAs to overflow off the right edge (`"Contact"` is clipped to `"Cor"`, and WhatsApp, theme toggle, and `"Book Now"` are pushed out of view).
- **Repeated AI Template Aesthetic:** Every landing section repeats the identical formula — `[All-Caps Green Pill]` → `[Centered Space Grotesk Heading with 2nd Half in Neon Gradient]` → `[1-Line Subtitle]` → `[Dark Rounded-2xl Card Grid with Glowing Borders]` — stretching `/` to **8,242px on desktop** and **10,235px on mobile** even with Pricing and Testimonials hidden.
- **Broken Sport & Asset Integrity:** In live API data, all three active facilities (`Cricket`, `Football`, `Volleyball`) display the **exact same photograph**, `Volleyball` has an empty DB description so `FacilitiesSection.tsx` falls back to **Football's description** (`"5v5 or 6v6 football showdowns"`), and locally `frontend/src/assets/football-turf.jpg` is byte-identical (`431K`) to `hero-arena.jpg` (a cricket pitch with stumps).
- **Empty / Contradictory Live Sections:** `/api/pricing` returns `[]` (so `#pricing` vanishes completely despite being linked in Navbar and Footer), while Tournaments and Gallery render large empty dashed placeholder boxes. Meanwhile `HeroSection` shows `5AM–12AM` (derived from `facilities.opening_hour=5, closing_hour=24`) while `ContactSection` and `FooterSection` show `Mon–Sun: 5:00 AM – 11:00 AM` from `site_settings.working_hours`.
- **Stranded Sub-Pages:** `MyBookings.tsx` (`/my-bookings`) renders **without `<Navbar />` or `<FooterSection />`**, has no desktop nav entry point, and clips its search placeholder text on `390px` mobile.

---

## 0. Codebase & Architecture Inventory

### 0.1 Frontend Stack (`frontend/package.json`)
- **Core:** React `18.3.1`, TypeScript `5.8.3`, Vite `5.4.19` (`@vitejs/plugin-react-swc`), `react-router-dom` `6.30.1`.
- **Styling & UI:** Tailwind CSS `3.4.17`, `tailwindcss-animate`, Shadcn/Radix UI primitives (`frontend/src/components/ui/*`), `lucide-react`, `framer-motion` `12.38.0`, `sonner`, `canvas-confetti`.
- **Data & Realtime:** `@tanstack/react-query` `5.83.0` (configured in `App.tsx`, though most pages fetch directly via `axios` in `useEffect`), `axios` (`frontend/src/lib/api.ts`), `socket.io-client` `4.8.3` (`frontend/src/hooks/useSocket.ts`).
- **Specialized Libraries:** `react-day-picker` `8.10.1`, `recharts` `3.8.1`, `html5-qrcode` `2.3.8`, `qrcode.react` `4.2.0`, `html-to-image` `1.11.13`, `@simplewebauthn/browser` `14.0.0`, `vite-plugin-pwa` `1.2.0`.

### 0.2 Route Map (`frontend/src/App.tsx`)
| Scope | Route | Component | Auth / Notes |
|---|---|---|---|
| Public | `/` | `Index.tsx` | 10 landing sections + `Navbar` + `WhatsAppFloat` |
| Public | `/book` | `BookingPage.tsx` | 5-step wizard (`facility` → `date` → `slot` → `details` → `confirm` → `pending_approval`) |
| Public | `/my-bookings` | `MyBookings.tsx` | Phone lookup + Loyalty Pass + QR Pass modal (missing Navbar/Footer) |
| Public | `/tournaments/:id` | `TournamentDetails.tsx` | Event detail + countdown + `TournamentRegistrationDialog` |
| Public | `/privacy` | `PrivacyPolicy.tsx` | Hardcoded `slate-950` theme, no Navbar/Footer |
| Public | `/terms` | `TermsOfService.tsx` | Hardcoded `slate-950` theme, no Navbar/Footer |
| Auth | `/admin/login` | `AdminLogin.tsx` | Password, 4-digit PIN, WebAuthn biometrics |
| Auth | `/admin/staff-login` | `StaffLogin.tsx` | Profile cards + 6-digit numeric PIN pad |
| Auth | `/admin/forgot-password` | `ForgotPassword.tsx` | Email reset request |
| Auth | `/reset-password` | `ResetPassword.tsx` | Password reset completion |
| Admin | `/admin/*` (23 routes) | `AdminLayout.tsx` + `pages/admin/*` | `ProtectedRoute` (`adminToken` JWT + `isAdmin` / `allowed_tabs` RBAC) |

### 0.3 Live API & Database Snapshot (Observed During Local Inspection)
- `GET /api/facilities`: Returns 3 active facilities — **Cricket** (`₹700`/`₹900` weekday, `₹700`/`₹1000` weekend, `physical_resource_id: 1`), **Football** (`₹700`/`₹900`, `₹700`/`₹1000`, `physical_resource_id: 1`), **Volleyball** (`₹700`/`₹900`, `₹900`/`₹1000`, `physical_resource_id: null`, `description: ""`).
- `GET /api/pricing`: Returns `[]`.
- `GET /api/gallery`: Returns `[]`.
- `GET /api/testimonials`: Returns `[]` (`show_testimonials: false`).
- `GET /api/tournaments/featured`: Returns `[]`.
- `GET /api/settings/contact`: Returns Koparde address (`Near Yashwant Bank, Kuditre Factory , Koparde`), `working_hours: "Mon–Sun: 5:00 AM – 11:00 AM"`, `google_rating: "4.6"`, `google_reviews_count: 35`, `loyalty_enabled: false`, `multi_hour_discount_per_hour: 100`, `show_location_map: true`.

---

## 1. Current UI Problems

### 1.1 Patterns Making the Site Look AI-Generated & Generic
1. **Cookie-Cutter Lovable/SaaS Section Anatomy:** Six consecutive landing sections (`HowItWorksSection`, `FacilitiesSection`, `FeaturesSection`, `GallerySection`, `FAQSection`, `ContactSection`) repeat the exact same centered stack: `rounded-full` uppercase badge (`bg-primary/10 text-primary border-primary/20`) → `Space Grotesk` heading with second half in `.text-gradient-turf` → centered gray subtitle → `rounded-2xl` bordered cards. There is zero editorial pacing, asymmetric grid variety, or data-led sports hierarchy.
2. **Synthetic "Neon Glow" Dark-Mode Clichés:**
   - `HeroSection.tsx` uses giant ambient blur circles (`bg-[#39FF14]/5 blur-[140px]`, `blur-[60px]` behind the image) and an unprompted `CursorGlow` (`CursorGlow.tsx`) trailing blurred orbs across every page—including `/admin/*` and `/book`!
   - Multiple components use `"box-shadow neon"` (`shadow-turf`, `shadow-turf-lg`, `glow-turf`) and `animate-pulse` / `animate-ping` dots simultaneously (Navbar status, Hero `"Bookings Live"`, Hero `"Open Now"`, WhatsApp float button, Admin footer `"Created by Harsh"`).
3. **Generic Stock Copy & Filler Phrases:**
   - Hero H1: `"Play Hard. Compete Better."` — completely generic; communicates neither **Shri Trimurti** nor **Koparde / Kolhapur** nor real turf specs (pitch size, floodlight lux, turf pile, hourly rates).
   - Overused AI phrases: `"World-Class Experience"`, `"Simple, Transparent Rates"`, `"Everything you need for an unforgettable match — from kickoff to the final boundary"`, `"Inside The Action"`, `"Arena Records"`, `"Epic Prize"`.
   - Placeholder names like `"e.g. Harshvardhan Patil"` appear in customer-facing forms (`BookingPage.tsx`, `TestimonialsSection.tsx`, `ContactSection.tsx`, `TournamentRegistrationDialog.tsx`), and `"Created by Harsh"` appears as a glowing badge in the public `FooterSection.tsx` and `AdminLayout.tsx`.
4. **AI-Generated Turf Imagery & Asset Duplication:**
   - `hero-arena.jpg`, `cricket-turf.jpg`, `hero-turf.jpg`, `turf-gallery-1.jpg`, and `turf-gallery-2.jpg` are synthetic AI renders showing two-story European stadium grandstands and indoor warehouses that do not represent a Koparde outdoor floodlit turf.
   - `frontend/src/assets/football-turf.jpg` (`431K`) is **the exact same file** as `hero-arena.jpg` (a cricket pitch with stumps!), while `hero-turf.jpg` (an actual football pitch) goes completely unused.
   - All 3 live facility photos from Cloudinary show the identical turf angle (`Football` and `Volleyball` look indistinguishable from `Cricket`).
   - `logo.png` (`609K` in `public/` & `src/assets/`) and `logo design, trimurti.png` (`29M` in repo root!) are oversized. In `Navbar.tsx`, the shield/crest logo is forced into a `w-9 h-9 rounded-full object-cover ring-2 ring-[#39FF14]/50`, clipping the emblem and showing a harsh white circular patch against dark backgrounds.
5. **Over-Animated Theme Toggle Gimmick:** `SportsThemeToggle.tsx` embeds a 217-line custom SVG soccer/tennis ball rolling across pitch markings with `ViewTransition` full-screen circular ripples. While playful, in a `32px` pill it reads visually noisy next to the club crest and clashes with the serious operational tone of `/admin`.

### 1.2 Brand, Visual & Contrast Inconsistencies
1. **Fragmented Brand Naming:**
   - Prompt / `vite.config.ts` (`short_name: 'STSA'`) / `docs/landing-page-analysis.md`: *Shri Trimurti Sports Arena*
   - `index.html`, `logo.png`, `AdminLogin.tsx`, `PrivacyPolicy.tsx`, `FooterSection.tsx`: *SHRI TRIMURTI FITNESS CLUB*
   - `Navbar.tsx`: *Shri Trimurti Fitness Club* (desktop) / *Trimurti Club* (mobile)
   - `PROJECT.md`: Header says *Akola, Maharashtra*, while `FooterSection.tsx` says *Kolhapur & Nearby Areas* and `index.html` / `site_settings` say *Koparde* (Kolhapur district).
2. **Three Competing Primary Greens & Poor Button Contrast:**
   - `index.css` defines `--primary: 142 76% 36%` (`#16a34a`) and `--accent: 84 80% 55%` (`#9ee82c`), and `.bg-gradient-turf` blends them with `text-primary-foreground` (**white `#ffffff`**). On the lime end of that gradient (`#9ee82c`), white text has **very low WCAG contrast** (visible on `"Book Now"` in Navbar and `"Sign In with Password"` on `AdminLogin`).
   - Meanwhile `HeroSection` uses raw `#39FF14` with **black** text, `BookingPage` mixes `#39FF14`, `emerald-500`, `emerald-400`, and `bg-gradient-turf`, and `WhatsAppFloat` uses `#25D366` with white text.
   - `logo.png` actually has a distinct palette — **warm gold/amber, crimson-orange arc, deep pitch green, and crisp white** — which is completely disconnected from the neon `#39FF14` UI palette.
3. **Hardcoded `zinc-*` / `slate-*` / `bg-black` Breaking Light Mode:**
   - `HeroSection.tsx` floating card is locked to `bg-black/75 border-white/15` even in Light mode.
   - `BookingPage.tsx` offer cards use hardcoded `bg-zinc-900/60`, `bg-zinc-800 text-zinc-200`, and `text-emerald-300` / `text-amber-300`, making text barely legible if a user switches to Light mode!
   - `MyBookings.tsx` loyalty card uses `from-zinc-900 via-card to-zinc-950` and `text-emerald-300` (`text-amber-400`), breaking light mode.
   - `PrivacyPolicy.tsx` and `TermsOfService.tsx` hardcode `bg-slate-950 text-slate-100` regardless of theme.
4. **Calendar `day_today` Collision (`calendar.tsx`):** `day_today: "bg-accent text-accent-foreground"` paints today's date in solid neon lime (`hsl(84 80% 55%)`), making it look **already selected** on Step 2 (`book-desktop-step2-viewport.png`).

### 1.3 Functional-UI, Copy & UX Bugs Observed
1. **Tablet `768px` Navbar Clipping (`Navbar.tsx`):** `md:flex` activates at `768px`, squeezing logo + full brand name + 6 links + 3 CTAs into 768px and pushing `"Contact"`, WhatsApp, theme toggle, and `"Book Now"` off the right edge.
2. **Mobile Floating WhatsApp Overlap (`WhatsAppFloat.tsx` + `HeroSection.tsx`):** At `390×844`, the floating WhatsApp pill sits directly on top of the `"Open Now"` badge inside the Hero showcase card, forcing `"OPEN NOW"` onto two lines. The pulsing white dot beside the white chat icon inside the green pill also looks like a broken dual-icon artifact.
3. **Volleyball Shows Football Copy (`FacilitiesSection.tsx`):** Lines 101–104 only check `f.facility_type === "cricket"` and default *all other sports* to the Football description. Because Volleyball has `description: ""` in DB, the live site advertises Volleyball with *"high-energy 5v5 or 6v6 football showdowns"*.
4. **Dead `#pricing` Anchor Link:** When `pricing_plans` is empty (`[]`), `PricingSection.tsx` returns `null`, yet `Navbar.tsx` and `FooterSection.tsx` still link to `/#pricing`.
5. **Working Hours Mismatch:** `HeroSection` computes `5AM–12AM` from `facilities` (`5` to `24`), while `ContactSection` and `FooterSection` render `Mon–Sun: 5:00 AM – 11:00 AM` from `site_settings.working_hours`.
6. **Stranded `/my-bookings` & Truncated Mobile Input (`MyBookings.tsx`):** No `Navbar` or `FooterSection`; no link in desktop `Navbar` or `FooterSection`; on `390px` mobile the `"Track"` button overlaps `"Enter your 10-digit ph..."` placeholder. Also, empty state CTA `"Book a Slot Now"` links to `/` instead of `/book`.
7. **Slot Selection Grammar & Ergonomics (`BookingPage.tsx`):**
   - Renders `"1 turfs available"` (unconditional plural `s`).
   - Step 3 dumps up to 19 slots into a flat ungrouped grid with no Morning/Afternoon/Evening/Night Lights grouping, no instant click-preview/summary before jumping to Step 4, and no persistent booking summary card across steps.
   - Step 5 (`confirm`) does not dynamically update the displayed price in the Final Receipt (`selectedSlotGroup?.price` is shown on line 1859 instead of `confirmedBooking?.total_amount` / post-discount payable if discounted!).
   - `AdminLogin.tsx` uses a generic `"S"` rounded square (`w-14 h-14`) instead of the brand mark and pre-populates `shritrimurtifitness@gmail.com` in the email field.
8. **Admin RBAC & Label Mismatches (`AdminLayout.tsx` & `AdminStaff.tsx`):**
   - `AdminLayout.tsx` imports `{ title } from "process"` (line 8, unused Node module in frontend code).
   - `AdminStaff.tsx` (`PERMISSION_GROUPS`) omits `/admin/gate`, `/admin/coupons`, `/admin/closures`, and `/admin/retention`, making it impossible for admin to grant staff access to those routes.
   - Sidebar has 22 items across 5 groups, labeling facilities `"Sports Events"` and keeping `"Live Tables"` (snooker/pool) visible even when the arena only has turf sports.

---

## 2. Proposed Visual Direction

Move away from the "neon-green dark SaaS template" toward a **Floodlit Turf & Club Heritage** design language that feels grounded in real Indian community sports infrastructure (inspired by Playo, Hudle, TurfTown, and modern stadium hospitality).

### 2.1 Brand Positioning & Naming Alignment
- Standardize public-facing copy and metadata around one consistent brand identity (recommended: **Shri Trimurti Sports Arena** with subtitle **Shri Trimurti Fitness Club • Koparde, Kolhapur**, or confirm the exact signage name used at the ground so logo, `<title>`, Navbar, and passes match 100%).
- Replace `"Created by Harsh"` public badges and personal sample placeholders (`"Harshvardhan Patil"`) with authentic venue-neutral defaults (e.g., `"e.g. Rohan Deshmukh"`).

### 2.2 Color System (Grounded, High-Contrast, Dual-Theme Safe)
Derived from **natural turf grass**, **night stadium floodlights**, and the **amber-gold crest** in `logo.png`:

| Token Role | Dark Mode ("Floodlit Night") | Light Mode ("Daylight Pitch") | Usage & Contrast Rationale |
|---|---|---|---|
| `--background` | `#0B100E` (`155 18% 5%`) | `#F6F7F4` (`80 15% 96%`) | Deep pitch slate / crisp chalk off-white (warmer, less sterile than `#0d1117`) |
| `--surface` / `--card` | `#121916` (`155 16% 8.5%`) | `#FFFFFF` (`0 0% 100%`) | Clean elevated cards with 1px structural borders (`#222D28` / `#E2E6DF`) |
| `--surface-elevated` | `#19231E` | `#EEF1EB` | Hover states, slot chips, summary bars |
| `--primary` (Turf Emerald) | `#16A34A` / `#22C55E` | `#15803D` | Primary CTAs, active tabs, selected slots (**solid fill, no lime gradient**, `>= 4.5:1` contrast with white or `#052E16` text) |
| `--accent` (Floodlight Gold) | `#F59E0B` (`38 92% 50%`) | `#D97706` | Tournaments, peak night-slot badges, Trimurti Coins, prize pools (ties directly to the gold in `logo.png`) |
| `--text-primary` | `#F3F6F4` | `#111814` | Primary headlines and body |
| `--text-muted` | `#94A39B` | `#55625B` | Secondary labels, timestamps (`>= 4.5:1` contrast) |
| `--status-open` / `booked` / `closed` | `#22C55E` / `#64748B` / `#EF4444` | `#15803D` / `#64748B` / `#DC2626` | Semantic slot & occupancy states |

**Eliminate:**
- Raw `#39FF14` neon green fills, `.glow-turf` / `.shadow-turf-lg` neon halos, `CursorGlow.tsx`, and `.bg-gradient-turf` buttons with white text on lime.
- Hardcoded `bg-zinc-900` / `bg-slate-950` classes inside components that support Light/Dark toggling.

### 2.3 Typography & Hierarchy
- **Display / Headings:** Keep `Space Grotesk` (or adopt `Plus Jakarta Sans` / `Outfit` + `Space Grotesk` with tighter tracking `-0.025em` and crisp weights `600`/`700`, avoiding `font-black` everywhere). Use **solid high-contrast ink** for H1/H2 instead of splitting every heading into `White + Green Gradient`.
- **Body / UI:** `Inter` with `tabular-nums` (`font-variant-numeric: tabular-nums`) on all prices (`₹700`), slot times (`6:00 PM – 7:00 PM`), timers, and analytics tables.
- **Mono:** `JetBrains Mono` or system mono strictly for Pass IDs (`#A1B2C3D4`), UTR numbers, and coupon codes.

### 2.4 Photography, Logo & Iconography Direction
- **Logo Treatment:** Export an optimized transparent PNG/WebP (`< 40KB`) of the crest without cropping it into a tiny `36px` circle; render the crest cleanly on a subtle pill/badge or use a clean simplified emblem mark at small sizes (`36–44px`) paired with the wordmark.
- **Authentic Photography:** Replace the 5 AI-rendered stock photos (`hero-arena.jpg`, `cricket-turf.jpg`, `hero-turf.jpg`, `turf-gallery-1/2`) and the duplicate `football-turf.jpg` with **real venue photographs** (wide dusk floodlight shot, box cricket netting & mat pitch, football goals & turf markings, dugout/parking). Until real Volleyball/Football photos are uploaded in Cloudinary, use sport-specific cropped/framed venue photos or distinct sport-tailored visual cards rather than repeating the identical file 3 times.
- **Section Pacing:** Break the repetitive "pill + centered H2 + card grid" pattern by alternating **full-bleed split hero**, **compact live quick-check bar**, **tabbed/editorial sport showcase**, **data-dense rate matrix**, and **tight FAQ + map strip**.

---

## 3. Information Architecture

### 3.1 Public Navigation & Site Map
```text
Top Navbar (Sticky, 64px–72px)
├── Brand Crest + Wordmark ("Shri Trimurti") ──► /
├── Primary Links (Desktop >= 1024px; Drawer < 1024px)
│   ├── Turf & Sports      ──► /#facilities
│   ├── Rates              ──► /#pricing
│   ├── Tournaments        ──► /#tournaments (only/always anchored)
│   ├── My Bookings        ──► /my-bookings  (exposed on desktop + mobile!)
│   └── Visit & Contact    ──► /#contact-section
└── Right Actions
    ├── Quick Call / WhatsApp icon (Mobile & Desktop)
    ├── Compact Sun/Moon Theme Toggle
    └── Primary CTA: "Book Turf" ──► /book
```

### 3.2 Landing Page (`/`) Section Flow (Target Scroll Height: ~3,800–4,500px vs current 8,242px)
1. **Hero + Instant Slot Finder Bar:** Real turf visual, clear local value proposition (`Koparde's Floodlit Cricket & Football Turf`), live open/closed status + operating hours, primary `"Book a Slot"` CTA, plus an **inline quick-booking bar** (`Sport` + `Date` → `"Check Live Slots"` navigating directly to `/book?facility=...&date=...`).
2. **Facilities & Live Turf Specs (`#facilities`):** Sport selector tabs or compact cards showing real sport-specific details (pitch type, shared-turf note for Cricket/Football, starting hourly rate from `/facilities`, opening hours, direct `"Book Cricket"` CTA).
3. **Rates & Packages (`#pricing`):** Always renders meaningfully — pulls `pricing_plans` if populated, **or automatically renders the live tariff matrix** (`Weekday Day`, `Weekday Night`, `Weekend Day`, `Weekend Night`, plus `Multi-Hour Discount`) directly from `/api/facilities` so `#pricing` is never dead or empty!
4. **Tournaments Strip (`#tournaments`):** Full-featured carousel when active tournaments exist; when `tournaments.length === 0`, collapse into a **compact single-row horizontal callout** (not a 350px empty dashed box).
5. **Arena Gallery & Amenities (`#gallery` / `#features`):** Compact 6-item verified amenity strip (only factual amenities confirmed by management) paired with the Cloudinary gallery grid (or a compact Instagram/visit prompt when `images.length === 0` rather than a giant empty box).
6. **Player Reviews (`#testimonials`) + FAQ (`#faq`):** Show Testimonials when enabled/populated; keep 5–6 crisp, collapsible FAQs (`max-w-3xl`).
7. **Location, Inquiry & Compact Footer (`#contact-section`):** Synchronized hours (`settingsService`), direct Call/WhatsApp/Directions buttons, interactive map, streamlined inquiry form, and clean footer including `My Bookings`, `Privacy`, `Terms`, and discreet `Staff / Admin` portal link if desired.

### 3.3 Booking & Player Self-Service IA
- **`/book` (Streamlined 4-Step Flow with Persistent Summary):**
  - Merge `Sport` + `Date` or make `Sport` a quick top selector when coming from `/book` without query params, OR keep `Sport → Date & Time Slot → Verify & Details → Pay & Entry Pass` with a **sticky right-hand (desktop) / bottom-bar (mobile) Booking Summary** showing Sport, Date, Time, Duration, and Live Total.
  - Omit the massive marketing `FooterSection` from `/book` (replace with a minimal support bar: `"Need help? Call / WhatsApp Desk"`).
- **`/my-bookings`:** Full `Navbar` + minimal footer, prominent phone lookup, loyalty wallet card (only if `loyalty_enabled`), and instant QR Gate Pass + Team Split actions on upcoming confirmed bookings.

### 3.4 Admin & Staff Console IA (`/admin/*`)
Consolidate the 22-link flat overload into **5 task-oriented domains** with role-appropriate defaults:
1. **Live Desk (Staff + Admin):** Dashboard (`/`), Live Gate (`/gate`), QR Check-In (`/scan`), Live Presence (`/presence`), Walk-in Table Stopwatch (`/tables` — auto-hidden or grouped under Operations if no `hourly` facilities are active).
2. **Bookings & Schedule:** Calendar (`/calendar`), All Bookings (`/bookings`), Daily Slots (`/slots`), Weekly Templates (`/schedules`), Closures & Blocks (`/closures`).
3. **Revenue & Growth:** Analytics & Weekly BI (`/analytics`), Finance & Expenses (`/finance`), Coupons & Offers (`/coupons`), Squad Retention (`/retention`), Ad & QR Studio (`/ads`).
4. **Venue Catalog:** Sports & Facilities (`/facilities` — renamed from *"Sports Events"*), Rate Cards (`/pricing`), Tournaments (`/tournaments`), Gallery (`/gallery`), Reviews (`/testimonials`).
5. **System & Access:** WhatsApp Logs (`/whatsapp-logs`), Staff & Permissions (`/staff`), Audit Logs (`/audit-logs`), Settings Hub (`/settings`).

---

## 4. Page-Wise Redesign Requirements

### 4.1 Landing Page (`/`, `Index.tsx`)
- **Reduce vertical bloat by ~50%** (from 8,242px desktop / 10,235px mobile to ~4,200px desktop) by tightening `py-20 lg:py-28` spacing (`py-12 lg:py-16`), collapsing empty states (`tournaments`, `gallery`), and merging `HowItWorksSection` into a sleek 3-pill strip inside the Hero or Booking entry instead of a full standalone section.
- Ensure **zero unverified amenity claims** (verify with venue owner whether Café, Changing Rooms, and Free Wi-Fi in `FeaturesSection.tsx` actually exist on-site).
- Sync rating source of truth (`google_rating` from `/settings/contact`) and working hours across Hero, Contact, and Footer.

### 4.2 Booking Wizard (`/book`, `BookingPage.tsx`)
- **Step 1 (Sport):** Display starting price (`From ₹700/hr`), operating hours, and a clear `"Shared Pitch"` indicator between Cricket & Football (`physical_resource_id`) so players understand availability. Show distinct sport visuals/icons.
- **Step 2 (Date):** Add 1-tap quick date pills (**Today**, **Tomorrow**, **This Sat**, **This Sun**) above the calendar; fix `day_today` styling (subtle ring/underline instead of solid green fill) so Today is visually distinct from Selected Date. Show active `bookingBlocks` inline on disabled dates.
- **Step 3 (Time Slot):**
  - Group slots into **Morning (5 AM–12 PM)**, **Afternoon (12 PM–4 PM)**, **Evening & Floodlit (4 PM–12 AM)** with Day vs. Night pricing clearly badged.
  - Fix `"1 turfs available"` → singular/plural `"1 turf open"` / `"2 tables open"`, or hide redundant `"1 turf available"` when `table_count === 1` and show `"Available"` / `"Booked"` / `"Tournament"` cleanly.
  - Clicking a slot should highlight it and reveal a sticky `"Continue with 6:00 PM – 7:00 PM (₹900) →"` bar (instead of abruptly teleporting to Step 4 on accidental tap, especially on mobile!).
- **Step 4 (Details & OTP):** Preserve Dual-Channel WhatsApp/Email OTP & Socket.IO `otp_verified` instant unlock; replace hardcoded `bg-zinc-*` with semantic tokens; show 4-box segmented OTP input (`input-otp` is already installed in `package.json`!).
- **Step 5 (Offers, Loyalty & Direct UPI Payment):**
  - Make all offer cards, coupon chips, and loyalty vault theme-aware (fix light mode contrast).
  - Show itemized breakdown (`Slot Price`, `Multi-Hour Discount`, `Coupon`, `Trimurti Coins`, `Final Payable`) cleanly above the dynamic UPI QR + copyable VPA + `"Open in UPI App"` deep link + UTR input.
- **Pending / Confirmed Pass (`pending_approval`):** Ensure the receipt table displays the **actual discounted `finalPayable` / `confirmedBooking.total_amount`** rather than raw `selectedSlotGroup?.price`. Keep the 15-minute lock reassurance, urgent call/WhatsApp bar, QR Gate Pass unlock via Socket.IO, PNG download (`html-to-image`), and `TeamSplitModal`.

### 4.3 My Bookings (`/my-bookings`, `MyBookings.tsx`)
- Wrap page in `<Navbar />` and a compact `<FooterSection />` (or minimal footer).
- Fix mobile phone search input so the `"Track"` button sits cleanly beside the input (`flex gap-2`) instead of `absolute right-2` overlapping placeholder text.
- Replace dark-only loyalty pass gradient (`from-zinc-900 via-card to-zinc-950`) with theme-safe surface tokens.
- Add **Team Split** button directly on upcoming confirmed `BookingCard` items alongside `"View QR Pass"`, and link empty state CTA to `/book` (not `/`).

### 4.4 Tournament Details & Registration (`/tournaments/:id`, `TournamentDetails.tsx`, `TournamentRegistrationDialog.tsx`)
- Add top padding `pt-24` so content clears the fixed `Navbar` cleanly on all screens; improve mobile spacing of the sticky registration sidebar (`lg:sticky lg:top-24`).
- Replace `"Epic Prize"` with `"Prize Pool"`; unify UPI payment box and OTP UI with the redesigned BookingPage components.

### 4.5 Legal & Utility Pages (`/privacy`, `/terms`, `/404`)
- Wrap `PrivacyPolicy.tsx`, `TermsOfService.tsx`, and `NotFound.tsx` with `<Navbar />` and `<FooterSection />` and migrate from hardcoded `bg-slate-950 text-slate-100` to semantic `bg-background text-foreground` tokens. Upgrade `NotFound.tsx` with direct links to Home, Book a Slot, and My Bookings.

### 4.6 Auth & Admin Console (`/admin/*`)
- **Login Pages (`AdminLogin.tsx`, `StaffLogin.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`):** Replace the generic `"S"` icon with the club crest; remove hardcoded default email value in `AdminLogin` (or keep only when `savedAdminEmail` exists in `localStorage`); remove `CursorGlow` on auth/admin routes; fix white-on-lime button contrast.
- **Admin Shell (`AdminLayout.tsx`):** Remove unused `import { title } from "process"`; replace `"Sports Events"` label with `"Sports & Facilities"`; add a global quick-action header bar (Quick `+ New Booking`, `QR Scan`, `Live Gate` shortcuts) and cleaner collapsible/grouped sidebar.
- **Admin Screens (`AdminDashboard`, `AdminBookings`, `AdminCalendar`, `AdminSlots`, `AdminAnalytics`, `AdminSettings`, `AdminStaff`):**
  - Unify table/card density, status badge colors (`confirmed`, `pending_verification`, `cancelled`, `rejected`, `completed`, `auto_verified`), and filter toolbars.
  - Sync `AdminStaff.tsx` `PERMISSION_GROUPS` with all routes in `AdminLayout.tsx` (`/admin/gate`, `/admin/coupons`, `/admin/closures`, `/admin/retention`).
  - Conditionally hide or de-emphasize `Live Tables` (`/admin/tables`) when no `pricing_model === "hourly"` facilities exist.

---

## 5. Component-Level Improvements

| Component | Current Issue | Redesign Specification |
|---|---|---|
| `Navbar.tsx` | Breaks at `768px` (`md:`); hides `My Bookings` from desktop; clips shield logo into tiny circle | Switch desktop nav breakpoint to `lg:flex` (`1024px`); show hamburger drawer on `<1024px`; add `"My Bookings"` to desktop nav; render unclipped logo mark; fix hash active state with `IntersectionObserver` or `location.hash` |
| `SportsThemeToggle.tsx` | 217-line busy animated soccer/tennis pitch widget; distracting in header & admin | Replace with a clean, crisp 2-state segmented pill or subtle `Sun`/`Moon` icon button with `aria-label` & tooltip (keep `ThemeProvider` logic intact) |
| `CursorGlow.tsx` | Renders blurred green orb following mouse on every route | **Remove** globally (adds GPU paint overhead and screams AI template) |
| `WhatsAppFloat.tsx` | Overlaps Hero `"Open Now"` badge on mobile; weird double-circle icon | Single crisp icon + optional `"WhatsApp"` label on desktop; offset cleanly (`bottom-4 right-4`) and ensure Hero bottom card clears it; hide or dock cleanly on `/book` step footer |
| `HeroSection.tsx` | Generic copy; neon blur blobs; hardcoded `"Cricket • Football"` ignoring Volleyball; light-mode dark card | Venue-specific headline, real photo with balanced dark scrim (`bg-gradient-to-t`), dynamic sport list from `/facilities`, inline Quick Book bar (`Sport` + `Date` → `/book`) |
| `FacilitiesSection.tsx` | Volleyball gets Football fallback text; duplicate photos; missing starting price | Sport-specific fallback copy map (`cricket`, `football`, `volleyball`, generic fallback); show starting hourly price & shared-pitch badge; remove generic Unsplash fallback |
| `PricingSection.tsx` | Returns `null` when DB `pricing_plans` is empty; mobile scroll math ignores gaps | Render facility tariff table from `/facilities` whenever `pricing_plans` is empty so `#pricing` always works; replace scroll-width math with `IntersectionObserver` |
| `UpcomingTournaments.tsx` & `GallerySection.tsx` | Huge empty dashed boxes when `[]` | Compact, single-row understated announcement strip when empty; clean masonry/carousel without broken `col-span-2` grid holes when populated |
| `ContactSection.tsx` & `FooterSection.tsx` | Duplicate `/settings/contact` fetch; stale `5AM–11AM` DB string; `"Created by Harsh"` badge | Share contact settings via React Query (`useQuery(['contact-settings'])` caching); fix hours display consistency; remove developer badge from public footer |
| `Calendar` (`ui/calendar.tsx`) | `day_today` uses `bg-accent` (neon lime), colliding with `day_selected` | Style `day_today` with subtle `border border-primary/50 font-bold text-primary` so only the user-selected date has solid fill |
| `TeamSplitModal.tsx` | Solid functional utility; minor polish needed | Keep all WhatsApp split & copy logic; align modal header/buttons with unified design tokens |

---

## 6. Responsive Design Strategy

### 6.1 Breakpoints & Layout Rules
- **Mobile (`360px – 767px`):**
  - Single-column layouts, minimum `16px` horizontal padding (`px-4`), `44px+` touch targets on all slot tiles, date pills, and buttons.
  - **Booking Wizard Sticky Bottom Bar:** On `/book` Step 3–5, pin a compact summary + primary action bar at the bottom (`sticky bottom-0` with `env(safe-area-inset-bottom)`) and avoid overlapping `WhatsAppFloat` by hiding `WhatsAppFloat` on `/book` (or moving support into the Booking header).
  - **Mobile Inputs:** Never place `absolute` submit buttons inside fixed-padding text inputs (`MyBookings.tsx`); stack or use `flex` with explicit button width.
- **Tablet (`768px – 1023px`, including iPad Portrait `768×1024`):**
  - **Critical Fix:** Keep mobile/tablet hamburger drawer active until `lg:` (`1024px`) so `Navbar` never overflows at `768px–960px`.
  - Use 2-column grids for Facilities, Amenities, and Booking Sport cards, and a 3-column slot grid in `/book`.
  - In `AdminLayout.tsx`, keep collapsible drawer sidebar on `<1024px` (`lg:static`), ensuring admin tables wrap in `overflow-x-auto` or switch to mobile card views cleanly.
- **Desktop (`>= 1024px`):**
  - Full horizontal `Navbar` with balanced spacing (`max-w-7xl`), 2-column split on `/book` (main interactive step on left 8 cols, sticky live Reservation Summary on right 4 cols), and persistent `240px–256px` sidebar on `/admin/*`.

---

## 7. Existing Functionality That Must Remain Unchanged

All business logic, API contracts, real-time sockets, and operational automations must remain **100% intact** during the redesign:
1. **Facility & Slot Engine:** `GET /api/facilities`, `GET /api/slots`, `GET /api/slots/flexible-options`, `GET /api/slots/booking-blocks`, JIT daily slot generation, `physical_resource_id` shared-ground locking, `:00` / `:30` start intervals, `60/90/120/180` min durations, and `multi_hour_discount_per_hour` calculation.
2. **Tournament & Closure Enforcement:** Full-day and daily-time-window tournament slot blocks (`is_full_day`, `daily_start_time`, `daily_end_time`), `arena_closures`, and `booking_blocks` date-range / indefinite pauses.
3. **Authentication & Verification Flows:**
   - Customer Dual-Channel OTP (`POST /api/bookings/send-otp`, `POST /api/bookings/verify-otp`, `POST /api/tournaments/send-otp`, `POST /api/tournaments/verify-otp`) + 1-tap WhatsApp deep link + Socket.IO `otp_verified` auto-unlock.
   - 30-day player `localStorage` persistence (`trimurti_player_name`, `trimurti_player_phone`, `trimurti_player_email`, `trimurti_player_last_active`).
   - Admin/Staff auth (`/auth/login`, `/auth/login-pin`, `/auth/login-staff-pin`, `/auth/webauthn/*` biometrics, sliding JWT renewal via `x-refresh-token`, `allowed_tabs` RBAC).
4. **Discounts, Loyalty & Direct UPI Payments:**
   - Public/private/first-time coupons (`GET /api/coupons/public-offers`, `GET /api/coupons/check-first-time`, `POST /api/coupons/validate`).
   - Trimurti Coins (`GET /api/loyalty/status/:phone`) + bidirectional stacking with ₹300 operational floor (`Math.max(300, basePrice - couponDiscount - coinsDiscount)`).
   - Direct UPI QR (static & dynamic amount-encoded QR), `upi://pay` deep link, UTR submission (`POST /api/bookings/submit-upi`), `requiresFullUtr` fallback, and Bank SMS auto-approval.
5. **Post-Booking Pass & Socket.IO Realtime Sync:**
   - `useSocket` listeners (`booking_updated`, `slot_updated`, `facility_updated`, `settings_updated`, `retention_updated`), 4s polling fallback on `pending_approval`, QR gate pass rendering (`QRCodeSVG`), `html-to-image` PNG download, and `TeamSplitModal`.
6. **Admin Operations:** All 23 `/admin/*` screens and endpoints — `LiveOccupancyPulse`, `AdminGate` hardware unlock, `StaffScanner` (`html5-qrcode`), `AdminTables` stopwatch billing, `AdminFinance` & CSV export, `AdminAnalytics` + Weekly BI synthesis, `AdminRetention`, `AdminAdStudio` + `BookingQrStudio`, `AdminCoupons` private whitelist, and `AdminSettings` (`Purge Test Data` & `RESET BOOKINGS` safeguard).

---

## 8. Implementation Phases

### Phase 1: Design Tokens, Brand Unification & Navigation Shell (Low Risk, High Impact)
- **Scope:** `frontend/index.html`, `frontend/tailwind.config.ts`, `frontend/src/index.css`, `frontend/src/components/ThemeProvider.tsx`, `Navbar.tsx`, `SportsThemeToggle.tsx`, `FooterSection.tsx`, `CursorGlow.tsx`, `WhatsAppFloat.tsx`, `vite.config.ts`.
- **Deliverables:**
  - Introduce the **Floodlit Night / Daylight Pitch** semantic token system (removing `#39FF14` / lime-gradient contrast issues and `lovable-tagger`).
  - Fix the `768px` tablet Navbar overflow by switching desktop nav to `lg:flex`; expose `My Bookings` in desktop nav and footer.
  - Unclip and optimize logo assets (`logo.png`); remove `CursorGlow`; simplify theme toggle; remove `"Created by Harsh"` public badges.
  - Introduce a shared React Query hook (`useContactSettings`) so Navbar, Hero, Contact, and Footer share one cached `/settings/contact` request.
- **Exit Criteria:** Zero clipped nav items across `360px`, `768px`, `1024px`, `1440px`; WCAG AA contrast (`>= 4.5:1`) on all buttons and badges in both Light and Dark mode.

### Phase 2: Landing Page Redesign & Content Integrity
- **Scope:** `frontend/src/pages/Index.tsx` and all `frontend/src/components/landing/*` components.
- **Deliverables:**
  - Redesign `HeroSection` with authentic Koparde copy, dynamic sport labels, and inline Quick Slot Finder (`Sport` + `Date` → `/book`).
  - Fix `FacilitiesSection` Volleyball fallback description, add starting hourly price & shared-pitch badge, and replace duplicate `football-turf.jpg` / AI renders with verified venue visuals.
  - Upgrade `PricingSection` to render a live tariff matrix from `/facilities` whenever `pricing_plans` is empty (`[]`), eliminating the dead `#pricing` link.
  - Condense `HowItWorks`, empty `UpcomingTournaments`, empty `GallerySection`, `FeaturesSection`, `FAQSection`, and `ContactSection` to reduce `/` height to ~4,000–4,500px.
- **Exit Criteria:** All anchor links resolve to visible content; zero overlapping floating buttons on mobile; verified working hours consistency.

### Phase 3: Booking Wizard, My Bookings & Tournament UX Overhaul
- **Scope:** `BookingPage.tsx`, `MyBookings.tsx`, `TournamentDetails.tsx`, `TournamentRegistrationDialog.tsx`, `PrivacyPolicy.tsx`, `TermsOfService.tsx`, `NotFound.tsx`, `components/ui/calendar.tsx`.
- **Deliverables:**
  - Add Desktop sticky Reservation Summary sidebar + Mobile sticky bottom bar on `/book`.
  - Upgrade Step 2 (`Calendar` `day_today` fix + Today/Tomorrow/Weekend quick pills) and Step 3 (Morning/Afternoon/Evening time-of-day grouping, Day/Night rate indicators, singular/plural copy fix, explicit slot confirmation bar).
  - Replace hardcoded `bg-zinc-*` / `bg-slate-950` classes with semantic tokens across Booking offers/loyalty, `MyBookings`, `PrivacyPolicy`, and `TermsOfService`.
  - Add `<Navbar />` and compact footer to `MyBookings`, fix mobile `"Track"` search input clipping, and fix post-discount total on the final receipt pass.
- **Exit Criteria:** Complete E2E booking test (Sport → Date → `:30` / `90min` slot → OTP → Coupon + Coins → UPI UTR → QR Pass + Team Split) works identically against existing backend endpoints in both Light and Dark modes.

### Phase 4: Auth & Admin Operations Console Refinement
- **Scope:** `AdminLogin.tsx`, `StaffLogin.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`, `AdminLayout.tsx`, `AdminStaff.tsx`, and key `pages/admin/*` views.
- **Deliverables:**
  - Brand-aligned login screens (club crest, no hardcoded personal email default, accessible button contrast).
  - Clean up `AdminLayout.tsx` (remove `import { title } from "process"`, rename `"Sports Events"` to `"Sports & Facilities"`, add quick header shortcuts, sync `AdminStaff.tsx` `PERMISSION_GROUPS` with all routes).
  - Standardize card padding, table headers, status pills, and mobile card fallbacks across `AdminDashboard`, `AdminBookings`, `AdminCalendar`, `AdminSlots`, `AdminAnalytics`, and `AdminSettings`.
- **Exit Criteria:** Admin login, staff 6-digit PIN login, RBAC route guards, and all operational actions (create manual booking, approve/reject, QR scan, gate unlock, purge check) pass cleanly.

---

## 9. Potential Regressions & Technical Risks

1. **Breaking `BookingPage.tsx` Coupled State (`1,968` lines):**
   - *Risk:* `BookingPage.tsx` currently holds 40+ `useState` hooks, Socket.IO listeners, `:00`/`:30` flexible slot logic, tournament hour-overlap checks, dual-channel OTP, coupon/coin math, and QR pass polling in one file. Refactoring UI carelessly could break `customRange` vs `slot_id` payloads or `requiresFullUtr` handling.
   - *Mitigation:* Extract pure UI step subcomponents (`BookingStepper`, `FacilityStep`, `DateStep`, `SlotGridStep`, `DetailsOtpStep`, `PaymentSummaryStep`, `BookingPassView`) **without altering payload shapes or API calls**, and keep a single typed booking state hook tested against `/api/slots/flexible-options` and `/api/bookings/submit-upi`.
2. **Light Mode Contrast Regressions on Overlaid Media:**
   - *Risk:* Switching dark-only `bg-zinc-900` cards to light tokens could reduce legibility over hero/tournament/facility photography.
   - *Mitigation:* Keep explicit dark gradient scrims (`bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white`) **only** on photo overlays, while using semantic `bg-card text-card-foreground` for all non-photo UI cards.
3. **PWA & Service Worker Stale Cache (`vite-plugin-pwa`):**
   - *Risk:* `registerType: 'autoUpdate'` precaches JS/CSS assets; during phased deployment, returning mobile users or staff tablets might load cached old CSS alongside new markup or miss manifest updates.
   - *Mitigation:* Verify Workbox cache-busting on build and test `start_url: '/admin'` PWA behavior after Phase 1 and Phase 4.
4. **Live Database Content Gaps Masking Redesign Quality:**
   - *Risk:* Even with the best UI, an empty `pricing_plans`, empty `gallery_images`, identical facility Cloudinary photos, and `"Mon–Sun: 5:00 AM – 11:00 AM"` in `site_settings` will hurt credibility in production.
   - *Mitigation:* Pair frontend fallbacks (e.g., `PricingSection` falling back to `/facilities` tariffs, sport-specific descriptions) with an explicit **pre-launch data checklist** in Admin Settings/Facilities/Gallery.
5. **Ad Studio PNG Export (`html-to-image` in `AdminAdStudio.tsx`) & Entry Pass Download (`#entry-pass` in `BookingPage.tsx`):**
   - *Risk:* Changing global fonts or CSS variables can affect `html-to-image` rendering if external web fonts or CSS custom properties fail to inline during DOM-to-PNG serialization.
   - *Mitigation:* Keep explicit fallback colors/fonts on `#entry-pass` and `AdminAdStudio` capture nodes and manually test PNG export after Phase 1 and Phase 3.
6. **Staff RBAC Lockout (`AdminLayout.tsx` vs `AdminStaff.tsx`):**
   - *Risk:* Renaming or regrouping admin routes could break `allowed_tabs` arrays already saved in PostgreSQL `users` rows for existing staff accounts.
   - *Mitigation:* **Do not change existing `/admin/*` route paths** (`/admin/facilities`, `/admin/tables`, etc.)—only update display labels in the sidebar and add the missing routes to `AdminStaff.tsx` `PERMISSION_GROUPS`.
