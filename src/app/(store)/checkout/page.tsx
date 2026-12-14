import type { Metadata } from "next";
import { CheckoutFlow } from "./CheckoutFlow";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="ui-container">
      <header className="ui-page-head" style={{ borderBottom: 0, paddingBottom: 8 }}>
        <h1 className="ui-display ui-h2">Secure checkout</h1>
      </header>
      <CheckoutFlow />
    </div>
  );
}
