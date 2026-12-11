import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin, Phone, Mail, Clock, ExternalLink, MessageCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useContactSettings, useFacilities, deriveArenaHours } from "@/hooks/useArenaData";
import { trackEvent } from "@/lib/analytics";

const DEFAULT_MAP_EMBED =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d19129.70333786161!2d74.11225019999999!3d16.678912!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bc1ad9cb587ae91%3A0x857d89278ed8c586!2sTurf%20Ground%20Shri%20Trimurti%20Fitness%20Club!5e1!3m2!1sen!2sin!4v1796452117186!5m2!1sen!2sin";

export default function ContactSection() {
  const { data: settings } = useContactSettings();
  const { data: facilities = [] } = useFacilities();

  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formSport, setFormSport] = useState("Cricket Turf");
  const [formMessage, setFormMessage] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [shouldLoadMap, setShouldLoadMap] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  const rawAddress = (settings?.address || "Near Yashwant Bank, Kuditre Factory, Koparde").trim();
  const address = /kolhapur/i.test(rawAddress) ? rawAddress : `${rawAddress}, Kolhapur`;
  const phone = settings?.phone || "+91 9595153006";
  const email = settings?.email || "shritrimurtifitness@gmail.com";
  const hours = deriveArenaHours(facilities, settings);
  const googleMapsUrl = settings?.google_maps_url || "https://www.google.com/maps?cid=9618995182126548358";
  const showMap = settings?.show_location_map !== false;

  useEffect(() => {
    if (!showMap || shouldLoadMap) return;
    const node = mapContainerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setShouldLoadMap(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoadMap(true);
          observer.disconnect();
        }
      },
      { rootMargin: "250px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [showMap, shouldLoadMap]);

  const extractSrc = (value: string) => {
    if (!value) return "";
    const match = value.match(/src=["']([^"']+)["']/i);
    return match ? match[1] : value.trim();
  };

  const mapSrc = settings?.map_embed_url
    ? extractSrc(settings.map_embed_url)
    : DEFAULT_MAP_EMBED;

  const cleanPhone = phone.replace(/[^0-9]/g, "") || "919595153006";

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPhone.trim()) {
      toast.error("Please enter your name and phone number");
      return;
    }

    const text = `Hi Shri Trimurti Sports Arena!\n\nName: ${formName}\nPhone: ${formPhone}\nInterested Sport: ${formSport}\nMessage: ${formMessage || "I want to inquire about turf availability."}`;
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;

    setIsSubmitted(true);
    trackEvent("click_whatsapp", { placement: "contact_inquiry_form", sport_type: formSport });
    toast.success("Opening WhatsApp with your inquiry...");

    setTimeout(() => {
      window.open(waUrl, "_blank");
      setIsSubmitted(false);
      setFormName("");
      setFormPhone("");
      setFormMessage("");
    }, 600);
  };

  const contactRows = [
    {
      icon: MapPin,
      label: "Address",
      value: address,
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
    },
    {
      icon: Clock,
      label: "Opening Hours",
      value: hours,
    },
    {
      icon: Phone,
      label: "Phone Desk",
      value: phone,
      href: `tel:${phone}`,
    },
    {
      icon: Mail,
      label: "Email",
      value: email,
      href: `mailto:${email}`,
    },
  ];

  return (
    <section id="contact-section" className="py-14 sm:py-18 lg:py-24 bg-background border-t border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 lg:mb-12 max-w-2xl">
          <p className="text-overline uppercase tracking-[0.1em] text-brand-ink font-semibold mb-2">
            Location &amp; Contact
          </p>
          <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground mb-2">
            Visit Shri Trimurti Sports Arena
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground">
            Floodlit sports arena near Yashwant Bank &amp; Kuditre Factory in Koparde, Kolhapur.
            Book turf slots online or message our ground desk directly.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start mb-10">
          {/* Left Column: Structured Contact Directory (Canonical Turf NAP) */}
          <address className="lg:col-span-5 space-y-6 not-italic">
            <div className="rounded-lg border border-border bg-card px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="font-heading text-sm font-bold text-foreground">
                  Shri Trimurti Sports Arena
                </p>
                <p className="text-xs text-muted-foreground">
                  Nearby Landmark: Yashwant Bank &amp; Kuditre Factory, Koparde
                </p>
              </div>
              <Link
                to="/book"
                className="text-xs font-semibold text-brand-ink hover:underline inline-flex items-center gap-1 shrink-0"
              >
                Book Slot <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="divide-y divide-border border-y border-border">
              {contactRows.map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.label} className="py-4 flex items-start gap-3.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-primary mt-0.5">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {row.label}
                      </p>
                      {row.href ? (
                        <a
                          href={row.href}
                          target={row.href.startsWith("http") ? "_blank" : undefined}
                          rel={row.href.startsWith("http") ? "noopener noreferrer" : undefined}
                          className="text-sm sm:text-base font-medium text-foreground hover:text-primary transition-colors break-words mt-0.5 inline-flex min-h-[28px] items-center"
                        >
                          {row.value}
                        </a>
                      ) : (
                        <p className="text-sm sm:text-base font-medium text-foreground mt-0.5 tabular-nums">
                          {row.value}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Direct Action Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <Button asChild variant="outline" size="lg" className="font-semibold">
                <a
                  href={`tel:${phone}`}
                  onClick={() => trackEvent("click_phone", { placement: "contact_desk" })}
                >
                  <Phone className="h-4 w-4 text-primary" />
                  Call Desk
                </a>
              </Button>
              <Button asChild variant="outline" size="lg" className="font-semibold">
                <a
                  href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                    "Hi Shri Trimurti Sports Arena, I have an inquiry.",
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent("click_whatsapp", { placement: "contact_desk" })}
                >
                  <MessageCircle className="h-4 w-4 text-primary" />
                  WhatsApp
                </a>
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button asChild variant="athletic" size="lg" className="w-full font-bold">
                <Link to="/book">
                  Book Turf Online
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              {showMap && (
                <Button asChild variant="forest" size="lg" className="w-full font-semibold">
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent("click_directions", { placement: "contact_desk" })}
                  >
                    <ExternalLink className="h-4 w-4" />
                    Directions on Maps
                  </a>
                </Button>
              )}
            </div>
          </address>

          {/* Right Column: Clean Inquiry Form */}
          <div className="lg:col-span-7 rounded-lg border border-border bg-card p-6 sm:p-8 shadow-xs">
            <h3 className="font-heading text-xl sm:text-2xl font-bold text-foreground mb-1.5">
              Send an Arena Inquiry
            </h3>
            <p className="text-xs sm:text-sm text-muted-foreground mb-6">
              Ask about group rates, knockout tournament blocks, or recurring evening slots.
            </p>

            <form onSubmit={handleInquirySubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="inquiry-name">Your Name *</Label>
                  <Input
                    id="inquiry-name"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Rohan Deshmukh"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inquiry-phone">Phone / WhatsApp *</Label>
                  <Input
                    id="inquiry-phone"
                    type="tel"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inquiry-sport">Sport / Purpose</Label>
                <select
                  id="inquiry-sport"
                  value={formSport}
                  onChange={(e) => setFormSport(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm text-foreground ring-offset-background focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30"
                >
                  <option value="Cricket Turf">Cricket Turf</option>
                  <option value="Football Turf">Football Turf</option>
                  <option value="Volleyball">Volleyball</option>
                  <option value="Tournament / Corporate Booking">Tournament / Corporate Booking</option>
                  <option value="Other Inquiry">Other Inquiry</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inquiry-message">Preferred Date, Time or Notes</Label>
                <Textarea
                  id="inquiry-message"
                  value={formMessage}
                  onChange={(e) => setFormMessage(e.target.value)}
                  placeholder="e.g. Sunday evening 7 PM – 9 PM for 14 players..."
                />
              </div>

              <Button type="submit" size="lg" disabled={isSubmitted} className="w-full font-semibold">
                {isSubmitted ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Opening WhatsApp…
                  </>
                ) : (
                  <>
                    <MessageCircle className="h-4 w-4" /> Send Inquiry via WhatsApp
                  </>
                )}
              </Button>
            </form>
          </div>
        </div>

        {/* Embedded Google Map (Viewport-Lazy Facade so initial load stays fast) */}
        {showMap && mapSrc && (
          <div
            ref={mapContainerRef}
            className="overflow-hidden rounded-xl border border-border bg-muted"
          >
            {shouldLoadMap ? (
              <iframe
                title="Shri Trimurti Sports Arena location map in Koparde, Kolhapur"
                src={mapSrc}
                className="w-full h-[300px] sm:h-[380px]"
                style={{ border: 0 }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 h-[300px] sm:h-[380px] px-4 text-center">
                <MapPin className="h-7 w-7 text-primary" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">
                  Shri Trimurti Sports Arena · {address}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Button type="button" size="sm" variant="outline" onClick={() => setShouldLoadMap(true)}>
                    Load Interactive Map
                  </Button>
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent("click_directions", { placement: "contact_map_card" })}
                    className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-brand-ink hover:underline"
                  >
                    Open in Google Maps <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
