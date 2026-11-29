import { AcceptedPayments } from "@/components/AcceptedPayments";
import { Check, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice, parseIsoDate } from "@/lib/booking-schedule";
import { useLanguage } from "@/lib/i18n";
import { SHOP_CONTACT } from "@/lib/shop-config";
import type { BookingConfirmationData } from "@/lib/shop-models";

export function BookingConfirmation({ booking, onBookAnother }: { booking: BookingConfirmationData; onBookAnother: () => void }) {
  const { t, locale } = useLanguage();
  const details = [
    { label: t("service"), value: `${booking.serviceName} (${booking.durationMinutes} ${t("minutes")})` },
    { label: t("barber"), value: booking.barberName },
    { label: t("date"), value: new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(parseIsoDate(booking.date)) },
    { label: t("time"), value: `${booking.startTime}–${booking.endTime}` },
    { label: t("guest"), value: `${booking.customerName} · ${booking.customerPhone}` },
    { label: t("total"), value: formatPrice(booking.priceCents) },
  ];
  return (
    <div className="mx-auto max-w-xl rounded-md border border-border bg-card p-6 sm:p-10">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground"><Check className="size-5" /></span>
        <div><p className="text-xs font-medium tracking-[0.18em] text-brass uppercase">{booking.confirmationCode}</p><h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("bookedAt")}</h2></div>
      </div>
      <dl className="mt-8 divide-y divide-border border-y border-border text-sm">
        {details.map((row) => <div key={row.label} className="flex items-baseline justify-between gap-4 py-3.5"><dt className="text-muted-foreground">{row.label}</dt><dd className="text-right font-medium">{row.value}</dd></div>)}
      </dl>
      <p className="mt-6 text-sm text-muted-foreground">{t("confirmationNote")}</p>
      <AcceptedPayments />
      <div className="mt-7 flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={onBookAnother}>{t("bookAnother")}</Button>
        <Button asChild variant="ghost" className="gap-2"><a href={SHOP_CONTACT.mapsUrl} target="_blank" rel="noreferrer"><MapPin className="size-4" />{t("mapDirections")}</a></Button>
      </div>
    </div>
  );
}
