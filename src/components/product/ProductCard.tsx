"use client";

import Link from "next/link";
import { useState } from "react";
import { Heart } from "lucide-react";
import type { CatalogProduct } from "@/lib/catalog";
import { discountPercent } from "@/lib/format";
import { useStore } from "@/components/store/StoreProvider";
import { SmartImage } from "./SmartImage";
import { Price } from "./Price";
import { QuickView } from "./QuickView";

export function ProductCard({ product, priority = false }: { product: CatalogProduct; priority?: boolean }) {
  const { isWished, toggleWishlist } = useStore();
  const [quickOpen, setQuickOpen] = useState(false);
  const wished = isWished(product.id);
  const [primary, alternate] = product.images;
  const off = discountPercent(product.pricePaise, product.compareAtPaise);
  const soldOut = product.stock <= 0;
  const sizes = "(min-width: 1200px) 300px, (min-width: 768px) 33vw, 50vw";

  return (
    <article className="ui-card">
      <div className="ui-card__media">
        {primary ? (
          <SmartImage src={primary.url} alt={primary.alt || product.name} fill sizes={sizes} priority={priority} />
        ) : (
          <span className="ui-small" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>Image coming soon</span>
        )}
        {alternate && <SmartImage className="ui-card__alt" src={alternate.url} alt="" fill sizes={sizes} />}
        <div className="ui-card__badges">
          {soldOut && <span className="ui-badge ui-badge--muted">Sold out</span>}
          {!soldOut && off > 0 && <span className="ui-badge ui-badge--gold">{off}% off</span>}
          {product.isNewArrival && <span className="ui-badge">New</span>}
        </div>
        <button
          type="button"
          className="ui-icon-btn ui-card__wish"
          aria-pressed={wished}
          aria-label={wished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          onClick={() => toggleWishlist(product.id, product.name)}
        >
          <Heart size={18} strokeWidth={1.6} fill={wished ? "currentColor" : "none"} />
        </button>
        <button type="button" className="ui-btn ui-btn--light ui-btn--sm ui-card__quick" onClick={() => setQuickOpen(true)}>
          Quick view
        </button>
      </div>
      <div className="ui-card__body">
        {product.category && <span className="ui-card__cat">{product.category.name}</span>}
        <Link href={`/products/${product.slug}`} className="ui-card__name">
          {product.name}
        </Link>
        <Price pricePaise={product.pricePaise} compareAtPaise={product.compareAtPaise} />
        {!soldOut && product.stock <= 3 && <span className="ui-card__stock">Only {product.stock} left</span>}
      </div>
      {quickOpen && <QuickView product={product} onClose={() => setQuickOpen(false)} />}
    </article>
  );
}
