import { addDays, format } from "date-fns";

export type FacilityType = string;

export interface Facility {
  id: FacilityType;
  name: string;
  description: string;
  image: string;
  icon: string;
}

export interface Slot {
  id: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  price: number;
}

export interface Booking {
  id: string;
  customerName: string;
  phone: string;
  date: string;
  facility: FacilityType;
  startTime: string;
  endTime: string;
  status: "confirmed" | "cancelled" | "pending";
  paymentStatus: "paid" | "pending" | "refunded";
  amount: number;
  createdAt: string;
}

/** Static fallback map for known types */
const knownLabels: Record<string, string> = {
  cricket: "Cricket Turf",
  football: "Football Turf",
};

/** Dynamic label resolver - uses known map or capitalizes the raw type */
export function getFacilityLabel(type: string): string {
  if (!type) return "";
  const lower = type.toLowerCase();
  if (knownLabels[lower]) return knownLabels[lower];
  return type.charAt(0).toUpperCase() + type.slice(1);
}

/** Legacy compat - acts as a proxy so existing `facilityLabels[x]` still works */
export const facilityLabels: Record<string, string> = new Proxy(knownLabels, {
  get(target, prop: string) {
    return getFacilityLabel(prop);
  }
});
