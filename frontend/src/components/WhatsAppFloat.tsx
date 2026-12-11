import { useState, useEffect } from "react";
import { MessageCircle, ArrowUp } from "lucide-react";
import { useContactSettings } from "@/hooks/useArenaData";
import { trackEvent } from "@/lib/analytics";

export default function WhatsAppFloat() {
  const [showScrollTop, setShowScrollTop] = useState(false);
  const { data: settings } = useContactSettings();

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 400);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const cleanPhone = (settings?.phone || "919595153006").replace(/[^0-9]/g, "") || "919595153006";
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
    "Hi Shri Trimurti Sports Arena, I would like to inquire about turf booking in Koparde.",
  )}`;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end gap-2.5 pointer-events-none">
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-md border border-border bg-card text-foreground shadow-elevated transition-colors hover:bg-accent"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}

      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("click_whatsapp", { placement: "floating_button" })}
        aria-label="Chat with Arena on WhatsApp"
        className="pointer-events-auto flex h-11 w-11 sm:w-auto sm:px-4 items-center justify-center gap-2 rounded-full bg-[#1A733B] text-white shadow-elevated transition-colors hover:bg-[#155E30] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MessageCircle className="h-5 w-5 shrink-0" />
        <span className="hidden sm:inline text-sm font-semibold">WhatsApp</span>
      </a>
    </div>
  );
}
