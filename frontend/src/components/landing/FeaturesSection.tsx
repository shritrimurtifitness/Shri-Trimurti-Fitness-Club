import { Lightbulb, Shield, Car, Package, Armchair, QrCode } from "lucide-react";

const amenities = [
  {
    icon: Lightbulb,
    title: "Overhead LED Floodlights",
    desc: "Even ground illumination for crisp evening and late-night visibility until 12 AM.",
  },
  {
    icon: Shield,
    title: "Full Perimeter Safety Netting",
    desc: "High tensioned steel-pole netting keeps cricket balls and footballs safely inside play.",
  },
  {
    icon: Package,
    title: "Match Equipment On-Site",
    desc: "Cricket bats, tennis balls, stumps, and footballs available at the desk—or bring your own.",
  },
  {
    icon: Car,
    title: "Dedicated Vehicle Parking",
    desc: "Convenient on-site parking area for both two-wheelers and four-wheelers beside the turf.",
  },
  {
    icon: Armchair,
    title: "Dugout Seating & Water",
    desc: "Shaded sidelines for waiting squads and players between innings or halves.",
  },
  {
    icon: QrCode,
    title: "Digital QR Gate Check-In",
    desc: "Skip manual register checks—present your confirmed booking QR pass at the arena gate.",
  },
];

export default function FeaturesSection() {
  return (
    <section id="features" className="py-14 sm:py-18 lg:py-22 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Sticky Editorial Intro */}
          <div className="lg:col-span-4">
            <p className="text-overline uppercase tracking-[0.1em] text-brand-ink font-semibold mb-2">
              On-Site Infrastructure
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground mb-3">
              Facilities &amp; Amenities
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Practical essentials maintained daily so your squad can arrive, warm up, and play on
              time.
            </p>
          </div>

          {/* Right Clean Architectural Spec Grid (No repetitive rounded cards) */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 border-t border-border">
            {amenities.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="py-5 sm:py-6 sm:px-5 border-b border-border flex items-start gap-3.5"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-primary mt-0.5">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-heading text-base font-semibold text-foreground">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mt-1">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
