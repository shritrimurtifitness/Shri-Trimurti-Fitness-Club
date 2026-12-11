import { useState, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { X, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { optimizeCloudinaryUrl, getCloudinarySrcSet } from "@/hooks/useArenaData";
import api from "@/lib/api";
import { cn } from "@/lib/utils";

const WIDE_WEBP_SRCSET =
  "/media/arena-koparde-wide-640.webp 640w, /media/arena-koparde-wide-960.webp 960w, /media/arena-koparde-wide-1440.webp 1440w";
const PITCH_WEBP_SRCSET =
  "/media/arena-koparde-pitch-480.webp 480w, /media/arena-koparde-pitch-800.webp 800w, /media/arena-koparde-pitch-1200.webp 1200w";

interface GalleryItem {
  id: string;
  cloudinary_url: string;
  srcSet?: string;
  alt_text: string;
  span_type?: string;
  resource_type?: "image" | "video";
}

export default function GallerySection() {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const { data: images = [], isLoading } = useQuery<GalleryItem[]>({
    queryKey: ["gallery-images"],
    queryFn: async () => {
      const res = await api.get("/gallery");
      return Array.isArray(res.data) ? res.data : [];
    },
    staleTime: 60_000,
    retry: 0,
  });

  // Fallback uses two distinct genuine crops from the real Koparde venue photograph when admin gallery is empty
  const displayItems: GalleryItem[] =
    images.length > 0
      ? images
      : [
          {
            id: "koparde-arena-wide",
            cloudinary_url: "/media/arena-koparde-wide-960.webp",
            srcSet: WIDE_WEBP_SRCSET,
            alt_text: "Shri Trimurti Sports Arena enclosed synthetic turf pitch, perimeter netting, and overhead lighting in Koparde",
            span_type: "large",
            resource_type: "image" as const,
          },
          {
            id: "koparde-pitch-surface",
            cloudinary_url: "/media/arena-koparde-pitch-800.webp",
            srcSet: PITCH_WEBP_SRCSET,
            alt_text: "Two-tone green synthetic grass turf with white center circle, goalpost, and boundary fence",
            span_type: "normal",
            resource_type: "image" as const,
          },
        ];

  const showNext = useCallback(() => {
    setSelectedIndex((prev) => (prev !== null ? (prev + 1) % displayItems.length : null));
  }, [displayItems.length]);

  const showPrev = useCallback(() => {
    setSelectedIndex((prev) => (prev !== null ? (prev - 1 + displayItems.length) % displayItems.length : null));
  }, [displayItems.length]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedIndex === null) return;
      if (e.key === "ArrowRight") showNext();
      if (e.key === "ArrowLeft") showPrev();
      if (e.key === "Escape") setSelectedIndex(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedIndex, showNext, showPrev]);

  if (isLoading) {
    return (
      <section id="gallery" className="py-14 sm:py-18 lg:py-20 bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-8 w-52 rounded-md mb-8" />
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <Skeleton className="md:col-span-7 h-72 rounded-xl" />
            <Skeleton className="md:col-span-5 h-72 rounded-xl" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="gallery" className="py-14 sm:py-18 lg:py-24 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8 lg:mb-10">
          <div>
            <p className="text-overline uppercase tracking-[0.1em] text-brand-ink font-semibold mb-2">
              At the Ground
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Arena Photo Gallery
            </h2>
          </div>
          <p className="text-sm text-muted-foreground max-w-md">
            Tap any photograph or match clip to inspect the playing surface, netting, and lighting
            full-screen.
          </p>
        </div>

        {/* Asymmetric Editorial Photo Layout */}
        {displayItems.length <= 2 ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
            {displayItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={cn(
                  "group relative overflow-hidden rounded-xl border border-border bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  idx === 0 && displayItems.length === 2
                    ? "md:col-span-7 aspect-[16/10]"
                    : displayItems.length === 2
                      ? "md:col-span-5 aspect-[16/10] md:aspect-auto md:h-full"
                      : "md:col-span-12 aspect-[16/9]",
                )}
              >
                <img
                  src={optimizeCloudinaryUrl(item.cloudinary_url, 1400, { aspectRatio: "16:10", gravity: "auto" })}
                  srcSet={item.srcSet || getCloudinarySrcSet(item.cloudinary_url, [640, 1024, 1400], { aspectRatio: "16:10", gravity: "auto" })}
                  sizes="(max-width: 767px) 100vw, 58vw"
                  width={1400}
                  height={875}
                  alt={item.alt_text || "Shri Trimurti Sports Arena turf"}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover object-center transition-transform duration-200 ease-out group-hover:scale-[1.015]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
                />
                <span className="absolute bottom-3.5 left-4 right-4 text-xs sm:text-sm font-medium text-white/95 line-clamp-1">
                  {item.alt_text || "Shri Trimurti Sports Arena, Koparde"}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4 auto-rows-[180px] sm:auto-rows-[210px]">
            {displayItems.map((img, i) => {
              const isLead = i === 0 || img.span_type === "large";
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedIndex(i)}
                  className={cn(
                    "group relative overflow-hidden rounded-xl border border-border bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isLead ? "col-span-2 row-span-2" : "",
                  )}
                >
                  {img.resource_type === "video" ? (
                    <>
                      <video
                        src={img.cloudinary_url}
                        className="h-full w-full object-cover pointer-events-none"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/45 transition-colors">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-forest shadow-md">
                          <Play className="h-4 w-4 fill-current ml-0.5" />
                        </span>
                      </div>
                    </>
                  ) : (
                    <img
                      src={optimizeCloudinaryUrl(img.cloudinary_url, isLead ? 1200 : 800, { aspectRatio: "4:3", gravity: "auto" })}
                      srcSet={getCloudinarySrcSet(img.cloudinary_url, [480, 800, 1200], { aspectRatio: "4:3", gravity: "auto" })}
                      sizes={isLead ? "(max-width: 767px) 100vw, 50vw" : "(max-width: 767px) 50vw, 25vw"}
                      width={800}
                      height={600}
                      alt={img.alt_text || "Shri Trimurti Sports Arena photo"}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover object-center transition-transform duration-200 ease-out group-hover:scale-[1.015]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Fullscreen Lightbox */}
        {selectedIndex !== null && displayItems[selectedIndex] && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Arena gallery lightbox"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 sm:p-8 animate-in fade-in-0 duration-150"
            onClick={() => setSelectedIndex(null)}
          >
            <button
              type="button"
              onClick={() => setSelectedIndex(null)}
              aria-label="Close lightbox"
              className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 sm:right-6 flex h-10 w-10 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20 transition-colors z-[110]"
            >
              <X className="h-5 w-5" />
            </button>

            {displayItems.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    showPrev();
                  }}
                  aria-label="Previous media"
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20 transition-colors z-[110]"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    showNext();
                  }}
                  aria-label="Next media"
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20 transition-colors z-[110]"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            <div
              className="relative max-w-5xl w-full flex flex-col items-center justify-center gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              {displayItems[selectedIndex].resource_type === "video" ? (
                <video
                  src={displayItems[selectedIndex].cloudinary_url}
                  controls
                  autoPlay
                  className="max-w-full max-h-[82vh] rounded-lg"
                />
              ) : (
                <img
                  src={optimizeCloudinaryUrl(displayItems[selectedIndex].cloudinary_url, 1800)}
                  alt={displayItems[selectedIndex].alt_text || "Shri Trimurti Sports Arena"}
                  className="max-w-full max-h-[82vh] object-contain rounded-lg"
                />
              )}
              <div className="flex items-center justify-between w-full max-w-2xl text-xs text-white/75 px-1">
                <span className="truncate">{displayItems[selectedIndex].alt_text}</span>
                <span className="tabular-nums shrink-0 ml-4">
                  {selectedIndex + 1} / {displayItems.length}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
