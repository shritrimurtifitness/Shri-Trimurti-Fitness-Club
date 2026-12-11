# Shri Trimurti Sports Arena — Design System Specification

**Version:** 1.0  
**Scope:** Foundational visual language, tokens, typography, layout grid, and reusable UI primitives for Shri Trimurti Sports Arena (Shri Trimurti Fitness Club, Koparde).  
**Related Audit:** [docs/redesign/ui-audit.md](./ui-audit.md)

---

## 1. Design Philosophy & Principles

This design system moves the platform away from generic dark-neon SaaS templates toward an **authentic, high-trust sports venue product** inspired by the editorial authority of **Nike/Adidas**, the booking clarity of **Playo/Hudle**, and the operational precision of **Linear/Stripe**.

1. **Booking-First Clarity:** Every visual decision serves fast turf discovery, unmistakable slot availability, and friction-free UPI confirmation. Decorative flourishes never compete with prices, times, or action buttons.
2. **Ground-Truth Sports Heritage:** Colors and surfaces derive from real floodlit synthetic turf, chalk pitch lines, and the existing club crest (Forest Green, Pitch Green, Gold, and Chalk Off-White)—never sci-fi cyan/neon blurs.
3. **High-Contrast Editorial Hierarchy:** Bold geometric headlines (`Space Grotesk`) in crisp solid ink paired with tabular, ultra-legible UI copy (`Inter`).
4. **Structural Restraint:** Crisp `1px` borders, subtle tonal elevation, disciplined corner radii (`6px`–`16px` max), and zero glassmorphism, neon halos, or cursor-trail gimmicks.
5. **Mobile-First Ergonomics:** Minimum `44px` touch targets for primary controls, `16px` base input font on mobile (preventing iOS zoom), and zero overlapping floating elements.

---

## 2. Color System

### 2.1 Brand Palette & Crest Compatibility
The existing crest ([logo.png](../../frontend/src/assets/logo.png)) features deep turf green, bright grass stripes, warm gold/amber trim, and white shield framing. The core brand palette harmonizes directly with the crest:

| Token Name | Hex | HSL (`--var`) | Role & Usage |
|---|---|---|---|
| **Forest Green** | `#102D20` | `153 48% 12%` | Deep club surface, dark brand banners, light-mode high-contrast ink/badges |
| **Pitch Green** | `#237A45` | `143 55% 31%` | Primary brand CTA fill (`--primary`), active selections, confirmed focus (`5.17:1` contrast with `#FFFFFF`) |
| **Athletic Lime** | `#C9F36B` | `79 85% 69%` | High-energy athletic highlight (`--lime`) used **strictly** with dark ink (`#102D20` / `#151A17`, `13.6:1` contrast) — never with white text |
| **Off-White** | `#F7F8F4` | `75 20% 96.5%` | Light mode primary canvas (`--background`), tactile chalk-white field backdrop |
| **Charcoal** | `#151A17` | `144 11% 9%` | Dark mode primary canvas (`--background`), deep neutral slate-charcoal |
| **Crest Gold** | `#D97706` / `#F59E0B` | `38 92% 50%` | Championship tournaments, prize pools, loyalty coins, and warning states |

> **Important Shadcn `--accent` Rule:** Radix/Shadcn primitives (`Button` `outline`/`ghost`, `SelectItem`, `DropdownMenuItem`, `Calendar` `day_today`) use `bg-accent` as a **hover/active surface**. Therefore `--accent` is mapped to a **neutral tinted surface** (`#232B26` in dark, `#EAECE6` in light) rather than bright lime, preventing garish lime flashes on menu hovers and calendar dates. Athletic Lime is exposed explicitly via `--lime` / `bg-lime text-lime-foreground`.

### 2.2 Theme Token Mapping (Dark Default & Light Mode)

