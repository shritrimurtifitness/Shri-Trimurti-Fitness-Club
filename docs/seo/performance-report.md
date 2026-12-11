# Frontend Performance & Core Web Vitals Report — Shri Trimurti Sports Arena

**Optimization Date:** December 11, 2026  
**Target Domain:** `https://shritrimurtifitnessclub.in/`  
**Test Environment (Lab):** Local production build (`dist/`) served via `vite preview` (`http://127.0.0.1`) and audited sequentially with Lighthouse + headless Chromium (`Mobile` default Moto G Power throttling & `Desktop` preset). Backend API server (`http://localhost:5000`) was not running during static preview audits, and live CrUX / RUM field telemetry is unavailable here.

---

## 1. Before vs. After Lab Benchmark Comparison

> All runs measured against production `vite build` + `prerender.mjs` output under isolated single-run conditions (no concurrent browser audits).

### Homepage (`/` — Mobile Lighthouse)
| Metric / Category | Baseline | After Optimization | Delta | Target |
| :--- | :---: | :---: | :---: | :---: |
| **Performance Score** | `65` | **`88`** | `+23` | `>= 90` *(see bottlenecks below)* |
| **Accessibility Score** | `87` | **`100`** | `+13` | `>= 90` |
| **Best Practices Score** | `73` | **`96`** | `+23` | `>= 90` |
| **SEO Score** | `100` | **`100`** | `0` | `100` |
| **First Contentful Paint (FCP)** | `1.6 s` | **`0.9 s`** *(Score 100)* | `-0.7 s` | `<= 1.8 s` |
| **Largest Contentful Paint (LCP)** | `7.1 s` | **`2.2 s`** *(Score 95)* | **`-4.9 s`** | **`<= 2.5 s` (Met)** |
| **Total Blocking Time (TBT)** | `400 ms` | `430 ms` *(Score 64)* | `+30 ms` | `<= 200 ms` |
| **Cumulative Layout Shift (CLS)** | `0` | **`0`** *(Score 100)* | `0` | **`<= 0.1` (Met)** |
| **Speed Index** | `3.8 s` | **`0.9 s`** *(Score 100)* | `-2.9 s` | `<= 3.4 s` |
| **Time to Interactive (TTI)** | `8.0 s` | **`4.0 s`** *(Score 87)* | `-4.0 s` | — |
| **Total Transfer Byte Weight** | `2,590 KiB` | **`457 KiB`** | **`-82.4%`** | — |

### Homepage (`/` — Desktop Lighthouse)
| Metric / Category | Baseline | After Optimization | Delta |
| :--- | :---: | :---: | :---: |
| **Performance Score** | `94` | **`97`** | `+3` |
| **Accessibility Score** | `87` | **`100`** | `+13` |
| **Best Practices Score** | `73` | **`96`** | `+23` |
| **SEO Score** | `100` | **`100`** | `0` |
| **FCP / LCP** | `0.6 s` / `1.5 s` | **`0.3 s` / `0.6 s`** | `-0.3 s` / `-0.9 s` |
| **Speed Index / TTI** | `1.3 s` / `1.6 s` | **`0.4 s` / `1.0 s`** | `-0.9 s` / `-0.6 s` |
| **TBT / CLS** | `60 ms` / `0.057` | `130 ms` / **`0.063`** | Within `<= 0.1` target |

### Booking Flow (`/book` — Mobile Lighthouse)
| Metric / Category | Baseline | After Optimization | Delta |
| :--- | :---: | :---: | :---: |
| **Performance Score** | `65` | **`73`** | `+8` |
| **Accessibility Score** | `96` | **`96`** | `0` |
| **Best Practices Score** | `73` | **`96`** | `+23` |
| **SEO Score** | `100` | **`100`** | `0` |
| **FCP / Speed Index** | `1.6 s` / `2.5 s` | **`0.9 s` / `1.0 s`** | `-0.7 s` / `-1.5 s` |
| **LCP / TBT / CLS** | `6.5 s` / `460 ms` / `0` | **`4.8 s` / `400 ms` / `0`** | `-1.7 s` LCP, `-60 ms` TBT |

