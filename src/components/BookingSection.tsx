import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { BookingConfirmation } from "@/components/BookingConfirmation";
import { SchedulePicker } from "@/components/SchedulePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ANY_BARBER_ID,
  buildTimeSlots,
  formatDisplayTime,
  formatMinutesToTime,
  formatPrice,
  parseIsoDate,
  parseTimeToMinutes,
} from "@/lib/booking-schedule";
import {
  createAppointment,
  getBookedSlots,
  type BookingCatalog,
  type BookingConfirmationData,
} from "@/lib/booking.functions";
import { cn } from "@/lib/utils";

function formatSummaryDate(dateStr: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parseIsoDate(dateStr));
}

interface BookingSectionProps {
  catalog: BookingCatalog;
}

export function BookingSection({ catalog }: BookingSectionProps) {
  const queryClient = useQueryClient();
  const hydrated = useHydrated();
  const submitBooking = useServerFn(createAppointment);

  const [selectedServiceId, setSelectedServiceId] = useState<string>(catalog.services[0]?.id ?? "");
  const [selectedBarberId, setSelectedBarberId] = useState<string>(ANY_BARBER_ID);
  const [selectedDate, setSelectedDate] = useState<string>(catalog.initialDate);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingConfirmationData | null>(null);

  const { data: bookedSlots = [], isFetching: isLoadingSlots } = useQuery({
    queryKey: ["booked-slots", selectedDate],
    queryFn: () => getBookedSlots({ data: { date: selectedDate } }),
    initialData: selectedDate === catalog.initialDate ? catalog.initialBookedSlots : undefined,
    staleTime: 15_000,
  });

  const selectedService = useMemo(
    () => catalog.services.find((s) => s.id === selectedServiceId) ?? catalog.services[0],
    [catalog.services, selectedServiceId],
  );

  const selectedBarberLabel = useMemo(() => {
    if (selectedBarberId === ANY_BARBER_ID) return "Any available barber";
    return catalog.barbers.find((b) => b.id === selectedBarberId)?.name ?? "Any available barber";
  }, [catalog.barbers, selectedBarberId]);

  const minStartMinutes = useMemo(() => {
    if (!hydrated) return undefined;
    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (selectedDate !== localToday) return undefined;
    return now.getHours() * 60 + now.getMinutes() + 15;
  }, [hydrated, selectedDate]);

  const timeSlots = useMemo(() => {
    const params = {
      dateStr: selectedDate,
      durationMinutes: selectedService?.duration_minutes ?? 30,
      selectedBarberId,
      barbers: catalog.barbers,
      bookedSlots,
      ...(minStartMinutes !== undefined ? { minStartMinutes } : {}),
    };
    return buildTimeSlots(params);
  }, [selectedDate, selectedService, selectedBarberId, catalog.barbers, bookedSlots, minStartMinutes]);

  useEffect(() => {
    if (selectedTime && !timeSlots.some((slot) => slot.startTime === selectedTime && slot.available)) {
      setSelectedTime(null);
    }
  }, [selectedTime, timeSlots]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!selectedService) {
      setFormError("Please choose a service.");
      return;
    }
    if (!selectedTime) {
      setFormError("Please pick an available time slot.");
      return;
    }
    if (customerName.trim().length < 2) {
      setFormError("Please enter your full name.");
      return;
    }
    if (customerPhone.replace(/\D/g, "").length < 7) {
      setFormError("Please enter a valid phone number.");
      return;
    }
    if (customerEmail.trim().length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setFormError("Please enter a valid email address or leave it blank.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitBooking({
        data: {
          serviceId: selectedService.id,
          barberId: selectedBarberId,
          date: selectedDate,
          startTime: selectedTime,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
          notes: notes.trim(),
        },
      });

      if (!result.ok) {
        setFormError(result.error);
        await queryClient.invalidateQueries({ queryKey: ["booked-slots", selectedDate] });
        return;
      }

      setConfirmation(result.booking);
      await queryClient.invalidateQueries({ queryKey: ["booked-slots", selectedDate] });
      toast.success("Appointment confirmed");
    } catch {
      setFormError("Unable to complete your booking right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleReset() {
    setConfirmation(null);
    setSelectedTime(null);
    setNotes("");
    setFormError(null);
  }

  if (confirmation) {
    return <BookingConfirmation booking={confirmation} onBookAnother={handleReset} />;
  }

  const endTimeLabel =
    selectedTime && selectedService
      ? formatDisplayTime(formatMinutesToTime(parseTimeToMinutes(selectedTime) + selectedService.duration_minutes))
      : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-12 lg:grid-cols-[1fr_340px] lg:items-start">
      <div className="space-y-12">
        <section aria-labelledby="step-services">
          <div className="mb-5 border-b border-border pb-3">
            <h2 id="step-services" className="text-3xl font-semibold tracking-tight sm:text-4xl">
              1. Choose your service
            </h2>
          </div>
          <div className="divide-y divide-border border-b border-border">
            {catalog.services.map((service) => {
              const active = selectedService?.id === service.id;
              return (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => setSelectedServiceId(service.id)}
                  className={cn(
                    "flex w-full items-start justify-between gap-4 px-4 py-4 text-left transition-colors sm:px-5",
                    active ? "bg-accent/70" : "hover:bg-secondary/60",
                  )}
                >
                  <div className="min-w-0">
                    <span className="block text-base font-medium text-foreground">
                      {service.name}
                    </span>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {service.description}
                    </span>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block text-base font-semibold tabular-nums text-foreground">
                      {formatPrice(service.price_cents)}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {service.duration_minutes} min
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="step-schedule">
          <div className="mb-5 border-b border-border pb-3">
            <h2 id="step-schedule" className="text-3xl font-semibold tracking-tight sm:text-4xl">
              2. Pick barber, date &amp; time
            </h2>
          </div>
          <SchedulePicker
            barbers={catalog.barbers}
            selectedBarberId={selectedBarberId}
            onSelectBarber={setSelectedBarberId}
            todayDate={catalog.todayDate}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            timeSlots={timeSlots}
            selectedTime={selectedTime}
            onSelectTime={setSelectedTime}
            isLoadingSlots={isLoadingSlots}
          />
        </section>

        <section aria-labelledby="step-details">
          <div className="mb-5 border-b border-border pb-3">
            <h2 id="step-details" className="text-3xl font-semibold tracking-tight sm:text-4xl">
              3. Your details
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="customer-name">Full name</Label>
              <Input
                id="customer-name"
                autoComplete="name"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Alex Rivera"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-phone">Phone number</Label>
              <Input
                id="customer-phone"
                type="tel"
                autoComplete="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="(555) 390-1420"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="customer-email">Email (optional)</Label>
              <Input
                id="customer-email"
                type="email"
                autoComplete="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="alex@example.com"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="booking-notes">Notes for your barber (optional)</Label>
              <Textarea
                id="booking-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Fade height, scissor length, or beard preference"
              />
            </div>
          </div>
        </section>
      </div>

      <aside className="rounded-md border border-border bg-card p-6 lg:sticky lg:top-8">
        <h3 className="text-2xl font-semibold tracking-tight text-card-foreground">
          Booking summary
        </h3>
        <dl className="mt-5 divide-y divide-border border-y border-border text-sm">
          <div className="flex justify-between gap-3 py-3">
            <dt className="text-muted-foreground">Service</dt>
            <dd className="text-right font-medium text-card-foreground">
              {selectedService?.name ?? "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-3">
            <dt className="text-muted-foreground">Barber</dt>
            <dd className="text-right font-medium text-card-foreground">{selectedBarberLabel}</dd>
          </div>
          <div className="flex justify-between gap-3 py-3">
            <dt className="text-muted-foreground">Date</dt>
            <dd className="text-right font-medium text-card-foreground">
              {formatSummaryDate(selectedDate)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-3">
            <dt className="text-muted-foreground">Time</dt>
            <dd className="text-right font-medium tabular-nums text-card-foreground">
              {selectedTime && endTimeLabel
                ? `${formatDisplayTime(selectedTime)} – ${endTimeLabel}`
                : "Select a time"}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-3">
            <dt className="text-muted-foreground">Total</dt>
            <dd className="text-right text-base font-semibold tabular-nums text-card-foreground">
              {selectedService ? formatPrice(selectedService.price_cents) : "—"}
            </dd>
          </div>
        </dl>

        {formError && (
          <p role="alert" className="mt-4 text-sm font-medium text-destructive">
            {formError}
          </p>
        )}

        <Button type="submit" disabled={isSubmitting} className="mt-6 w-full" size="lg">
          {isSubmitting ? "Confirming..." : "Confirm appointment"}
        </Button>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Pay in shop after your visit. Free cancellation anytime.
        </p>
      </aside>
    </form>
  );
}