import type { Metadata } from "next";
import { TrackOrderForm } from "./TrackOrderForm";

export const metadata: Metadata = {
  title: "Track your order",
  description: "Check the status of your Kurinji Creations order with your order number and the phone number or email used at checkout.",
  alternates: { canonical: "/track-order" },
};

export default function TrackOrderPage() {
  return (
    <div className="ui-container" style={{ maxWidth: 720, padding: "40px 0 96px", display: "grid", gap: 24 }}>
      <header style={{ display: "grid", gap: 10 }}>
        <span className="ui-eyebrow">Order tracking</span>
        <h1 className="ui-display ui-h2">Track your order</h1>
        <p className="ui-lede" style={{ margin: 0 }}>Enter your order number and the mobile number or email address you used at checkout.</p>
      </header>
      <TrackOrderForm />
    </div>
  );
}
