import { z } from "zod";

import { ANY_BARBER_ID, type ShopBarber, type ShopService } from "@/lib/booking-schedule";

export interface ShopProduct {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  inStock: boolean;
  sortOrder: number;
  createdAt: string;
}

export type ReservationStatus = "reserved" | "picked_up" | "cancelled";

export interface ProductReservation {
  id: string;
  reservationCode: string;
  productId: string;
  productName: string;
  unitPriceCents: number;
  quantity: number;
  totalPriceCents: number;
  firstName: string;
  lastName: string;
  phone: string;
  status: ReservationStatus;
  createdAt: string;
}

export interface ShopPromotion {
  id: string;
  title: string;
  message: string;
  discountLabel: string;
  promoCode: string;
  validUntil: string;
  active: boolean;
  createdAt: string;
}

export interface BookingConfirmationData {
  id: string;
  confirmationCode: string;
  serviceName: string;
  barberName: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  priceCents: number;
  customerName: string;
  customerPhone: string;
}

export interface AppointmentRecord extends BookingConfirmationData {
  serviceId: string;
  barberId: string;
  customerEmail: string;
  notes: string;
  status: "confirmed" | "cancelled";
  createdAt: string;
}

export const bookingInputSchema = z.object({
  serviceId: z.string().trim().min(1, "Please select a service"),
  barberId: z.union([z.literal(ANY_BARBER_ID), z.string().trim().min(1)]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please pick a valid date"),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Please pick a valid time slot"),
  customerName: z.string().trim().min(2, "Please enter your full name").max(80),
  customerPhone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number")
    .max(30)
    .refine((val) => val.replace(/\D/g, "").length >= 7, "Please enter a valid phone number"),
  customerEmail: z
    .string()
    .trim()
    .max(120)
    .refine(
      (val) => val.length === 0 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      "Please enter a valid email address",
    ),
  notes: z.string().trim().max(300),
});

export const productReservationSchema = z.object({
  productId: z.string().trim().min(1, "Please select a product"),
  quantity: z.number().int().min(1, "Minimum quantity is 1").max(20, "Maximum quantity is 20"),
  firstName: z.string().trim().min(2, "Please enter your first name").max(60),
  lastName: z.string().trim().min(2, "Please enter your surname").max(60),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number")
    .max(30)
    .refine((val) => val.replace(/\D/g, "").length >= 7, "Please enter a valid phone number"),
});

export const productInputSchema = z.object({
  name: z.string().trim().min(2, "Product name is required").max(80),
  description: z.string().trim().min(4, "Add a short description").max(220),
  priceCents: z.number().int().min(100, "Price must be at least $1").max(100_000),
  inStock: z.boolean(),
});

export const promotionInputSchema = z.object({
  title: z.string().trim().min(3, "Offer headline is required").max(90),
  message: z.string().trim().min(5, "Offer details are required").max(220),
  discountLabel: z.string().trim().min(1, "Add a short tag (e.g. 20% OFF)").max(24),
  promoCode: z.string().trim().max(24),
  validUntil: z
    .string()
    .trim()
    .refine((val) => val === "" || /^\d{4}-\d{2}-\d{2}$/.test(val), "Use YYYY-MM-DD date format"),
  active: z.boolean(),
});

export function isPromotionCurrentlyActive(promo: ShopPromotion, todayIso: string): boolean {
  if (!promo.active) return false;
  if (promo.validUntil.length === 0) return true;
  return promo.validUntil >= todayIso;
}

export function generateReferenceCode(prefix: "VESA" | "SHOP"): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (const byte of bytes) {
    suffix += alphabet[byte % alphabet.length] ?? "A";
  }
  return `${prefix}-${suffix}`;
}

export const DEFAULT_SERVICES: ShopService[] = [
  {
    id: "svc-classic-cut",
    name: "Classic Haircut",
    description: "Precision scissor & clipper cut, hot-towel neck shave, and natural finish.",
    duration_minutes: 30,
    price_cents: 3500,
  },
  {
    id: "svc-skin-fade",
    name: "Skin Fade",
    description: "Seamless zero fade blended into textured length on top with sharp line-up.",
    duration_minutes: 40,
    price_cents: 4200,
  },
  {
    id: "svc-beard-trim",
    name: "Beard Trim & Shape",
    description: "Sculpted beard shaping, straight-razor cheek & neck lines, and cedar oil finish.",
    duration_minutes: 25,
    price_cents: 2200,
  },
  {
    id: "svc-cut-beard",
    name: "Cut & Beard Combo",
    description: "Our signature haircut or fade paired with full hot-towel beard grooming.",
    duration_minutes: 60,
    price_cents: 5800,
  },
];

export const DEFAULT_BARBERS: ShopBarber[] = [
  { id: "barber-vesa", name: "Vesa", role: "Master Barber & Founder" },
  { id: "barber-arben", name: "Arben", role: "Senior Barber · Fades" },
  { id: "barber-leo", name: "Leo", role: "Classic Cuts & Beard Craft" },
];

export const DEFAULT_PRODUCTS: ShopProduct[] = [
  {
    id: "prod-matte-clay",
    name: "Vesa Matte Sculpting Clay",
    description: "Strong reworkable hold with a dry, natural finish — washes out effortlessly.",
    priceCents: 2400,
    inStock: true,
    sortOrder: 1,
    createdAt: "2026-11-01T09:00:00.000Z",
  },
  {
    id: "prod-beard-oil",
    name: "Cedar & Bergamot Beard Oil",
    description: "Cold-pressed jojoba and argan oil blend that softens coarse beards and soothes skin.",
    priceCents: 2800,
    inStock: true,
    sortOrder: 2,
    createdAt: "2026-11-01T09:05:00.000Z",
  },
  {
    id: "prod-sea-salt",
    name: "Sea Salt Texture Spray",
    description: "Lightweight volume and effortless movement before blow-drying or air-drying.",
    priceCents: 2200,
    inStock: true,
    sortOrder: 3,
    createdAt: "2026-11-01T09:10:00.000Z",
  },
];

export const DEFAULT_PROMOTIONS: ShopPromotion[] = [
  {
    id: "promo-welcome-combo",
    title: "Weekday Cut & Beard Offer",
    message: "Book any Cut & Beard Combo Tuesday–Thursday and enjoy 15% off in the shop.",
    discountLabel: "15% OFF",
    promoCode: "VESA15",
    validUntil: "",
    active: true,
    createdAt: "2026-11-01T09:00:00.000Z",
  },
];