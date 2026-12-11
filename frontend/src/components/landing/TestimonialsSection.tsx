import { Suspense, lazy, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star, MessageSquare, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useContactSettings } from "@/hooks/useArenaData";
import api from "@/lib/api";

const WriteReviewModal = lazy(() => import("./WriteReviewModal"));

interface Testimonial {
  id: string;
  name: string;
  role: string;
  text: string;
  rating: number;
  source?: "internal" | "google";
}

export default function TestimonialsSection() {
  const { data: settings } = useContactSettings();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: testimonials = [], isLoading } = useQuery<Testimonial[]>({
    queryKey: ["testimonials"],
    queryFn: async () => {
      const res = await api.get("/testimonials");
      return Array.isArray(res.data) ? res.data : [];
    },
    staleTime: 60_000,
    retry: 0,
  });

  // Render strictly when genuine reviews exist or admin enabled the section
  if (isLoading || (!settings?.show_testimonials && testimonials.length === 0)) {
    return null;
  }

  const googleRating = settings?.google_rating;
  const googleReviewsCount = settings?.google_reviews_count;
  const visibleReviews = testimonials.filter((t) => t.rating >= 4).slice(0, 6);

  return (
    <section id="testimonials" className="py-14 sm:py-18 lg:py-20 bg-surface border-t border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8 lg:mb-10">
          <div>
            <p className="text-overline uppercase tracking-[0.1em] text-brand-ink font-semibold mb-2">
              Player Reviews
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              What Local Squads Say
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {googleRating && (
              <a
                href={settings?.google_maps_url || "https://www.google.com/maps?cid=9618995182126548358"}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-accent transition-colors tabular-nums"
              >
                <Star className="h-3.5 w-3.5 text-gold fill-gold" aria-hidden="true" />
                <span>{googleRating} / 5 on Google</span>
                {googleReviewsCount ? (
                  <span className="text-muted-foreground font-normal">({googleReviewsCount})</span>
                ) : null}
                <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
              </a>
            )}
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={() => setIsModalOpen(true)}
              className="font-semibold"
            >
              <MessageSquare className="h-4 w-4" />
              Write a Review
            </Button>
          </div>
        </div>

        {visibleReviews.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleReviews.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-lg border border-border bg-card p-5 sm:p-6 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-0.5" aria-label={`${item.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`h-3.5 w-3.5 ${
                            idx < item.rating ? "text-gold fill-gold" : "text-muted-foreground/30"
                          }`}
                        />
                      ))}
                    </div>
                    {item.source === "google" && (
                      <span className="text-[11px] font-medium text-muted-foreground">Google Review</span>
                    )}
                  </div>
                  <p className="text-sm text-foreground leading-relaxed mb-4">“{item.text}”</p>
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground truncate">{item.name}</span>
                  <span className="text-muted-foreground shrink-0">{item.role || "Player"}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Lazy Review Submission Modal (loaded only when user opens it) */}
      {isModalOpen && (
        <Suspense fallback={null}>
          <WriteReviewModal
            open={isModalOpen}
            onOpenChange={setIsModalOpen}
            googleReviewUrl={settings?.google_review_url}
          />
        </Suspense>
      )}
    </section>
  );
}
