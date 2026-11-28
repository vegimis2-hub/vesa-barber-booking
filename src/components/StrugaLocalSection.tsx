import { Check, Languages, MapPin, Navigation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import { SHOP_CONTACT } from "@/lib/shop-config";

export function StrugaLocalSection() {
  const { t } = useLanguage();
  const rows = [t("onlineBooking"), t("languages"), t("productPickup"), t("barberSchedules")];
  return (
    <section id="location" className="border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 sm:px-10 sm:py-24 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-brass uppercase">Struga · Северна Македонија</p>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{t("strugaTitle")}</h2>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-muted-foreground">{t("strugaText")}</p>
          <p className="mt-3 text-sm text-muted-foreground">{t("locationLandmarks")}</p>
          <Button asChild size="lg" className="mt-7 gap-2"><a href={SHOP_CONTACT.mapsUrl} target="_blank" rel="noreferrer"><MapPin className="size-4" />{t("mapDirections")}<Navigation className="size-3.5" /></a></Button>
        </div>
        <div className="overflow-hidden rounded-md border bg-card">
          <div className="grid grid-cols-[1fr_auto] gap-4 border-b bg-secondary/60 px-5 py-4"><div><p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{t("cityTable")}</p><h3 className="mt-1 text-2xl font-semibold">{t("vesa")}</h3></div><MapPin className="size-6 text-brass" /></div>
          <dl className="divide-y divide-border">{rows.map((row, index) => <div key={row} className="flex items-center justify-between gap-4 px-5 py-4 text-sm"><dt className="flex items-center gap-3 text-muted-foreground">{index === 1 ? <Languages className="size-4 text-brass" /> : <Check className="size-4 text-brass" />}{row}</dt><dd className="font-semibold">Vesa</dd></div>)}<div className="px-5 py-4"><dt className="text-xs text-muted-foreground">{t("location")}</dt><dd className="mt-1 font-medium">{SHOP_CONTACT.address}</dd></div></dl>
        </div>
      </div>
    </section>
  );
}
