export const SITE_URL = "https://shritrimurtifitnessclub.in";
export const SITE_NAME = "Shri Trimurti Sports Arena";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.jpg`;
export const ARENA_MAP_URL = "https://www.google.com/maps?cid=9618995182126548358";
export const ARENA_LOGO_URL = `${SITE_URL}/android-chrome-512x512.png`;

export interface SeoConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  robots?: string;
  ogType?: "website" | "article";
  ogImage?: string;
  ogImageAlt?: string;
  preloadImage?: {
    href: string;
    imageSrcSet?: string;
    imageSizes?: string;
    type?: string;
  };
  schemas?: Record<string, unknown>[];
}

export const HOME_FAQS = [
  {
    question: "How do I book a Cricket, Football, or Volleyball slot?",
    answer:
      "Click Book Now, choose your sport, pick a date and slot (hourly or 90–180 minute duration), verify your mobile or email with a 4-digit OTP, and pay via UPI QR.",
  },
  {
    question: "What are the daily operating hours?",
    answer:
      "The turf operates daily from 5:00 AM to 12:00 AM with overhead LED floodlights for early morning and late-evening sessions.",
  },
  {
    question: "Is sports equipment provided at the venue?",
    answer:
      "Yes. Cricket bats, tennis balls, stumps, and footballs are available on-site, and players are welcome to bring their own gear. Metal spikes/studs are not permitted on synthetic turf.",
  },
  {
    question: "How does UPI verification and gate entry work?",
    answer:
      "Scan the booking UPI QR (0% gateway surcharge) and enter the last 4 digits of your UPI Ref ID. Once verified, your digital QR gate pass unlocks automatically on-screen and via WhatsApp.",
  },
  {
    question: "What is the policy for rain or rescheduling?",
    answer:
      "If heavy weather interrupts play or your squad needs to shift a confirmed slot in advance, reach out on WhatsApp or phone and the desk will move your session to an open slot.",
  },
  {
    question: "Is vehicle parking available at the ground?",
    answer:
      "Yes, dedicated on-site parking for both two-wheelers and four-wheelers is available right beside the turf.",
  },
] as const;

export const LOCAL_BUSINESS_SCHEMA: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@type": "SportsActivityLocation",
  "@id": `${SITE_URL}/#arena`,
  name: SITE_NAME,
  description:
    "Sports arena near Koparde, Kolhapur offering floodlit box cricket turf, 8-a-side football turf, and volleyball slots with online turf booking and direct UPI confirmation.",
  url: `${SITE_URL}/`,
  logo: ARENA_LOGO_URL,
  image: [DEFAULT_OG_IMAGE],
  telephone: "+919595153006",
  email: "shritrimurtifitness@gmail.com",
  priceRange: "₹700–₹1000/hr",
  sport: ["Cricket", "Football", "Volleyball"],
  address: {
    "@type": "PostalAddress",
    streetAddress: "Near Yashwant Bank, Kuditre Factory",
    addressLocality: "Koparde",
    addressRegion: "Maharashtra",
    addressCountry: "IN",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: 16.678912,
    longitude: 74.11225,
  },
  areaServed: [
    { "@type": "Place", name: "Koparde, Kolhapur, Maharashtra" },
    { "@type": "Place", name: "Kuditre Factory, Koparde, Maharashtra" },
    { "@type": "City", name: "Kolhapur" },
  ],
  hasMap: ARENA_MAP_URL,
  sameAs: [ARENA_MAP_URL],
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
      ],
      opens: "05:00",
      closes: "23:59",
    },
  ],
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Synthetic Turf Booking Slots",
    itemListElement: [
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Box Cricket Turf in Koparde",
          description: "Enclosed floodlit synthetic pitch for 6v6 to 8v8 box cricket and net practice.",
        },
        priceCurrency: "INR",
        priceSpecification: {
          "@type": "PriceSpecification",
          minPrice: 700,
          maxPrice: 1000,
          priceCurrency: "INR",
          unitText: "HOUR",
        },
      },
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "8-a-Side / 9-a-Side Football Turf in Koparde",
          description: "Synthetic football ground with goalposts and floodlights near Kolhapur.",
        },
        priceCurrency: "INR",
        priceSpecification: {
          "@type": "PriceSpecification",
          minPrice: 700,
          maxPrice: 1000,
          priceCurrency: "INR",
          unitText: "HOUR",
        },
      },
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Outdoor Volleyball Turf in Koparde",
          description: "Dedicated floodlit synthetic turf volleyball court for morning and evening team play.",
        },
        priceCurrency: "INR",
        priceSpecification: {
          "@type": "PriceSpecification",
          minPrice: 700,
          maxPrice: 1000,
          priceCurrency: "INR",
          unitText: "HOUR",
        },
      },
    ],
  },
};

