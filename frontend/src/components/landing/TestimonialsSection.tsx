import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star, MessageSquare, CheckCircle2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useContactSettings } from "@/hooks/useArenaData";
import api from "@/lib/api";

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [text, setText] = useState("");
  const [rating, setRating] = useState(5);

  const { data: testimonials = [], isLoading } = useQuery<Testimonial[]>({
    queryKey: ["testimonials"],
    queryFn: async () => {
      const res = await api.get("/testimonials");
      return Array.isArray(res.data) ? res.data : [];
    },
    staleTime: 60_000,
    retry: 1,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !text.trim()) {
      toast.error("Please enter your name and review");
      return;
    }

    setIsSubmitting(true);
    try {
      await api.post("/testimonials", { name, role: role || "Player", text, rating });
      setIsSuccess(true);
      setTimeout(() => {
        setIsModalOpen(false);
        setIsSuccess(false);
        setName("");
        setRole("");
        setText("");
        setRating(5);
      }, 2400);
    } catch {
      toast.error("Failed to submit review. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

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
            <p className="text-overline uppercase tracking-[0.1em] text-primary font-semibold mb-2">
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

      {/* Review Submission Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[460px]">
          {isSuccess ? (
            <div className="py-8 flex flex-col items-center text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="font-heading text-xl font-bold text-foreground">Review Received</h3>
              <p className="text-sm text-muted-foreground">
                Thank you for sharing feedback on Shri Trimurti Fitness Club.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-2">
                <a
                  href={settings?.google_review_url || "https://g.page/r/CYbF2I4niX2FEBM/review"}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Star className="h-3.5 w-3.5 text-gold fill-gold" /> Rate on Google Maps
                </a>
              </Button>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Share Your Arena Experience</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 pt-2">
                <div className="flex justify-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      aria-label={`Rate ${s} stars`}
                      className="p-1.5 rounded-md hover:bg-accent transition-colors"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          s <= rating ? "text-gold fill-gold" : "text-muted-foreground/30"
                        }`}
                      />
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="review-name">Your Name *</Label>
                    <Input
                      id="review-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rohan Deshmukh"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="review-sport">Sport Played</Label>
                    <Input
                      id="review-sport"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="e.g. Cricket"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="review-text">Your Review *</Label>
                  <Textarea
                    id="review-text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="How was the turf surface, floodlighting, and booking experience?"
                    required
                  />
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsModalOpen(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Submitting…" : "Submit Review"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
