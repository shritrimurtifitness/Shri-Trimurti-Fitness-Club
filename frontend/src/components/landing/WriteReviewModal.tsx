import { useState } from "react";
import { Star, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import api from "@/lib/api";

interface WriteReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  googleReviewUrl?: string;
}

export default function WriteReviewModal({
  open,
  onOpenChange,
  googleReviewUrl,
}: WriteReviewModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [text, setText] = useState("");
  const [rating, setRating] = useState(5);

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
        onOpenChange(false);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        {isSuccess ? (
          <div className="py-8 flex flex-col items-center text-center space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="font-heading text-xl font-bold text-foreground">Review Received</h3>
            <p className="text-sm text-muted-foreground">
              Thank you for sharing feedback on Shri Trimurti Sports Arena.
            </p>
            <Button asChild size="sm" variant="outline" className="mt-2">
              <a
                href={googleReviewUrl || "https://g.page/r/CYbF2I4niX2FEBM/review"}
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
                  onClick={() => onOpenChange(false)}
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
  );
}