export const WEBSITE_SCHEMA: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  publisher: {
    "@id": `${SITE_URL}/#arena`,
  },
};

export function buildBreadcrumbSchema(
  items: { name: string; path: string }[]
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: canonicalUrlFor(item.path),
    })),
  };
}

export const FAQ_SCHEMA: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: HOME_FAQS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export function canonicalUrlFor(path = "/"): string {
  const clean = path === "/" ? "/" : `/${path.replace(/^\/+|\/+$/g, "")}`;
  return `${SITE_URL}${clean}`;
}

export const STATIC_ROUTE_SEO = {
  home: {
    title: "Shri Trimurti Sports Arena | Cricket, Football & Volleyball Turf in Koparde",
    description:
      "Book floodlit Box Cricket, 8-a-side Football, and Volleyball turf slots near Kuditre Factory, Koparde, Kolhapur. Check live hourly availability and confirm directly via UPI.",
    canonicalPath: "/",
    robots: "index, follow",
    ogType: "website",
    ogImageAlt: "Shri Trimurti Sports Arena floodlit synthetic turf ground in Koparde, Kolhapur",
    preloadImage: {
      href: "/media/arena-koparde-wide-960.webp",
      imageSrcSet: "/media/arena-koparde-wide-640.webp 640w, /media/arena-koparde-wide-960.webp 960w, /media/arena-koparde-wide-1440.webp 1440w",
      imageSizes: "100vw",
      type: "image/webp",
    },
    schemas: [WEBSITE_SCHEMA, LOCAL_BUSINESS_SCHEMA, FAQ_SCHEMA],
  },
  book: {
    title: "Online Turf Booking in Koparde, Kolhapur | Cricket & Football — Shri Trimurti Sports Arena",
    description:
      "Online turf booking near Kolhapur for Box Cricket, 8-a-side Football, and Volleyball in Koparde. Check live hourly availability and lock slots with direct UPI.",
    canonicalPath: "/book",
    robots: "index, follow",
    ogType: "website",
    ogImageAlt: "Online turf booking at Shri Trimurti Sports Arena in Koparde, Kolhapur",
    schemas: [
      LOCAL_BUSINESS_SCHEMA,
      buildBreadcrumbSchema([
        { name: "Home", path: "/" },
        { name: "Book Turf Online", path: "/book" },
      ]),
    ],
  },
  privacy: {
    title: "Privacy Policy | Shri Trimurti Sports Arena",
    description:
      "Read how Shri Trimurti Sports Arena in Koparde handles player contact details, WhatsApp notifications, and UPI booking reference verification.",
    canonicalPath: "/privacy",
    robots: "index, follow",
    ogType: "website",
    schemas: [
      buildBreadcrumbSchema([
        { name: "Home", path: "/" },
        { name: "Privacy Policy", path: "/privacy" },
      ]),
    ],
  },
  terms: {
    title: "Terms of Service & Turf Rules | Shri Trimurti Sports Arena",
    description:
      "Review ground rules, non-metal turf footwear requirements, UPI slot verification, and rescheduling policies for Shri Trimurti Sports Arena in Koparde, Kolhapur.",
    canonicalPath: "/terms",
    robots: "index, follow",
    ogType: "website",
    schemas: [
      buildBreadcrumbSchema([
        { name: "Home", path: "/" },
        { name: "Terms of Service", path: "/terms" },
      ]),
    ],
  },
  myBookings: {
    title: "My Arena Bookings | Shri Trimurti Sports Arena",
    description: "View upcoming turf reservations and digital QR entry passes using your registered mobile number.",
    canonicalPath: "/my-bookings",
    robots: "noindex, nofollow",
    ogType: "website",
  },
  adminLogin: {
    title: "Admin Sign In | Shri Trimurti Sports Arena",
    description: "Administrator sign-in for Shri Trimurti Sports Arena venue management console.",
    canonicalPath: "/admin/login",
    robots: "noindex, nofollow",
  },
  staffLogin: {
    title: "Staff Portal Sign In | Shri Trimurti Sports Arena",
    description: "Staff PIN portal for gate verification and desk operations.",
    canonicalPath: "/admin/staff-login",
    robots: "noindex, nofollow",
  },
  forgotPassword: {
    title: "Reset Admin Password | Shri Trimurti Sports Arena",
    description: "Administrator password recovery page.",
    canonicalPath: "/admin/forgot-password",
    robots: "noindex, nofollow",
  },
  resetPassword: {
    title: "Create New Password | Shri Trimurti Sports Arena",
    description: "Administrator password reset completion page.",
    canonicalPath: "/reset-password",
    robots: "noindex, nofollow",
  },
  adminConsole: {
    title: "Arena Console | Shri Trimurti Sports Arena",
    description: "Venue management console for bookings, slots, pricing, and gate operations.",
    robots: "noindex, nofollow",
  },
  notFound: {
    title: "Page Not Found (404) | Shri Trimurti Sports Arena",
    description: "The requested page could not be found at Shri Trimurti Sports Arena.",
    robots: "noindex, nofollow",
  },
} satisfies Record<string, SeoConfig>;

