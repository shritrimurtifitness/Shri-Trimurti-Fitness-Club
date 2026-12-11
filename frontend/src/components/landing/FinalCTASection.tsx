import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function FinalCTASection() {
  return (
    <section className="py-14 sm:py-18 lg:py-20 bg-forest text-white border-t border-white/10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 lg:gap-10">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-overline uppercase tracking-[0.12em] text-lime font-semibold">
              Instant Online Reservation
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.08] text-white">
              Ready to Play? Lock Your Slot Today.
            </h2>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              Check real-time hourly availability, verify with OTP, and receive your QR entry pass
              directly on WhatsApp.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <Button asChild variant="athletic" size="xl" className="font-bold px-8">
              <Link to="/book">
                Book Your Turf
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="xl"
              className="border-white/30 bg-white/5 text-white hover:bg-white/15 hover:text-white"
            >
              <Link to="/my-bookings">View My Bookings</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