#### Dark Mode ("Floodlit Night" — `:root`, `.dark`)
| CSS Variable | HSL Value | Resolved Hex (Approx.) | Usage |
|---|---|---|---|
| `--background` | `144 11% 9%` | `#151A17` | Page canvas (Charcoal) |
| `--foreground` | `80 14% 95%` | `#F2F4F0` | Primary body & heading text |
| `--card` | `146 12% 12%` | `#1B221E` | Cards, booking panels, tables |
| `--card-foreground` | `80 14% 95%` | `#F2F4F0` | Card text |
| `--popover` | `146 13% 14%` | `#1F2722` | Dialogs, dropdowns, tooltips |
| `--primary` | `143 55% 31%` | `#237A45` | Primary buttons & selected states (Pitch Green) |
| `--primary-foreground` | `0 0% 100%` | `#FFFFFF` | Text on Pitch Green (`5.17:1` AA) |
| `--secondary` | `147 11% 17%` | `#27302B` | Secondary buttons, segmented tracks |
| `--secondary-foreground` | `80 14% 92%` | `#EAECE7` | Text on secondary surfaces |
| `--muted` | `146 10% 15%` | `#222A26` | Subtle wells, table headers, skeletons |
| `--muted-foreground` | `145 8% 63%` | `#99A59E` | Captions, metadata, placeholders (`> 5.5:1` on card) |
| `--accent` | `148 12% 19%` | `#2B3630` | Hover states in menus, selects, ghost buttons |
| `--accent-foreground` | `80 14% 96%` | `#F4F6F2` | Text on neutral hover surface |
| `--border` | `146 10% 21%` | `#303A34` | Hairline 1px borders (`--input` matches) |
| `--ring` | `143 55% 42%` | `#30A65E` | Keyboard focus ring |

#### Light Mode ("Daylight Pitch" — `.light`)
| CSS Variable | HSL Value | Resolved Hex (Approx.) | Usage |
|---|---|---|---|
| `--background` | `75 20% 96.5%` | `#F7F8F4` | Page canvas (Off-White) |
| `--foreground` | `144 11% 9%` | `#151A17` | Primary ink (Charcoal) |
| `--card` | `0 0% 100%` | `#FFFFFF` | Elevated crisp white cards |
| `--card-foreground` | `144 11% 9%` | `#151A17` | Card text |
| `--popover` | `0 0% 100%` | `#FFFFFF` | Dialogs, dropdowns, tooltips |
| `--primary` | `143 55% 31%` | `#237A45` | Primary CTA fill (Pitch Green) |
| `--primary-foreground` | `0 0% 100%` | `#FFFFFF` | Text on Pitch Green (`5.17:1` AA) |
| `--secondary` | `80 12% 91%` | `#E8EAE4` | Secondary pills & surfaces |
| `--secondary-foreground` | `153 48% 12%` | `#102D20` | Text on secondary surfaces (Forest Green) |
| `--muted` | `80 12% 93%` | `#ECEEE8` | Table header tint, skeletons |
| `--muted-foreground` | `146 8% 38%` | `#5A6760` | Subtitles & secondary metadata (`> 5.5:1` on white) |
| `--accent` | `80 14% 90%` | `#E5E8E0` | Hover states in menus, selects, ghost buttons |
| `--accent-foreground` | `144 11% 9%` | `#151A17` | Text on neutral hover surface |
| `--border` | `82 10% 85%` | `#D7DBD2` | Structural 1px borders |
| `--ring` | `143 55% 31%` | `#237A45` | Keyboard focus ring |

### 2.3 Semantic Status Colors
| Semantic Role | Token | Dark Mode | Light Mode | Usage |
|---|---|---|---|---|
| **Success** | `--success` | `142 69% 45%` (`#22C55E`) | `142 72% 29%` (`#15803D`) | Confirmed bookings, open slots, Bank SMS verified |
| **Warning** | `--warning` | `38 92% 55%` (`#F59E0B`) | `32 95% 40%` (`#C26D06`) | Pending verification, 15-min hold, tournaments, booked soon |
| **Error** | `--destructive` | `0 72% 54%` (`#DC3B3B`) | `0 74% 46%` (`#CC1F1F`) | Slot unavailable/closed, validation errors, cancellations |
| **Info** | `--info` | `199 89% 56%` (`#2BB8F4`) | `201 90% 36%` (`#0977B0`) | Online booking tags, system notices, Google reviews |

---

## 3. Typography Scale & Font Families

Strictly **two** Google Font families are loaded (via `<link>` in `frontend/index.html` for non-blocking render), paired with the native system monospace stack for codes and IDs:

1. **Display & Headings — `Space Grotesk` (`font-heading`, weights `500, 600, 700`):**
   - Used for page titles, section headers, sport names, metric KPIs, and hero callouts.
   - Tight negative tracking (`-0.025em` to `-0.03em`) and disciplined line-heights (`1.05`–`1.2`).
   - Rendered in solid high-contrast ink (`text-foreground`)—avoid gradient-clipped text on long headings.