export function buildTournamentSeo(tournament?: {
  id: string;
  name: string;
  sport_type?: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  entry_fee?: number | string;
  banner_image?: string;
  is_active?: boolean;
} | null): SeoConfig {
  if (!tournament) {
    return {
      title: "Tournament Not Found | Shri Trimurti Sports Arena",
      description: "This sports tournament is inactive or no longer accepting registrations.",
      robots: "noindex, nofollow",
    };
  }

  const canonicalPath = `/tournaments/${tournament.id}`;
  const sportLabel = tournament.sport_type
    ? `${tournament.sport_type.charAt(0).toUpperCase()}${tournament.sport_type.slice(1)}`
    : "Sports";

  const eventSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: tournament.name,
    sport: sportLabel,
    description:
      tournament.description ||
      `${sportLabel} tournament hosted at Shri Trimurti Sports Arena in Koparde, Kolhapur.`,
    url: canonicalUrlFor(canonicalPath),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: SITE_NAME,
      address: {
        "@type": "PostalAddress",
        streetAddress: "Near Yashwant Bank, Kuditre Factory",
        addressLocality: "Koparde",
        addressRegion: "Maharashtra",
        addressCountry: "IN",
      },
    },
    ...(tournament.start_date ? { startDate: tournament.start_date } : {}),
    ...(tournament.end_date ? { endDate: tournament.end_date } : {}),
    ...(tournament.banner_image ? { image: tournament.banner_image } : { image: DEFAULT_OG_IMAGE }),
    ...(tournament.entry_fee != null
      ? {
          offers: {
            "@type": "Offer",
            price: Number(tournament.entry_fee),
            priceCurrency: "INR",
            availability: "https://schema.org/InStock",
            url: canonicalUrlFor(canonicalPath),
          },
        }
      : {}),
  };

  return {
    title: `${tournament.name} | ${sportLabel} Tournament — Shri Trimurti Sports Arena`,
    description:
      (tournament.description || "").slice(0, 150) ||
      `Register your squad for ${tournament.name} (${sportLabel}) at Shri Trimurti Sports Arena in Koparde, Kolhapur.`,
    canonicalPath,
    robots: tournament.is_active === false ? "noindex, nofollow" : "index, follow",
    ogType: "article",
    ogImage: tournament.banner_image || DEFAULT_OG_IMAGE,
    ogImageAlt: tournament.name,
    schemas:
      tournament.is_active === false
        ? []
        : [
            eventSchema,
            buildBreadcrumbSchema([
              { name: "Home", path: "/" },
              { name: tournament.name, path: canonicalPath },
            ]),
          ],
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderSeoTagsHtml(config: SeoConfig): string {
  const robots = config.robots || "index, follow";
  const canonicalUrl = config.canonicalPath ? canonicalUrlFor(config.canonicalPath) : undefined;
  const ogImage = config.ogImage || DEFAULT_OG_IMAGE;
  const ogImageAlt = config.ogImageAlt || config.title;
  const ogType = config.ogType || "website";

  const tags: string[] = [
    `<title>${escapeHtml(config.title)}</title>`,
    `<meta name="description" content="${escapeHtml(config.description)}" />`,
    `<meta name="robots" content="${escapeHtml(robots)}" />`,
    ...(canonicalUrl ? [`<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`] : []),
    ...(config.preloadImage
      ? [
          `<link rel="preload" as="image" href="${escapeHtml(config.preloadImage.href)}"${
            config.preloadImage.type ? ` type="${escapeHtml(config.preloadImage.type)}"` : ""
          }${
            config.preloadImage.imageSrcSet
              ? ` imagesrcset="${escapeHtml(config.preloadImage.imageSrcSet)}"`
              : ""
          }${
            config.preloadImage.imageSizes
              ? ` imagesizes="${escapeHtml(config.preloadImage.imageSizes)}"`
              : ""
          } fetchpriority="high" />`,
        ]
      : []),
    `<meta property="og:type" content="${escapeHtml(ogType)}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    ...(canonicalUrl ? [`<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`] : []),
    `<meta property="og:title" content="${escapeHtml(config.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(config.description)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta property="og:image:secure_url" content="${escapeHtml(ogImage)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(config.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(config.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
  ];

  if (config.schemas && config.schemas.length > 0) {
    config.schemas.forEach((schema, idx) => {
      tags.push(
        `<script type="application/ld+json" data-seo-schema="schema-${idx}">${JSON.stringify(schema)}</script>`
      );
    });
  }

  return tags.join("\n  ");
}
