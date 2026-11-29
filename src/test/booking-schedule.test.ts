import { describe, expect, it } from "vitest";

import {
  ANY_BARBER_ID,
  buildSlotLockId,
  buildTimeSlots,
  getNextOpenDate,
  getSlotLockBlocks,
  isShopOpenDate,
  resolveAvailableBarberId,
  type BookedSlot,
  type ShopBarber,
} from "@/lib/booking-schedule";
import {
  isPromotionCurrentlyActive,
  productInputSchema,
  productReservationSchema,
  type ShopPromotion,
} from "@/lib/shop-models";

const BARBERS: ShopBarber[] = [
  { id: "barber-vesa", name: "Vesa", role: "Master Barber & Founder", photoUrl: "", workDays: [0, 2, 3, 4, 5, 6], workStart: "09:00", workEnd: "19:00", holidays: [] },
  { id: "barber-arben", name: "Arben", role: "Senior Barber", photoUrl: "", workDays: [0, 2, 3, 4, 5, 6], workStart: "09:00", workEnd: "19:00", holidays: [] },
];

describe("Vesa Barber Shop schedule rules", () => {
  it("treats Mondays as closed and advances to Tuesday", () => {
    // 2026-11-30 is a Monday; 2026-12-01 is Tuesday
    expect(isShopOpenDate("2026-11-30")).toBe(false);
    expect(isShopOpenDate("2026-12-01")).toBe(true);
    expect(getNextOpenDate("2026-11-30")).toBe("2026-12-01");
    expect(
      buildTimeSlots({
        dateStr: "2026-11-30",
        durationMinutes: 30,
        selectedBarberId: ANY_BARBER_ID,
        barbers: BARBERS,
        bookedSlots: [],
      }),
    ).toEqual([]);
  });

  it("excludes start times that would run past the 7:00 PM closing time", () => {
    const comboSlots = buildTimeSlots({
      dateStr: "2026-12-01",
      durationMinutes: 60,
      selectedBarberId: "barber-vesa",
      barbers: BARBERS,
      bookedSlots: [],
    });

    expect(comboSlots[0]?.startTime).toBe("09:00");
    expect(comboSlots.at(-1)?.startTime).toBe("18:00");
    expect(comboSlots.some((slot) => slot.startTime === "18:30")).toBe(false);
  });

  it("blocks overlapping slots for a specific barber across multi-slot bookings", () => {
    const booked: BookedSlot[] = [
      { barber_id: "barber-vesa", start_time: "10:00", end_time: "11:00" },
    ];

    const slots = buildTimeSlots({
      dateStr: "2026-12-01",
      durationMinutes: 40,
      selectedBarberId: "barber-vesa",
      barbers: BARBERS,
      bookedSlots: booked,
    });

    const byStart = Object.fromEntries(slots.map((s) => [s.startTime, s.available]));
    expect(byStart["09:00"]).toBe(true);
    expect(byStart["09:30"]).toBe(false); // 09:30–10:10 overlaps 10:00–11:00
    expect(byStart["10:00"]).toBe(false);
    expect(byStart["10:30"]).toBe(false);
    expect(byStart["11:00"]).toBe(true);
  });

  it("assigns the first open barber for Any Barber and blocks only when all chairs are full", () => {
    const oneTaken: BookedSlot[] = [
      { barber_id: "barber-vesa", start_time: "14:00", end_time: "14:30" },
    ];
    expect(
      resolveAvailableBarberId(ANY_BARBER_ID, BARBERS, "14:00", 30, oneTaken),
    ).toBe("barber-arben");

    const allTaken: BookedSlot[] = [
      ...oneTaken,
      { barber_id: "barber-arben", start_time: "14:00", end_time: "14:40" },
    ];
    expect(
      resolveAvailableBarberId(ANY_BARBER_ID, BARBERS, "14:00", 30, allTaken),
    ).toBeNull();
  });

  it("generates atomic 30-minute Firestore lock keys across multi-slot appointments", () => {
    expect(getSlotLockBlocks("10:00", 30)).toEqual(["10:00"]);
    expect(getSlotLockBlocks("10:00", 40)).toEqual(["10:00", "10:30"]);
    expect(getSlotLockBlocks("10:00", 60)).toEqual(["10:00", "10:30"]);
    expect(buildSlotLockId("2026-12-01", "barber-vesa", "10:30")).toBe(
      "2026-12-01_barber-vesa_10:30",
    );
  });
});

describe("Vesa shop reservations and offer alerts", () => {
  it("validates product reservation requires first name, surname, valid phone, and positive quantity", () => {
    const valid = productReservationSchema.safeParse({
      productId: "prod-matte-clay",
      quantity: 2,
      firstName: "Alex",
      lastName: "Rivera",
      phone: "+49 170 5551234",
    });
    expect(valid.success).toBe(true);

    const missingSurname = productReservationSchema.safeParse({
      productId: "prod-matte-clay",
      quantity: 1,
      firstName: "Alex",
      lastName: "",
      phone: "555-390-1420",
    });
    expect(missingSurname.success).toBe(false);

    const badQty = productReservationSchema.safeParse({
      productId: "prod-matte-clay",
      quantity: 0,
      firstName: "Alex",
      lastName: "Rivera",
      phone: "555-390-1420",
    });
    expect(badQty.success).toBe(false);
  });

  it("rejects negative or sub-dollar product prices", () => {
    expect(
      productInputSchema.safeParse({
        name: "Beard Balm",
        description: "Rich cedar conditioning balm.",
        priceCents: -500,
        inStock: true,
      }).success,
    ).toBe(false);
  });

  it("hides inactive or expired promotional alerts", () => {
    const base: ShopPromotion = {
      id: "p1",
      title: "Winter Rebate",
      message: "20% off cuts",
      discountLabel: "20% OFF",
      promoCode: "VESA20",
      validUntil: "2026-12-10",
      active: true,
      createdAt: "2026-11-26T00:00:00.000Z",
    };
    expect(isPromotionCurrentlyActive(base, "2026-12-10")).toBe(true);
    expect(isPromotionCurrentlyActive(base, "2026-12-11")).toBe(false);
    expect(isPromotionCurrentlyActive({ ...base, active: false }, "2026-12-01")).toBe(false);
  });
});