import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

import {
  buildSlotLockId,
  formatMinutesToTime,
  getNextOpenDate,
  getSlotLockBlocks,
  isShopOpenDate,
  MAX_BOOKING_DAYS_AHEAD,
  parseIsoDate,
  parseTimeToMinutes,
  resolveAvailableBarberId,
  SHOP_CLOSE_MINUTES,
  SHOP_OPEN_MINUTES,
  toIsoDateUtc,
  type BookedSlot,
  type ShopBarber,
  type ShopService,
} from "@/lib/booking-schedule";
import { getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase";
import {
  bookingInputSchema,
  DEFAULT_BARBERS,
  DEFAULT_PRODUCTS,
  DEFAULT_PROMOTIONS,
  DEFAULT_SERVICES,
  generateReferenceCode,
  productInputSchema,
  productReservationSchema,
  promotionInputSchema,
  type AppointmentRecord,
  type BookingConfirmationData,
  type ProductReservation,
  type ReservationStatus,
  type ShopProduct,
  type ShopPromotion,
} from "@/lib/shop-models";
import {
  cancelLocalAppointment,
  deleteLocalProduct,
  deleteLocalPromotion,
  getLocalBookedSlots,
  readLocalDb,
  saveLocalAppointment,
  saveLocalProduct,
  saveLocalPromotion,
  saveLocalReservation,
  updateLocalReservationStatus,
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
  products: ShopProduct[];
  promotions: ShopPromotion[];
  reservations: ProductReservation[];
  appointments: AppointmentRecord[];
  firestoreNeedsSeed: boolean;
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function fetchBookedSlotsForDate(dateStr: string): Promise<BookedSlot[]> {
  const db = getFirebaseDb();
  if (!db) return getLocalBookedSlots(dateStr);

  const q = query(collection(db, "bookedSlots"), where("date", "==", dateStr));
  const snap = await getDocs(q);
  const seen = new Set<string>();
  const slots: BookedSlot[] = [];

  snap.forEach((docSnap) => {
    const d = docSnap.data();
    const barberId = String(d["barberId"] ?? "");
    const startTime = String(d["startTime"] ?? "");
    const endTime = String(d["endTime"] ?? "");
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
    return {
      services: local.services,
      barbers: local.barbers,
      products: local.products,
      promotions: local.promotions,
      todayDate,
      initialDate,
      initialBookedSlots: getLocalBookedSlots(initialDate),
    };
  }

  const [servicesSnap, barbersSnap, productsSnap, promosSnap, initialBookedSlots] =
    await Promise.all([
      getDocs(query(collection(db, "services"), orderBy("sortOrder", "asc"))),
      getDocs(query(collection(db, "barbers"), orderBy("sortOrder", "asc"))),
      getDocs(query(collection(db, "products"), orderBy("sortOrder", "asc"))),
      getDocs(query(collection(db, "promotions"), orderBy("createdAt", "desc"))),
      fetchBookedSlotsForDate(initialDate),
    ]);

  const services: ShopService[] = servicesSnap.docs
    .map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        name: String(raw["name"] ?? ""),
        description: String(raw["description"] ?? ""),
        duration_minutes: Number(raw["durationMinutes"] ?? 30),
        price_cents: Number(raw["priceCents"] ?? 0),
        active: raw["active"] !== false,
      };
    })
    .filter((s) => s.active && s.name.length > 0);

  const barbers: ShopBarber[] = barbersSnap.docs
    .map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        name: String(raw["name"] ?? ""),
        role: String(raw["role"] ?? ""),
        active: raw["active"] !== false,
      };
    })
    .filter((b) => b.active && b.name.length > 0);

  const products: ShopProduct[] = productsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: d.id,
      name: String(raw["name"] ?? ""),
      description: String(raw["description"] ?? ""),
      priceCents: Number(raw["priceCents"] ?? 0),
      inStock: raw["inStock"] !== false,
      sortOrder: Number(raw["sortOrder"] ?? 100),
      createdAt: String(raw["createdAt"] ?? ""),
    };
  });

  const promotions: ShopPromotion[] = promosSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: d.id,
      title: String(raw["title"] ?? ""),
      message: String(raw["message"] ?? ""),
      discountLabel: String(raw["discountLabel"] ?? ""),
      promoCode: String(raw["promoCode"] ?? ""),
      validUntil: String(raw["validUntil"] ?? ""),
      active: raw["active"] === true,
      createdAt: String(raw["createdAt"] ?? ""),
    };
  });

  return {
    services: services.length > 0 ? services : DEFAULT_SERVICES,
    barbers: barbers.length > 0 ? barbers : DEFAULT_BARBERS,
    products,
    promotions,
    todayDate,
    initialDate,
    initialBookedSlots,
  };
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function createAppointmentBooking(
  rawInput: unknown,
  services: readonly ShopService[],
  barbers: readonly ShopBarber[],
): Promise<ActionResult<BookingConfirmationData>> {
  const parsed = bookingInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your booking details." };
  }
  const data = parsed.data;

  const todayMs = parseIsoDate(toIsoDateUtc(new Date())).getTime();
  const targetMs = parseIsoDate(data.date).getTime();
  const maxMs = todayMs + MAX_BOOKING_DAYS_AHEAD * 24 * 60 * 60 * 1000;
  if (targetMs < todayMs) return { ok: false, error: "Please choose today or a future date." };
  if (targetMs > maxMs) return { ok: false, error: "Bookings can be made up to 60 days ahead." };
  if (!isShopOpenDate(data.date)) {
    return { ok: false, error: "Vesa Barber Shop is closed on Mondays." };
  }

  const service = services.find((s) => s.id === data.serviceId);
  if (!service) return { ok: false, error: "Selected service is unavailable." };

  const startMinutes = parseTimeToMinutes(data.startTime);
  const endMinutes = startMinutes + service.duration_minutes;
  if (startMinutes < SHOP_OPEN_MINUTES || endMinutes > SHOP_CLOSE_MINUTES) {
    return { ok: false, error: "Selected time falls outside opening hours (9:00 AM–7:00 PM)." };
  }

  const bookedSlots = await fetchBookedSlotsForDate(data.date);
  const assignedBarberId = resolveAvailableBarberId(
    data.barberId,
    barbers,
    data.startTime,
    service.duration_minutes,
    bookedSlots,
  );
  if (!assignedBarberId) {
    return { ok: false, error: "That time slot was just taken. Please pick another time." };
  }
  const assignedBarber = barbers.find((b) => b.id === assignedBarberId);
  if (!assignedBarber) return { ok: false, error: "Selected barber is not available." };

  const endTime = formatMinutesToTime(endMinutes);
  const appointmentId = makeId("apt");
  const confirmationCode = generateReferenceCode("VESA");
  const record: AppointmentRecord = {
    id: appointmentId,
    confirmationCode,
    serviceId: service.id,
    serviceName: service.name,
    barberId: assignedBarber.id,
    barberName: assignedBarber.name,
    date: data.date,
    startTime: data.startTime,
    endTime,
    durationMinutes: service.duration_minutes,
    priceCents: service.price_cents,
    customerName: data.customerName,
    customerPhone: data.customerPhone,
    customerEmail: data.customerEmail,
    notes: data.notes,
    status: "confirmed",
    createdAt: new Date().toISOString(),
  };

  const db = getFirebaseDb();
  if (!db) {
    saveLocalAppointment(record);
    return { ok: true, data: record };
  }

  const lockBlocks = getSlotLockBlocks(data.startTime, service.duration_minutes);
  try {
    await runTransaction(db, async (tx) => {
      const lockRefs = lockBlocks.map((block) =>
        doc(db, "bookedSlots", buildSlotLockId(data.date, assignedBarber.id, block)),
      );
      const snaps = await Promise.all(lockRefs.map((ref) => tx.get(ref)));
      if (snaps.some((s) => s.exists())) {
        throw new Error("SLOT_TAKEN");
      }
      for (const ref of lockRefs) {
        tx.set(ref, {
          date: data.date,
          barberId: assignedBarber.id,
          startTime: data.startTime,
          endTime,
          appointmentId,
        });
      }
      tx.set(doc(db, "appointments", appointmentId), record);
    });
    return { ok: true, data: record };
  } catch (err) {
    if (err instanceof Error && err.message === "SLOT_TAKEN") {
      return { ok: false, error: "That time slot was just taken. Please pick another time." };
    }
    console.error("Firestore booking failed:", err);
    return { ok: false, error: "Could not save your booking right now. Please try again." };
  }
}

