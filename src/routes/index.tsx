import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, MapPin, ShoppingBag } from "lucide-react";
import { AcceptedPayments } from "@/components/AcceptedPayments";
import { BookingSection } from "@/components/BookingSection";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ProductShopSection } from "@/components/ProductShopSection";
import { PromoAlertBanner } from "@/components/PromoAlertBanner";
import { ShopImage } from "@/components/ShopImage";
import { StrugaLocalSection } from "@/components/StrugaLocalSection";
import { WhatsAppWidget } from "@/components/WhatsAppWidget";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import { getShopAsset, SHOP_CONFIG, SHOP_CONTACT } from "@/lib/shop-config";
import { fetchStorefrontSnapshot } from "@/lib/vesa-store";

const storefrontQueryOptions = queryOptions({ queryKey: ["vesa-storefront"], queryFn: () => fetchStorefrontSnapshot(), staleTime: 30_000 });
const hero = getShopAsset("hero");
const title = `${SHOP_CONFIG.name} — Barber in ${SHOP_CONFIG.city}`;
const description = `${SHOP_CONFIG.name}, ${SHOP_CONFIG.city}, ${SHOP_CONFIG.country}. Hair Cut, Shave, Head Wash, Color and Kids Hair Cut. Berber / Берберница. Book online in Albanian, Macedonian or English; pay in the shop.`;
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title }, { property: "og:description", content: description },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
      ...(hero.startsWith("https://") ? [{ property: "og:image", content: hero }, { name: "twitter:image", content: hero }] : []),
    ],
    scripts: [{ type: "application/ld+json", children: JSON.stringify({
      "@context": "https://schema.org", "@type": "HairSalon", name: SHOP_CONFIG.name,
      address: { "@type": "PostalAddress", streetAddress: SHOP_CONFIG.address, addressLocality: SHOP_CONFIG.city, postalCode: SHOP_CONFIG.postalCode, addressCountry: SHOP_CONFIG.countryCode },
      telephone: SHOP_CONFIG.phoneDisplay, hasMap: SHOP_CONTACT.mapsUrl, currenciesAccepted: SHOP_CONFIG.currency,
      openingHoursSpecification: { "@type": "OpeningHoursSpecification", dayOfWeek: weekdays.filter((_, i) => !SHOP_CONFIG.schedule.closedWeekdays.includes(i)).map((day) => `https://schema.org/${day}`), opens: SHOP_CONFIG.schedule.opens, closes: SHOP_CONFIG.schedule.closes },
    }).replaceAll("<", "\\u003c") }],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(storefrontQueryOptions),
  component: ShopPage,
});

function ShopPage() {
  const { data: catalog } = useSuspenseQuery(storefrontQueryOptions);
  const { t } = useLanguage();
  const logo = getShopAsset("logo");
  return <div className="min-h-screen bg-background text-foreground">
    {SHOP_CONFIG.sections.promotions && <PromoAlertBanner promotions={catalog.promotions} todayDate={catalog.todayDate} />}
    <header className="relative flex min-h-[74vh] flex-col justify-between overflow-hidden sm:min-h-[80vh]">
      <ShopImage src={hero} alt={`${SHOP_CONFIG.name} interior`} className="absolute inset-0 size-full object-cover object-center" />
      <div className="hero-scrim-overlay absolute inset-0" aria-hidden="true" />
      <nav className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 sm:px-10">
        <span className="flex items-center gap-3 font-display text-2xl font-semibold text-hero-ink">{logo && <ShopImage src={logo} alt={SHOP_CONFIG.name} className="size-10 object-contain" />}{SHOP_CONFIG.shortName}</span>
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-hero-muted sm:text-sm">
          <a href="#book" className="hover:text-hero-ink">{t("book")}</a>
          {SHOP_CONFIG.sections.products && <a href="#shop" className="hover:text-hero-ink">{t("shop")}</a>}
          <Link to="/admin" className="hover:text-hero-ink">{t("barber")}</Link>
          <LanguageSwitcher inverted />
        </div>
      </nav>
      <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-14 pt-16 sm:px-10 sm:pb-20">
        <p className="text-xs font-medium uppercase tracking-wider text-hero-muted">{SHOP_CONFIG.city} · {SHOP_CONFIG.hours}</p>
        <h1 className="mt-4 max-w-3xl break-words text-5xl font-semibold leading-tight text-hero-ink sm:text-7xl lg:text-8xl">{SHOP_CONFIG.name}</h1>
        <p className="mt-5 max-w-lg text-base leading-relaxed text-hero-muted sm:text-lg">{t("heroText")}</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button asChild size="lg" className="gap-2 bg-brass text-brass-foreground hover:bg-brass/90"><a href="#book">{t("bookNow")}<ArrowDown className="size-4" /></a></Button>
          {SHOP_CONFIG.sections.products && <Button asChild size="lg" variant="outline" className="gap-2 border-hero-muted/40 bg-hero-scrim/40 text-hero-ink hover:bg-hero-scrim/60 hover:text-hero-ink"><a href="#shop"><ShoppingBag className="size-4" />{t("shopProducts")}</a></Button>}
        </div>
        <a href={SHOP_CONTACT.mapsUrl} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-sm text-hero-muted hover:text-hero-ink"><MapPin className="size-4 shrink-0" />{SHOP_CONFIG.address}</a>
      </div>
    </header>
    <main id="book" className="mx-auto max-w-6xl px-6 py-16 sm:px-10 sm:py-24"><BookingSection catalog={catalog} /></main>
    {SHOP_CONFIG.sections.products && <ProductShopSection products={catalog.products} />}
    {SHOP_CONFIG.sections.location && <StrugaLocalSection />}
    <footer className="border-t border-border">
      <div className="mx-auto max-w-6xl px-6 py-10 pb-24 sm:px-10">
        <div className="flex flex-col justify-between gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center">
          <p className="font-display text-xl font-semibold text-foreground">{SHOP_CONFIG.name}</p>
          <a href={SHOP_CONTACT.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-foreground"><MapPin className="size-4 shrink-0" />{SHOP_CONFIG.address}</a>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{SHOP_CONFIG.hours} · {SHOP_CONFIG.phoneDisplay}</p>
        <AcceptedPayments />
      </div>
    </footer>
    {SHOP_CONFIG.sections.whatsapp && <WhatsAppWidget />}
  </div>;
}
