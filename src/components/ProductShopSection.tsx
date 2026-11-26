import { useState, type FormEvent } from "react";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatPrice } from "@/lib/booking-schedule";
import type { ProductReservation, ShopProduct } from "@/lib/shop-models";
import { createProductReservation } from "@/lib/vesa-store";

interface ProductShopSectionProps {
  products: ShopProduct[];
}

export function ProductShopSection({ products }: ProductShopSectionProps) {
  const [activeProduct, setActiveProduct] = useState<ShopProduct | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<ProductReservation | null>(null);

  function openReserveDialog(product: ShopProduct) {
    setActiveProduct(product);
    setQuantity(1);
    setFormError(null);
    setConfirmed(null);
  }

  function closeDialog() {
    setActiveProduct(null);
    setConfirmed(null);
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeProduct) return;
    setFormError(null);
    setIsSubmitting(true);
    try {
      const result = await createProductReservation(
        {
          productId: activeProduct.id,
          quantity,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
        },
        products,
      );
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setConfirmed(result.data);
      toast.success("Product reserved for pickup");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section id="shop" className="border-t border-border bg-surface-warm">
      <div className="mx-auto max-w-6xl px-6 py-16 sm:px-10 sm:py-24">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              Barber Shop Shelf
            </h2>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
              Reserve our barbers&apos; favorite grooming essentials online. We&apos;ll set your
              order aside for pickup — pay in shop.
            </p>
          </div>
          <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
            {products.filter((p) => p.inStock).length} ready for pickup
          </p>
        </div>

        {products.length === 0 ? (
          <p className="mt-10 rounded-md border border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
            No products listed yet. Check back soon or ask your barber in the shop.
          </p>
        ) : (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <article
                key={product.id}
                className="flex flex-col justify-between rounded-md border border-border bg-card p-6 transition-shadow hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-2xl font-semibold leading-snug text-card-foreground">
                      {product.name}
                    </h3>
                    <span className="shrink-0 text-lg font-semibold tabular-nums text-foreground">
                      {formatPrice(product.priceCents)}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {product.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
                  <span className="text-xs font-medium text-muted-foreground">
                    {product.inStock ? "In stock · Pay at pickup" : "Currently out of stock"}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!product.inStock}
                    onClick={() => openReserveDialog(product)}
                    className="gap-1.5"
                  >
                    <ShoppingBag className="size-3.5" aria-hidden="true" />
                    Reserve
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <Dialog open={activeProduct !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="sm:max-w-md">
          {confirmed ? (
            <div className="py-2">
              <div className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brass text-brass-foreground">
                  <Check className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-medium tracking-[0.16em] text-brass uppercase">
                    Reservation {confirmed.reservationCode}
                  </p>
                  <DialogTitle className="text-2xl font-semibold">Reserved for pickup</DialogTitle>
                </div>
              </div>
              <DialogDescription className="mt-4 text-sm">
                We&apos;ve set aside <strong>{confirmed.quantity}x {confirmed.productName}</strong>{" "}
                ({formatPrice(confirmed.totalPriceCents)}) under{" "}
                <strong>
                  {confirmed.firstName} {confirmed.lastName}
                </strong>
                . Mention code <strong>{confirmed.reservationCode}</strong> at Vesa Barber Shop.
              </DialogDescription>
              <Button type="button" onClick={closeDialog} className="mt-6 w-full">
                Done
              </Button>
            </div>
          ) : activeProduct ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-2xl font-semibold">
                  Reserve {activeProduct.name}
                </DialogTitle>
                <DialogDescription>
                  {formatPrice(activeProduct.priceCents)} each · Pay when you pick up in the shop.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} noValidate className="mt-2 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="res-first-name">Name</Label>
                    <Input
                      id="res-first-name"
                      required
                      autoComplete="given-name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Alex"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="res-last-name">Surname</Label>
                    <Input
                      id="res-last-name"
                      required
                      autoComplete="family-name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Rivera"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="res-phone">Phone number</Label>
                  <Input
                    id="res-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(555) 390-1420"
                  />
                </div>

                <div className="flex items-center justify-between rounded-md border border-border bg-secondary/40 px-4 py-3">
                  <span className="text-sm font-medium text-foreground">Quantity</span>
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-8"
                      aria-label="Decrease quantity"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    >
                      <Minus className="size-3.5" />
                    </Button>
                    <span className="w-6 text-center text-sm font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-8"
                      aria-label="Increase quantity"
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  </div>
                </div>

                {formError && (
                  <p role="alert" className="text-sm font-medium text-destructive">
                    {formError}
                  </p>
                )}

                <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
                  {isSubmitting
                    ? "Reserving..."
                    : `Reserve now · ${formatPrice(activeProduct.priceCents * quantity)}`}
                </Button>
              </form>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}