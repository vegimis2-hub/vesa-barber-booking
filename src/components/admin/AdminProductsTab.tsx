import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatPrice } from "@/lib/booking-schedule";
import type { ShopProduct } from "@/lib/shop-models";
import { removeShopProduct, upsertShopProduct } from "@/lib/vesa-store";

interface AdminProductsTabProps {
  products: ShopProduct[];
  onChanged: () => Promise<void>;
}

export function AdminProductsTab({ products, onChanged }: AdminProductsTabProps) {
  const [name, setName] = useState("");
  const [priceDollars, setPriceDollars] = useState("");
  const [description, setDescription] = useState("");
  const [inStock, setInStock] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsedDollars = Number(priceDollars.replace(",", "."));
    if (!Number.isFinite(parsedDollars) || parsedDollars <= 0) {
      setError("Enter a valid positive price (for example 24 or 19.50).");
      return;
    }

    setSaving(true);
    try {
      const result = await upsertShopProduct(
        {
          name: name.trim(),
          description: description.trim(),
          priceCents: Math.round(parsedDollars * 100),
          inStock,
        },
        undefined,
        products.length + 1,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setName("");
      setPriceDollars("");
      setDescription("");
      setInStock(true);
      await onChanged();
      toast.success("Product added to shop");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStock(product: ShopProduct) {
    await upsertShopProduct(
      {
        name: product.name,
        description: product.description,
        priceCents: product.priceCents,
        inStock: !product.inStock,
      },
      product.id,
      product.sortOrder,
    );
    await onChanged();
    toast.success(product.inStock ? "Marked out of stock" : "Marked in stock");
  }

  async function handleDelete(productId: string) {
    await removeShopProduct(productId);
    await onChanged();
    toast.success("Product removed");
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[360px_1fr] lg:items-start">
      <form onSubmit={handleAdd} noValidate className="space-y-4 rounded-md border border-border bg-card p-5">
        <h2 className="text-2xl font-semibold text-card-foreground">Add shop product</h2>
        <div className="space-y-1.5">
          <Label htmlFor="prod-name">Product name</Label>
          <Input
            id="prod-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Vesa Matte Pomade"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prod-price">Price ($)</Label>
          <Input
            id="prod-price"
            type="number"
            step="0.50"
            min="1"
            required
            value={priceDollars}
            onChange={(e) => setPriceDollars(e.target.value)}
            placeholder="24"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prod-desc">Short description</Label>
          <Textarea
            id="prod-desc"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Strong hold, dry natural finish."
          />
        </div>
        <div className="flex items-center justify-between pt-1">
          <Label htmlFor="prod-stock">Available in stock</Label>
          <Switch id="prod-stock" checked={inStock} onCheckedChange={setInStock} />
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving} className="w-full gap-1.5">
          <Plus className="size-4" />
          {saving ? "Saving..." : "Add product"}
        </Button>
      </form>

      <div className="space-y-3">
        <h2 className="text-2xl font-semibold text-foreground">Current products ({products.length})</h2>
        {products.length === 0 ? (
          <p className="rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
            No products yet. Add your first grooming product on the left.
          </p>
        ) : (
          <div className="divide-y divide-border rounded-md border border-border bg-card">
            {products.map((product) => (
              <div key={product.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-3">
                    <p className="font-semibold text-card-foreground">{product.name}</p>
                    <span className="text-sm font-semibold tabular-nums text-brass">
                      {formatPrice(product.priceCents)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{product.description}</p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{product.inStock ? "In stock" : "Out"}</span>
                    <Switch checked={product.inStock} onCheckedChange={() => handleToggleStock(product)} />
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${product.name}`}
                    onClick={() => handleDelete(product.id)}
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