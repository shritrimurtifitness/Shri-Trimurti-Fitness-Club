import { Link } from "react-router-dom";
import { MapPin, Phone, Mail, Clock, MessageCircle } from "lucide-react";
import { useContactSettings, useFacilities, deriveArenaHours } from "@/hooks/useArenaData";
import { trackEvent } from "@/lib/analytics";

const FacebookIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M22 12a10 10 0 1 0-11.6 9.9v-7H8v-3h2.4V9.4c0-2.4 1.4-3.7 3.6-3.7 1 0 2.1.2 2.1.2v2.3h-1.2c-1.2 0-1.5.7-1.5 1.5V12h2.6l-.4 3h-2.2v7A10 10 0 0 0 22 12Z" />
  </svg>
);

const InstagramIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
  </svg>
);

const TwitterIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M18.244 2H21l-6.52 7.45L22 22h-6.79l-4.78-6.17L4.8 22H2l7.05-8.05L2 2h6.91l4.32 5.71L18.244 2Zm-2.38 18h1.83L8.27 4H6.32l9.544 16Z" />
  </svg>
);

export default function FooterSection() {
  const { data: settings } = useContactSettings();
  const { data: facilities = [] } = useFacilities();

  const rawAddress = (settings?.address || "Near Yashwant Bank, Kuditre Factory, Koparde").trim();
  const address = /kolhapur/i.test(rawAddress) ? rawAddress : `${rawAddress}, Kolhapur`;
  const googleMapsUrl =
    settings?.google_maps_url || "https://www.google.com/maps?cid=9618995182126548358";
  const phone = settings?.phone || "+91 9595153006";
  const email = settings?.email || "shritrimurtifitness@gmail.com";
  const hours = deriveArenaHours(facilities, settings);
  const cleanPhone = phone.replace(/[^0-9]/g, "") || "919595153006";

  const socials = [
    { icon: FacebookIcon, url: settings?.facebook_url, label: "Facebook" },
    { icon: InstagramIcon, url: settings?.instagram_url, label: "Instagram" },
    { icon: TwitterIcon, url: settings?.twitter_url, label: "Twitter" },
  ].filter((s) => s.url);

  const sportsLinks =
    facilities.length > 0
      ? facilities.map((f) => ({
          name: `${f.name} Turf`,
          path: `/book?facility=${f.facility_type}`,
        }))
      : [
          { name: "Cricket Turf", path: "/book?facility=cricket" },
          { name: "Football Turf", path: "/book?facility=football" },
        ];

  return (
    <footer id="footer" className="bg-[#101512] text-white border-t border-white/10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 mb-10">
          {/* Brand */}
          <div className="col-span-2 lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src="/media/logo-96.webp"
                alt="Shri Trimurti Sports Arena crest"
                width={40}
                height={40}
                loading="lazy"
                decoding="async"
                className="h-10 w-10 object-contain shrink-0"
              />
              <div>
                <p className="font-heading text-base font-bold text-white leading-tight">
                  Shri Trimurti Sports Arena
                </p>
                <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">
                  Koparde, Kolhapur
                </p>
              </div>
            </Link>
            <p className="text-sm text-white/70 leading-relaxed max-w-sm">
              Sports arena in Koparde near Kolhapur offering floodlit cricket turf, 8-a-side
              football turf, and volleyball slot booking online.
            </p>
            <div className="flex items-center gap-2">
              <a
                href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                  "Hi Shri Trimurti Sports Arena, I have a question about turf booking.",
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent("click_whatsapp", { placement: "footer" })}
                aria-label="WhatsApp"
                className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white/80 hover:bg-white/15 hover:text-white transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
              </a>
              {socials.map(({ icon: Icon, url, label }) => (
                <a
                  key={label}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white/80 hover:bg-white/15 hover:text-white transition-colors"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Navigate */}
          <nav aria-label="Footer navigation" className="col-span-1 lg:col-span-2">
            <p className="font-heading text-xs font-semibold uppercase tracking-wider text-white/60 mb-3.5">
              Navigate
            </p>
            <ul className="space-y-0.5 text-sm">
              {[
                { name: "Home", path: "/" },
                { name: "Book Turf Slot", path: "/book" },
                { name: "My Bookings", path: "/my-bookings" },
                { name: "Turf Facilities", path: "/#facilities" },
                { name: "Hourly Pricing", path: "/#pricing" },
                { name: "Tournaments", path: "/#tournaments" },
                { name: "Turf FAQs", path: "/#faq" },
                { name: "Contact & Directions", path: "/#contact-section" },
              ].map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.path}
                    className="inline-flex min-h-[32px] items-center text-white/75 hover:text-lime transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Sports */}
          <nav aria-label="Sports booking links" className="col-span-1 lg:col-span-3">
            <p className="font-heading text-xs font-semibold uppercase tracking-wider text-white/60 mb-3.5">
              Sports &amp; Booking
            </p>
            <ul className="space-y-0.5 text-sm">
              {sportsLinks.map((item) => (
                <li key={item.name}>
                  <Link
                    to={item.path}
                    className="inline-flex min-h-[32px] items-center text-white/75 hover:text-lime transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/#tournaments" className="inline-flex min-h-[32px] items-center text-white/75 hover:text-lime transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime">
                  Tournaments &amp; Leagues
                </Link>
              </li>
              <li>
                <Link to="/#contact-section" className="inline-flex min-h-[32px] items-center text-white/75 hover:text-lime transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime">
                  Group &amp; Corporate Inquiries
                </Link>
              </li>
            </ul>
          </nav>

          {/* Venue Desk */}
          <address className="col-span-2 lg:col-span-3 not-italic">
            <p className="font-heading text-xs font-semibold uppercase tracking-wider text-white/60 mb-3.5">
              Arena Desk
            </p>
            <ul className="space-y-2 text-sm text-white/75">
              <li className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-lime shrink-0 mt-0.5" aria-hidden="true" />
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent("click_directions", { placement: "footer" })}
                  className="hover:text-lime transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                >
                  {address}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-lime shrink-0" aria-hidden="true" />
                <a
                  href={`tel:${phone}`}
                  onClick={() => trackEvent("click_phone", { placement: "footer" })}
                  className="inline-flex min-h-[32px] items-center hover:text-lime transition-colors tabular-nums rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                >
                  {phone}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-lime shrink-0" aria-hidden="true" />
                <a href={`mailto:${email}`} className="inline-flex min-h-[32px] items-center hover:text-lime transition-colors break-all rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime">
                  {email}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-lime shrink-0" aria-hidden="true" />
                <span className="tabular-nums">{hours}</span>
              </li>
            </ul>
          </address>
        </div>

        {/* Bottom Legal Bar */}
        <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/60">
          <p>© {new Date().getFullYear()} Shri Trimurti Sports Arena. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="inline-flex min-h-[32px] items-center hover:text-white transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime">
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <Link to="/terms" className="inline-flex min-h-[32px] items-center hover:text-white transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
