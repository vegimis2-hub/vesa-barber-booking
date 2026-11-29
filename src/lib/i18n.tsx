import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import translations from "@/config/translations.json";
import { SHOP_CONFIG, SHOP_STORAGE_PREFIX } from "@/lib/shop-config";
import type { ShopService } from "@/lib/booking-schedule";

export type Language = "sq" | "mk" | "en";
export type BookingTemplate = "classic" | "vertical" | "slides";

const dictionary = translations;

export type TranslationKey = keyof typeof dictionary.en;
type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void; t: (key: TranslationKey) => string; locale: string };
const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(SHOP_CONFIG.defaultLanguage);
  useEffect(() => {
    const saved = window.localStorage.getItem(`${SHOP_STORAGE_PREFIX}-language`);
    if ((saved === "sq" || saved === "mk" || saved === "en") && SHOP_CONFIG.languages.includes(saved)) setLanguage(saved);
  }, []);
  useEffect(() => { document.documentElement.lang = language; window.localStorage.setItem(`${SHOP_STORAGE_PREFIX}-language`, language); }, [language]);
  const value = useMemo<LanguageContextValue>(() => ({ language, setLanguage, t: (key) => (dictionary[language][key] ?? dictionary.en[key]).replaceAll("{shop}", SHOP_CONFIG.name).replaceAll("{city}", SHOP_CONFIG.city), locale: language === "sq" ? "sq-AL" : language === "mk" ? "mk-MK" : "en-US" }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}

export function localizedService(service: ShopService, language: Language): { name: string; description: string } {
  const names: Record<string, TranslationKey> = { "svc-haircut": "service_haircut", "svc-shave": "service_shave", "svc-head-wash": "service_headwash", "svc-color": "service_color", "svc-kids-haircut": "service_kids" };
  const descriptions: Record<string, TranslationKey> = { "svc-haircut": "desc_haircut", "svc-shave": "desc_shave", "svc-head-wash": "desc_headwash", "svc-color": "desc_color", "svc-kids-haircut": "desc_kids" };
  const nameKey = names[service.id];
  const descriptionKey = descriptions[service.id];
  return { name: nameKey ? dictionary[language][nameKey] : service.name, description: descriptionKey ? dictionary[language][descriptionKey] : service.description };
}