export async function createProductReservation(
  rawInput: unknown,
  products: readonly ShopProduct[],
): Promise<ActionResult<ProductReservation>> {
  const parsed = productReservationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check your reservation details.",
    };
  }
  const data = parsed.data;
  const product = products.find((p) => p.id === data.productId);
  if (!product || !product.inStock) {
    return { ok: false, error: "This product is currently unavailable." };
  }

  const reservation: ProductReservation = {
    id: makeId("res"),
    reservationCode: generateReferenceCode("SHOP"),
    productId: product.id,
    productName: product.name,
    unitPriceCents: product.priceCents,
    quantity: data.quantity,
    totalPriceCents: product.priceCents * data.quantity,
    firstName: data.firstName,
    lastName: data.lastName,
    phone: data.phone,
    status: "reserved",
    createdAt: new Date().toISOString(),
  };

  const db = getFirebaseDb();
  if (!db) {
    saveLocalReservation(reservation);
    return { ok: true, data: reservation };
  }

  try {
    await setDoc(doc(db, "productReservations", reservation.id), reservation);
    return { ok: true, data: reservation };
  } catch (err) {
    console.error("Firestore reservation failed:", err);
    return { ok: false, error: "Could not complete your product reservation. Please try again." };
  }
}

export async function fetchAdminDashboardData(): Promise<AdminDashboardData> {
  const db = getFirebaseDb();
  if (!db) {
    const local = readLocalDb();
    return {
      products: local.products,
      promotions: local.promotions,
      reservations: local.reservations,
      appointments: local.appointments,
      firestoreNeedsSeed: false,
    };
  }

  const [servicesSnap, productsSnap, promosSnap, reservationsSnap, appointmentsSnap] =
    await Promise.all([
      getDocs(collection(db, "services")),
      getDocs(query(collection(db, "products"), orderBy("sortOrder", "asc"))),
      getDocs(query(collection(db, "promotions"), orderBy("createdAt", "desc"))),
      getDocs(query(collection(db, "productReservations"), orderBy("createdAt", "desc"))),
      getDocs(query(collection(db, "appointments"), orderBy("date", "asc"))),
    ]);

  const products = productsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: d.id,
      name: String(raw["name"] ?? ""),
      description: String(raw["description"] ?? ""),
      priceCents: Number(raw["priceCents"] ?? 0),
      inStock: raw["inStock"] !== false,
      sortOrder: Number(raw["sortOrder"] ?? 100),
      createdAt: String(raw["createdAt"] ?? ""),
    };
  });

  const promotions = promosSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: d.id,
      title: String(raw["title"] ?? ""),
      message: String(raw["message"] ?? ""),
      discountLabel: String(raw["discountLabel"] ?? ""),
      promoCode: String(raw["promoCode"] ?? ""),
      validUntil: String(raw["validUntil"] ?? ""),
      active: raw["active"] === true,
      createdAt: String(raw["createdAt"] ?? ""),
    };
  });

  const reservations = reservationsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: d.id,
      reservationCode: String(raw["reservationCode"] ?? ""),
      productId: String(raw["productId"] ?? ""),
      productName: String(raw["productName"] ?? ""),
      unitPriceCents: Number(raw["unitPriceCents"] ?? 0),
      quantity: Number(raw["quantity"] ?? 1),
      totalPriceCents: Number(raw["totalPriceCents"] ?? 0),
      firstName: String(raw["firstName"] ?? ""),
      lastName: String(raw["lastName"] ?? ""),
      phone: String(raw["phone"] ?? ""),
      status: (raw["status"] as ReservationStatus) ?? "reserved",
      createdAt: String(raw["createdAt"] ?? ""),
    };
  });

  const appointments = appointmentsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: d.id,
      confirmationCode: String(raw["confirmationCode"] ?? ""),
      serviceId: String(raw["serviceId"] ?? ""),
      serviceName: String(raw["serviceName"] ?? ""),
      barberId: String(raw["barberId"] ?? ""),
      barberName: String(raw["barberName"] ?? ""),
      date: String(raw["date"] ?? ""),
      startTime: String(raw["startTime"] ?? ""),
      endTime: String(raw["endTime"] ?? ""),
      durationMinutes: Number(raw["durationMinutes"] ?? 30),
      priceCents: Number(raw["priceCents"] ?? 0),
      customerName: String(raw["customerName"] ?? ""),
      customerPhone: String(raw["customerPhone"] ?? ""),
      customerEmail: String(raw["customerEmail"] ?? ""),
      notes: String(raw["notes"] ?? ""),
      status: raw["status"] === "cancelled" ? ("cancelled" as const) : ("confirmed" as const),
      createdAt: String(raw["createdAt"] ?? ""),
    };
  });

  return {
    products,
    promotions,
    reservations,
    appointments,
    firestoreNeedsSeed: servicesSnap.empty && products.length === 0,
  };
}

