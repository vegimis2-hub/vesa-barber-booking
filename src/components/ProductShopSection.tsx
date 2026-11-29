import { AcceptedPayments } from "@/components/AcceptedPayments";
import { ShopImage } from "@/components/ShopImage";
import { SHOP_CONFIG } from "@/lib/shop-config";
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Minus, Package, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatPrice } from "@/lib/booking-schedule";
import { useLanguage } from "@/lib/i18n";
import type { ProductReservation, ShopProduct } from "@/lib/shop-models";
import { createProductReservation } from "@/lib/vesa-store";

export function ProductShopSection({ products }: { products: ShopProduct[] }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [activeProduct, setActiveProduct] = useState<ShopProduct | null>(null);
  const [firstName, setFirstName] = useState(""), [lastName, setLastName] = useState(""), [phone, setPhone] = useState("");
  const [quantity, setQuantity] = useState(1), [formError, setFormError] = useState<string | null>(null), [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<ProductReservation | null>(null);

  function openReserveDialog(product: ShopProduct) { setActiveProduct(product); setQuantity(1); setFormError(null); setConfirmed(null); }
  function closeDialog() { setActiveProduct(null); setConfirmed(null); setFormError(null); }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeProduct) return;
    setFormError(null); setIsSubmitting(true);
    try {
      const result = await createProductReservation({ productId: activeProduct.id, quantity, firstName: firstName.trim(), lastName: lastName.trim(), phone: phone.trim() }, products);
      if (!result.ok) { setFormError(result.error); return; }
      setConfirmed(result.data);
      await queryClient.invalidateQueries({ queryKey: ["vesa-storefront"] });
      toast.success(t("productReserved"));
    } finally { setIsSubmitting(false); }
  }

  return (
    <section id="shop" className="border-t border-border bg-surface-warm">
      <div className="mx-auto max-w-6xl px-6 py-16 sm:px-10 sm:py-24">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="mb-3 text-xs font-semibold tracking-[0.2em] text-brass uppercase">{SHOP_CONFIG.shortName} · {SHOP_CONFIG.city}</p><h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">{t("shopTitle")}</h2><p className="mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">{t("shopText")}</p></div>
          <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">{products.filter((p) => p.stockQuantity > 0).length} {t("readyPickup")}</p>
        </div>
        {products.length === 0 ? <p className="mt-10 rounded-md border bg-card px-6 py-10 text-center text-sm text-muted-foreground">{t("noProducts")}</p> : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => {
              const available = product.inStock && product.stockQuantity > 0;
              return (
                <article key={product.id} className="group overflow-hidden rounded-md border bg-card transition-shadow hover:shadow-md">
                  <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
                    {product.imageUrl ? <ShopImage src={product.imageUrl} alt={product.name} className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" /> : <span className="flex size-full items-center justify-center"><Package className="size-12 text-muted-foreground" /></span>}
                    <span className="absolute left-3 top-3 rounded-full bg-card/95 px-3 py-1 text-xs font-semibold text-card-foreground shadow-sm">{available ? `${product.stockQuantity} ${t("inStock")}` : t("outOfStock")}</span>
                  </div>
                  <div className="flex min-h-56 flex-col justify-between p-5">
                    <div><div className="flex items-start justify-between gap-3"><h3 className="text-2xl font-semibold leading-snug">{product.name}</h3><span className="shrink-0 text-lg font-semibold tabular-nums">{formatPrice(product.priceCents)}</span></div><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{product.description}</p></div>
                    <div className="mt-5 flex items-center justify-between gap-3 border-t pt-4"><span className="text-xs font-medium text-muted-foreground">{available && product.stockQuantity <= 3 ? t("lowStock") : t("payPickup")}</span><Button type="button" size="sm" disabled={!available} onClick={() => openReserveDialog(product)} className="gap-1.5"><ShoppingBag className="size-3.5" />{t("reserve")}</Button></div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      <Dialog open={activeProduct !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="sm:max-w-md">
          {confirmed ? <div className="py-2"><div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-full bg-success text-success-foreground"><Check className="size-4" /></span><div><p className="text-xs font-medium tracking-[0.16em] text-brass uppercase">{t("reservationCode")} {confirmed.reservationCode}</p><DialogTitle className="text-2xl">{t("reservedPickup")}</DialogTitle></div></div><DialogDescription className="mt-4 text-sm"><strong>{confirmed.quantity} × {confirmed.productName}</strong> ({formatPrice(confirmed.totalPriceCents)}) · {confirmed.firstName} {confirmed.lastName}</DialogDescription><AcceptedPayments /><Button type="button" onClick={closeDialog} className="mt-6 w-full">{t("done")}</Button></div> : activeProduct ? <>
            <DialogHeader><DialogTitle className="text-2xl">{t("reserveProduct")}: {activeProduct.name}</DialogTitle><DialogDescription>{formatPrice(activeProduct.priceCents)} · {t("payPickup")}</DialogDescription></DialogHeader>
            <AcceptedPayments /><form onSubmit={handleSubmit} noValidate className="mt-2 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="res-first-name">{t("name")}</Label><Input id="res-first-name" required autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></div><div className="space-y-1.5"><Label htmlFor="res-last-name">{t("surname")}</Label><Input id="res-last-name" required autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} /></div></div>
              <div className="space-y-1.5"><Label htmlFor="res-phone">{t("phone")}</Label><Input id="res-phone" type="tel" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+389 70 123 456" /></div>
              <div className="flex items-center justify-between rounded-md border bg-secondary/40 px-4 py-3"><span className="text-sm font-medium">{t("quantity")}</span><div className="flex items-center gap-3"><Button type="button" variant="outline" size="icon" className="size-8" aria-label="−" onClick={() => setQuantity((q) => Math.max(1, q - 1))}><Minus className="size-3.5" /></Button><span className="w-6 text-center text-sm font-semibold tabular-nums">{quantity}</span><Button type="button" variant="outline" size="icon" className="size-8" aria-label="+" onClick={() => setQuantity((q) => Math.min(20, activeProduct.stockQuantity, q + 1))}><Plus className="size-3.5" /></Button></div></div>
              {formError && <p role="alert" className="text-sm font-medium text-destructive">{formError}</p>}
              <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">{isSubmitting ? t("reserving") : `${t("reserveNow")} · ${formatPrice(activeProduct.priceCents * quantity)}`}</Button>
            </form>
          </> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
