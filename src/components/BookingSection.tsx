import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { ArrowDown, ArrowLeft, ArrowRight, CalendarOff, Check, ChevronRight, Clock3, LayoutTemplate, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { SHOP_CONFIG, SHOP_STORAGE_PREFIX } from "@/lib/shop-config";
import { ShopImage } from "@/components/ShopImage";
import { BookingConfirmation } from "@/components/BookingConfirmation";
import { SchedulePicker } from "@/components/SchedulePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ANY_BARBER_ID, buildTimeSlots, formatPrice, isBarberOnHoliday, parseIsoDate } from "@/lib/booking-schedule";
import { localizedService, useLanguage, type BookingTemplate, type TranslationKey } from "@/lib/i18n";
import type { BookingConfirmationData } from "@/lib/shop-models";
import { createAppointmentBooking, fetchBookedSlotsForDate, type StorefrontSnapshot } from "@/lib/vesa-store";
import { cn } from "@/lib/utils";

type BookingStep = 1 | 2 | 3 | 4;
const steps: { step: BookingStep; key: TranslationKey }[] = [
  { step: 1, key: "service" }, { step: 2, key: "barberStep" }, { step: 3, key: "dateTime" }, { step: 4, key: "yourDetails" },
];
const templateOptions: { id: BookingTemplate; key: TranslationKey }[] = [
  { id: "classic", key: "classic" }, { id: "vertical", key: "vertical" }, { id: "slides", key: "slides" },
];
const weekDates = ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"];

export function BookingSection({ catalog }: { catalog: StorefrontSnapshot }) {
  const { t, language, locale } = useLanguage();
  const queryClient = useQueryClient();
  const hydrated = useHydrated();
  const containerRef = useRef<HTMLDivElement>(null), nameInputRef = useRef<HTMLInputElement>(null);
  const [template, setTemplate] = useState<BookingTemplate>(SHOP_CONFIG.defaultTemplate);
  const [activeStep, setActiveStep] = useState<BookingStep>(1);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null), [selectedBarberId, setSelectedBarberId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(catalog.initialDate), [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState(""), [customerPhone, setCustomerPhone] = useState(""), [customerEmail, setCustomerEmail] = useState(""), [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null), [isSubmitting, setIsSubmitting] = useState(false), [confirmation, setConfirmation] = useState<BookingConfirmationData | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(`${SHOP_STORAGE_PREFIX}-booking-template`);
    if ((saved === "classic" || saved === "vertical" || saved === "slides") && SHOP_CONFIG.templates.includes(saved)) setTemplate(saved);
  }, []);
  function changeTemplate(next: BookingTemplate) { setTemplate(next); window.localStorage.setItem(`${SHOP_STORAGE_PREFIX}-booking-template`, next); }

  const { data: bookedSlots = [], isFetching: isLoadingSlots } = useQuery({ queryKey: ["booked-slots", selectedDate], queryFn: () => fetchBookedSlotsForDate(selectedDate), initialData: selectedDate === catalog.initialDate ? catalog.initialBookedSlots : undefined, staleTime: 15_000 });
  const selectedService = useMemo(() => catalog.services.find((s) => s.id === selectedServiceId) ?? null, [catalog.services, selectedServiceId]);
  const selectedBarberLabel = selectedBarberId === ANY_BARBER_ID ? t("anyBarber") : catalog.barbers.find((b) => b.id === selectedBarberId)?.name ?? null;
  const minStartMinutes = useMemo(() => {
    if (!hydrated) return undefined;
    const now = new Date(), localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return selectedDate === localToday ? now.getHours() * 60 + now.getMinutes() + 15 : undefined;
  }, [hydrated, selectedDate]);
  const timeSlots = useMemo(() => buildTimeSlots({ dateStr: selectedDate, durationMinutes: selectedService?.duration_minutes ?? 30, selectedBarberId: selectedBarberId ?? ANY_BARBER_ID, barbers: catalog.barbers, bookedSlots, ...(minStartMinutes !== undefined ? { minStartMinutes } : {}) }), [selectedDate, selectedService, selectedBarberId, catalog.barbers, bookedSlots, minStartMinutes]);

  useEffect(() => { if (selectedTime && !timeSlots.some((slot) => slot.startTime === selectedTime && slot.available)) setSelectedTime(null); }, [selectedTime, timeSlots]);

  function goToStep(step: BookingStep) {
    setActiveStep(step); setFormError(null);
    window.setTimeout(() => {
      if (template === "vertical") document.getElementById(`booking-step-${step}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      else containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (step === 4 && template !== "vertical") nameInputRef.current?.focus({ preventScroll: true });
    }, 100);
  }
  function canNavigateTo(step: BookingStep): boolean {
    if (step === 1) return true;
    if (step === 2) return selectedService !== null;
    if (step === 3) return selectedService !== null && selectedBarberId !== null;
    return selectedService !== null && selectedBarberId !== null && selectedTime !== null;
  }
  function isStepComplete(step: BookingStep): boolean { return step === 1 ? selectedService !== null : step === 2 ? selectedBarberId !== null : step === 3 ? selectedTime !== null : false; }
  function selectService(id: string) { setSelectedServiceId(id); setSelectedTime(null); goToStep(2); }
  function selectBarber(id: string) { setSelectedBarberId(id); setSelectedTime(null); goToStep(3); }
  function selectTime(time: string) { setSelectedTime(time); goToStep(4); }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError(null);
    if (!selectedService) { setActiveStep(1); return; }
    if (!selectedBarberId) { setActiveStep(2); return; }
    if (!selectedTime) { setActiveStep(3); return; }
    setIsSubmitting(true);
    try {
      const result = await createAppointmentBooking({ serviceId: selectedService.id, barberId: selectedBarberId, date: selectedDate, startTime: selectedTime, customerName: customerName.trim(), customerPhone: customerPhone.trim(), customerEmail: customerEmail.trim(), notes: notes.trim() }, catalog.services, catalog.barbers);
      if (!result.ok) { setFormError(result.error); await queryClient.invalidateQueries({ queryKey: ["booked-slots", selectedDate] }); return; }
      setConfirmation(result.data); await queryClient.invalidateQueries({ queryKey: ["booked-slots", selectedDate] }); toast.success(t("appointmentConfirmed"));
    } catch { setFormError("Unable to complete your booking right now. Please try again."); } finally { setIsSubmitting(false); }
  }
  function reset() { setConfirmation(null); setSelectedServiceId(null); setSelectedBarberId(null); setSelectedTime(null); setNotes(""); setFormError(null); setActiveStep(1); }
  if (confirmation) return <BookingConfirmation booking={confirmation} onBookAnother={reset} />;

  function stepHeading(step: BookingStep, title: string, description: string) {
    return <div className="mb-6 flex items-start justify-between gap-4"><div><p className="mb-2 text-xs font-semibold tracking-[0.18em] text-brass uppercase">{t("step")} {step} {t("of")} 4</p><h2 id={`step-title-${step}`} className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2><p className="mt-2 text-sm text-muted-foreground">{description}</p></div>{step > 1 && <Button type="button" variant="ghost" size="sm" onClick={() => goToStep((step - 1) as BookingStep)} className="gap-1.5"><ArrowLeft className="size-3.5" />{t("back")}</Button>}</div>;
  }

  function renderStep(step: BookingStep) {
    const unlocked = canNavigateTo(step);
    return (
      <section key={step} id={`booking-step-${step}`} aria-labelledby={`step-title-${step}`} className={cn("scroll-mt-6 rounded-md", template === "vertical" && "flex min-h-[68vh] flex-col justify-center border-b py-12", template === "slides" && "step-panel-enter min-h-[52vh]", !unlocked && "pointer-events-none opacity-45")}>
        {step === 1 && <>{stepHeading(1, t("chooseService"), t("chooseServiceText"))}<div className="grid gap-3">{catalog.services.map((service) => { const copy = localizedService(service, language); return <button key={service.id} type="button" onClick={() => selectService(service.id)} className={cn("group flex w-full items-center justify-between gap-4 rounded-md border px-5 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm", selectedServiceId === service.id ? "border-brass bg-accent/60" : "bg-card hover:border-foreground/35")}><div><span className="block text-lg font-semibold">{copy.name}</span><span className="mt-1 block text-sm text-muted-foreground">{copy.description}</span></div><div className="flex shrink-0 items-center gap-3"><div className="text-right"><span className="block font-semibold tabular-nums">{formatPrice(service.price_cents)}</span><span className="text-xs text-muted-foreground">{service.duration_minutes} {t("minutes")}</span></div><ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1" /></div></button>; })}</div></>}
        {step === 2 && <>{stepHeading(2, t("chooseBarber"), t("chooseBarberText"))}<div className="grid gap-4 sm:grid-cols-2"><button type="button" onClick={() => selectBarber(ANY_BARBER_ID)} className={cn("group flex min-h-32 items-center justify-between gap-3 rounded-md border p-5 text-left transition-all", selectedBarberId === ANY_BARBER_ID ? "border-brass bg-accent/60" : "bg-card hover:border-foreground/35")}><div className="flex items-center gap-4"><span className="flex size-14 items-center justify-center rounded-full bg-brass text-brass-foreground"><Sparkles className="size-5" /></span><div><span className="block font-semibold">{t("anyBarber")}</span><span className="mt-1 block text-xs text-muted-foreground">{t("anyBarberText")}</span></div></div><ChevronRight className="size-4" /></button>{catalog.barbers.map((barber) => { const holiday = isBarberOnHoliday(barber, selectedDate); return <button key={barber.id} type="button" disabled={holiday} onClick={() => selectBarber(barber.id)} className={cn("group relative flex min-h-40 items-end overflow-hidden rounded-md border text-left transition-all disabled:cursor-not-allowed", selectedBarberId === barber.id ? "border-brass ring-1 ring-brass" : "bg-card hover:border-foreground/35", holiday && "opacity-65")}>{barber.photoUrl && <ShopImage src={barber.photoUrl} alt={barber.name} className="absolute inset-0 size-full object-cover object-top" />}<span className="absolute inset-0 bg-gradient-to-t from-hero-scrim via-hero-scrim/35 to-transparent" /><span className="relative z-10 w-full p-4 text-hero-ink"><span className="flex items-center justify-between gap-2"><strong className="text-lg">{barber.name}</strong>{holiday ? <CalendarOff className="size-4" /> : <ChevronRight className="size-4 transition-transform group-hover:translate-x-1" />}</span><span className="mt-1 flex items-center gap-1.5 text-xs text-hero-muted"><Clock3 className="size-3" />{holiday ? t("onHoliday") : `${barber.workStart}–${barber.workEnd}`}</span><span className="mt-1 block text-[11px] text-hero-muted">{barber.workDays.map((day) => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(parseIsoDate(weekDates[day] ?? "2026-11-29"))).join(" · ")}</span></span></button>; })}</div></>}
        {step === 3 && <>{stepHeading(3, t("pickDateTime"), t("pickDateTimeText"))}<SchedulePicker todayDate={catalog.todayDate} selectedDate={selectedDate} onSelectDate={(date) => { setSelectedDate(date); setSelectedTime(null); }} timeSlots={timeSlots} selectedTime={selectedTime} onSelectTime={selectTime} isLoadingSlots={isLoadingSlots} /></>}
        {step === 4 && <>{stepHeading(4, t("confirmDetails"), t("confirmDetailsText"))}<div className="grid gap-5 rounded-md border bg-card p-6 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="customer-name">{t("fullName")}</Label><Input ref={nameInputRef} id="customer-name" autoComplete="name" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="customer-phone">{t("phone")}</Label><Input id="customer-phone" type="tel" autoComplete="tel" required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+389 70 123 456" /></div><div className="space-y-2 sm:col-span-2"><Label htmlFor="customer-email">{t("emailOptional")}</Label><Input id="customer-email" type="email" autoComplete="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} /></div><div className="space-y-2 sm:col-span-2"><Label htmlFor="booking-notes">{t("notesOptional")}</Label><Textarea id="booking-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("notesPlaceholder")} /></div></div></>}
      </section>
    );
  }

  function arrows(position: "header" | "footer") {
    const nextStep = Math.min(4, activeStep + 1) as BookingStep, previousStep = Math.max(1, activeStep - 1) as BookingStep;
    return <div className={cn("flex items-center justify-between gap-3 rounded-full border bg-card px-3 py-2 shadow-sm", position === "header" ? "mb-5" : "mt-5")}><Button type="button" variant="ghost" size="sm" disabled={activeStep === 1} onClick={() => goToStep(previousStep)} className="gap-2"><ArrowLeft className="size-4" />{t("previous")}</Button><span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{activeStep} / 4 · {t((steps[activeStep - 1]?.key ?? "service"))}</span><Button type="button" variant="ghost" size="sm" disabled={activeStep === 4 || !isStepComplete(activeStep)} onClick={() => goToStep(nextStep)} className="gap-2">{t("next")}<ArrowRight className="size-4" /></Button></div>;
  }

  return (
    <div ref={containerRef} className="scroll-mt-6">
      <div className="mb-8 flex flex-col gap-3 rounded-md border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"><span className="flex items-center gap-2 px-2 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase"><LayoutTemplate className="size-4 text-brass" />{t("chooseTemplate")}</span><div className="grid grid-cols-3 gap-1 rounded-full bg-secondary p-1">{templateOptions.filter((option) => SHOP_CONFIG.templates.includes(option.id)).map((option) => <button key={option.id} type="button" onClick={() => changeTemplate(option.id)} aria-pressed={template === option.id} className={cn("rounded-full px-3 py-2 text-xs font-medium transition-colors", template === option.id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{t(option.key)}</button>)}</div></div>
      {template === "classic" && <ol aria-label={t("bookingSummary")} className="mb-10 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">{steps.map(({ step, key }) => { const current = activeStep === step, complete = isStepComplete(step), unlocked = canNavigateTo(step); return <li key={step}><button type="button" disabled={!unlocked} onClick={() => goToStep(step)} className={cn("flex w-full items-center gap-2.5 rounded-md border px-3.5 py-3 text-left transition-all", current && "border-brass bg-card ring-1 ring-brass/30", !current && "bg-card hover:border-foreground/30", !unlocked && "cursor-not-allowed opacity-50")}><span className={cn("flex size-6 items-center justify-center rounded-full text-xs font-semibold", current ? "bg-brass text-brass-foreground" : complete ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{complete && !current ? <Check className="size-3.5" /> : step}</span><span className="truncate text-sm font-medium">{t(key)}</span></button></li>; })}</ol>}
      {template === "vertical" && arrows("header")}
      <form onSubmit={handleSubmit} noValidate className="grid gap-10 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="min-w-0">{template === "vertical" ? steps.map(({ step }) => renderStep(step)) : renderStep(activeStep)}{template !== "classic" && arrows("footer")}</div>
        <aside className="rounded-md border bg-card p-6 lg:sticky lg:top-8"><h3 className="text-2xl font-semibold">{t("bookingSummary")}</h3><dl className="mt-5 divide-y divide-border border-y text-sm"><div className="flex justify-between gap-3 py-3"><dt className="text-muted-foreground">{t("service")}</dt><dd className="text-right font-medium">{selectedService ? localizedService(selectedService, language).name : t("notChosen")}</dd></div><div className="flex justify-between gap-3 py-3"><dt className="text-muted-foreground">{t("barber")}</dt><dd className="text-right font-medium">{selectedBarberLabel ?? t("notChosen")}</dd></div><div className="flex justify-between gap-3 py-3"><dt className="text-muted-foreground">{t("date")}</dt><dd className="text-right font-medium">{new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(parseIsoDate(selectedDate))}</dd></div><div className="flex justify-between gap-3 py-3"><dt className="text-muted-foreground">{t("time")}</dt><dd className="font-medium tabular-nums">{selectedTime ?? t("notChosen")}</dd></div><div className="flex justify-between gap-3 py-3"><dt className="text-muted-foreground">{t("total")}</dt><dd className="font-semibold tabular-nums">{selectedService ? formatPrice(selectedService.price_cents) : "—"}</dd></div></dl>{formError && <p role="alert" className="mt-4 text-sm font-medium text-destructive">{formError}</p>}<Button type="submit" disabled={isSubmitting || activeStep < 4} className="mt-6 w-full gap-2 bg-brass text-brass-foreground hover:bg-brass/90" size="lg">{isSubmitting ? t("confirming") : activeStep < 4 ? `${t("completeStep")} ${activeStep}` : t("confirmAppointment")}{!isSubmitting && activeStep === 4 && <ArrowDown className="size-4" />}</Button><p className="mt-3 text-center text-xs text-muted-foreground">{t("payInShop")}</p></aside>
      </form>
    </div>
  );
}
