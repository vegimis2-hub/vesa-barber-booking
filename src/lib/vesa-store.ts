import {
  collection, deleteDoc, doc, getDocs, orderBy, query, runTransaction, setDoc,
  updateDoc, where, writeBatch,
} from "firebase/firestore";

import {
  buildSlotLockId, formatMinutesToTime, getNextOpenDate, getSlotLockBlocks,
  isShopOpenDate, MAX_BOOKING_DAYS_AHEAD, parseIsoDate, parseTimeToMinutes,
  resolveAvailableBarberId, SHOP_CLOSE_MINUTES, SHOP_OPEN_MINUTES, toIsoDateUtc,
  type BookedSlot, type ShopBarber, type ShopService,
} from "@/lib/booking-schedule";
import { getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase";
import {
  barberInputSchema, bookingInputSchema, canReserveQuantity, DEFAULT_BARBERS,
  DEFAULT_PRODUCTS, DEFAULT_PROMOTIONS, DEFAULT_SERVICES, generateReferenceCode,
  productInputSchema, productReservationSchema, promotionInputSchema, serviceInputSchema,
  type ActivityLog, type AppointmentRecord, type BookingConfirmationData,
  type ProductReservation, type ReservationStatus, type ShopProduct, type ShopPromotion,
} from "@/lib/shop-models";
import {
  cancelLocalAppointment, deleteLocalBarber, deleteLocalProduct, deleteLocalPromotion,
  deleteLocalService, getLocalBookedSlots, readLocalDb, saveLocalAppointment,
  saveLocalBarber, saveLocalProduct, saveLocalPromotion, saveLocalReservation,
  saveLocalService, updateLocalReservationStatus,
} from "@/lib/vesa-local-store";

export interface StorefrontSnapshot {
  services: ShopService[];
  barbers: ShopBarber[];
  products: ShopProduct[];
  promotions: ShopPromotion[];
  todayDate: string;
  initialDate: string;
  initialBookedSlots: BookedSlot[];
}

export interface AdminDashboardData {
  services: ShopService[];
  barbers: ShopBarber[];
  products: ShopProduct[];
  promotions: ShopPromotion[];
  reservations: ProductReservation[];
  appointments: AppointmentRecord[];
  activityLogs: ActivityLog[];
  firestoreNeedsSeed: boolean;
}

function makeId(prefix: string): string {
  return `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 12) : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
}

function mapProduct(id: string, raw: Record<string, unknown>): ShopProduct {
  const stockQuantity = Math.max(0, Number(raw["stockQuantity"] ?? (raw["inStock"] === false ? 0 : 1)));
  return {
    id, name: String(raw["name"] ?? ""), description: String(raw["description"] ?? ""),
    priceCents: Number(raw["priceCents"] ?? 0), stockQuantity,
    inStock: stockQuantity > 0 && raw["inStock"] !== false,
    imageUrl: String(raw["imageUrl"] ?? ""), sortOrder: Number(raw["sortOrder"] ?? 100),
    createdAt: String(raw["createdAt"] ?? ""),
    ...(raw["lastReservationId"] ? { lastReservationId: String(raw["lastReservationId"]) } : {}),
  };
}

function mapBarber(id: string, raw: Record<string, unknown>): ShopBarber {
  return {
    id, name: String(raw["name"] ?? ""), role: String(raw["role"] ?? ""),
    photoUrl: String(raw["photoUrl"] ?? ""),
    workDays: Array.isArray(raw["workDays"]) ? raw["workDays"].map(Number) : [0, 2, 3, 4, 5, 6],
    workStart: String(raw["workStart"] ?? "09:00"), workEnd: String(raw["workEnd"] ?? "19:00"),
    holidays: Array.isArray(raw["holidays"]) ? raw["holidays"].map(String) : [],
    active: raw["active"] !== false, sortOrder: Number(raw["sortOrder"] ?? 100),
  };
}

function mapService(id: string, raw: Record<string, unknown>): ShopService {
  return {
    id, name: String(raw["name"] ?? ""), description: String(raw["description"] ?? ""),
    duration_minutes: Number(raw["durationMinutes"] ?? 30), price_cents: Number(raw["priceCents"] ?? 0),
    active: raw["active"] !== false, sortOrder: Number(raw["sortOrder"] ?? 100),
  };
}

function mapLog(id: string, raw: Record<string, unknown>): ActivityLog {
  return {
    id, type: (raw["type"] as ActivityLog["type"]) ?? "appointment_booked",
    referenceId: String(raw["referenceId"] ?? ""), barberId: String(raw["barberId"] ?? ""),
    barberName: String(raw["barberName"] ?? ""), summary: String(raw["summary"] ?? ""),
    date: String(raw["date"] ?? ""), startTime: String(raw["startTime"] ?? ""), createdAt: String(raw["createdAt"] ?? ""),
  };
}

export async function fetchBookedSlotsForDate(dateStr: string): Promise<BookedSlot[]> {
  const db = getFirebaseDb();
  if (!db) return getLocalBookedSlots(dateStr);
  const snap = await getDocs(query(collection(db, "bookedSlots"), where("date", "==", dateStr)));
  const seen = new Set<string>();
  const slots: BookedSlot[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    const barberId = String(d["barberId"] ?? ""), startTime = String(d["startTime"] ?? ""), endTime = String(d["endTime"] ?? "");
    const key = `${barberId}|${startTime}|${endTime}`;
    if (barberId && startTime && endTime && !seen.has(key)) {
      seen.add(key);
      slots.push({ barber_id: barberId, start_time: startTime, end_time: endTime });
    }
  });
  return slots;
}

export async function fetchStorefrontSnapshot(): Promise<StorefrontSnapshot> {
  const todayDate = toIsoDateUtc(new Date());
  const initialDate = getNextOpenDate(todayDate);
  const db = getFirebaseDb();
  if (!db) {
    const local = readLocalDb();
    return { services: local.services.filter((s) => s.active !== false), barbers: local.barbers.filter((b) => b.active !== false), products: local.products, promotions: local.promotions, todayDate, initialDate, initialBookedSlots: getLocalBookedSlots(initialDate) };
  }
  const [servicesSnap, barbersSnap, productsSnap, promosSnap, initialBookedSlots] = await Promise.all([
    getDocs(query(collection(db, "services"), orderBy("sortOrder", "asc"))),
    getDocs(query(collection(db, "barbers"), orderBy("sortOrder", "asc"))),
    getDocs(query(collection(db, "products"), orderBy("sortOrder", "asc"))),
    getDocs(query(collection(db, "promotions"), orderBy("createdAt", "desc"))),
    fetchBookedSlotsForDate(initialDate),
  ]);
  const services = servicesSnap.docs.map((d) => mapService(d.id, d.data())).filter((s) => s.active !== false && s.name);
  const barbers = barbersSnap.docs.map((d) => mapBarber(d.id, d.data())).filter((b) => b.active !== false && b.name);
  return {
    services: services.length ? services : DEFAULT_SERVICES,
    barbers: barbers.length ? barbers : DEFAULT_BARBERS,
    products: productsSnap.docs.map((d) => mapProduct(d.id, d.data())),
    promotions: promosSnap.docs.map((d) => ({ id: d.id, title: String(d.data()["title"] ?? ""), message: String(d.data()["message"] ?? ""), discountLabel: String(d.data()["discountLabel"] ?? ""), promoCode: String(d.data()["promoCode"] ?? ""), validUntil: String(d.data()["validUntil"] ?? ""), active: d.data()["active"] === true, createdAt: String(d.data()["createdAt"] ?? "") })),
    todayDate, initialDate, initialBookedSlots,
  };
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function createAppointmentBooking(rawInput: unknown, services: readonly ShopService[], barbers: readonly ShopBarber[]): Promise<ActionResult<BookingConfirmationData>> {
  const parsed = bookingInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your booking details." };
  const data = parsed.data;
  const todayMs = parseIsoDate(toIsoDateUtc(new Date())).getTime(), targetMs = parseIsoDate(data.date).getTime();
  if (targetMs < todayMs) return { ok: false, error: "Please choose today or a future date." };
  if (targetMs > todayMs + MAX_BOOKING_DAYS_AHEAD * 86_400_000) return { ok: false, error: "Bookings can be made up to 60 days ahead." };
  if (!isShopOpenDate(data.date)) return { ok: false, error: "Vesa Barber Shop is closed on Mondays." };
  const service = services.find((s) => s.id === data.serviceId);
  if (!service) return { ok: false, error: "Selected service is unavailable." };
  const startMinutes = parseTimeToMinutes(data.startTime), endMinutes = startMinutes + service.duration_minutes;
  if (startMinutes < SHOP_OPEN_MINUTES || endMinutes > SHOP_CLOSE_MINUTES) return { ok: false, error: "Selected time is outside opening hours." };
  const assignedBarberId = resolveAvailableBarberId(data.barberId, barbers, data.startTime, service.duration_minutes, await fetchBookedSlotsForDate(data.date), data.date);
  if (!assignedBarberId) return { ok: false, error: "That barber is unavailable at this time. Please choose another slot." };
  const assignedBarber = barbers.find((b) => b.id === assignedBarberId);
  if (!assignedBarber) return { ok: false, error: "Selected barber is not available." };
  const appointmentId = makeId("apt"), endTime = formatMinutesToTime(endMinutes), createdAt = new Date().toISOString();
  const record: AppointmentRecord = {
    id: appointmentId, confirmationCode: generateReferenceCode("VESA"), serviceId: service.id,
    serviceName: service.name, barberId: assignedBarber.id, barberName: assignedBarber.name,
    date: data.date, startTime: data.startTime, endTime, durationMinutes: service.duration_minutes,
    priceCents: service.price_cents, customerName: data.customerName, customerPhone: data.customerPhone,
    customerEmail: data.customerEmail, notes: data.notes, status: "confirmed", createdAt,
  };
  const log: ActivityLog = { id: makeId("log"), type: "appointment_booked", referenceId: appointmentId, barberId: assignedBarber.id, barberName: assignedBarber.name, summary: `${service.name} booked with ${assignedBarber.name}`, date: data.date, startTime: data.startTime, createdAt };
  const db = getFirebaseDb();
  if (!db) { saveLocalAppointment(record, log); return { ok: true, data: record }; }
  try {
    await runTransaction(db, async (tx) => {
      const lockRefs = getSlotLockBlocks(data.startTime, service.duration_minutes).map((block) => doc(db, "bookedSlots", buildSlotLockId(data.date, assignedBarber.id, block)));
      const snaps = await Promise.all(lockRefs.map((ref) => tx.get(ref)));
      if (snaps.some((s) => s.exists())) throw new Error("SLOT_TAKEN");
      lockRefs.forEach((ref) => tx.set(ref, { date: data.date, barberId: assignedBarber.id, startTime: data.startTime, endTime, appointmentId }));
      tx.set(doc(db, "appointments", appointmentId), record);
      tx.set(doc(db, "activityLogs", log.id), log);
    });
    return { ok: true, data: record };
  } catch (error) {
    if (error instanceof Error && error.message === "SLOT_TAKEN") return { ok: false, error: "That time slot was just taken. Please pick another time." };
    console.error("Firestore booking failed:", error);
    return { ok: false, error: "Could not save your booking right now. Please try again." };
  }
}

export async function createProductReservation(rawInput: unknown, products: readonly ShopProduct[]): Promise<ActionResult<ProductReservation>> {
  const parsed = productReservationSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your reservation details." };
  const data = parsed.data;
  const product = products.find((p) => p.id === data.productId);
  if (!product || !canReserveQuantity(product, data.quantity)) return { ok: false, error: `Only ${product?.stockQuantity ?? 0} item(s) are available.` };
  const createdAt = new Date().toISOString();
  const reservation: ProductReservation = { id: makeId("res"), reservationCode: generateReferenceCode("SHOP"), productId: product.id, productName: product.name, unitPriceCents: product.priceCents, quantity: data.quantity, totalPriceCents: product.priceCents * data.quantity, firstName: data.firstName, lastName: data.lastName, phone: data.phone, status: "reserved", createdAt };
  const log: ActivityLog = { id: makeId("log"), type: "product_reserved", referenceId: reservation.id, barberId: "", barberName: "", summary: `${reservation.quantity} × ${product.name} reserved`, date: "", startTime: "", createdAt };
  const db = getFirebaseDb();
  if (!db) return saveLocalReservation(reservation, log) ? { ok: true, data: reservation } : { ok: false, error: "Stock changed. Please refresh and try again." };
  try {
    await runTransaction(db, async (tx) => {
      const productRef = doc(db, "products", product.id);
      const snap = await tx.get(productRef);
      if (!snap.exists()) throw new Error("OUT_OF_STOCK");
      const current = mapProduct(snap.id, snap.data());
      if (!canReserveQuantity(current, data.quantity)) throw new Error("OUT_OF_STOCK");
      reservation.productName = current.name;
      reservation.unitPriceCents = current.priceCents;
      reservation.totalPriceCents = current.priceCents * data.quantity;
      const stockQuantity = current.stockQuantity - data.quantity;
      tx.update(productRef, { stockQuantity, inStock: stockQuantity > 0, lastReservationId: reservation.id });
      tx.set(doc(db, "productReservations", reservation.id), reservation);
      tx.set(doc(db, "activityLogs", log.id), log);
    });
    return { ok: true, data: reservation };
  } catch (error) {
    console.error("Firestore reservation failed:", error);
    return { ok: false, error: error instanceof Error && error.message === "OUT_OF_STOCK" ? "Not enough stock remaining. Please refresh." : "Could not complete your reservation. Please try again." };
  }
}

export async function fetchAdminDashboardData(): Promise<AdminDashboardData> {
  const db = getFirebaseDb();
  if (!db) { const local = readLocalDb(); return { ...local, firestoreNeedsSeed: false }; }
  const [servicesSnap, barbersSnap, productsSnap, promosSnap, reservationsSnap, appointmentsSnap, logsSnap] = await Promise.all([
    getDocs(query(collection(db, "services"), orderBy("sortOrder", "asc"))),
    getDocs(query(collection(db, "barbers"), orderBy("sortOrder", "asc"))),
    getDocs(query(collection(db, "products"), orderBy("sortOrder", "asc"))),
    getDocs(query(collection(db, "promotions"), orderBy("createdAt", "desc"))),
    getDocs(query(collection(db, "productReservations"), orderBy("createdAt", "desc"))),
    getDocs(query(collection(db, "appointments"), orderBy("date", "asc"))),
    getDocs(query(collection(db, "activityLogs"), orderBy("createdAt", "desc"))),
  ]);
  const products = productsSnap.docs.map((d) => mapProduct(d.id, d.data()));
  const reservations = reservationsSnap.docs.map((d) => { const r = d.data(); return { id: d.id, reservationCode: String(r["reservationCode"] ?? ""), productId: String(r["productId"] ?? ""), productName: String(r["productName"] ?? ""), unitPriceCents: Number(r["unitPriceCents"] ?? 0), quantity: Number(r["quantity"] ?? 1), totalPriceCents: Number(r["totalPriceCents"] ?? 0), firstName: String(r["firstName"] ?? ""), lastName: String(r["lastName"] ?? ""), phone: String(r["phone"] ?? ""), status: (r["status"] as ReservationStatus) ?? "reserved", createdAt: String(r["createdAt"] ?? "") }; });
  const appointments = appointmentsSnap.docs.map((d) => { const r = d.data(); return { id: d.id, confirmationCode: String(r["confirmationCode"] ?? ""), serviceId: String(r["serviceId"] ?? ""), serviceName: String(r["serviceName"] ?? ""), barberId: String(r["barberId"] ?? ""), barberName: String(r["barberName"] ?? ""), date: String(r["date"] ?? ""), startTime: String(r["startTime"] ?? ""), endTime: String(r["endTime"] ?? ""), durationMinutes: Number(r["durationMinutes"] ?? 30), priceCents: Number(r["priceCents"] ?? 0), customerName: String(r["customerName"] ?? ""), customerPhone: String(r["customerPhone"] ?? ""), customerEmail: String(r["customerEmail"] ?? ""), notes: String(r["notes"] ?? ""), status: r["status"] === "cancelled" ? "cancelled" as const : "confirmed" as const, createdAt: String(r["createdAt"] ?? "") }; });
  return {
    services: servicesSnap.docs.map((d) => mapService(d.id, d.data())), barbers: barbersSnap.docs.map((d) => mapBarber(d.id, d.data())), products,
    promotions: promosSnap.docs.map((d) => ({ id: d.id, title: String(d.data()["title"] ?? ""), message: String(d.data()["message"] ?? ""), discountLabel: String(d.data()["discountLabel"] ?? ""), promoCode: String(d.data()["promoCode"] ?? ""), validUntil: String(d.data()["validUntil"] ?? ""), active: d.data()["active"] === true, createdAt: String(d.data()["createdAt"] ?? "") })),
    reservations, appointments, activityLogs: logsSnap.docs.map((d) => mapLog(d.id, d.data())), firestoreNeedsSeed: servicesSnap.empty && products.length === 0,
  };
}

export async function upsertShopProduct(rawInput: unknown, existingId?: string, sortOrder = 50, createdAt = new Date().toISOString()): Promise<ActionResult<ShopProduct>> {
  const parsed = productInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check product details." };
  const product: ShopProduct = { id: existingId ?? makeId("prod"), ...parsed.data, inStock: parsed.data.stockQuantity > 0, sortOrder, createdAt };
  const db = getFirebaseDb();
  if (!db) { saveLocalProduct(product); return { ok: true, data: product }; }
  await setDoc(doc(db, "products", product.id), product, { merge: true });
  return { ok: true, data: product };
}

export async function removeShopProduct(productId: string): Promise<void> { const db = getFirebaseDb(); if (!db) return deleteLocalProduct(productId); await deleteDoc(doc(db, "products", productId)); }

export async function upsertShopService(rawInput: unknown, existingId?: string, sortOrder = 50): Promise<ActionResult<ShopService>> {
  const parsed = serviceInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check service details." };
  const service: ShopService = { id: existingId ?? makeId("svc"), name: parsed.data.name, description: parsed.data.description, duration_minutes: parsed.data.durationMinutes, price_cents: parsed.data.priceCents, active: parsed.data.active, sortOrder };
  const db = getFirebaseDb();
  if (!db) { saveLocalService(service); return { ok: true, data: service }; }
  await setDoc(doc(db, "services", service.id), { name: service.name, description: service.description, durationMinutes: service.duration_minutes, priceCents: service.price_cents, active: service.active, sortOrder }, { merge: true });
  return { ok: true, data: service };
}

export async function removeShopService(serviceId: string): Promise<void> { const db = getFirebaseDb(); if (!db) return deleteLocalService(serviceId); await deleteDoc(doc(db, "services", serviceId)); }

export async function upsertShopBarber(rawInput: unknown, existingId?: string, sortOrder = 50): Promise<ActionResult<ShopBarber>> {
  const parsed = barberInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check barber details." };
  if (parseTimeToMinutes(parsed.data.workEnd) <= parseTimeToMinutes(parsed.data.workStart)) return { ok: false, error: "End time must be after start time." };
  const barber: ShopBarber = { id: existingId ?? makeId("barber"), ...parsed.data, sortOrder };
  const db = getFirebaseDb();
  if (!db) { saveLocalBarber(barber); return { ok: true, data: barber }; }
  await setDoc(doc(db, "barbers", barber.id), barber, { merge: true });
  return { ok: true, data: barber };
}

export async function removeShopBarber(barberId: string): Promise<void> { const db = getFirebaseDb(); if (!db) return deleteLocalBarber(barberId); await deleteDoc(doc(db, "barbers", barberId)); }

export async function setReservationStatus(reservation: ProductReservation, status: ReservationStatus): Promise<void> {
  const log: ActivityLog = { id: makeId("log"), type: "reservation_updated", referenceId: reservation.id, barberId: "", barberName: "", summary: `${reservation.productName} marked ${status.replace("_", " ")}`, date: "", startTime: "", createdAt: new Date().toISOString() };
  const db = getFirebaseDb();
  if (!db) return updateLocalReservationStatus(reservation.id, status, log);
  await runTransaction(db, async (tx) => {
    const reservationRef = doc(db, "productReservations", reservation.id);
    const snap = await tx.get(reservationRef);
    const previousStatus = snap.data()?.["status"] as ReservationStatus | undefined;
    if (previousStatus === "reserved" && status === "cancelled") {
      const productRef = doc(db, "products", reservation.productId);
      const productSnap = await tx.get(productRef);
      if (productSnap.exists()) {
        const stockQuantity = Number(productSnap.data()["stockQuantity"] ?? 0) + reservation.quantity;
        tx.update(productRef, { stockQuantity, inStock: true });
      }
    }
    tx.update(reservationRef, { status });
    tx.set(doc(db, "activityLogs", log.id), log);
  });
}

export async function upsertShopPromotion(rawInput: unknown, existingId?: string): Promise<ActionResult<ShopPromotion>> {
  const parsed = promotionInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check offer details." };
  const promo: ShopPromotion = { id: existingId ?? makeId("promo"), ...parsed.data, promoCode: parsed.data.promoCode.toUpperCase(), createdAt: new Date().toISOString() };
  const db = getFirebaseDb();
  if (!db) { saveLocalPromotion(promo); return { ok: true, data: promo }; }
  await setDoc(doc(db, "promotions", promo.id), promo, { merge: true });
  return { ok: true, data: promo };
}

export async function removeShopPromotion(promoId: string): Promise<void> { const db = getFirebaseDb(); if (!db) return deleteLocalPromotion(promoId); await deleteDoc(doc(db, "promotions", promoId)); }

export async function cancelAppointmentByAdmin(appointment: AppointmentRecord): Promise<void> {
  const log: ActivityLog = { id: makeId("log"), type: "appointment_cancelled", referenceId: appointment.id, barberId: appointment.barberId, barberName: appointment.barberName, summary: `${appointment.serviceName} cancelled for ${appointment.barberName}`, date: appointment.date, startTime: appointment.startTime, createdAt: new Date().toISOString() };
  const db = getFirebaseDb();
  if (!db) return cancelLocalAppointment(appointment.id, log);
  const batch = writeBatch(db);
  batch.update(doc(db, "appointments", appointment.id), { status: "cancelled" });
  getSlotLockBlocks(appointment.startTime, appointment.durationMinutes).forEach((block) => batch.delete(doc(db, "bookedSlots", buildSlotLockId(appointment.date, appointment.barberId, block))));
  batch.set(doc(db, "activityLogs", log.id), log);
  await batch.commit();
}

export async function seedStarterCatalogToFirestore(): Promise<void> {
  const db = getFirebaseDb();
  if (!db || !isFirebaseConfigured()) return;
  const batch = writeBatch(db);
  DEFAULT_SERVICES.forEach((service) => batch.set(doc(db, "services", service.id), { name: service.name, description: service.description, durationMinutes: service.duration_minutes, priceCents: service.price_cents, sortOrder: service.sortOrder, active: true }));
  DEFAULT_BARBERS.forEach((barber) => batch.set(doc(db, "barbers", barber.id), barber));
  DEFAULT_PRODUCTS.forEach((product) => batch.set(doc(db, "products", product.id), product));
  DEFAULT_PROMOTIONS.forEach((promo) => batch.set(doc(db, "promotions", promo.id), promo));
  await batch.commit();
}
