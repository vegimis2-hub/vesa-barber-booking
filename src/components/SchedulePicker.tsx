import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CLOSED_WEEKDAYS, getUpcomingDates, isShopOpenDate, MAX_BOOKING_DAYS_AHEAD, parseIsoDate, type TimeSlotOption } from "@/lib/booking-schedule";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

function isoToLocalDate(value: string): Date { const [y = 2026, m = 1, d = 1] = value.split("-").map(Number); return new Date(y, m - 1, d); }
function localDateToIso(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }

export function SchedulePicker({ todayDate, selectedDate, onSelectDate, timeSlots, selectedTime, onSelectTime, isLoadingSlots }: {
  todayDate: string; selectedDate: string; onSelectDate: (date: string) => void; timeSlots: TimeSlotOption[]; selectedTime: string | null; onSelectTime: (time: string) => void; isLoadingSlots: boolean;
}) {
  const { t, locale } = useLanguage();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const quickDates = getUpcomingDates(todayDate, 7), minLocalDate = isoToLocalDate(todayDate), maxLocalDate = new Date(minLocalDate);
  maxLocalDate.setDate(maxLocalDate.getDate() + MAX_BOOKING_DAYS_AHEAD);
  const openSlotCount = timeSlots.filter((slot) => slot.available).length;
  return (
    <div className="space-y-7">
      <div>
        <div className="mb-3 flex items-center justify-between gap-2"><p className="text-sm font-medium">{t("date")}</p><Popover open={calendarOpen} onOpenChange={setCalendarOpen}><PopoverTrigger asChild><Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2.5 text-xs"><CalendarDays className="size-3.5" />{t("moreDates")}</Button></PopoverTrigger><PopoverContent className="w-auto p-0" align="end"><Calendar mode="single" selected={isoToLocalDate(selectedDate)} onSelect={(date) => { if (!date) return; onSelectDate(localDateToIso(date)); setCalendarOpen(false); }} disabled={(date) => date < minLocalDate || date > maxLocalDate || CLOSED_WEEKDAYS.includes(date.getDay())} /></PopoverContent></Popover></div>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {quickDates.map((dateStr) => {
            const open = isShopOpenDate(dateStr), active = selectedDate === dateStr, date = parseIsoDate(dateStr);
            return <button key={dateStr} type="button" disabled={!open} onClick={() => onSelectDate(dateStr)} className={cn("rounded-md border px-2 py-2.5 text-center transition-colors", !open && "cursor-not-allowed bg-muted/50 text-muted-foreground/60", open && !active && "bg-card hover:border-foreground/40", open && active && "border-primary bg-primary text-primary-foreground")}><span className="block text-[11px] uppercase opacity-75">{new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(date)}</span><span className="mt-0.5 block text-base font-semibold tabular-nums">{date.getUTCDate()}</span><span className="block text-[11px] opacity-75">{open ? new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(date) : t("closed")}</span></button>;
          })}
        </div>
      </div>
      <div>
        <div className="mb-3 flex items-baseline justify-between gap-2"><p className="text-sm font-medium">{t("availableTimes")}</p><span className="text-xs text-muted-foreground">{isLoadingSlots ? t("checking") : openSlotCount > 0 ? `${openSlotCount} ${t("openSlots")}` : t("noSlots")}</span></div>
        {timeSlots.length === 0 || openSlotCount === 0 ? <p className="rounded-md border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">{timeSlots.length === 0 ? t("closedMonday") : t("noSlots")}</p> : <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">{timeSlots.map((slot) => <button key={slot.startTime} type="button" disabled={!slot.available || isLoadingSlots} onClick={() => onSelectTime(slot.startTime)} className={cn("rounded-md border px-2 py-2.5 text-center text-sm font-medium tabular-nums transition-colors", !slot.available && "cursor-not-allowed bg-muted/40 text-muted-foreground/50 line-through", slot.available && !selectedTime?.includes(slot.startTime) && "bg-card hover:border-foreground/40", slot.available && selectedTime === slot.startTime && "border-brass bg-brass text-brass-foreground")}>{slot.label}</button>)}</div>}
      </div>
    </div>
  );
}
