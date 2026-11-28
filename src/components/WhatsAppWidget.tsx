import { MessageCircle } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { SHOP_CONTACT } from "@/lib/shop-config";

export function WhatsAppWidget() {
  const { t } = useLanguage();
  return (
    <a
      href={SHOP_CONTACT.whatsappUrl}
      target="_blank"
      rel="noreferrer"
      aria-label={t("openWhatsapp")}
      className="group fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-full bg-success px-4 py-3 text-success-foreground shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:bottom-7 sm:right-7"
    >
      <MessageCircle className="size-6" aria-hidden="true" />
      <span className="hidden max-w-44 text-left text-xs leading-tight sm:block">
        <strong className="block text-sm">{t("whatsapp")}</strong>
        <span className="mt-0.5 block opacity-85">{t("whatsappText")}</span>
      </span>
    </a>
  );
}
