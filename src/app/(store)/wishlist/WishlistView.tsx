"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { useStore } from "@/components/store/StoreProvider";
import { ProductCard } from "@/components/product/ProductCard";
import { useProducts } from "@/components/product/useProducts";

export function WishlistView() {
  const { wishlist, ready, userId } = useStore();
  const { products, loading, error } = useProducts(wishlist, ready);
  if (!ready || (loading && wishlist.length > 0 && products.length === 0)) {
    return <div className="ui-grid ui-grid--4">{[0, 1, 2, 3].map((i) => <div key={i} className="ui-skeleton" style={{ aspectRatio: "4 / 5" }} />)}</div>;
  }
  if (error) return <p className="ui-alert ui-alert--error" role="alert">{error}</p>;
  const ordered = wishlist.map((id) => products.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  if (ordered.length === 0) {
    return (
      <div className="ui-empty">
        <Heart size={28} strokeWidth={1.4} />
        <h2>Nothing saved yet</h2>
        <p>Tap the heart on any piece to keep it here{userId ? "" : ". Sign in to keep your wishlist across devices"}.</p>
        <Link href="/shop" className="ui-btn">Explore the collection</Link>
      </div>
    );
  }
  return (
    <>
      {!userId && (
        <p className="ui-alert" style={{ marginBottom: 24 }}>
          Your wishlist is saved on this device. <Link href="/account?next=/wishlist">Sign in</Link> to keep it across devices.
        </p>
      )}
      <div className="ui-grid ui-grid--4">
        {ordered.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </>
  );
}
