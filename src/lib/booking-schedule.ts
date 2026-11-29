import { SHOP_CONFIG } from "@/lib/shop-config";

export interface ShopService {
  id: string;
  name: string;
  description: string;
  duration_minutes: number;
  price_cents: number;
  active?: boolean;
  sortOrder?: number;
}

export interface ShopBarber {
  id: string;
  name: string;
  role: string;
  photoUrl: string;
  workDays: number[];
  workStart: string;
  workEnd: string;
  holidays: string[];
  active?: boolean;
  sortOrder?: number;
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

export const SHOP_OPEN_MINUTES = parseTimeToMinutes(SHOP_CONFIG.schedule.opens);
export const SHOP_CLOSE_MINUTES = 1parseTimeToMinutes(SHOP_CONFIG.schedule.opens);
export const SLOT_STEP_MINUTES = 30;
export const CLOSED_WEEKDAYS = SHOP_CONFIG.schedule.closedWeekdays;
export const MAX_BOOKING_DAYS_AHEAD = 60;
export const ANY_BARBER_ID = "any";

export function parseTimeToMinutes(timeStr: string): number {
  const [hours = 0, minutes = 0] = timeStr.split(":").map(Number);
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
}

export function formatDisplayTime(timeStr: string): string {
  return timeStr;
}

export function formatPrice(priceCents: number): string {
  const amount = priceCents / 100;
  const formatted = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  return `${formatted} ${SHOP_CONFIG.currencySymbol}`;
}

export function parseIsoDate(dateStr: string): Date {
  const [year = 2026, month = 1, day = 1] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function toIsoDateUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function isShopOpenDate(dateStr: string): boolean {
  return !CLOSED_WEEKDAYS.includes(parseIsoDate(dateStr).getUTCDay());
}

export function getNextOpenDate(fromDateStr: string): string {
  const date = parseIsoDate(fromDateStr);
  while (CLOSED_WEEKDAYS.includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + 1);
  return toIsoDateUtc(date);
}

export function getUpcomingDates(startDateStr: string, count: number): string[] {
  const dates: string[] = [];
  const cursor = parseIsoDate(startDateStr);
  for (let i = 0; i < count; i += 1) {
    dates.push(toIsoDateUtc(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function isBarberWorkingOnDate(barber: ShopBarber, dateStr: string): boolean {
  if (barber.active === false || barber.holidays.includes(dateStr)) return false;
  return barber.workDays.includes(parseIsoDate(dateStr).getUTCDay());
}

export function isBarberOnHoliday(barber: ShopBarber, dateStr: string): boolean {
  return barber.holidays.includes(dateStr);
}

export function intervalsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && endA > startB;
}

export function isBarberFree(barberId: string, startMinutes: number, endMinutes: number, bookedSlots: readonly BookedSlot[]): boolean {
  return !bookedSlots.some((booked) =>
    booked.barber_id === barberId &&
    intervalsOverlap(startMinutes, endMinutes, parseTimeToMinutes(booked.start_time), parseTimeToMinutes(booked.end_time)),
  );
}

export function resolveAvailableBarberId(
  selectedBarberId: string,
  barbers: readonly ShopBarber[],
  startTime: string,
  durationMinutes: number,
  bookedSlots: readonly BookedSlot[],
  dateStr = "2026-12-01",
): string | null {
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = startMinutes + durationMinutes;
  const candidates = selectedBarberId === ANY_BARBER_ID ? barbers : barbers.filter((b) => b.id === selectedBarberId);
  const match = candidates.find((barber) => {
    if (!isBarberWorkingOnDate(barber, dateStr)) return false;
    const opens = Math.max(SHOP_OPEN_MINUTES, parseTimeToMinutes(barber.workStart));
    const closes = Math.min(SHOP_CLOSE_MINUTES, parseTimeToMinutes(barber.workEnd));
    return startMinutes >= opens && endMinutes <= closes && isBarberFree(barber.id, startMinutes, endMinutes, bookedSlots);
  });
  return match?.id ?? null;
}

export function buildTimeSlots(params: {
  dateStr: string;
  durationMinutes: number;
  selectedBarberId: string;
  barbers: readonly ShopBarber[];
  bookedSlots: readonly BookedSlot[];
  minStartMinutes?: number;
}): TimeSlotOption[] {
  const { dateStr, durationMinutes, selectedBarberId, barbers, bookedSlots, minStartMinutes } = params;
  if (!isShopOpenDate(dateStr) || barbers.length === 0 || durationMinutes <= 0) return [];
  const slots: TimeSlotOption[] = [];
  for (let start = SHOP_OPEN_MINUTES; start + durationMinutes <= SHOP_CLOSE_MINUTES; start += SLOT_STEP_MINUTES) {
    const startTime = formatMinutesToTime(start);
    const available = !(minStartMinutes !== undefined && start < minStartMinutes) &&
      resolveAvailableBarberId(selectedBarberId, barbers, startTime, durationMinutes, bookedSlots, dateStr) !== null;
    slots.push({ startTime, endTime: formatMinutesToTime(start + durationMinutes), label: formatDisplayTime(startTime), available });
  }
  return slots;
}

export function getSlotLockBlocks(startTime: string, durationMinutes: number): string[] {
  if (durationMinutes <= 0) return [];
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = startMinutes + durationMinutes;
  const firstBlock = Math.floor(startMinutes / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
  const blocks: string[] = [];
  for (let cursor = firstBlock; cursor < endMinutes; cursor += SLOT_STEP_MINUTES) blocks.push(formatMinutesToTime(cursor));
  return blocks;
}

export function buildSlotLockId(dateStr: string, barberId: string, blockTime: string): string {
  return `${dateStr}_${barberId}_${blockTime}`;
}
