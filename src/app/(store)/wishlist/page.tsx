import type { Metadata } from "next";
import { WishlistView } from "./WishlistView";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };

export default function WishlistPage() {
  return (
    <div className="ui-container" style={{ paddingBottom: 72 }}>
      <header className="ui-page-head" style={{ borderBottom: 0 }}>
        <h1 className="ui-display ui-h2">Your wishlist</h1>
      </header>
      <WishlistView />
    </div>
  );
}
