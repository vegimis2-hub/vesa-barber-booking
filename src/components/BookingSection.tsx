import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { ArrowLeft, Check, ChevronRight, Sparkles } from "lucide-react";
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
import type { BookingConfirmationData } from "@/lib/shop-models";
import {
  createAppointmentBooking,
  fetchBookedSlotsForDate,
  type StorefrontSnapshot,
} from "@/lib/vesa-store";
import { cn } from "@/lib/utils";

type BookingStep = 1 | 2 | 3 | 4;

const STEP_LABELS: { step: BookingStep; title: string }[] = [
  { step: 1, title: "Service" },
  { step: 2, title: "Barber" },
  { step: 3, title: "Date & Time" },
  { step: 4, title: "Your Details" },
];

function formatSummaryDate(dateStr: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parseIsoDate(dateStr));
}

interface BookingSectionProps {
  catalog: StorefrontSnapshot;
}

export function BookingSection({ catalog }: BookingSectionProps) {
  const queryClient = useQueryClient();
  const hydrated = useHydrated();
  const containerRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [activeStep, setActiveStep] = useState<BookingStep>(1);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [selectedBarberId, setSelectedBarberId] = useState<string | null>(null);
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
    queryFn: () => fetchBookedSlotsForDate(selectedDate),
    initialData: selectedDate === catalog.initialDate ? catalog.initialBookedSlots : undefined,
    staleTime: 15_000,
  });

  const selectedService = useMemo(
    () => catalog.services.find((s) => s.id === selectedServiceId) ?? null,
    [catalog.services, selectedServiceId],
  );

  const selectedBarberLabel = useMemo(() => {
    if (!selectedBarberId) return null;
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
      selectedBarberId: selectedBarberId ?? ANY_BARBER_ID,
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

  function goToStep(step: BookingStep) {
    setActiveStep(step);
    setFormError(null);
    if (typeof window !== "undefined") {
      containerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    if (step === 4) {
      setTimeout(() => nameInputRef.current?.focus(), 220);
    }
  }

  function handleSelectService(serviceId: string) {
    setSelectedServiceId(serviceId);
    goToStep(2);
  }

  function handleSelectBarber(barberId: string) {
    setSelectedBarberId(barberId);
    goToStep(3);
  }

  function handleSelectTime(startTime: string) {
    setSelectedTime(startTime);
    goToStep(4);
  }

  function canNavigateTo(step: BookingStep): boolean {
    if (step === 1) return true;
    if (step === 2) return selectedService !== null;
    if (step === 3) return selectedService !== null && selectedBarberId !== null;
    return selectedService !== null && selectedBarberId !== null && selectedTime !== null;
  }

  function isStepComplete(step: BookingStep): boolean {
    if (step === 1) return selectedService !== null;
    if (step === 2) return selectedBarberId !== null;
    if (step === 3) return selectedTime !== null;
    return false;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!selectedService) {
      setFormError("Please choose a service.");
      setActiveStep(1);
      return;
    }
    if (!selectedBarberId) {
      setFormError("Please choose a barber.");
      setActiveStep(2);
      return;
    }
    if (!selectedTime) {
      setFormError("Please pick an available time slot.");
      setActiveStep(3);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createAppointmentBooking(
        {
          serviceId: selectedService.id,
          barberId: selectedBarberId,
          date: selectedDate,
          startTime: selectedTime,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
          notes: notes.trim(),
        },
        catalog.services,
        catalog.barbers,
      );

      if (!result.ok) {
        setFormError(result.error);
        await queryClient.invalidateQueries({ queryKey: ["booked-slots", selectedDate] });
        return;
      }

      setConfirmation(result.data);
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
    setSelectedServiceId(null);
    setSelectedBarberId(null);
    setSelectedTime(null);
    setNotes("");
    setFormError(null);
    setActiveStep(1);
  }

  if (confirmation) {
    return <BookingConfirmation booking={confirmation} onBookAnother={handleReset} />;
  }

  const endTimeLabel =
    selectedTime && selectedService
      ? formatDisplayTime(formatMinutesToTime(parseTimeToMinutes(selectedTime) + selectedService.duration_minutes))
      : null;

  return (
    <div ref={containerRef} className="scroll-mt-8">
      <ol
        aria-label="Booking progress"
        className="mb-10 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3"
      >
        {STEP_LABELS.map(({ step, title }) => {
          const current = activeStep === step;
          const complete = isStepComplete(step);
          const unlocked = canNavigateTo(step);
          return (
            <li key={step}>
              <button
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && goToStep(step)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md border px-3.5 py-3 text-left transition-all",
                  current && "border-brass bg-card shadow-xs ring-1 ring-brass/30",
                  !current && complete && "border-border bg-secondary/50 hover:border-foreground/30",
                  !current && !complete && unlocked && "border-border bg-card hover:border-foreground/30",
                  !unlocked && "cursor-not-allowed border-border/60 bg-muted/30 opacity-60",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                    current && "bg-brass text-brass-foreground",
                    !current && complete && "bg-primary text-primary-foreground",
                    !current && !complete && "bg-muted text-muted-foreground",
                  )}
                >
                  {complete && !current ? <Check className="size-3.5" /> : step}
                </span>
                <span className="min-w-0 truncate text-sm font-medium text-foreground">
                  {title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <form onSubmit={handleSubmit} noValidate className="grid gap-10 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="min-w-0">
          {activeStep === 1 && (
            <section key="step-1" aria-labelledby="step-services" className="step-panel-enter">
              <div className="mb-6">
                <h2 id="step-services" className="text-3xl font-semibold tracking-tight sm:text-4xl">
                  Choose your service
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Tap a service to continue automatically to barber selection.
                </p>
              </div>
              <div className="grid gap-3">
                {catalog.services.map((service) => {
                  const active = selectedService?.id === service.id;
                  return (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => handleSelectService(service.id)}
                      className={cn(
                        "group flex w-full items-center justify-between gap-4 rounded-md border px-5 py-4 text-left transition-all",
                        active
                          ? "border-brass bg-accent/60 shadow-xs"
                          : "border-border bg-card hover:border-foreground/35 hover:shadow-xs",
                      )}
                    >
                      <div className="min-w-0">
                        <span className="block text-base font-semibold text-foreground">
                          {service.name}
                        </span>
                        <span className="mt-1 block text-sm text-muted-foreground">
                          {service.description}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="text-right">
                          <span className="block text-base font-semibold tabular-nums text-foreground">
                            {formatPrice(service.price_cents)}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {service.duration_minutes} min
                          </span>
                        </div>
                        <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {activeStep === 2 && (
            <section key="step-2" aria-labelledby="step-barber" className="step-panel-enter">
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <h2 id="step-barber" className="text-3xl font-semibold tracking-tight sm:text-4xl">
                    Select your barber
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pick a chair or let us match you with the first available barber.
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => goToStep(1)} className="gap-1.5">
                  <ArrowLeft className="size-3.5" />
                  Back
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleSelectBarber(ANY_BARBER_ID)}
                  className={cn(
                    "group flex items-center justify-between gap-3 rounded-md border p-5 text-left transition-all",
                    selectedBarberId === ANY_BARBER_ID
                      ? "border-brass bg-accent/60 shadow-xs"
                      : "border-border bg-card hover:border-foreground/35 hover:shadow-xs",
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brass text-brass-foreground">
                      <Sparkles className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <span className="block text-base font-semibold text-foreground">
                        Any Available Barber
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        Fastest open chair · Most time slots
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </button>

                {catalog.barbers.map((barber) => {
                  const active = selectedBarberId === barber.id;
                  const initial = barber.name.slice(0, 1).toUpperCase();
                  return (
                    <button
                      key={barber.id}
                      type="button"
                      onClick={() => handleSelectBarber(barber.id)}
                      className={cn(
                        "group flex items-center justify-between gap-3 rounded-md border p-5 text-left transition-all",
                        active
                          ? "border-brass bg-accent/60 shadow-xs"
                          : "border-border bg-card hover:border-foreground/35 hover:shadow-xs",
                      )}
                    >
                      <div className="flex items-center gap-3.5">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary font-display text-lg font-semibold text-primary-foreground">
                          {initial}
                        </span>
                        <div>
                          <span className="block text-base font-semibold text-foreground">
                            {barber.name}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {barber.role}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {activeStep === 3 && (
            <section key="step-3" aria-labelledby="step-schedule" className="step-panel-enter">
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <h2 id="step-schedule" className="text-3xl font-semibold tracking-tight sm:text-4xl">
                    Pick a date &amp; time
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Tap any open time to jump straight to your contact details.
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => goToStep(2)} className="gap-1.5">
                  <ArrowLeft className="size-3.5" />
                  Back
                </Button>
              </div>

              <SchedulePicker
                todayDate={catalog.todayDate}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                timeSlots={timeSlots}
                selectedTime={selectedTime}
                onSelectTime={handleSelectTime}
                isLoadingSlots={isLoadingSlots}
              />
            </section>
          )}

          {activeStep === 4 && (
            <section key="step-4" aria-labelledby="step-details" className="step-panel-enter">
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <h2 id="step-details" className="text-3xl font-semibold tracking-tight sm:text-4xl">
                    Confirm your details
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Almost done — enter your contact details to lock in your chair.
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => goToStep(3)} className="gap-1.5">
                  <ArrowLeft className="size-3.5" />
                  Back
                </Button>
              </div>

              <div className="grid gap-5 rounded-md border border-border bg-card p-6 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="customer-name">Full name</Label>
                  <Input
                    ref={nameInputRef}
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
          )}
        </div>

        <aside className="rounded-md border border-border bg-card p-6 lg:sticky lg:top-8">
          <h3 className="text-2xl font-semibold tracking-tight text-card-foreground">
            Booking summary
          </h3>
          <dl className="mt-5 divide-y divide-border border-y border-border text-sm">
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-muted-foreground">Service</dt>
              <dd className="flex items-center gap-2 text-right font-medium text-card-foreground">
                <span>{selectedService?.name ?? "Choose a service"}</span>
                {selectedService && activeStep !== 1 && (
                  <button type="button" onClick={() => goToStep(1)} className="text-xs text-brass hover:underline">
                    Edit
                  </button>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-muted-foreground">Barber</dt>
              <dd className="flex items-center gap-2 text-right font-medium text-card-foreground">
                <span>{selectedBarberLabel ?? "Not chosen yet"}</span>
                {selectedBarberId && activeStep !== 2 && (
                  <button type="button" onClick={() => goToStep(2)} className="text-xs text-brass hover:underline">
                    Edit
                  </button>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-muted-foreground">Date</dt>
              <dd className="text-right font-medium text-card-foreground">
                {formatSummaryDate(selectedDate)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-muted-foreground">Time</dt>
              <dd className="flex items-center gap-2 text-right font-medium tabular-nums text-card-foreground">
                <span>
                  {selectedTime && endTimeLabel
                    ? `${formatDisplayTime(selectedTime)} – ${endTimeLabel}`
                    : "Not chosen yet"}
                </span>
                {selectedTime && activeStep !== 3 && (
                  <button type="button" onClick={() => goToStep(3)} className="text-xs text-brass hover:underline">
                    Edit
                  </button>
                )}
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

          <Button
            type="submit"
            disabled={isSubmitting || activeStep < 4}
            className="mt-6 w-full bg-brass text-brass-foreground hover:bg-brass/90"
            size="lg"
          >
            {isSubmitting
              ? "Confirming..."
              : activeStep < 4
                ? `Complete step ${activeStep} of 4`
                : "Confirm appointment"}
          </Button>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Pay in shop after your visit. Free cancellation anytime.
          </p>
        </aside>
      </form>
    </div>
  );
}