export async function upsertShopProduct(
  rawInput: unknown,
  existingId?: string,
  sortOrder = 50,
): Promise<ActionResult<ShopProduct>> {
  const parsed = productInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check product details." };
  }
  const product: ShopProduct = {
    id: existingId ?? makeId("prod"),
    name: parsed.data.name,
    description: parsed.data.description,
    priceCents: parsed.data.priceCents,
    inStock: parsed.data.inStock,
    sortOrder,
    createdAt: new Date().toISOString(),
  };
  const db = getFirebaseDb();
  if (!db) {
    saveLocalProduct(product);
    return { ok: true, data: product };
  }
  await setDoc(doc(db, "products", product.id), product, { merge: true });
  return { ok: true, data: product };
}

export async function removeShopProduct(productId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    deleteLocalProduct(productId);
    return;
  }
  await deleteDoc(doc(db, "products", productId));
}

export async function setReservationStatus(
  reservationId: string,
  status: ReservationStatus,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    updateLocalReservationStatus(reservationId, status);
    return;
  }
  await updateDoc(doc(db, "productReservations", reservationId), { status });
}

export async function upsertShopPromotion(
  rawInput: unknown,
  existingId?: string,
): Promise<ActionResult<ShopPromotion>> {
  const parsed = promotionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check offer details." };
  }
  const promo: ShopPromotion = {
    id: existingId ?? makeId("promo"),
    title: parsed.data.title,
    message: parsed.data.message,
    discountLabel: parsed.data.discountLabel,
    promoCode: parsed.data.promoCode.toUpperCase(),
    validUntil: parsed.data.validUntil,
    active: parsed.data.active,
    createdAt: new Date().toISOString(),
  };
  const db = getFirebaseDb();
  if (!db) {
    saveLocalPromotion(promo);
    return { ok: true, data: promo };
  }
  await setDoc(doc(db, "promotions", promo.id), promo, { merge: true });
  return { ok: true, data: promo };
}

