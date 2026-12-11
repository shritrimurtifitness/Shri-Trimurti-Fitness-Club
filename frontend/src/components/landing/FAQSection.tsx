import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useContactSettings } from "@/hooks/useArenaData";
import { trackEvent } from "@/lib/analytics";

const faqs = [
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
];

export default function FAQSection() {
  const { data: settings } = useContactSettings();
  const cleanPhone = (settings?.phone || "+919595153006").replace(/[^0-9]/g, "");

  return (
    <section id="faq" className="py-14 sm:py-18 lg:py-22 bg-surface border-t border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Intro & Direct Desk Help */}
          <div className="lg:col-span-4 space-y-4">
            <p className="text-overline uppercase tracking-[0.1em] text-brand-ink font-semibold">
              Common Questions
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Before You Play
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Quick answers on equipment, footwear rules, UPI verification, and rescheduling.
            </p>
            <div className="pt-2">
              <Button asChild variant="outline" size="default" className="font-semibold">
                <a
                  href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                    "Hi Shri Trimurti Sports Arena, I have a question about booking.",
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent("click_whatsapp", { placement: "faq_section" })}
                >
                  <MessageCircle className="h-4 w-4 text-primary" />
                  Ask on WhatsApp
                </a>
              </Button>
            </div>
          </div>

          {/* Right Clean Hairline Accordion */}
          <div className="lg:col-span-8 border-t border-border">
            <Accordion type="single" collapsible className="w-full">
              {faqs.map((faq, i) => (
                <AccordionItem key={faq.question} value={`item-${i}`} className="border-b border-border">
                  <AccordionTrigger className="text-left font-heading text-sm sm:text-base font-semibold text-foreground hover:no-underline hover:text-primary py-4 sm:py-5">
                    {faq.question}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed pb-5">
                    {faq.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </div>
    </section>
  );
}
