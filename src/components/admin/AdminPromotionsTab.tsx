import { useState, type FormEvent } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { ShopPromotion } from "@/lib/shop-models";
import { removeShopPromotion, upsertShopPromotion } from "@/lib/vesa-store";

interface AdminPromotionsTabProps {
  promotions: ShopPromotion[];
  onChanged: () => Promise<void>;
}

export function AdminPromotionsTab({ promotions, onChanged }: AdminPromotionsTabProps) {
  const [discountLabel, setDiscountLabel] = useState("20% OFF");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await upsertShopPromotion({
        discountLabel: discountLabel.trim(),
        title: title.trim(),
        message: message.trim(),
        promoCode: promoCode.trim(),
        validUntil: validUntil.trim(),
        active,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setTitle("");
      setMessage("");
      setPromoCode("");
      setValidUntil("");
      setActive(true);
      await onChanged();
      toast.success("Offer alert saved");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(promo: ShopPromotion) {
    await upsertShopPromotion(
      {
        title: promo.title,
        message: promo.message,
        discountLabel: promo.discountLabel,
        promoCode: promo.promoCode,
        validUntil: promo.validUntil,
        active: !promo.active,
      },
      promo.id,
    );
    await onChanged();
    toast.success(promo.active ? "Offer hidden" : "Offer is now live in the app");
  }

  async function handleDelete(id: string) {
    await removeShopPromotion(id);
    await onChanged();
    toast.success("Offer deleted");
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[380px_1fr] lg:items-start">
      <form onSubmit={handleAdd} noValidate className="space-y-4 rounded-md border border-border bg-card p-5">
        <h2 className="text-2xl font-semibold text-card-foreground">New sale / rebate alert</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="promo-badge">Badge text</Label>
            <Input id="promo-badge" required value={discountLabel} onChange={(e) => setDiscountLabel(e.target.value)} placeholder="20% OFF" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="promo-code">Code (optional)</Label>
            <Input id="promo-code" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="VESA20" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="promo-title">Headline</Label>
          <Input id="promo-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Weekend Beard & Fade Deal" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="promo-msg">Alert message</Label>
          <Textarea id="promo-msg" rows={3} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Show this banner in the shop for 20% off your beard trim." />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="promo-until">Valid until (optional)</Label>
          <Input id="promo-until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
        </div>
        <div className="flex items-center justify-between pt-1">
          <Label htmlFor="promo-active">Show live in app now</Label>
          <Switch id="promo-active" checked={active} onCheckedChange={setActive} />
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving} className="w-full gap-1.5">
          <Plus className="size-4" />
          {saving ? "Publishing..." : "Save offer alert"}
        </Button>
      </form>

      <div className="space-y-3">
        <h2 className="text-2xl font-semibold text-foreground">Sales &amp; rebate alerts ({promotions.length})</h2>
        {promotions.length === 0 ? (
          <p className="rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
            No offers yet. Create a sale or rebate alert to display at the top of the app.
          </p>
        ) : (
          <div className="space-y-3">
            {promotions.map((promo) => (
              <div key={promo.id} className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-border bg-card p-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-sm bg-brass px-2 py-0.5 text-[11px] font-semibold text-brass-foreground uppercase">
                      <Sparkles className="size-3" />
                      {promo.discountLabel}
                    </span>
                    <span className="font-semibold text-card-foreground">{promo.title}</span>
                    {promo.promoCode && (
                      <span className="rounded border border-border px-1.5 py-0.5 text-xs font-medium">
                        {promo.promoCode}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{promo.message}</p>
                  {promo.validUntil && (
                    <p className="text-xs text-muted-foreground">Valid until {promo.validUntil}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{promo.active ? "Live" : "Hidden"}</span>
                    <Switch checked={promo.active} onCheckedChange={() => handleToggle(promo)} />
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${promo.title}`}
                    onClick={() => handleDelete(promo.id)}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}