"use client";

import { useEffect } from "react";
import { useStore } from "@/components/store/StoreProvider";
import { ProductCard } from "./ProductCard";
import { useProducts } from "./useProducts";

/** Records a product view and shows the shopper's other recently viewed pieces. */
export function RecentlyViewed({ currentId }: { currentId: string }) {
  const { recentlyViewed, recordView, ready } = useStore();
  useEffect(() => {
    if (ready) recordView(currentId);
  }, [ready, currentId, recordView]);
  const ids = recentlyViewed.filter((id) => id !== currentId).slice(0, 4);
  const { products } = useProducts(ids, ready);
  const ordered = ids.map((id) => products.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  if (ordered.length === 0) return null;
  return (
    <section className="ui-section" aria-labelledby="recent-heading">
      <div className="ui-container">
        <div className="ui-section__head">
          <div>
            <span className="ui-eyebrow">Your history</span>
            <h2 id="recent-heading" className="ui-display ui-h2">Recently viewed</h2>
          </div>
        </div>
        <div className="ui-rail">
          {ordered.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </div>
    </section>
  );
}
