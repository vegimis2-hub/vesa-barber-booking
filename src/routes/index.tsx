import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown } from "lucide-react";

import { BookingSection } from "@/components/BookingSection";
import { getBookingCatalog } from "@/lib/booking.functions";

const bookingCatalogQueryOptions = queryOptions({
  queryKey: ["vesa-booking-catalog"],
  queryFn: () => getBookingCatalog(),
  staleTime: 60_000,
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Vesa Barber Shop — Book an Appointment" },
      {
        name: "description",
        content:
          "Book a classic haircut, skin fade, beard trim, or cut & beard combo at Vesa Barber Shop. Open Tuesday through Sunday, 9:00 AM to 7:00 PM.",
      },
      { property: "og:title", content: "Vesa Barber Shop — Book an Appointment" },
      {
        property: "og:description",
        content:
          "Book a classic haircut, skin fade, beard trim, or cut & beard combo at Vesa Barber Shop.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(bookingCatalogQueryOptions),
  component: VesaBookingPage,
});

function VesaBookingPage() {
  const { data: catalog } = useSuspenseQuery(bookingCatalogQueryOptions);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="relative flex min-h-[76vh] flex-col justify-between overflow-hidden sm:min-h-[82vh]">
        <img
          src="/images/vesa-barber-hero.jpg"
          alt="Vesa Barber Shop interior with walnut wood cabinetry, leather barber chair, and brass mirror"
          className="absolute inset-0 size-full object-cover object-center"
        />
        <div className="hero-scrim-overlay absolute inset-0" aria-hidden="true" />

        <nav className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-7 sm:px-10">
          <span className="font-display text-2xl font-semibold tracking-[0.14em] text-hero-ink uppercase">
            Vesa
          </span>
          <p className="text-xs tracking-[0.12em] text-hero-muted uppercase sm:text-sm">
            Tue–Sun · 9:00 AM – 7:00 PM
          </p>
        </nav>

        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-14 pt-20 sm:px-10 sm:pb-20">
          <p className="text-xs font-medium tracking-[0.22em] text-hero-muted uppercase">
            Vesa Barber Shop · 214 Mercer Street
          </p>
          <h1 className="mt-4 max-w-3xl text-6xl font-semibold leading-[0.96] tracking-tight text-hero-ink sm:text-7xl lg:text-8xl">
            Sharp cuts, booked in seconds.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-hero-muted sm:text-lg">
            Classic scissor cuts, skin fades, and hot-towel beard work — reserve your chair online
            with no prepayment required.
          </p>
          <div className="mt-8">
            <a
              href="#book"
              className="inline-flex items-center gap-2.5 rounded-md bg-brass px-6 py-3.5 text-sm font-medium tracking-wide text-brass-foreground transition-opacity hover:opacity-90"
            >
              Book an appointment
              <ArrowDown className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      <main id="book" className="mx-auto max-w-6xl px-6 py-16 sm:px-10 sm:py-24">
        <BookingSection catalog={catalog} />
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <p className="font-display text-lg font-semibold text-foreground">Vesa Barber Shop</p>
          <p>214 Mercer Street · Tue–Sun 9:00 AM – 7:00 PM · Closed Mondays · (555) 234-8910</p>
        </div>
      </footer>
    </div>
  );
}
