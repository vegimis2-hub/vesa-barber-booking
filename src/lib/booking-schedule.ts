export interface ShopService {
  id: string;
  name: string;
  description: string;
  duration_minutes: number;
  price_cents: number;
}

export interface ShopBarber {
  id: string;
  name: string;
  role: string;
}

export interface BookedSlot {
  barber_id: string;
  start_time: string;
  end_time: string;
}

export interface TimeSlotOption {
  startTime: string;
  endTime: string;
  label: string;
  available: boolean;
}

export const SHOP_OPEN_MINUTES = 9 * 60; // 09:00
export const SHOP_CLOSE_MINUTES = 19 * 60; // 19:00
export const SLOT_STEP_MINUTES = 30;
export const CLOSED_WEEKDAY = 1; // Monday (0 = Sun, 1 = Mon)
export const MAX_BOOKING_DAYS_AHEAD = 60;
export const ANY_BARBER_ID = "any";

export function parseTimeToMinutes(timeStr: string): number {
  const parts = timeStr.split(":");
  const hours = Number(parts[0] ?? 0);
  const minutes = Number(parts[1] ?? 0);
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function formatDisplayTime(timeStr: string): string {
  const total = parseTimeToMinutes(timeStr);
  const hours24 = Math.floor(total / 60);
  const minutes = total % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${period}`;
}

export function formatPrice(priceCents: number): string {
  const dollars = priceCents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export function parseIsoDate(dateStr: string): Date {
  const parts = dateStr.split("-");
  const year = Number(parts[0] ?? 2026);
  const month = Number(parts[1] ?? 1) - 1;
  const day = Number(parts[2] ?? 1);
  return new Date(Date.UTC(year, month, day));
}

export function toIsoDateUtc(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isShopOpenDate(dateStr: string): boolean {
  const date = parseIsoDate(dateStr);
  return date.getUTCDay() !== CLOSED_WEEKDAY;
}

export function getNextOpenDate(fromDateStr: string): string {
  const date = parseIsoDate(fromDateStr);
  while (date.getUTCDay() === CLOSED_WEEKDAY) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return toIsoDateUtc(date);
}

export function getUpcomingDates(startDateStr: string, count: number): string[] {
  const dates: string[] = [];
  const cursor = parseIsoDate(startDateStr);
  for (let i = 0; i < count; i++) {
    dates.push(toIsoDateUtc(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && endA > startB;
}

export function isBarberFree(
  barberId: string,
  startMinutes: number,
  endMinutes: number,
  bookedSlots: readonly BookedSlot[],
): boolean {
  for (const booked of bookedSlots) {
    if (booked.barber_id !== barberId) continue;
    const bStart = parseTimeToMinutes(booked.start_time);
    const bEnd = parseTimeToMinutes(booked.end_time);
    if (intervalsOverlap(startMinutes, endMinutes, bStart, bEnd)) {
      return false;
    }
  }
  return true;
}

export function resolveAvailableBarberId(
  selectedBarberId: string,
  barbers: readonly ShopBarber[],
  startTime: string,
  durationMinutes: number,
  bookedSlots: readonly BookedSlot[],
): string | null {
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = startMinutes + durationMinutes;
  if (startMinutes < SHOP_OPEN_MINUTES || endMinutes > SHOP_CLOSE_MINUTES) {
    return null;
  }

  if (selectedBarberId !== ANY_BARBER_ID) {
    const exists = barbers.some((b) => b.id === selectedBarberId);
    if (!exists) return null;
    return isBarberFree(selectedBarberId, startMinutes, endMinutes, bookedSlots)
      ? selectedBarberId
      : null;
  }

  const available = barbers.find((barber) =>
    isBarberFree(barber.id, startMinutes, endMinutes, bookedSlots),
  );
  return available ? available.id : null;
}

export function buildTimeSlots(params: {
  dateStr: string;
  durationMinutes: number;
  selectedBarberId: string;
  barbers: readonly ShopBarber[];
  bookedSlots: readonly BookedSlot[];
  minStartMinutes?: number;
}): TimeSlotOption[] {
  const { dateStr, durationMinutes, selectedBarberId, barbers, bookedSlots, minStartMinutes } =
    params;

  if (!isShopOpenDate(dateStr) || barbers.length === 0 || durationMinutes <= 0) {
    return [];
  }

  const slots: TimeSlotOption[] = [];
  for (
    let start = SHOP_OPEN_MINUTES;
    start + durationMinutes <= SHOP_CLOSE_MINUTES;
    start += SLOT_STEP_MINUTES
  ) {
    const startTime = formatMinutesToTime(start);
    const endTime = formatMinutesToTime(start + durationMinutes);
    const pastCutoff = minStartMinutes !== undefined && start < minStartMinutes;
    const available =
      !pastCutoff &&
      resolveAvailableBarberId(
        selectedBarberId,
        barbers,
        startTime,
        durationMinutes,
        bookedSlots,
      ) !== null;

    slots.push({
      startTime,
      endTime,
      label: formatDisplayTime(startTime),
      available,
    });
  }

  return slots;
}

/**
 * Returns every 30-minute block key occupied by an appointment so Firestore
 * transactions can atomically lock each interval and prevent double-booking.
 */
export function getSlotLockBlocks(startTime: string, durationMinutes: number): string[] {
  if (durationMinutes <= 0) return [];
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = startMinutes + durationMinutes;
  const firstBlock = Math.floor(startMinutes / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
  const blocks: string[] = [];
  for (let cursor = firstBlock; cursor < endMinutes; cursor += SLOT_STEP_MINUTES) {
    blocks.push(formatMinutesToTime(cursor));
  }
  return blocks;
}

export function buildSlotLockId(dateStr: string, barberId: string, blockTime: string): string {
  return `${dateStr}_${barberId}_${blockTime}`;
}