2. **UI & Body — `Inter` (`font-sans`, weights `400, 500, 600, 700`):**
   - Used for navigation, form inputs, booking slot labels, descriptions, tables, and buttons.
   - Enable `font-variant-numeric: tabular-nums` (`tabular-nums`) on all prices (`₹700`), time ranges (`06:00 PM – 07:00 PM`), countdowns, and analytics columns.
3. **Code / Reference IDs — System Monospace (`font-mono`):**
   - `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` (zero external font weight). Used strictly for Pass IDs, UPI VPAs, UTR numbers, and coupon codes.

### Type Scale
| Token / Role | Desktop Size | Mobile Size | Line Height | Weight | Tracking |
|---|---|---|---|---|---|
| `display` (Hero H1) | `3.5rem` (`56px`) | `2.25rem` (`36px`) | `1.06` | `700` | `-0.03em` |
| `h1` (Page Title) | `2.5rem` (`40px`) | `1.875rem` (`30px`) | `1.12` | `700` | `-0.025em` |
| `h2` (Section Title) | `2rem` (`32px`) | `1.5rem` (`24px`) | `1.18` | `700` | `-0.02em` |
| `h3` (Card / Group Title) | `1.375rem` (`22px`) | `1.125rem` (`18px`) | `1.25` | `600` | `-0.015em` |
| `h4` (Subhead / Widget) | `1.0625rem` (`17px`) | `1rem` (`16px`) | `1.35` | `600` | `-0.01em` |
| `body-lg` (Lead Copy) | `1.125rem` (`18px`) | `1rem` (`16px`) | `1.6` | `400` | `0` |
| `body` (Standard UI) | `0.9375rem` (`15px`) | `0.9375rem` (`15px`) | `1.55` | `400` | `0` |
| `sm` (Table / Card Meta) | `0.875rem` (`14px`) | `0.875rem` (`14px`) | `1.45` | `400–500` | `0` |
| `xs` (Labels / Badges) | `0.75rem` (`12px`) | `0.75rem` (`12px`) | `1.35` | `500–600` | `+0.01em` |
| `overline` (Eyebrow) | `0.6875rem` (`11px`) | `0.6875rem` (`11px`) | `1.2` | `600` | `+0.08em` uppercase |

---

## 4. Responsive Spacing, Containers & Grid System

### 4.1 Spacing Rhythm (`4px` Base Grid)
| Usage | Mobile (`< 768px`) | Tablet (`768px–1023px`) | Desktop (`>= 1024px`) |
|---|---|---|---|
| **Page Horizontal Gutter** | `16px` (`px-4`) | `24px` (`px-6`) | `32px` (`px-8`) |
| **Section Vertical Padding** | `48px` (`py-12`) | `64px` (`py-16`) | `80px` (`py-20`) |
| **Section Header → Content** | `24px` (`mb-6`) | `32px` (`mb-8`) | `40px` (`mb-10`) |
| **Card Internal Padding** | `16px` (`p-4`) | `20px` (`p-5`) | `24px` (`p-6`) |
| **Grid Gap** | `12px–16px` (`gap-3`–`gap-4`) | `16px–20px` (`gap-4`–`gap-5`) | `24px` (`gap-6`) |
| **Admin Main Content Padding** | `16px` (`p-4`) | `24px` (`p-6`) | `28px–32px` (`p-7`/`p-8`) |

### 4.2 Container Widths & Grid Layouts
- **Standard Marketing / App Container (`max-w-7xl`, `1280px`):** Hero, Facilities, Gallery, Footer, and Admin workspace shell.
- **Focused Booking & Pricing Container (`max-w-5xl`, `1024px`):** `/book` two-column wizard (`8 cols` main step + `4 cols` sticky summary on `lg:`) and 3-column Pricing grid.
- **Reading / FAQ Container (`max-w-3xl`, `768px`):** FAQ accordion, Legal pages (`/privacy`, `/terms`), `/my-bookings`.
- **Auth & Narrow Modals (`max-w-md`, `448px`):** `/admin/login`, `/admin/staff-login`, checkout/OTP cards.
- **Responsive Breakpoints:**
  - `sm` (`640px`): Dual-column form fields, horizontal CTA rows.
  - `md` (`768px`): 2-column facility/pricing grids, 3-column slot grids. *(Note: Top `Navbar` keeps hamburger drawer through `md` and expands to full horizontal nav at `lg` (`1024px`) to prevent 768px clipping.)*
  - `lg` (`1024px`): Full desktop nav, split booking layout, persistent Admin sidebar (`256px`).
  - `xl` (`1280px`): 4-column KPI/occupancy grids and full-bleed editorial media framing.

