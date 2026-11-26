import type { BookedSlot, ShopBarber, ShopService } from "@/lib/booking-schedule";
import {
  DEFAULT_BARBERS,
  DEFAULT_PRODUCTS,
  DEFAULT_PROMOTIONS,
  DEFAULT_SERVICES,
  type AppointmentRecord,
  type ProductReservation,
  type ReservationStatus,
  type ShopProduct,
  type ShopPromotion,
} from "@/lib/shop-models";

const STORAGE_KEY = "vesa-barber-preview-v1";

export interface LocalDbState {
  services: ShopService[];
  barbers: ShopBarber[];
  products: ShopProduct[];
  promotions: ShopPromotion[];
  appointments: AppointmentRecord[];
  reservations: ProductReservation[];
}

function createInitialState(): LocalDbState {
  return {
    services: DEFAULT_SERVICES,
    barbers: DEFAULT_BARBERS,
    products: DEFAULT_PRODUCTS,
    promotions: DEFAULT_PROMOTIONS,
    appointments: [],
    reservations: [],
  };
}

export function readLocalDb(): LocalDbState {
  if (typeof window === "undefined") {
    return createInitialState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<LocalDbState>;
    return {
      services: Array.isArray(parsed.services) && parsed.services.length > 0 ? parsed.services : DEFAULT_SERVICES,
      barbers: Array.isArray(parsed.barbers) && parsed.barbers.length > 0 ? parsed.barbers : DEFAULT_BARBERS,
      products: Array.isArray(parsed.products) ? parsed.products : DEFAULT_PRODUCTS,
      promotions: Array.isArray(parsed.promotions) ? parsed.promotions : DEFAULT_PROMOTIONS,
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
      reservations: Array.isArray(parsed.reservations) ? parsed.reservations : [],
    };
  } catch {
    return createInitialState();
  }
}

export function writeLocalDb(next: LocalDbState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function getLocalBookedSlots(dateStr: string): BookedSlot[] {
  const db = readLocalDb();
  return db.appointments
    .filter((a) => a.date === dateStr && a.status === "confirmed")
    .map((a) => ({
      barber_id: a.barberId,
      start_time: a.startTime,
      end_time: a.endTime,
    }));
}

export function saveLocalAppointment(record: AppointmentRecord): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, appointments: [record, ...db.appointments] });
}

export function cancelLocalAppointment(appointmentId: string): void {
  const db = readLocalDb();
  writeLocalDb({
    ...db,
    appointments: db.appointments.map((a) =>
      a.id === appointmentId ? { ...a, status: "cancelled" as const } : a,
    ),
  });
}

export function saveLocalProduct(product: ShopProduct): void {
  const db = readLocalDb();
  const exists = db.products.some((p) => p.id === product.id);
  const products = exists
    ? db.products.map((p) => (p.id === product.id ? product : p))
    : [...db.products, product];
  writeLocalDb({ ...db, products });
}

export function deleteLocalProduct(productId: string): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, products: db.products.filter((p) => p.id !== productId) });
}

export function saveLocalReservation(reservation: ProductReservation): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, reservations: [reservation, ...db.reservations] });
}

export function updateLocalReservationStatus(
  reservationId: string,
  status: ReservationStatus,
): void {
  const db = readLocalDb();
  writeLocalDb({
    ...db,
    reservations: db.reservations.map((r) => (r.id === reservationId ? { ...r, status } : r)),
  });
}

export function saveLocalPromotion(promo: ShopPromotion): void {
  const db = readLocalDb();
  const exists = db.promotions.some((p) => p.id === promo.id);
  const promotions = exists
    ? db.promotions.map((p) => (p.id === promo.id ? promo : p))
    : [promo, ...db.promotions];
  writeLocalDb({ ...db, promotions });
}

export function deleteLocalPromotion(promoId: string): void {
  const db = readLocalDb();
  writeLocalDb({ ...db, promotions: db.promotions.filter((p) => p.id !== promoId) });
}