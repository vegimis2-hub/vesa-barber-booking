import type { BookedSlot, ShopBarber, ShopService } from "@/lib/booking-schedule";
import {
  DEFAULT_BARBERS, DEFAULT_PRODUCTS, DEFAULT_PROMOTIONS, DEFAULT_SERVICES,
  type ActivityLog, type AppointmentRecord, type ProductReservation, type ReservationStatus,
  type ShopProduct, type ShopPromotion,
} from "@/lib/shop-models";

import { SHOP_STORAGE_PREFIX } from "@/lib/shop-config";
const STORAGE_KEY = `${SHOP_STORAGE_PREFIX}-preview-v2`;

export interface LocalDbState {
  services: ShopService[];
  barbers: ShopBarber[];
  products: ShopProduct[];
  promotions: ShopPromotion[];
  appointments: AppointmentRecord[];
  reservations: ProductReservation[];
  activityLogs: ActivityLog[];
}

function createInitialState(): LocalDbState {
  return { services: DEFAULT_SERVICES, barbers: DEFAULT_BARBERS, products: DEFAULT_PRODUCTS, promotions: DEFAULT_PROMOTIONS, appointments: [], reservations: [], activityLogs: [] };
}

export function readLocalDb(): LocalDbState {
  if (typeof window === "undefined") return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<LocalDbState>;
    return {
      services: Array.isArray(parsed.services) && parsed.services.length ? parsed.services : DEFAULT_SERVICES,
      barbers: Array.isArray(parsed.barbers) && parsed.barbers.length ? parsed.barbers : DEFAULT_BARBERS,
      products: Array.isArray(parsed.products) ? parsed.products : DEFAULT_PRODUCTS,
      promotions: Array.isArray(parsed.promotions) ? parsed.promotions : DEFAULT_PROMOTIONS,
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
      reservations: Array.isArray(parsed.reservations) ? parsed.reservations : [],
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
    };
  } catch { return createInitialState(); }
}

export function writeLocalDb(next: LocalDbState): void {
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function getLocalBookedSlots(dateStr: string): BookedSlot[] {
  return readLocalDb().appointments.filter((a) => a.date === dateStr && a.status === "confirmed").map((a) => ({ barber_id: a.barberId, start_time: a.startTime, end_time: a.endTime }));
}

export function saveLocalAppointment(record: AppointmentRecord, log: ActivityLog): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, appointments: [record, ...db.appointments], activityLogs: [log, ...db.activityLogs] });
}

export function cancelLocalAppointment(appointmentId: string, log: ActivityLog): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, appointments: db.appointments.map((a) => a.id === appointmentId ? { ...a, status: "cancelled" as const } : a), activityLogs: [log, ...db.activityLogs] });
}

export function saveLocalProduct(product: ShopProduct): void {
  const db = readLocalDb();
  const products = db.products.some((p) => p.id === product.id) ? db.products.map((p) => p.id === product.id ? product : p) : [...db.products, product];
  writeLocalDb({ ...db, products });
}

export function deleteLocalProduct(productId: string): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, products: db.products.filter((p) => p.id !== productId) });
}

export function saveLocalService(service: ShopService): void {
  const db = readLocalDb();
  const services = db.services.some((s) => s.id === service.id) ? db.services.map((s) => s.id === service.id ? service : s) : [...db.services, service];
  writeLocalDb({ ...db, services });
}

export function deleteLocalService(serviceId: string): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, services: db.services.filter((s) => s.id !== serviceId) });
}

export function saveLocalBarber(barber: ShopBarber): void {
  const db = readLocalDb();
  const barbers = db.barbers.some((b) => b.id === barber.id) ? db.barbers.map((b) => b.id === barber.id ? barber : b) : [...db.barbers, barber];
  writeLocalDb({ ...db, barbers });
}

export function deleteLocalBarber(barberId: string): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, barbers: db.barbers.filter((b) => b.id !== barberId) });
}

export function saveLocalReservation(reservation: ProductReservation, log: ActivityLog): boolean {
  const db = readLocalDb();
  const product = db.products.find((p) => p.id === reservation.productId);
  if (!product || !product.inStock || product.stockQuantity < reservation.quantity) return false;
  const stockQuantity = product.stockQuantity - reservation.quantity;
  const products = db.products.map((p) => p.id === product.id ? { ...p, stockQuantity, inStock: stockQuantity > 0, lastReservationId: reservation.id } : p);
  writeLocalDb({ ...db, products, reservations: [reservation, ...db.reservations], activityLogs: [log, ...db.activityLogs] });
  return true;
}

export function updateLocalReservationStatus(reservationId: string, status: ReservationStatus, log: ActivityLog): void {
  const db = readLocalDb();
  const existing = db.reservations.find((r) => r.id === reservationId);
  if (!existing) return;
  let products = db.products;
  if (existing.status === "reserved" && status === "cancelled") {
    products = products.map((p) => p.id === existing.productId ? { ...p, stockQuantity: p.stockQuantity + existing.quantity, inStock: true } : p);
  }
  writeLocalDb({ ...db, products, reservations: db.reservations.map((r) => r.id === reservationId ? { ...r, status } : r), activityLogs: [log, ...db.activityLogs] });
}

export function saveLocalPromotion(promo: ShopPromotion): void {
  const db = readLocalDb();
  const promotions = db.promotions.some((p) => p.id === promo.id) ? db.promotions.map((p) => p.id === promo.id ? promo : p) : [promo, ...db.promotions];
  writeLocalDb({ ...db, promotions });
}

export function deleteLocalPromotion(promoId: string): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, promotions: db.promotions.filter((p) => p.id !== promoId) });
}
