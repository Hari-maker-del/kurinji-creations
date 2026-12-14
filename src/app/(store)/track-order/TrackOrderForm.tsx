"use client";

import { useState } from "react";
import { formatDate, formatINR, orderStatusLabel } from "@/lib/format";
import { PROGRESS_STEPS, type OrderStatus } from "@/lib/order-status";

type TrackedOrder = {
  order_number: number;
  status: string;
  payment_status: string;
  created_at: string;
  shipped_at: string | null;
  delivered_at: string | null;
  tracking_carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  item_count: number;
  payable_paise: number;
};

function safeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function TrackOrderForm() {
  const [orderNumber, setOrderNumber] = useState("");
  const [contact, setContact] = useState("");
  const [state, setState] = useState<{ status: "idle" | "loading" | "error"; message?: string }>({ status: "idle" });
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState({ status: "loading" });
    setOrder(null);
    try {
      const response = await fetch("/api/track-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, contact }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "We couldn't look up that order.");
      setOrder(data.order);
      setState({ status: "idle" });
    } catch (error) {
      setState({ status: "error", message: (error as Error).message });
    }
  }

  const reached = order ? PROGRESS_STEPS.indexOf(order.status as OrderStatus) : -1;
  const trackingUrl = safeUrl(order?.tracking_url ?? null);

  return (
    <>
      <form className="ui-panel" onSubmit={submit}>
        <div className="ui-form-grid ui-form-grid--2">
          <label className="ui-field">
            <span>Order number</span>
            <input className="ui-input" inputMode="numeric" required maxLength={14} placeholder="e.g. 1042" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
          </label>
          <label className="ui-field">
            <span>Mobile number or email</span>
            <input className="ui-input" required maxLength={254} autoComplete="email" value={contact} onChange={(e) => setContact(e.target.value)} />
          </label>
        </div>
        {state.status === "error" && <p className="ui-field-error" role="alert">{state.message}</p>}
        <button type="submit" className="ui-btn" disabled={state.status === "loading"}>{state.status === "loading" ? "Looking up…" : "Track order"}</button>
      </form>

      {order && (
        <section className="ui-panel" aria-live="polite">
          <div className="ui-panel__head">
            <h2>Order #{order.order_number}</h2>
            <span className="ui-small">Placed {formatDate(order.created_at)}</span>
          </div>
          {order.payment_status !== "paid" && order.status === "new" ? (
            <p className="ui-alert">This order is awaiting payment confirmation.</p>
          ) : order.status === "cancelled" || order.status === "returned" ? (
            <p className="ui-alert ui-alert--error">This order is {orderStatusLabel(order.status).toLowerCase()}.</p>
          ) : (
            <ol className="ui-timeline">
              {PROGRESS_STEPS.map((step, index) => (
                <li key={step} data-done={index <= reached}>{orderStatusLabel(step)}</li>
              ))}
            </ol>
          )}
          <dl className="ui-specs" style={{ margin: 0 }}>
            <div><dt>Status</dt><dd>{orderStatusLabel(order.status)}</dd></div>
            <div><dt>Items</dt><dd>{order.item_count}</dd></div>
            <div><dt>Total</dt><dd>{formatINR(order.payable_paise)}</dd></div>
            {order.shipped_at && <div><dt>Shipped</dt><dd>{formatDate(order.shipped_at)}</dd></div>}
            {order.delivered_at && <div><dt>Delivered</dt><dd>{formatDate(order.delivered_at)}</dd></div>}
            {order.tracking_carrier && <div><dt>Courier</dt><dd>{order.tracking_carrier}</dd></div>}
            {order.tracking_number && <div><dt>Tracking no.</dt><dd>{order.tracking_number}</dd></div>}
          </dl>
          {trackingUrl && <a className="ui-btn ui-btn--outline" href={trackingUrl} target="_blank" rel="noopener noreferrer">Track with courier</a>}
        </section>
      )}
    </>
  );
}
