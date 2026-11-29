import { z } from "zod";
import shopJson from "@/config/shop.json";
import mediaJson from "@/config/media.json";
import paymentsJson from "@/config/payments.json";

const languageSchema = z.enum(["sq", "mk", "en"]);
const templateSchema = z.enum(["classic", "vertical", "slides"]);
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const shopConfigSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), name: z.string().min(1), shortName: z.string().min(1),
  city: z.string().min(1), country: z.string().min(1), countryCode: z.string().length(2),
  address: z.string().min(1), postalCode: z.string(), phoneDisplay: z.string(),
  whatsappNumber: z.string().regex(/^\d{7,15}$/), whatsappMessage: z.string(),
  currency: z.string().length(3), currencySymbol: z.string().min(1),
  defaultLanguage: languageSchema, languages: z.array(languageSchema).min(1),
  hours: z.string().min(1),
  schedule: z.object({ opens: timeSchema, closes: timeSchema, closedWeekdays: z.array(z.number().int().min(0).max(6)).max(6) }).refine((s) => s.opens < s.closes, "Shop closing time must follow opening time"),
  defaultTemplate: templateSchema, templates: z.array(templateSchema).min(1),
  sections: z.object({ products: z.boolean(), promotions: z.boolean(), location: z.boolean(), whatsapp: z.boolean() }),
}).refine((s) => s.languages.includes(s.defaultLanguage), "Default language must be enabled")
  .refine((s) => s.templates.includes(s.defaultTemplate), "Default layout must be enabled");

export const SHOP_CONFIG = shopConfigSchema.parse(shopJson);
export const MEDIA = z.record(z.string(), z.string().refine((s) => s === "" || s.startsWith("/") || s.startsWith("https://"), "Media must use local paths or HTTPS URLs")).parse(mediaJson);
export function getShopAsset(key: string): string { return MEDIA[key] ?? ""; }

export const paymentsConfigSchema = z.object({ methods: z.array(z.object({
  id: z.string().min(1), enabled: z.boolean(), icon: z.enum(["cash", "card", "contactless", "bank"]),
  label: z.object({ sq: z.string().min(1), mk: z.string().min(1), en: z.string().min(1) }),
})) });
export const PAYMENT_CONFIG = paymentsConfigSchema.parse(paymentsJson);
export function getAcceptedPayments(config = PAYMENT_CONFIG) { return config.methods.filter((m) => m.enabled); }
export const SHOP_CONTACT = {
  ...SHOP_CONFIG,
  mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SHOP_CONFIG.address)}`,
  whatsappUrl: `https://wa.me/${SHOP_CONFIG.whatsappNumber}?text=${encodeURIComponent(SHOP_CONFIG.whatsappMessage)}`,
};
export const SHOP_STORAGE_PREFIX = `barber-${SHOP_CONFIG.id}`;
