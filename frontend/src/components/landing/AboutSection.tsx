import { Link } from "react-router-dom";
import { useFacilities, formatSportsList } from "@/hooks/useArenaData";

const bookingPillars = [
  {
    index: "01",
    title: "Real-Time Slot Lock",
    detail:
      "Pick a 1-hour or extended 90–180 min window starting on the hour or half-hour, with live collision checks across shared pitches.",
  },
  {
    index: "02",
    title: "Zero-Fee Direct UPI",
    detail:
      "Verify via WhatsApp or Email OTP, pay directly to the venue UPI ID with no platform surcharge, and enter your UPI Ref ID.",
  },
  {
    index: "03",
    title: "Digital QR Gate Pass",
    detail:
      "Once verified, receive your QR entry pass on-screen and via WhatsApp, plus a 1-tap team cost-split link for your squad.",
  },
];

export default function AboutSection() {
  const { data: facilities = [] } = useFacilities();
  const sportsPhrase = formatSportsList(facilities.map((f) => f.name));

  return (
    <section id="about" className="py-16 sm:py-20 lg:py-24 bg-forest text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Editorial Narrative */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-overline uppercase tracking-[0.12em] text-lime font-semibold mb-2.5">
                The Playing Experience
              </p>
              <h2 className="font-heading text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight leading-[1.1] text-white">
                Built for {sportsPhrase} in Koparde, Kolhapur.
              </h2>
            </div>

            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              Shri Trimurti Sports Arena is an enclosed, floodlit sports arena near{" "}
              <a href="#contact-section" className="text-lime underline decoration-lime/65 underline-offset-4 hover:decoration-lime">
                Yashwant Bank, Kuditre Factory in Koparde
              </a>
              —built for online turf booking near Kolhapur. Local squads check{" "}
              <a href="#pricing" className="text-lime underline decoration-lime/65 underline-offset-4 hover:decoration-lime">
                live hourly turf tariffs
              </a>{" "}
              and reserve{" "}
              <Link to="/book?facility=cricket" className="text-lime underline decoration-lime/65 underline-offset-4 hover:decoration-lime">
                box cricket near Kolhapur
              </Link>{" "}
              or{" "}
              <Link to="/book?facility=football" className="text-lime underline decoration-lime/65 underline-offset-4 hover:decoration-lime">
                football turf in Koparde
              </Link>{" "}
              without waiting for phone callbacks.
            </p>

            {/* Hairline-Separated Operational Pillars */}
            <div className="divide-y divide-white/15 border-y border-white/15">
              {bookingPillars.map((item) => (
                <div key={item.index} className="py-4 flex items-start gap-4">
                  <span className="font-heading text-xs font-bold tracking-wider text-lime tabular-nums pt-1 shrink-0">
                    {item.index}
                  </span>
                  <div>
                    <h3 className="font-heading text-base font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-white/75 leading-relaxed mt-1">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Authentic Turf Surface Frame */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-white/15 bg-[#0B1F16]">
              <div className="aspect-[4/3] w-full overflow-hidden">
                <img
                  src="/media/arena-koparde-pitch-800.webp"
                  srcSet="/media/arena-koparde-pitch-480.webp 480w, /media/arena-koparde-pitch-800.webp 800w, /media/arena-koparde-pitch-1200.webp 1200w"
                  sizes="(max-width: 1023px) 100vw, 50vw"
                  alt="Two-tone synthetic turf stripes, white boundary circle, and perimeter netting at Shri Trimurti Sports Arena in Koparde"
                  width={800}
                  height={600}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="px-4 py-3 border-t border-white/15 flex items-center justify-between text-xs text-white/75">
                <span>Two-Tone Synthetic Turf &amp; Goalpost Boundary</span>
                <span className="font-medium text-lime">Koparde Arena</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
