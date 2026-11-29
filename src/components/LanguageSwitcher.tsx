import { Button } from "@/components/ui/button";
import { SHOP_CONFIG } from "@/lib/shop-config";
import { Languages } from "lucide-react";
import { useLanguage, type Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const options: { id: Language; label: string }[] = [
  { id: "sq", label: "SQ" },
  { id: "mk", label: "МК" },
  { id: "en", label: "EN" },
];

export function LanguageSwitcher({ inverted = false }: { inverted?: boolean }) {
  const { language, setLanguage } = useLanguage();
  return (
    <div className={cn("inline-flex items-center gap-1 rounded-full border p-1", inverted ? "border-hero-muted/30 bg-hero-scrim/30" : "border-border bg-card")} aria-label="Language">
      <Languages className={cn("ml-1 size-3.5", inverted ? "text-hero-muted" : "text-muted-foreground")} aria-hidden="true" />
      {options.filter((option) => SHOP_CONFIG.languages.includes(option.id)).map((option) => (
        <Button variant="ghost" size="sm" key={option.id} type="button" onClick={() => setLanguage(option.id)} aria-pressed={language === option.id} className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors", language === option.id ? "bg-brass text-brass-foreground" : inverted ? "text-hero-muted hover:text-hero-ink" : "text-muted-foreground hover:text-foreground")}>
          {option.label}
        </Button>
      ))}
    </div>
  );
}
