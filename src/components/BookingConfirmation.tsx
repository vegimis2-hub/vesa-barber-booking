import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  formatDisplayTime,
  formatPrice,
  parseIsoDate,
} from "@/lib/booking-schedule";
import type { BookingConfirmationData } from "@/lib/booking.functions";

function formatFullDate(dateStr: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseIsoDate(dateStr));
}

interface BookingConfirmationProps {
  booking: BookingConfirmationData;
  onBookAnother: () => void;
}

export function BookingConfirmation({ booking, onBookAnother }: BookingConfirmationProps) {
  const details = [
    { label: "Service", value: `${booking.serviceName} (${booking.durationMinutes} min)` },
    { label: "Barber", value: booking.barberName },
    { label: "Date", value: formatFullDate(booking.date) },
    {
      label: "Time",
      value: `${formatDisplayTime(booking.startTime)} – ${formatDisplayTime(booking.endTime)}`,
    },
    { label: "Guest", value: `${booking.customerName} · ${booking.customerPhone}` },
    { label: "Total", value: formatPrice(booking.priceCents) },
  ];

  return (
    <div className="mx-auto max-w-xl rounded-md border border-border bg-card p-6 sm:p-10">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brass text-brass-foreground">
          <Check className="size-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-brass uppercase">
            Confirmation {booking.confirmationCode}
          </p>
          <h2 className="text-3xl font-semibold tracking-tight text-card-foreground sm:text-4xl">
            You&apos;re booked at Vesa
          </h2>
        </div>
      </div>

      <dl className="mt-8 divide-y divide-border border-y border-border text-sm">
        {details.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4 py-3.5">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-right font-medium text-card-foreground">{row.value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-6 text-sm text-muted-foreground">
        Please arrive 5 minutes early at 214 Mercer Street. Need to adjust your time? Call us at
        (555) 234-8910 with code <span className="font-medium text-foreground">{booking.confirmationCode}</span>.
      </p>

      <div className="mt-8">
        <Button type="button" variant="outline" onClick={onBookAnother}>
          Book another appointment
        </Button>
      </div>
    </div>
  );
}