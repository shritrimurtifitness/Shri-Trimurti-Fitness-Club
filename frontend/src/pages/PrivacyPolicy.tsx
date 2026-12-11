import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Mail, Phone, MapPin } from "lucide-react";
import Navbar from "@/components/Navbar";
import FooterSection from "@/components/landing/FooterSection";
import SeoHead from "@/components/SeoHead";
import { Button } from "@/components/ui/button";
import {
  getStoredAnalyticsConsent,
  isAnalyticsConfigured,
  isPrivacySignalActive,
  setAnalyticsConsent,
  type AnalyticsConsentState,
} from "@/lib/analytics";
import { STATIC_ROUTE_SEO } from "@/lib/seo";
import api from "@/lib/api";

export default function PrivacyPolicy() {
  const [consentState, setConsentState] = useState<AnalyticsConsentState>(() =>
    getStoredAnalyticsConsent()
  );
  const analyticsAvailable = isAnalyticsConfigured();
  const dntActive = isPrivacySignalActive();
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
      <SeoHead {...STATIC_ROUTE_SEO.privacy} />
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
                Legal &amp; Data Protection
              </p>
              <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                Privacy Policy
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-2">
                Effective Date: Immediately · Last Updated: December 2026
              </p>
            </div>
          </div>

          <div className="space-y-8 text-sm sm:text-base text-muted-foreground leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                1. Introduction
              </h2>
              <p>
                Shri Trimurti Sports Arena operates the turf slot booking platform at{" "}
                <a
                  href="https://shritrimurtifitnessclub.in"
                  className="text-primary font-medium hover:underline"
                >
                  shritrimurtifitnessclub.in
                </a>{" "}
                and our arena WhatsApp service. We respect your privacy and protect the personal
                details submitted during slot and tournament bookings.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                2. Information We Collect
              </h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong className="text-foreground">Contact Information:</strong> Name, mobile
                  number, and email address provided during slot bookings or tournament
                  registrations.
                </li>
                <li>
                  <strong className="text-foreground">WhatsApp Communication:</strong> Slot
                  inquiries, booking passes, and gate notifications exchanged via WhatsApp.
                </li>
                <li>
                  <strong className="text-foreground">Transaction Reference Data:</strong> UPI Ref
                  IDs and payment timestamps used to verify bookings (we never collect or store bank
                  credentials or UPI PINs).
                </li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                3. How We Use Your Data
              </h2>
              <ul className="list-disc pl-5 space-y-2">
                <li>To verify and confirm Cricket, Football, and Volleyball turf bookings.</li>
                <li>To deliver digital gate-entry QR passes and booking receipts via WhatsApp.</li>
                <li>To support rescheduling requests and check-in at the venue desk.</li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                4. WhatsApp Cloud API &amp; Privacy-Safe Analytics
              </h2>
              <p>
                We use Meta&apos;s WhatsApp Cloud API strictly for transactional booking confirmations,
                OTPs, and player support inquiries. We never sell, rent, or trade your personal data
                with third parties.
              </p>
              <p>
                Where Google Analytics 4 is enabled for aggregated slot-booking funnel metrics, IP
                anonymization is active, advertising personalization signals remain disabled, browser
                Do Not Track / Global Privacy Control preferences are respected, and customer names,
                phone numbers, email addresses, and UPI reference IDs are never transmitted.
              </p>
              {analyticsAvailable && !dntActive && (
                <div className="rounded-lg border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-muted-foreground">
                    Current analytics preference:{" "}
                    <strong className="text-foreground">
                      {consentState === "granted"
                        ? "Allowed (aggregated metrics)"
                        : consentState === "denied"
                          ? "Essential Only"
                          : "Not Set (defaults to Essential Only)"}
                    </strong>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant={consentState === "granted" ? "default" : "outline"}
                      onClick={() => {
                        setAnalyticsConsent("granted");
                        setConsentState("granted");
                      }}
                    >
                      Allow Analytics
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={consentState === "denied" ? "default" : "outline"}
                      onClick={() => {
                        setAnalyticsConsent("denied");
                        setConsentState("denied");
                      }}
                    >
                      Essential Only
                    </Button>
                  </div>
                </div>
              )}
            </section>

            <section
              id="data-deletion"
              className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-3"
            >
              <h2 className="font-heading text-lg font-bold text-foreground">
                5. User Data Deletion Requests
              </h2>
              <p className="text-sm">
                You may request permanent deletion of your profile details and WhatsApp booking logs
                at any time:
              </p>
              <ol className="list-decimal pl-5 space-y-1.5 text-sm">
                <li>
                  Send an email to{" "}
                  <a
                    href={`mailto:${contact.email}`}
                    className="text-primary font-medium hover:underline"
                  >
                    {contact.email}
                  </a>{" "}
                  with the subject line <em>&quot;Data Deletion Request&quot;</em>.
                </li>
                <li>Include your full name and registered 10-digit mobile number.</li>
                <li>
                  Alternatively, send <strong>&quot;DELETE MY DATA&quot;</strong> on WhatsApp to our
                  official venue number.
                </li>
              </ol>
              <p className="text-xs text-muted-foreground">
                Verified requests are processed within 48 hours and confirmed via email or WhatsApp.
              </p>
            </section>

            <section className="space-y-3 border-t border-border pt-6">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-foreground">
                6. Contact Information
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