---

## 5. Border Radius Standards

Inflated `rounded-3xl` / `rounded-[2.5rem]` SaaS bubbles are retired in favor of crisp architectural corners (`--radius: 0.5rem` / `8px`):

| Token | Value | Applied Components |
|---|---|---|
| `rounded-sm` | `6px` | Compact badges, checkboxes, table row pills, OTP boxes |
| `rounded-md` | `8px` | Buttons, inputs, select triggers, tooltips, calendar days |
| `rounded-lg` | `12px` | Standard cards, slot tiles, alerts, dropdown menus, admin widgets |
| `rounded-xl` | `16px` | Hero photography frame, modals/dialogs, feature containers (**hard ceiling**) |
| `rounded-full` | `9999px` | Avatars, live indicator dots, circular icon buttons, compact filter chips |

---

## 6. Component Standards

### 6.1 Button Variants (`components/ui/button.tsx`)
| Variant | Visual Style | Intended Usage |
|---|---|---|
| `default` | Pitch Green (`#237A45`) fill, `#FFFFFF` text | Primary booking, submit, and confirmation CTAs |
| `athletic` | Athletic Lime (`#C9F36B`) fill, Forest Green (`#102D20`) bold text | High-priority hero or dark-surface conversion CTAs |
| `forest` | Forest Green (`#102D20`) fill, `#FFFFFF` text | Brand-anchored secondary CTAs in Light mode |
| `secondary` | Muted surface (`--secondary`), `--secondary-foreground` | Alternative actions, back/cancel steps |
| `outline` | `1px` border `--border`, transparent bg, neutral `--accent` hover | Filters, quick actions, utility triggers |
| `ghost` | Transparent, subtle `--accent` hover | Icon triggers, table row actions, nav links |
| `destructive` | Semantic error fill (`--destructive`), white text | Cancel booking, purge/delete confirmations |
| `link` | Underline on hover, `text-primary` | Inline text links |

**Sizes:** `xs` (`h-8 px-2.5 text-xs`), `sm` (`h-9 px-3 text-sm`), `default` (`h-10 px-4 text-sm`), `lg` (`h-11 px-6 text-base`), `xl` (`h-12 px-8 text-base font-semibold`), `icon` (`h-10 w-10`). On mobile, primary CTAs use `min-h-[44px]` (`lg` or `xl`).

### 6.2 Input Fields & Form Controls
- **Inputs & Textareas (`input.tsx`, `textarea.tsx`):** `h-10` (`40px`, `h-11` for mobile search/checkout), `rounded-md` (`8px`), `1px solid --input`, crisp `focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-primary`. Use `text-base md:text-sm` so mobile Safari does not auto-zoom on focus.
- **Validation:** Invalid fields set `aria-invalid="true"` (automatically applying `border-destructive focus-visible:ring-destructive/30`) paired with a concise `12px` error message below.
- **Calendar (`calendar.tsx`):** `day_selected` uses solid `bg-primary text-primary-foreground`; `day_today` uses a subtle `border border-primary/60 text-primary font-semibold` outline so Today is never mistaken for Selected.

### 6.3 Navigation Components
- **Public Navbar:** Sticky `h-16 lg:h-[72px]`, opaque/high-opacity surface (`bg-background/95 border-b border-border`), unclipped club crest (`36–40px` height, `object-contain`), <= 5 top-level links (`Turf & Sports`, `Rates`, `Tournaments`, `My Bookings`, `Visit`), desktop layout only at `lg:` (`>=1024px`).
- **Admin Sidebar:** Fixed `256px` on `lg:`, slide-over sheet on `<1024px`, `4px`-radius active left rail or subtle `bg-primary/10 text-primary` highlight, clean grouped sections without developer promotional badges.
- **Tabs (`tabs.tsx`):** Segmented control (`bg-muted p-1 rounded-lg`) with active crisp card lift (`bg-card text-foreground shadow-xs`).

### 6.4 Cards & Surface Styles (`card.tsx`, `surface.tsx`, `stat-card.tsx`)
- **Standard Card:** `bg-card border border-border rounded-xl` with `shadow-xs` (`0 1px 2px rgba(0,0,0,0.06)` in light, flat border in dark).
- **Interactive Card (e.g., Slot / Sport Tile):** Transitions `border-color` to `border-primary/50` on hover—no multi-layer neon box-shadows or `scale(1.05)` layout shifts.
- **Media Overlays:** When text sits on turf photography, enforce a directional dark scrim (`linear-gradient(to top, rgba(16,45,32,0.92), rgba(21,26,23,0.4), transparent)`) and `text-white` regardless of Light/Dark theme.

