import { useState } from "react";
import { CalendarDays } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ANY_BARBER_ID,
  CLOSED_WEEKDAY,
  getUpcomingDates,
  isShopOpenDate,
  MAX_BOOKING_DAYS_AHEAD,
  parseIsoDate,
  type ShopBarber,
  type TimeSlotOption,
} from "@/lib/booking-schedule";
import { cn } from "@/lib/utils";

function isoToLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year ?? 2026, (month ?? 1) - 1, day ?? 1);
}

function localDateToIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatChipDay(dateStr: string): { weekday: string; dayNum: string; month: string } {
  const date = parseIsoDate(dateStr);
  return {
    weekday: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(date),
    dayNum: new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: "UTC" }).format(date),
    month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(date),
  };
}

interface SchedulePickerProps {
  barbers: ShopBarber[];
  selectedBarberId: string;
  onSelectBarber: (barberId: string) => void;
  todayDate: string;
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  timeSlots: TimeSlotOption[];
  selectedTime: string | null;
  onSelectTime: (startTime: string) => void;
  isLoadingSlots: boolean;
}

export function SchedulePicker({
  barbers,
  selectedBarberId,
  onSelectBarber,
  todayDate,
  selectedDate,
  onSelectDate,
  timeSlots,
  selectedTime,
  onSelectTime,
  isLoadingSlots,
}: SchedulePickerProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const quickDates = getUpcomingDates(todayDate, 7);
  const minLocalDate = isoToLocalDate(todayDate);
  const maxLocalDate = new Date(minLocalDate);
  maxLocalDate.setDate(maxLocalDate.getDate() + MAX_BOOKING_DAYS_AHEAD);

  const openSlotCount = timeSlots.filter((slot) => slot.available).length;

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-3 text-sm font-medium text-foreground">Barber</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onSelectBarber(ANY_BARBER_ID)}
            className={cn(
              "rounded-md border px-3.5 py-3 text-left transition-colors",
              selectedBarberId === ANY_BARBER_ID
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-card-foreground hover:border-foreground/40",
            )}
          >
            <span className="block text-sm font-medium">Any Barber</span>
            <span
              className={cn(
                "mt-0.5 block text-xs",
                selectedBarberId === ANY_BARBER_ID
                  ? "text-primary-foreground/75"
                  : "text-muted-foreground",
              )}
            >
              First open chair
            </span>
          </button>
          {barbers.map((barber) => {
            const active = selectedBarberId === barber.id;
            return (
              <button
                key={barber.id}
                type="button"
                onClick={() => onSelectBarber(barber.id)}
                className={cn(
                  "rounded-md border px-3.5 py-3 text-left transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-card-foreground hover:border-foreground/40",
                )}
              >
                <span className="block text-sm font-medium">{barber.name}</span>
                <span
                  className={cn(
                    "mt-0.5 block truncate text-xs",
                    active ? "text-primary-foreground/75" : "text-muted-foreground",
                  )}
                >
                  {barber.role}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-foreground">Date</p>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2.5 text-xs">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                More dates
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                selected={isoToLocalDate(selectedDate)}
                onSelect={(date) => {
                  if (!date) return;
                  onSelectDate(localDateToIso(date));
                  setCalendarOpen(false);
                }}
                disabled={(date) =>
                  date < minLocalDate ||
                  date > maxLocalDate ||
                  date.getDay() === CLOSED_WEEKDAY
                }
              />
            </PopoverContent>
          </Popover>
        </div>

        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {quickDates.map((dateStr) => {
            const open = isShopOpenDate(dateStr);
            const active = selectedDate === dateStr;
            const { weekday, dayNum, month } = formatChipDay(dateStr);
            return (
              <button
                key={dateStr}
                type="button"
                disabled={!open}
                onClick={() => onSelectDate(dateStr)}
                className={cn(
                  "rounded-md border px-2 py-2.5 text-center transition-colors",
                  !open && "cursor-not-allowed border-border/60 bg-muted/50 text-muted-foreground/60",
                  open && !active && "border-border bg-card text-card-foreground hover:border-foreground/40",
                  open && active && "border-primary bg-primary text-primary-foreground",
                )}
              >
                <span className="block text-[11px] uppercase tracking-wider opacity-75">{weekday}</span>
                <span className="mt-0.5 block text-base font-semibold tabular-nums">{dayNum}</span>
                <span className="block text-[11px] opacity-75">{open ? month : "Closed"}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-foreground">Available times</p>
          <span className="text-xs text-muted-foreground">
            {isLoadingSlots
              ? "Checking chairs..."
              : openSlotCount > 0
                ? `${openSlotCount} open`
                : "No open slots"}
          </span>
        </div>

        {timeSlots.length === 0 ? (
          <p className="rounded-md border border-border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
            We are closed on Mondays. Choose any day from Tuesday through Sunday.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {timeSlots.map((slot) => {
              const active = selectedTime === slot.startTime;
              return (
                <button
                  key={slot.startTime}
                  type="button"
                  disabled={!slot.available || isLoadingSlots}
                  onClick={() => onSelectTime(slot.startTime)}
                  className={cn(
                    "rounded-md border px-2 py-2.5 text-center text-sm font-medium tabular-nums transition-colors",
                    !slot.available &&
                      "cursor-not-allowed border-border/50 bg-muted/40 text-muted-foreground/50 line-through",
                    slot.available &&
                      !active &&
                      "border-border bg-card text-card-foreground hover:border-foreground/40",
                    slot.available && active && "border-brass bg-brass text-brass-foreground",
                  )}
                >
                  {slot.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}