*Note:* `/book` LCP in static preview waits on `/api/facilities` & `/api/slots` failure timeouts (`ERR_CONNECTION_REFUSED`) before mounting sport cards in [`SportSelector.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/booking/SportSelector.tsx).

---

## 2. Implemented Optimizations

### 2.1 Image & Media Delivery Optimization
- **Eliminated Oversized Navbar/Footer PNG (`-98.7%`):** Replaced `623,486`-byte `1024×1024` `logo.png` across [`Navbar.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/Navbar.tsx), [`FooterSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/FooterSection.tsx), [`AuthSplitShell.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/auth/AuthSplitShell.tsx), and [`AdminLayout.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/AdminLayout.tsx) with a resized `96×96` crisp WebP crest (`/media/logo-96.webp`, **`7,850` bytes**).
- **Responsive WebP Arena Photography:** Generated compressed responsive WebP variants inside `frontend/public/media/`:
  - Hero ground wide (`16:9`): `arena-koparde-wide-640.webp` (`33,026 B`), `-960.webp` (`89,290 B`), `-1440.webp` (`205,756 B`), plus JPEG fallback (`arena-koparde-wide-960.jpg`).
  - Pitch close-up (`4:3`): `arena-koparde-pitch-480.webp` (`40,314 B`), `-800.webp` (`117,916 B`), `-1200.webp` (`239,382 B`).
  - Vertical auth background: `arena-koparde-vertical-640.webp` (`80,934 B`).
- **Single Adaptive LCP Hero `<picture>` & Preload:** Consolidated mobile and desktop hero markup in [`HeroSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/HeroSection.tsx) into one responsive `<picture>` element (`width={1600} height={900}`, `fetchpriority="high"`, `loading="eager"`, `decoding="async"`), avoiding duplicate eager image nodes. Added route-scoped `<link rel="preload" as="image" type="image/webp" imagesrcset="..." imagesizes="100vw" fetchpriority="high" />` strictly on `/` via [`seo.ts`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/lib/seo.ts).
- **Pre-Render / Client URL Parity:** Moving optimized fallback assets under `/media/` ensures [`prerender.mjs`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/scripts/prerender.mjs) emits final production URLs cleanly in `dist/index.html` instead of unbuilt `/src/assets/...` paths, making LCP discoverable at byte 0 (`requestDiscoverable: true`).
- **Below-the-Fold Lazy Loading & Cloudinary Optimization:** Maintained `loading="lazy"` + `decoding="async"` + explicit dimensions on [`AboutSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/AboutSection.tsx), [`FacilitiesSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/FacilitiesSection.tsx), [`GallerySection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/GallerySection.tsx), [`TournamentDetails.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/pages/TournamentDetails.tsx), [`SportSelector.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/booking/SportSelector.tsx), and [`MyBookings.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/pages/MyBookings.tsx), alongside existing `optimizeCloudinaryUrl` / `getCloudinarySrcSet` (`f_auto,q_auto`) and the `IntersectionObserver` Google Maps facade in [`ContactSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/ContactSection.tsx).

### 2.2 JavaScript Bundle, Hydration & Execution Optimization
- **Entry Bundle Reduction (`-43.3%` uncompressed / `-41.7%` gzip):** Reduced `index-*.js` from `841.13 kB` (`247.12 kB` gzip) down to **`476.98 kB` (`144.10 kB` gzip)**, clearing Vite's 500 kB entry-chunk warning and isolating admin charts (`AreaChart` `386.19 kB`), QR scanner (`AdminScanner` `343.36 kB`), `framer-motion` (`124.08 kB`), `socket.io-client` (`42.06 kB`), and booking substeps from landing `/`.
- **Route & Sub-Step Code Splitting:**
  - Converted `BookingPage`, `MyBookings`, `TournamentDetails`, `PrivacyPolicy`, `TermsOfService`, and `NotFound` to `React.lazy()` in [`App.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/App.tsx) (`withRouteSuspense` per route so `/` `<Index />` hydrates cleanly without Suspense boundary mismatch).
  - Lazy-loaded [`PlayerDetailsStep`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/pages/BookingPage.tsx), [`PaymentStep`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/pages/BookingPage.tsx), and [`BookingConfirmationStep`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/pages/BookingPage.tsx) inside `BookingPage.tsx` so `qrcode.react` and `html-to-image` load only when a player advances to payment/gate pass.
  - Extracted the review modal dialog from [`TestimonialsSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/TestimonialsSection.tsx) into lazy [`WriteReviewModal.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/WriteReviewModal.tsx) (`@radix-ui/react-dialog` removed from `/` initial parse).
