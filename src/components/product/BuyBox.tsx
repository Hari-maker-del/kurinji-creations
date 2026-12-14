"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Heart, Minus, Plus } from "lucide-react";
import type { CatalogProduct } from "@/lib/catalog";
import { useStore } from "@/components/store/StoreProvider";
import { Price } from "./Price";

const LOW_STOCK = 3;

export function stockLabel(stock: number): { text: string; tone: "in" | "low" | "out" } {
  if (stock <= 0) return { text: "Sold out", tone: "out" };
  if (stock <= LOW_STOCK) return { text: `Only ${stock} left`, tone: "low" };
  return { text: "In stock", tone: "in" };
}

/** Variant selection, quantity, add to bag, buy now and wishlist for one product. */
export function BuyBox({ product, compact = false, onAdded }: { product: CatalogProduct; compact?: boolean; onAdded?: () => void }) {
  const router = useRouter();
  const { addToCart, cart, isWished, toggleWishlist } = useStore();
  const hasVariants = product.variants.length > 0;
  const firstAvailable = product.variants.find((variant) => variant.stock > 0) ?? product.variants[0] ?? null;
  const [variantId, setVariantId] = useState<string | null>(firstAvailable?.id ?? null);
  const [quantity, setQuantity] = useState(1);
  const variant = useMemo(() => product.variants.find((item) => item.id === variantId) ?? null, [product.variants, variantId]);

  const pricePaise = variant?.pricePaise ?? product.pricePaise;
  const compareAtPaise = variant ? variant.compareAtPaise : product.compareAtPaise;
  const stock = hasVariants ? (variant?.stock ?? 0) : product.stock;
  const status = stockLabel(stock);
  const inBag = cart.find((line) => line.productId === product.id && line.variantId === (variant?.id ?? null))?.quantity ?? 0;
  const maxSelectable = Math.max(1, Math.min(10, stock - inBag));
  const wished = isWished(product.id);
  const displayName = variant ? `${product.name} (${variant.name})` : product.name;

  function add(): boolean {
    if (hasVariants && !variant) return false;
    const ok = addToCart({ productId: product.id, variantId: variant?.id ?? null, quantity }, { max: stock, name: displayName });
    if (ok) {
      setQuantity(1);
      onAdded?.();
    }
    return ok;
  }

  function buyNow() {
    if (inBag > 0 || add()) router.push("/checkout");
  }

  return (
    <div style={{ display: "grid", gap: compact ? 14 : 18 }}>
      <Price pricePaise={pricePaise} compareAtPaise={compareAtPaise} large />
      <p className="ui-small" style={{ margin: "-10px 0 0" }}>Inclusive of all taxes as applicable. Shipping calculated at checkout.</p>

      {hasVariants && (
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 10 }}>
          <legend className="ui-small" style={{ marginBottom: 10, fontWeight: 600, color: "var(--c-ink)" }}>
            Option: <span style={{ fontWeight: 400 }}>{variant?.name ?? "Select"}</span>
          </legend>
          <div className="ui-options">
            {product.variants.map((item) => (
              <button
                key={item.id}
                type="button"
                className="ui-option"
                aria-pressed={item.id === variantId}
                disabled={item.stock <= 0}
                title={item.stock <= 0 ? `${item.name} — sold out` : item.name}
                onClick={() => {
                  setVariantId(item.id);
                  setQuantity(1);
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <p className={`ui-stock ui-stock--${status.tone}`} style={{ margin: 0 }} aria-live="polite">
        {status.text}
        {inBag > 0 && <span className="ui-small" style={{ fontWeight: 400, marginLeft: 8 }}>· {inBag} in your bag</span>}
      </p>

      <div className="ui-buy">
        <div className="ui-qty" role="group" aria-label="Quantity">
          <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
            <Minus size={15} />
          </button>
          <output aria-live="polite">{quantity}</output>
          <button type="button" aria-label="Increase quantity" disabled={quantity >= maxSelectable || stock <= 0} onClick={() => setQuantity((q) => Math.min(maxSelectable, q + 1))}>
            <Plus size={15} />
          </button>
        </div>
        <button type="button" className="ui-btn" onClick={add} disabled={stock <= 0 || stock - inBag <= 0}>
          {stock <= 0 ? "Sold out" : stock - inBag <= 0 ? "All stock in bag" : "Add to bag"}
        </button>
        <button
          type="button"
          className="ui-icon-btn"
          aria-pressed={wished}
          aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
          onClick={() => toggleWishlist(product.id, product.name)}
        >
          <Heart size={20} strokeWidth={1.6} fill={wished ? "currentColor" : "none"} />
        </button>
      </div>
      {!compact && stock > 0 && (
        <button type="button" className="ui-btn ui-btn--gold ui-btn--block" onClick={buyNow}>
          Buy now
        </button>
      )}
    </div>
  );
}
