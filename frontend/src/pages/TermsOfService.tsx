import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MapPin, Phone, Mail } from "lucide-react";
import Navbar from "@/components/Navbar";
import FooterSection from "@/components/landing/FooterSection";
import SeoHead from "@/components/SeoHead";
import { STATIC_ROUTE_SEO } from "@/lib/seo";
import api from "@/lib/api";

export default function TermsOfService() {
  const [contact, setContact] = useState({
    address: "Near Yashwant Bank, Kuditre Factory, Koparde",
    phone: "+91 9595153006",
    email: "shritrimurtifitness@gmail.com",
  });

  useEffect(() => {
    api
      .get("/settings/contact")
      .then((res) => {
        if (res.data) setContact((prev) => ({ ...prev, ...res.data }));
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <SeoHead {...STATIC_ROUTE_SEO.terms} />
      <Navbar />

      <main className="flex-1 pt-24 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="space-y-4 border-b border-border pb-6">
            <Link
              to="/"
              className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary transition-colors rounded"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Arena
            </Link>
            <div>
              <p className="text-overline uppercase tracking-[0.1em] text-primary font-semibold mb-1.5">
                Ground Rules &amp; Booking Terms
              </p>
              <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                Terms of Service
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-2">
                Effective Date: Immediately · Last Updated: December 2026
              </p>
            </div>
          </div>

          <div className="space-y-8 text-sm sm:text-base text-muted-foreground leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                1. Acceptance of Terms
              </h2>
              <p>
                By reserving turf slots or tournament entries at Shri Trimurti Sports Arena via
                our website or WhatsApp service, you agree to follow these Terms of Service and on-site
                arena guidelines.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                2. Turf Bookings &amp; Footwear Rules
              </h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  Reservations are confirmed once UPI payment verification and slot allocation
                  complete.
                </li>
                <li>
                  Players are requested to arrive at least 10 minutes before their booked slot
                  window.
                </li>
                <li>
                  Only flat sports shoes or non-metal rubber turf studs are permitted on the
                  synthetic grass pitch. Metal spikes/studs are strictly prohibited.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                3. Transactional WhatsApp Notifications
              </h2>
              <p>
                By verifying your mobile number during booking, you agree to receive booking status
                confirmations, gate-entry QR passes, and support replies via WhatsApp.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                4. Arena Conduct
              </h2>
              <p>
                Smoking, alcohol, glass bottles, and hazardous items are prohibited inside the turf
                enclosure. Arena staff reserve the right to refuse entry in cases of unsafe or
                disruptive conduct.
              </p>
            </section>

            <section className="space-y-3 border-t border-border pt-6">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                5. Arena Desk Contact
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>{contact.address}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-primary shrink-0" />
                  <a href={`tel:${contact.phone}`} className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors">
                    {contact.phone}
                  </a>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-primary shrink-0" />
                  <a
                    href={`mailto:${contact.email}`}
                    className="inline-flex min-h-[32px] items-center hover:text-primary transition-colors"
                  >
                    {contact.email}
                  </a>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      <FooterSection />
    </div>
  );
}
