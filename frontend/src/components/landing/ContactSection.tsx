import { useState } from "react";
import { MapPin, Phone, Mail, Clock, ExternalLink, MessageCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useContactSettings, useFacilities, deriveArenaHours } from "@/hooks/useArenaData";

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

  const address = settings?.address || "Near Yashwant Bank, Kuditre Factory, Koparde";
  const phone = settings?.phone || "+91 9595153006";
  const email = settings?.email || "shritrimurtifitness@gmail.com";
  const hours = deriveArenaHours(facilities, settings);
  const googleMapsUrl = settings?.google_maps_url || "https://www.google.com/maps?cid=9618995182126548358";
  const showMap = settings?.show_location_map !== false;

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

    const text = `Hi SHRI TRIMURTI FITNESS CLUB!\n\nName: ${formName}\nPhone: ${formPhone}\nInterested Sport: ${formSport}\nMessage: ${formMessage || "I want to inquire about turf availability."}`;
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;

    setIsSubmitted(true);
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
          <p className="text-overline uppercase tracking-[0.1em] text-primary font-semibold mb-2">
            Location &amp; Contact
          </p>
          <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground mb-2">
            Visit Shri Trimurti Sports Arena
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground">
            Find us near Yashwant Bank, Kuditre Factory in Koparde—or send an inquiry directly to
            the ground desk.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start mb-10">
          {/* Left Column: Structured Contact Directory */}
          <div className="lg:col-span-5 space-y-6">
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
                <a href={`tel:${phone}`}>
                  <Phone className="h-4 w-4 text-primary" />
                  Call Desk
                </a>
              </Button>
              <Button asChild variant="outline" size="lg" className="font-semibold">
                <a
                  href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                    "Hi Shri Trimurti Fitness Club, I have an inquiry.",
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="h-4 w-4 text-primary" />
                  WhatsApp
                </a>
              </Button>
            </div>

            {showMap && (
              <Button asChild variant="forest" size="lg" className="w-full font-semibold">
                <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  Open Directions in Google Maps
                </a>
              </Button>
            )}
          </div>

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

        {/* Embedded Google Map */}
        {showMap && mapSrc && (
          <div className="overflow-hidden rounded-xl border border-border bg-muted">
            <iframe
              title="Shri Trimurti Sports Arena location map"
              src={mapSrc}
              className="w-full h-[300px] sm:h-[380px]"
              style={{ border: 0 }}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        )}
      </div>
    </section>
  );
}
