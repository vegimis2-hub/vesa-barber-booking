import { describe, expect, it } from "vitest";

import {
  ANY_BARBER_ID,
  buildTimeSlots,
  getNextOpenDate,
  isShopOpenDate,
  resolveAvailableBarberId,
  type BookedSlot,
  type ShopBarber,
} from "@/lib/booking-schedule";

const BARBERS: ShopBarber[] = [
  { id: "barber-vesa", name: "Vesa", role: "Master Barber & Founder" },
  { id: "barber-arben", name: "Arben", role: "Senior Barber" },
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
});