- **Removed `socket.io-client` Polling from Homepage:** Removed `useSocket` from [`useArenaData.ts`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/hooks/useArenaData.ts) (keeping real-time WebSockets intact inside `BookingPage`, `TournamentRegistrationDialog`, `AdminLayout`, and all `/admin/*` screens), setting `staleTime: 5 * 60_000` and `retry: 0` on landing queries.
- **Removed Unused External Script & Toast Overhead:** Removed `<script defer src="https://checkout.razorpay.com/v1/checkout.js">` from [`index.html`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/index.html) (unused in codebase — eliminated external network execution & `third-party-cookies` warning), moved `TooltipProvider` out of `App.tsx` into [`AdminLayout.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/AdminLayout.tsx), removed unused Radix `<Toaster />`, and deferred `<Sonner />` (`600ms` post-mount).
- **In-Place SSR Hydration (`hydrateRoot`):** Updated [`main.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/main.tsx) + [`ThemeProvider.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/ThemeProvider.tsx) + [`QuickBookingSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/QuickBookingSection.tsx) to hydrate pre-rendered `/` HTML in-place via `hydrateRoot` (`0` React `#418`/`#423` hydration errors verified), preserving the initial browser hero paint instead of replacing `<div id="root">`.

### 2.3 CSS, Font & Accessibility Improvements
- **Self-Hosted Variable WOFF2 Fonts (`-958 ms` render-blocking CSS eliminated):** Replaced external Google Fonts `<link rel="stylesheet">` in [`index.html`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/index.html) with local latin WOFF2 variable fonts (`/fonts/inter-latin.woff2` `48 KB`, `/fonts/space-grotesk-latin.woff2` `22 KB`) defined via `@font-face` with `font-display: swap` in [`index.css`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/index.css) and `<link rel="preload" as="font" type="font/woff2" crossorigin>`.
- **Accessibility & Contrast Fixes (`87 -> 100`):**
  - Replaced `opacity: 0` starting frame on `.animate-hero-enter` in `index.css` so initial LCP/FCP text never starts invisible.
  - Added `--primary-ink` / `.text-brand-ink` (`hsl(142 66% 58%)` dark, `hsl(143 58% 26%)` light) across dark-surface overlines & links ([PricingSection.tsx](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/PricingSection.tsx), [FeaturesSection.tsx](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/FeaturesSection.tsx), [FacilitiesSection.tsx](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/FacilitiesSection.tsx), [GallerySection.tsx](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/GallerySection.tsx), [TestimonialsSection.tsx](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/TestimonialsSection.tsx), [FAQSection.tsx](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/FAQSection.tsx), [ContactSection.tsx](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/ContactSection.tsx)) and darkened [`WhatsAppFloat.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/WhatsAppFloat.tsx) button background (`#1A733B`) to satisfy WCAG 2.2 AA contrast.
  - Added visible underline decoration on inline paragraph links in [`AboutSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/AboutSection.tsx) and fixed `<dl>`/`<dt>` semantics in [`HeroSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/HeroSection.tsx) (`<ul>`/`<li>`).

### 2.4 Network, Caching & Service Worker Configuration
- **Service Worker (`Workbox`) Fixes in [`vite.config.ts`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/vite.config.ts):**
  - Switched `injectRegister` to `'script-defer'` so `registerSW.js` is non-blocking.
  - **Removed** `NetworkFirst` runtime caching on `/api/.*` so live slot availability, reservations, payments, and authenticated admin responses are never served stale from Service Worker cache.
  - Scoped `globPatterns` / `globIgnores`, reducing precache weight from **`93 entries (4,287.28 KiB)` -> `13 entries (199.33 KiB)` (`-95.4%`)**.
- **Edge HTTP Cache Headers in [`vercel.json`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/vercel.json):**
  - Added `Cache-Control: public, max-age=31536000, immutable` on `/assets/(.*)`, `/fonts/(.*)`, and `/media/(.*)`.
  - Added explicit `Cache-Control: no-store, no-cache, must-revalidate` on `/api/(.*)`.

---

## 3. Functional & Compatibility Verification

- **Build, Pre-render & Tests:** `cd frontend && npx tsc --noEmit && npm run build && npm test` exited `0`; `prerender.mjs` generated `/`, `/book`, `/privacy`, `/terms`, `/404`; `vitest` passed `1/1` (`src/test/example.test.ts`).
- **Lint (`eslint` on modified files):** `0` errors or warnings in all newly written or modified code logic (exit `1` solely on pre-existing `no-explicit-any`, `no-empty`, and `@ts-ignore` rules in legacy booking/admin files).
- **Headless Chromium Verification (`390×844`):**
  - Verified `/`, `/book`, `/my-bookings`, and `/admin/login` load with `0` React hydration errors (`#418`/`#423`), `0` uncaught JS page errors, `0` horizontal overflow, WebP hero (`arena-koparde-wide-640.webp`) and navbar crest (`logo-96.webp`) rendered cleanly.
- **Preserved Workflows:** Booking/payment flows (`PaymentStep`, `BookingConfirmationStep`, `BookingPage` `useSocket`), authentication (`AdminLogin`, `StaffLogin`), Redis/API concurrency contracts, and all admin modules remain functionally untouched.

---

## 4. Remaining Bottlenecks & Unavailable Field Data

1. **Mobile TBT (`430 ms`) vs. 90+ Score:** Mobile Performance reached `88` (with `FCP 0.9 s`, `LCP 2.2 s`, `CLS 0`, `SI 0.9 s`). Under 4x mobile CPU throttling, synchronous client hydration of the full 12-section landing page still takes ~400 ms on the main thread; splitting below-the-fold sections with `React.lazy` would conflict with React 18 `renderToString` SSR pre-rendering unless migrated to streaming SSR, which was avoided to preserve static crawler HTML without architectural churn.
2. **Desktop `CLS` (`0.063`) in Offline Preview:** Remains safely below the `0.1` Core Web Vitals threshold, caused by [`FacilitiesSection.tsx`](file:///home/harshvardhan/My%20People/HARSH/freelancing/ShriTrimurtiFitness/frontend/src/components/landing/FacilitiesSection.tsx) collapsing its loading skeleton when `localhost:5000/api/facilities` refuses connection in offline preview. On live Vercel + Render deployments with active facility data, this collapse should not occur unless the API returns an empty array.
3. **Booking Page (`/book`) API Dependency:** In production, `/book` LCP (`4.8 s` offline) depends heavily on Render backend cold-start latency for `/api/facilities` and `/api/slots`.
4. **Real-User Field Data (Unavailable):** Chrome User Experience Report (**CrUX**) field metrics (real-user `LCP`, `INP`, `CLS` across Indian 4G devices) and live Vercel edge compression/cache headers (`br`/`gzip`, `Cache-Control`) cannot be measured from local `vite preview`; verify post-deploy in **PageSpeed Insights** (`https://pagespeed.web.dev/`) and **Google Search Console Core Web Vitals** once traffic accumulates.
