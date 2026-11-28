import { z } from "zod";

import { ANY_BARBER_ID, type ShopBarber, type ShopService } from "@/lib/booking-schedule";

export interface ShopProduct {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  stockQuantity: number;
  inStock: boolean;
  imageUrl: string;
  sortOrder: number;
  createdAt: string;
  lastReservationId?: string;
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

export interface ActivityLog {
  id: string;
  type: "appointment_booked" | "appointment_cancelled" | "product_reserved" | "reservation_updated";
  referenceId: string;
  barberId: string;
  barberName: string;
  summary: string;
  date: string;
  startTime: string;
  createdAt: string;
}

const phoneSchema = z
  .string()
  .trim()
  .min(7, "Please enter a valid phone number")
  .max(30)
  .refine((val) => val.replace(/\D/g, "").length >= 7, "Please enter a valid phone number");

export const bookingInputSchema = z.object({
  serviceId: z.string().trim().min(1, "Please select a service"),
  barberId: z.union([z.literal(ANY_BARBER_ID), z.string().trim().min(1)]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please pick a valid date"),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Please pick a valid time slot"),
  customerName: z.string().trim().min(2, "Please enter your full name").max(80),
  customerPhone: phoneSchema,
  customerEmail: z
    .string()
    .trim()
    .max(120)
    .refine((val) => val.length === 0 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), "Please enter a valid email address"),
  notes: z.string().trim().max(300),
});

export const productReservationSchema = z.object({
  productId: z.string().trim().min(1, "Please select a product"),
  quantity: z.number().int().min(1, "Minimum quantity is 1").max(20, "Maximum quantity is 20"),
  firstName: z.string().trim().min(2, "Please enter your first name").max(60),
  lastName: z.string().trim().min(2, "Please enter your surname").max(60),
  phone: phoneSchema,
});

const photoSchema = z.string().trim().max(650_000, "Photo is too large").refine(
  (value) => value === "" || value.startsWith("/") || value.startsWith("https://") || value.startsWith("data:image/"),
  "Use an HTTPS image URL or upload an image",
);

export const productInputSchema = z.object({
  name: z.string().trim().min(2, "Product name is required").max(80),
  description: z.string().trim().min(4, "Add a short description").max(220),
  priceCents: z.number().int().min(100, "Price must be at least 1 MKD").max(10_000_000),
  stockQuantity: z.number().int().min(0).max(10_000),
  imageUrl: photoSchema,
});

export const serviceInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(4).max(220),
  durationMinutes: z.number().int().min(5).max(240),
  priceCents: z.number().int().min(0).max(10_000_000),
  active: z.boolean(),
});

export const barberInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  role: z.string().trim().min(2).max(100),
  photoUrl: photoSchema,
  workDays: z.array(z.number().int().min(0).max(6)).min(1),
  workStart: z.string().regex(/^\d{2}:\d{2}$/),
  workEnd: z.string().regex(/^\d{2}:\d{2}$/),
  holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60),
  active: z.boolean(),
});

export const promotionInputSchema = z.object({
  title: z.string().trim().min(3, "Offer headline is required").max(90),
  message: z.string().trim().min(5, "Offer details are required").max(220),
  discountLabel: z.string().trim().min(1, "Add a short tag").max(24),
  promoCode: z.string().trim().max(24),
  validUntil: z.string().trim().refine((val) => val === "" || /^\d{4}-\d{2}-\d{2}$/.test(val), "Use YYYY-MM-DD date format"),
  active: z.boolean(),
});

export function isPromotionCurrentlyActive(promo: ShopPromotion, todayIso: string): boolean {
  return promo.active && (promo.validUntil.length === 0 || promo.validUntil >= todayIso);
}

export function canReserveQuantity(product: ShopProduct, quantity: number): boolean {
  return product.inStock && Number.isInteger(quantity) && quantity >= 1 && quantity <= product.stockQuantity;
}

export function generateReferenceCode(prefix: "VESA" | "SHOP"): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (const byte of bytes) suffix += alphabet[byte % alphabet.length] ?? "A";
  return `${prefix}-${suffix}`;
}

export const DEFAULT_SERVICES: ShopService[] = [
  { id: "svc-haircut", name: "Hair Cut", description: "A clean, tailored cut finished to your preference.", duration_minutes: 30, price_cents: 35_000, active: true, sortOrder: 1 },
  { id: "svc-shave", name: "Shave", description: "Traditional close shave with hot towel and skin care.", duration_minutes: 20, price_cents: 20_000, active: true, sortOrder: 2 },
  { id: "svc-head-wash", name: "Head Wash", description: "Refreshing shampoo, scalp massage, and clean finish.", duration_minutes: 15, price_cents: 15_000, active: true, sortOrder: 3 },
  { id: "svc-color", name: "Color", description: "Professional hair color with consultation and finish.", duration_minutes: 60, price_cents: 70_000, active: true, sortOrder: 4 },
  { id: "svc-kids-haircut", name: "Kids Hair Cut", description: "A patient, comfortable haircut for children.", duration_minutes: 25, price_cents: 25_000, active: true, sortOrder: 5 },
];

export const DEFAULT_BARBERS: ShopBarber[] = [
  { id: "barber-vesa", name: "Vesa", role: "Master Barber & Founder", photoUrl: "/images/barber-vesa.jpg", workDays: [0, 2, 3, 4, 5, 6], workStart: "09:00", workEnd: "19:00", holidays: [], active: true, sortOrder: 1 },
  { id: "barber-arben", name: "Arben", role: "Senior Barber", photoUrl: "/images/barber-arben.jpg", workDays: [2, 3, 4, 5, 6], workStart: "09:00", workEnd: "19:00", holidays: [], active: true, sortOrder: 2 },
  { id: "barber-leo", name: "Leo", role: "Classic Cuts & Shaves", photoUrl: "/images/barber-leo.jpg", workDays: [0, 2, 3, 4, 5, 6], workStart: "11:00", workEnd: "19:00", holidays: [], active: true, sortOrder: 3 },
];

export const DEFAULT_PRODUCTS: ShopProduct[] = [
  { id: "prod-matte-clay", name: "Vesa Matte Sculpting Clay", description: "Strong reworkable hold with a dry, natural finish.", priceCents: 1_200_00, stockQuantity: 12, inStock: true, imageUrl: "/images/product-styling-clay.jpg", sortOrder: 1, createdAt: "2026-11-01T09:00:00.000Z" },
  { id: "prod-beard-oil", name: "Cedar & Bergamot Beard Oil", description: "Jojoba and argan blend for a softer, healthy beard.", priceCents: 950_00, stockQuantity: 8, inStock: true, imageUrl: "/images/product-beard-oil.jpg", sortOrder: 2, createdAt: "2026-11-01T09:05:00.000Z" },
  { id: "prod-sea-salt", name: "Sea Salt Texture Spray", description: "Lightweight volume and natural movement.", priceCents: 800_00, stockQuantity: 5, inStock: true, imageUrl: "/images/product-texture-spray.jpg", sortOrder: 3, createdAt: "2026-11-01T09:10:00.000Z" },
];

export const DEFAULT_PROMOTIONS: ShopPromotion[] = [
  { id: "promo-welcome", title: "Midweek welcome offer", message: "Book Tuesday–Thursday and receive 15% off your visit.", discountLabel: "15% OFF", promoCode: "VESA15", validUntil: "", active: true, createdAt: "2026-11-01T09:00:00.000Z" },
];