### 6.5 Dialogs, Dropdowns & Tooltips
- **Dialogs (`dialog.tsx`):** `rounded-xl` (`16px`) container, `border-border`, `bg-card`, `bg-black/60 backdrop-blur-[2px]` overlay, max-height `90dvh` with internal scroll for mobile keyboards.
- **Dropdowns & Selects (`dropdown-menu.tsx`, `select.tsx`):** `rounded-lg` (`12px`), `p-1`, `bg-popover`, `shadow-lg`, neutral `focus:bg-accent` item highlight.
- **Tooltips (`tooltip.tsx`):** `rounded-md` (`8px`), `px-2.5 py-1.5 text-xs`, concise hint text only (never critical information).

### 6.6 Loading, Empty & Error States (`state-feedback.tsx`, `skeleton.tsx`, `alert.tsx`)
- **Loading (`LoadingState` / `Skeleton`):** Prefer layout-matched `Skeleton` placeholders over centered spinners on content feeds; reserve `Loader2` spinners for inline button submission states.
- **Empty (`EmptyState`):** Clean bordered card (`bg-card border border-border rounded-xl p-8 text-center`) with a single muted icon (`w-10 h-10`), concise title, 1-line explanation, and optional primary action button. **Never** render giant dashed placeholder boxes for missing marketing sections.
- **Error (`ErrorState` / `Alert`):** Semantic `role="alert"` banner or card with `destructive` border tint, human-readable message, and a `"Try Again"` retry button.

### 6.7 Iconography Standards
- **Library:** Exclusively `lucide-react` across all UI chrome (no raw emojis inside buttons, status pills, or card headings—reserve emojis strictly for WhatsApp message templates).
- **Stroke & Sizing:** Default `strokeWidth={1.75}` (`2` at `14px`–`16px`). Standard sizes: `14px` (`w-3.5 h-3.5`) inside badges/small buttons, `16px` (`w-4 h-4`) in inputs/buttons/nav, `20px` (`w-5 h-5`) in card headers, `24px` (`w-6 h-6`) in empty states.

---

## 7. Animation & Interaction Guidelines

- **Purposeful Motion Only:** Transitions exist to clarify state changes (tab switches, accordion expand, dialog enter, step progression) — **not** continuous floating/pulsing loops.
- **Timing & Curves:**
  - Micro-interactions (hover, focus, button press): `150ms cubic-bezier(0.22, 1, 0.36, 1)`.
  - Drawers, dialogs, step transitions: `200ms–240ms cubic-bezier(0.22, 1, 0.36, 1)`.
- **Strictly Prohibited:**
  - Mouse-trailing blur orbs (`CursorGlow`).
  - Continuous `animate-ping` / `animate-pulse` on static badges or footer signatures (only one subtle live indicator dot is permitted for genuinely real-time status like `LiveOccupancyPulse` or active open status).
  - Full-page scroll-reveal delays (`delay: i * 0.12`) that make fast scrollers wait for content to fade in.
- **Reduced Motion:** Global `@media (prefers-reduced-motion: reduce)` rule disables non-essential transitions and animations.

---

## 8. Accessibility Standards (WCAG 2.1 AA)

1. **Contrast Ratios:** Normal text `>= 4.5:1`; large text (`>= 18px` bold or `>= 24px`) and UI borders/icons `>= 3:1`. Verified pairings: `#FFFFFF` on `#237A45` (`5.17:1`), `#102D20` on `#C9F36B` (`12.2:1`), `#151A17` on `#F7F8F4` (`16.7:1`), `#F2F4F0` on `#151A17` (`16.1:1`).
2. **Keyboard & Focus:** Every interactive element uses `:focus-visible` with a `2px` high-contrast ring (`ring-ring ring-offset-2`). All dialogs trap focus via Radix UI and dismiss with `Escape`.
3. **Touch Targets:** Interactive controls on mobile (`< 768px`) maintain at least `40×40px` (`44×44px` for primary actions and slot buttons).
4. **Semantics & Screen Readers:** Proper `<h1>`–`<h3>` nesting per page, explicit `<label htmlFor>` associations, `aria-label` on icon-only buttons, and `role="status"` / `role="alert"` on dynamic booking status and error regions.
