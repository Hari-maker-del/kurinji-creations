import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getPublicSettings } from "@/lib/site";
import { Invoice, type InvoiceOrder } from "@/components/orders/Invoice";
import { OrderProgress } from "@/components/orders/OrderProgress";
import { PrintButton } from "@/components/orders/PrintButton";

export const metadata: Metadata = { title: "Order details", robots: { index: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ number: string }> };

function safeUrl(url: string | null): string | null {
  try {
    return url && new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export default async function OrderDetailPage({ params }: Props) {
  const { number } = await params;
  if (!/^\d{1,12}$/.test(number)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/account?next=/account/orders/${number}`);

  // get_my_store_orders only returns this customer's own orders.
  const [{ data: orders, error }, settings] = await Promise.all([supabase.rpc("get_my_store_orders"), getPublicSettings()]);
  if (error) {
    return (
      <div className="ui-container" style={{ padding: "64px 0" }}>
        <p className="ui-alert ui-alert--error">Your order could not be loaded. Please try again.</p>
      </div>
    );
  }
  const order = (orders as (InvoiceOrder & { tracking_carrier: string | null; tracking_number: string | null; tracking_url: string | null })[] | null)?.find(
    (row) => String(row.order_number) === number,
  );
  if (!order) notFound();
  const trackingUrl = safeUrl(order.tracking_url);

  return (
    <div className="ui-container" style={{ maxWidth: 900, padding: "28px 0 96px", display: "grid", gap: 22 }}>
      <div className="ui-no-print" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <Link href="/account?tab=orders" className="ui-link">← All orders</Link>
        <PrintButton label="Download invoice (PDF)" />
      </div>
      <section className="ui-panel ui-no-print">
        <div className="ui-panel__head">
          <h1 className="ui-display ui-h3" style={{ margin: 0 }}>Order #{order.order_number}</h1>
        </div>
        <OrderProgress status={order.status} />
        {(order.tracking_carrier || order.tracking_number) && (
          <p style={{ margin: 0, fontSize: 14 }}>
            Shipped with {order.tracking_carrier || "our courier partner"}
            {order.tracking_number ? ` · Tracking number ${order.tracking_number}` : ""}
            {trackingUrl && (
              <>
                {" · "}
                <a href={trackingUrl} target="_blank" rel="noopener noreferrer">Track shipment</a>
              </>
            )}
          </p>
        )}
      </section>
      <Invoice order={order} store={settings.store} tax={settings.tax} />
    </div>
  );
}
