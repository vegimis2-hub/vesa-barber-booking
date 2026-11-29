import { useState, type FormEvent } from "react";
import { Check, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatPrice } from "@/lib/booking-schedule";
import type { ProductReservation, ReservationStatus, ShopProduct } from "@/lib/shop-models";
import { createProductReservation, setReservationStatus } from "@/lib/vesa-store";

interface AdminReservationsTabProps {
  products: ShopProduct[];
  reservations: ProductReservation[];
  onChanged: () => Promise<void>;
}

export function AdminReservationsTab({
  products,
  reservations,
  onChanged,
}: AdminReservationsTabProps) {
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleManualReserve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const selectedId = productId || products[0]?.id || "";
    const qty = Number(quantity);
    setSaving(true);
    try {
      const res = await createProductReservation(
        {
          productId: selectedId,
          quantity: Number.isFinite(qty) ? Math.trunc(qty) : 0,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
        },
        products,
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFirstName("");
      setLastName("");
      setPhone("");
      setQuantity("1");
      await onChanged();
      toast.success(`Reserved (${res.data.reservationCode})`);
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(id: string, status: ReservationStatus) {
    const reservation = reservations.find((r) => r.id === id);
    if (!reservation) return;
    await setReservationStatus(reservation, status);
    await onChanged();
    toast.success(`Marked as ${status.replace("_", " ")}`);
  }

  const availableProducts = products.filter((p) => p.inStock);

  return (
    <div className="grid gap-8 lg:grid-cols-[360px_1fr] lg:items-start">
      <form onSubmit={handleManualReserve} noValidate className="space-y-4 rounded-md border border-border bg-card p-5">
        <h2 className="text-2xl font-semibold text-card-foreground">Reserve for a customer</h2>
        <div className="space-y-1.5">
          <Label htmlFor="manual-prod">Product</Label>
          <select
            id="manual-prod"
            value={productId || availableProducts[0]?.id || ""}
            onChange={(e) => setProductId(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
          >
            {availableProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({formatPrice(p.priceCents)})
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="m-first">Name</Label>
            <Input id="m-first" required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Alex" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-last">Surname</Label>
            <Input id="m-last" required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Rivera" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_90px]">
          <div className="space-y-1.5">
            <Label htmlFor="m-phone">Phone number</Label>
            <Input id="m-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(555) 390-1420" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-qty">Qty</Label>
            <Input id="m-qty" type="number" min="1" max="20" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving || availableProducts.length === 0} className="w-full gap-1.5">
          <Plus className="size-4" />
          {saving ? "Saving..." : "Save reservation"}
        </Button>
      </form>

      <div className="space-y-3">
        <h2 className="text-2xl font-semibold text-foreground">Product reservations ({reservations.length})</h2>
        {reservations.length === 0 ? (
          <p className="rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
            No product reservations yet. Customer reservations from the shop appear here.
          </p>
        ) : (
          <div className="divide-y divide-border rounded-md border border-border bg-card">
            {reservations.map((res) => (
              <div key={res.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold tracking-wider text-brass uppercase">
                      {res.reservationCode}
                    </span>
                    <span className="font-semibold text-card-foreground">
                      {res.quantity}x {res.productName}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatPrice(res.totalPriceCents)}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {res.firstName} {res.lastName} · {res.phone} ·{" "}
                    <span className="capitalize">{res.status.replace("_", " ")}</span>
                  </p>
                </div>
                {res.status === "reserved" && (
                  <div className="flex items-center gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => handleStatus(res.id, "picked_up")} className="gap-1">
                      <Check className="size-3.5" />
                      Picked up
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => handleStatus(res.id, "cancelled")} className="gap-1 text-destructive">
                      <X className="size-3.5" />
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}