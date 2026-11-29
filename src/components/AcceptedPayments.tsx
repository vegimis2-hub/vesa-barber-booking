import { Banknote, CreditCard, Landmark, Nfc } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { getAcceptedPayments } from "@/lib/shop-config";

const icons = { cash: Banknote, card: CreditCard, contactless: Nfc, bank: Landmark };
export function AcceptedPayments() {
  const { t, language } = useLanguage();
  const methods = getAcceptedPayments();
  if (methods.length === 0) return null;
  return <div className="space-y-3 py-4" aria-label={t("acceptedPayments")}>
    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("acceptedPayments")}</p>
    <ul className="flex flex-wrap gap-x-5 gap-y-3">{methods.map((method) => {
      const Icon = icons[method.icon];
      return <li key={method.id} className="flex items-center gap-2 text-xs font-medium text-foreground"><Icon className="size-4 shrink-0 text-brass" aria-hidden="true" />{method.label[language]}</li>;
    })}</ul>
  </div>;
}