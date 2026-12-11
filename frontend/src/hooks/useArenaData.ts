import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { useSocket } from "@/hooks/useSocket";

export interface ContactSettings {
  address?: string;
  phone?: string;
  email?: string;
  working_hours?: string;
  facebook_url?: string;
  instagram_url?: string;
  twitter_url?: string;
  map_embed_url?: string;
  google_maps_url?: string;
  google_rating?: string | number;
  google_reviews_count?: number;
  google_review_url?: string;
  show_testimonials?: boolean;
  show_location_map?: boolean;
  multi_hour_discount_per_hour?: number;
}

export interface ArenaFacility {
  id: string;
  name: string;
  facility_type: string;
  location?: string;
  description?: string;
  image_url?: string;
  weekday_day_price?: string | number;
  weekday_night_price?: string | number;
  weekend_day_price?: string | number;
  weekend_night_price?: string | number;
  table_count?: number;
  opening_hour?: number;
  closing_hour?: number;
  min_booking_amount?: string | number;
  pricing_model?: string;
  physical_resource_id?: number | null;
  is_active?: boolean;
}

export interface CloudinaryImageOptions {
  aspectRatio?: string;
  gravity?: "auto" | "south" | "center";
}

export function optimizeCloudinaryUrl(
  url?: string | null,
  width = 1400,
  options?: CloudinaryImageOptions,
): string {
  if (!url) return "";
  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    const transforms = ["f_auto", "q_auto", `w_${width}`];
    if (options?.aspectRatio) {
      transforms.push(`c_fill`, `ar_${options.aspectRatio}`, `g_${options.gravity || "auto"}`);
    }
    return url.replace("/upload/", `/upload/${transforms.join(",")}/`);
  }
  return url;
}

export function getCloudinarySrcSet(
  url?: string | null,
  widths: number[] = [640, 1024, 1400],
  options?: CloudinaryImageOptions,
): string | undefined {
  if (!url || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return undefined;
  }
  return widths.map((w) => `${optimizeCloudinaryUrl(url, w, options)} ${w}w`).join(", ");
}

export function formatHourNumber(h: number): string {
  if (h === 0 || h === 24) return "12 AM";
  if (h === 12) return "12 PM";
  if (h < 12) return `${h} AM`;
  return `${h - 12} PM`;
}

export function formatSportsList(names: string[], fallback = "Cricket, Football & Volleyball"): string {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (clean.length === 0) return fallback;
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} & ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")} & ${clean[clean.length - 1]}`;
}

export function deriveArenaHours(facilities: ArenaFacility[], settings?: ContactSettings | null): string {
  const active = facilities.filter(
    (f) => f.is_active !== false && f.opening_hour != null && f.closing_hour != null,
  );
  if (active.length > 0) {
    const minOpen = Math.min(...active.map((f) => Number(f.opening_hour)));
    const maxClose = Math.max(...active.map((f) => Number(f.closing_hour)));
    if (!Number.isNaN(minOpen) && !Number.isNaN(maxClose) && minOpen < maxClose) {
      return `Mon–Sun: ${formatHourNumber(minOpen)} – ${formatHourNumber(maxClose)}`;
    }
  }
  return settings?.working_hours || "Mon–Sun: 5 AM – 12 AM";
}

export function useContactSettings() {
  const queryClient = useQueryClient();

  useSocket("settings_updated", () => {
    queryClient.invalidateQueries({ queryKey: ["contact-settings"] });
  });

  return useQuery<ContactSettings>({
    queryKey: ["contact-settings"],
    queryFn: async () => {
      const res = await api.get("/settings/contact");
      return res.data || {};
    },
    staleTime: 60_000,
    retry: 1,
  });
}

export function useFacilities() {
  const queryClient = useQueryClient();

  useSocket("facility_updated", () => {
    queryClient.invalidateQueries({ queryKey: ["facilities"] });
  });

  return useQuery<ArenaFacility[]>({
    queryKey: ["facilities"],
    queryFn: async () => {
      const res = await api.get("/facilities");
      const list = Array.isArray(res.data) ? res.data : [];
      return list.filter((f) => f.is_active !== false);
    },
    staleTime: 60_000,
    retry: 1,
  });
}
