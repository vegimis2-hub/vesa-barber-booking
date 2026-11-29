import { z } from "zod";
import servicesJson from "@/config/services.json";
import barbersJson from "@/config/barbers.json";
import productsJson from "@/config/products.json";
import promotionsJson from "@/config/promotions.json";
import { getShopAsset } from "@/lib/shop-config";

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

export const DEFAULT_SERVICES: ShopService[] = servicesJson.map((row) => {
  const service = serviceInputSchema.parse({ ...row, durationMinutes: row.duration_minutes, priceCents: row.price_cents });
  return { id: row.id, name: service.name, description: service.description, duration_minutes: service.durationMinutes, price_cents: service.priceCents, active: service.active, sortOrder: row.sortOrder };
});
export const DEFAULT_BARBERS: ShopBarber[] = barbersJson.map((row) => ({ id: row.id, ...barberInputSchema.parse({ ...row, photoUrl: getShopAsset(row.photoKey) }), sortOrder: row.sortOrder }));
export const DEFAULT_PRODUCTS: ShopProduct[] = productsJson.map((row) => ({ id: row.id, ...productInputSchema.parse({ ...row, imageUrl: getShopAsset(row.photoKey) }), inStock: row.stockQuantity > 0 && row.inStock, sortOrder: row.sortOrder, createdAt: row.createdAt }));
export const DEFAULT_PROMOTIONS: ShopPromotion[] = promotionsJson.map((row) => ({ id: row.id, ...promotionInputSchema.parse(row), createdAt: row.createdAt }));
