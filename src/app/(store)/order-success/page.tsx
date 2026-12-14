import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/validation";
import { formatINR } from "@/lib/format";
import { whatsappLink } from "@/lib/env";
import { getPublicSettings } from "@/lib/site";
import { ClearBagOnSuccess } from "./ClearBagOnSuccess";

export const metadata: Metadata = { title: "Order status", robots: { index: false } };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ order?: string; id?: string }> };

async function loadOrder(orderNumber: string | undefined, id: string | undefined) {
  if (!orderNumber || !/^\d{1,12}$/.test(orderNumber) || !isUuid(id)) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("store_orders")
      .select("order_number,payment_status,status,payable_paise,email")
      .eq("order_number", Number(orderNumber))
      .eq("id", id)
      .maybeSingle();
    return data;
  } catch {
    return null;
  }
}

export default async function OrderSuccessPage({ searchParams }: Props) {
  const { order: orderNumber, id } = await searchParams;
  const [order, settings] = await Promise.all([loadOrder(orderNumber, id), getPublicSettings()]);
  const confirmed = Boolean(order && order.payment_status === "paid" && order.status !== "cancelled");
  const reference = order?.order_number ?? (orderNumber && /^\d{1,12}$/.test(orderNumber) ? orderNumber : null);

  return (
    <div className="ui-container" style={{ maxWidth: 680, padding: "72px 0 96px", textAlign: "center", display: "grid", gap: 18, justifyItems: "center" }}>
      {confirmed ? <CheckCircle2 size={44} strokeWidth={1.3} color="var(--c-success)" /> : <Clock size={44} strokeWidth={1.3} color="var(--c-gold-deep)" />}
      <h1 className="ui-display ui-h2">{confirmed ? "Thank you for your order" : "We're confirming your payment"}</h1>
      {reference && <p style={{ margin: 0, fontWeight: 600 }}>Order number #{reference}</p>}
      <p className="ui-lede">
        {confirmed
          ? `Your payment of ${formatINR(order!.payable_paise)} has been verified and your order is confirmed. ${order!.email ? "A confirmation has been sent to your email. " : ""}We'll let you know as soon as it ships.`
          : "We haven't received confirmation of a completed payment yet — this can take a minute. Refresh this page shortly. If money was deducted and this page doesn't update, please contact us with your order number before paying again."}
      </p>
      {confirmed && <ClearBagOnSuccess />}
      <div className="ui-hero__actions" style={{ justifyContent: "center" }}>
        <Link href="/track-order" className="ui-btn">Track your order</Link>
        <Link href="/shop" className="ui-btn ui-btn--outline">Continue shopping</Link>
      </div>
      <a className="ui-link" href={whatsappLink(`Hello Kurinji Creations! I have a question about order #${reference ?? ""}.`, settings.store.whatsapp_number)} target="_blank" rel="noopener noreferrer">
        Questions? Message us on WhatsApp
      </a>
    </div>
  );
}