export async function removeShopPromotion(promoId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    deleteLocalPromotion(promoId);
    return;
  }
  await deleteDoc(doc(db, "promotions", promoId));
}

export async function cancelAppointmentByAdmin(appointment: AppointmentRecord): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    cancelLocalAppointment(appointment.id);
    return;
  }
  const batch = writeBatch(db);
  batch.update(doc(db, "appointments", appointment.id), { status: "cancelled" });
  const blocks = getSlotLockBlocks(appointment.startTime, appointment.durationMinutes);
  for (const block of blocks) {
    batch.delete(doc(db, "bookedSlots", buildSlotLockId(appointment.date, appointment.barberId, block)));
  }
  await batch.commit();
}

export async function seedStarterCatalogToFirestore(): Promise<void> {
  const db = getFirebaseDb();
  if (!db || !isFirebaseConfigured()) return;

  const batch = writeBatch(db);
  DEFAULT_SERVICES.forEach((svc, idx) => {
    batch.set(doc(db, "services", svc.id), {
      name: svc.name,
      description: svc.description,
      durationMinutes: svc.duration_minutes,
      priceCents: svc.price_cents,
      sortOrder: idx + 1,
      active: true,
    });
  });
  DEFAULT_BARBERS.forEach((barber, idx) => {
    batch.set(doc(db, "barbers", barber.id), {
      name: barber.name,
      role: barber.role,
      sortOrder: idx + 1,
      active: true,
    });
  });
  DEFAULT_PRODUCTS.forEach((product) => {
    batch.set(doc(db, "products", product.id), product);
  });
  DEFAULT_PROMOTIONS.forEach((promo) => {
    batch.set(doc(db, "promotions", promo.id), promo);
  });
  await batch.commit();
}