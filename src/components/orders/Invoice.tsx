import Image from "next/image";
import { BRAND } from "@/lib/env";
import { formatDate, formatINR, orderStatusLabel, paymentStatusLabel } from "@/lib/format";
import { formatAddress, type ShippingAddress } from "@/lib/validation";
import type { StoreSettings, TaxSettings } from "@/lib/site";

export type InvoiceOrder = {
  order_number: number;
  created_at: string;
  customer_name: string | null;
  phone: string | null;
  email?: string | null;
  items: { name?: string; variant_name?: string | null; sku?: string | null; quantity?: number; unit_price_paise?: number }[];
  subtotal_paise: number;
  discount_paise: number | null;
  loyalty_discount_paise: number | null;
  shipping_paise: number | null;
  payable_paise: number;
  refunded_paise: number | null;
  coupon_code: string | null;
  status: string;
  payment_status: string;
  shipping_address: Partial<ShippingAddress> | null;
  address: string | null;
};

/** Printable invoice / order summary. Tax lines appear only once the owner configures tax settings. */
export function Invoice({ order, store, tax }: { order: InvoiceOrder; store: StoreSettings; tax: TaxSettings }) {
  const deliverTo = order.shipping_address?.line1 ? formatAddress(order.shipping_address) : order.address ?? "";
  const isPaid = ["paid", "refunded", "partially_refunded"].includes(order.payment_status);
  return (
    <article className="ui-panel ui-invoice" aria-label={`Invoice for order ${order.order_number}`}>
      <header className="ui-invoice__head">
        <div>
          <Image src={BRAND.logo} alt={store.name} width={70} height={80} style={{ mixBlendMode: "multiply", height: 64, width: "auto" }} />
          <p className="ui-small" style={{ margin: "8px 0 0", whiteSpace: "pre-line" }}>
            {store.legal_name || store.name}
            {store.address ? `\n${store.address}` : ""}
            {store.gstin ? `\nGSTIN: ${store.gstin}` : ""}
            {store.support_email ? `\n${store.support_email}` : ""}
          </p>
        </div>
        <div style={{ textAlign: "right" }}>
          <h2 style={{ margin: 0 }}>{isPaid ? "Tax invoice" : "Order summary"}</h2>
          <p className="ui-small" style={{ margin: "6px 0 0" }}>
            Order #{order.order_number}
            <br />
            {formatDate(order.created_at)}
            <br />
            {orderStatusLabel(order.status)} · {paymentStatusLabel(order.payment_status)}
          </p>
        </div>
      </header>
      <div className="ui-form-grid ui-form-grid--2">
        <div>
          <p className="ui-small" style={{ margin: "0 0 4px", textTransform: "uppercase", letterSpacing: "0.12em" }}>Billed / delivered to</p>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-line" }}>
            {order.customer_name}
            {order.phone ? ` · ${order.phone}` : ""}
            {order.email ? `\n${order.email}` : ""}
            {deliverTo ? `\n${deliverTo}` : ""}
          </p>
        </div>
      </div>
      <table className="ui-table">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col" style={{ textAlign: "right" }}>Qty</th>
            <th scope="col" style={{ textAlign: "right" }}>Unit price</th>
            <th scope="col" style={{ textAlign: "right" }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item, index) => {
            const qty = Number(item.quantity) || 0;
            const unit = Number(item.unit_price_paise) || 0;
            return (
              <tr key={index}>
                <td>
                  {item.name}
                  {item.variant_name && <span className="ui-small"> · {item.variant_name}</span>}
                  {item.sku && <div className="ui-small">SKU {item.sku}</div>}
                </td>
                <td style={{ textAlign: "right" }}>{qty}</td>
                <td style={{ textAlign: "right" }}>{formatINR(unit)}</td>
                <td style={{ textAlign: "right" }}>{formatINR(unit * qty)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="ui-summary" style={{ border: 0, padding: 0, justifySelf: "end", width: "min(100%, 340px)" }}>
        <div className="ui-summary__row"><span>Subtotal</span><span>{formatINR(order.subtotal_paise)}</span></div>
        {Number(order.discount_paise) > 0 && <div className="ui-summary__row"><span>Discount{order.coupon_code ? ` (${order.coupon_code})` : ""}</span><span>−{formatINR(order.discount_paise!)}</span></div>}
        {Number(order.loyalty_discount_paise) > 0 && <div className="ui-summary__row"><span>Loyalty points</span><span>−{formatINR(order.loyalty_discount_paise!)}</span></div>}
        <div className="ui-summary__row"><span>Shipping</span><span>{Number(order.shipping_paise) > 0 ? formatINR(order.shipping_paise!) : "Free"}</span></div>
        <div className="ui-summary__row ui-summary__row--total"><span>Total</span><span>{formatINR(order.payable_paise)}</span></div>
        {Number(order.refunded_paise) > 0 && <div className="ui-summary__row"><span>Refunded</span><span>−{formatINR(order.refunded_paise!)}</span></div>}
        {tax.prices_include_tax && tax.gst_rate_percent ? (
          <p className="ui-small" style={{ margin: 0 }}>Prices include GST at {tax.gst_rate_percent}%.</p>
        ) : null}
      </div>
    </article>
  );
}
