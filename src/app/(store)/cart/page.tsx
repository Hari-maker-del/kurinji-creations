import type { Metadata } from "next";
import { CartView } from "./CartView";

export const metadata: Metadata = { title: "Your bag", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="ui-container">
      <header className="ui-page-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
        <h1 className="ui-display ui-h2">Your bag</h1>
      </header>
      <CartView />
    </div>
  );
}
