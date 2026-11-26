import { useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { isPromotionCurrentlyActive, type ShopPromotion } from "@/lib/shop-models";

interface PromoAlertBannerProps {
  promotions: ShopPromotion[];
  todayDate: string;
}

export function PromoAlertBanner({ promotions, todayDate }: PromoAlertBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [index, setIndex] = useState(0);

  const activePromos = promotions.filter((p) => isPromotionCurrentlyActive(p, todayDate));
  if (dismissed || activePromos.length === 0) return null;

  const current = activePromos[index % activePromos.length];
  if (!current) return null;

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Code ${code} copied`);
    } catch {
      toast.info(`Offer code: ${code}`);
    }
  }

  return (
    <div
      role="region"
      aria-label="Special offers and announcements"
      className="border-b border-border/30 bg-promo-bg text-promo-foreground"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-10 sm:text-sm">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-brass px-2 py-0.5 text-[11px] font-semibold tracking-wider text-brass-foreground uppercase">
            <Sparkles className="size-3" aria-hidden="true" />
            {current.discountLabel}
          </span>
          <p className="min-w-0 leading-snug">
            <strong className="font-semibold">{current.title}:</strong>{" "}
            <span className="text-hero-muted">{current.message}</span>
          </p>
          {current.promoCode && (
            <button
              type="button"
              onClick={() => copyCode(current.promoCode)}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-hero-muted/30 px-2 py-0.5 text-[11px] font-medium tracking-wider uppercase transition-colors hover:border-brass hover:text-brass"
            >
              {current.promoCode}
              <Copy className="size-3" aria-hidden="true" />
            </button>
          )}
          {current.validUntil && (
            <span className="text-[11px] text-hero-muted">Until {current.validUntil}</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {activePromos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIndex((i) => (i - 1 + activePromos.length) % activePromos.length)}
                aria-label="Previous offer"
                className="rounded p-1 text-hero-muted transition-colors hover:text-promo-foreground"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((i) => (i + 1) % activePromos.length)}
                aria-label="Next offer"
                className="rounded p-1 text-hero-muted transition-colors hover:text-promo-foreground"
              >
                <ChevronRight className="size-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss offer alert"
            className="rounded p-1 text-hero-muted transition-colors hover:text-promo-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}