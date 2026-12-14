"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { Invoice, type InvoiceOrder } from "@/components/orders/Invoice";
import { ALLOWED_TRANSITIONS, type OrderStatus } from "@/lib/order-status";
import { formatDate, formatINR, orderStatusLabel, paymentStatusLabel } from "@/lib/format";
import type { StoreSettings, TaxSettings } from "@/lib/site";
import { useAdmin } from "./shared";

type Detail = {
  order: InvoiceOrder & {
    id: string;
    customer_note: string | null;
    admin_note: string | null;
    tracking_carrier: string | null;
    tracking_number: string | null;
    tracking_url: string | null;
    updated_at: string;
    source: string;
    cancellation_reason: string | null;
  };
  payments: { id: string; razorpay_payment_id: string | null; amount_paise: number; status: string; method: string | null; error_description: string | null; created_at: string }[];
  refunds: { id: string; razorpay_refund_id: string | null; amount_paise: number; status: string; reason: string | null; error_message: string | null; created_at: string }[];
  notifications: { id: string; event_type: string; channel: string; delivery_status: string; error_message: string | null; created_at: string }[];
  inventory: { id: string; product_name: string; adjustment: number; event_type: string; created_at: string }[];
};

const DEFAULT_STORE: StoreSettings = { name: "Kurinji Creations", tagline: "", legal_name: null, address: null, gstin: null, support_email: null, support_phone: null, whatsapp_number: "" };

export function OrderManager({ orderId, onClose, onChanged }: { orderId: string; onClose: () => void; onChanged: () => void }) {
  const { supabase } = useAdmin();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<{ store: StoreSettings; tax: TaxSettings }>({ store: DEFAULT_STORE, tax: { prices_include_tax: null, gst_rate_percent: null } });
  const [nextStatus, setNextStatus] = useState<OrderStatus | "">("");
  const [tracking, setTracking] = useState({ carrier: "", number: "", url: "" });
  const [adminNote, setAdminNote] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [refund, setRefund] = useState({ amount: "", reason: "" });
  const [showInvoice, setShowInvoice] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const response = await fetch(`/api/admin/orders/${orderId}`, { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return setError(data.error || "Unable to load this order.");
    setDetail(data);
    setTracking({ carrier: data.order.tracking_carrier ?? "", number: data.order.tracking_number ?? "", url: data.order.tracking_url ?? "" });
    setAdminNote(data.order.admin_note ?? "");
  }, [orderId]);

  useEffect(() => {
    void load();
    void supabase
      .from("site_settings")
      .select("key,value")
      .in("key", ["store", "tax"])
      .then(({ data }) => {
        const map = Object.fromEntries((data ?? []).map((row) => [row.key, row.value]));
        setSettings((current) => ({ store: { ...current.store, ...(map.store ?? {}) }, tax: { ...current.tax, ...(map.tax ?? {}) } }));
      });
  }, [load, supabase]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function call(path: string, method: string, body: unknown, success: string) {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The action could not be completed.");
      setMessage(success);
      await load();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const order = detail?.order;
  const status = (order?.status ?? "new") as OrderStatus;
  const options = (ALLOWED_TRANSITIONS[status] ?? []).filter((s) => s !== "cancelled");
  const refundable = order ? order.payable_paise - (order.refunded_paise ?? 0) : 0;
  const canRefund = order && ["paid", "partially_refunded"].includes(order.payment_status) && refundable >= 100;
  const canCancel = order && ALLOWED_TRANSITIONS[status]?.includes("cancelled");

  return (
    <div className="admin-modal" role="dialog" aria-modal="true" aria-label="Manage order" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="admin-modal-panel">
        <div className="admin-panel-head">
          <div>
            <div className="admin-eyebrow">MANAGE ORDER</div>
            <h2>{order ? `#${order.order_number} · ${order.customer_name}` : "Loading…"}</h2>
          </div>
          <button type="button" className="admin-icon-action" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </div>
        {error && <p className="admin-error">{error}</p>}
        {message && <p className="admin-notice">{message}</p>}
        {order && detail && (
          <div className="admin-order-manager">
            <section className="admin-panel">
              <div className="admin-checks" style={{ flexWrap: "wrap" }}>
                <span className="admin-status">{orderStatusLabel(order.status)}</span>
                <span className="admin-status draft">Payment: {paymentStatusLabel(order.payment_status)}</span>
                <span className="admin-status draft">Total {formatINR(order.payable_paise)}</span>
                {Number(order.refunded_paise) > 0 && <span className="admin-status draft">Refunded {formatINR(order.refunded_paise!)}</span>}
                {order.source !== "checkout" && <span className="admin-status draft">{order.source}</span>}
              </div>
              <p className="admin-order-detail"><b>Placed:</b> {formatDate(order.created_at, true)} · {order.phone} {order.email ? `· ${order.email}` : ""}</p>
              {order.customer_note && <p className="admin-order-detail" style={{ whiteSpace: "pre-line" }}><b>Customer note:</b> {order.customer_note}</p>}
              {order.cancellation_reason && <p className="admin-order-detail"><b>Cancellation reason:</b> {order.cancellation_reason}</p>}
            </section>

            {options.length > 0 && (
              <form
                className="admin-panel admin-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!nextStatus) return;
                  void call(
                    `/api/admin/orders/${order.id}/status`,
                    "PATCH",
                    { status: nextStatus, tracking_carrier: tracking.carrier, tracking_number: tracking.number, tracking_url: tracking.url, admin_note: adminNote },
                    `Order moved to ${orderStatusLabel(nextStatus)}.`,
                  );
                }}
              >
                <h3>Update fulfilment</h3>
                {order.payment_status !== "paid" && status === "new" && <p className="admin-error">Payment has not been confirmed. Only confirm unpaid orders if payment was received another way.</p>}
                <div className="admin-form-grid">
                  <label>Next status
                    <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as OrderStatus)} required>
                      <option value="">Choose…</option>
                      {options.map((s) => <option key={s} value={s}>{orderStatusLabel(s)}</option>)}
                    </select>
                  </label>
                  <label>Courier<input value={tracking.carrier} maxLength={80} onChange={(e) => setTracking({ ...tracking, carrier: e.target.value })} /></label>
                  <label>Tracking number<input value={tracking.number} maxLength={80} onChange={(e) => setTracking({ ...tracking, number: e.target.value })} /></label>
                  <label>Tracking link (https)<input value={tracking.url} maxLength={500} placeholder="https://" onChange={(e) => setTracking({ ...tracking, url: e.target.value })} /></label>
                  <label className="span-two">Internal note<textarea rows={2} maxLength={1000} value={adminNote} onChange={(e) => setAdminNote(e.target.value)} /></label>
                </div>
                <div className="admin-form-actions"><button className="admin-primary" disabled={busy || !nextStatus}>Update &amp; notify customer</button></div>
              </form>
            )}

            {canCancel && (
              <form
                className="admin-panel admin-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!window.confirm(`Cancel order #${order.order_number}? Stock will be returned.${order.payment_status === "paid" ? " Remember to issue the refund separately." : ""}`)) return;
                  void call(`/api/admin/orders/${order.id}/cancel`, "POST", { reason: cancelReason }, "Order cancelled and stock returned.");
                }}
              >
                <h3>Cancel order</h3>
                <label>Reason (shared with the customer)<input value={cancelReason} minLength={3} maxLength={300} required onChange={(e) => setCancelReason(e.target.value)} /></label>
                <div className="admin-form-actions"><button className="admin-secondary" disabled={busy}>Cancel order</button></div>
              </form>
            )}

            {canRefund && (
              <form
                className="admin-panel admin-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const amountPaise = Math.round(Number(refund.amount) * 100);
                  if (!window.confirm(`Refund ${formatINR(amountPaise)} to the customer through Razorpay? This cannot be undone.`)) return;
                  void call(`/api/admin/orders/${order.id}/refund`, "POST", { amountPaise, reason: refund.reason }, "Refund submitted to Razorpay.");
                }}
              >
                <h3>Refund</h3>
                <p className="admin-order-detail">Up to {formatINR(refundable)} can be refunded.</p>
                <div className="admin-form-grid">
                  <label>Amount (₹)<input type="number" min={1} step="0.01" max={refundable / 100} required value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></label>
                  <label>Reason<input required minLength={3} maxLength={300} value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /></label>
                </div>
                <div className="admin-form-actions"><button className="admin-secondary" disabled={busy}>Issue refund</button></div>
              </form>
            )}

            <section className="admin-panel">
              <h3>Payments &amp; refunds</h3>
              {detail.payments.length === 0 && detail.refunds.length === 0 ? <p className="admin-order-detail">No payment records yet.</p> : (
                <div className="admin-table-wrap"><table className="admin-table"><tbody>
                  {detail.payments.map((p) => <tr key={p.id}><td>Payment</td><td>{p.razorpay_payment_id ?? "—"}</td><td>{p.method ?? ""}</td><td>{formatINR(p.amount_paise)}</td><td>{p.status}{p.error_description ? ` · ${p.error_description}` : ""}</td><td>{formatDate(p.created_at, true)}</td></tr>)}
                  {detail.refunds.map((r) => <tr key={r.id}><td>Refund</td><td>{r.razorpay_refund_id ?? "—"}</td><td>{r.reason ?? ""}</td><td>{formatINR(r.amount_paise)}</td><td>{r.status}{r.error_message ? ` · ${r.error_message}` : ""}</td><td>{formatDate(r.created_at, true)}</td></tr>)}
                </tbody></table></div>
              )}
              <h3>Notifications</h3>
              {detail.notifications.length === 0 ? <p className="admin-order-detail">None sent yet.</p> : (
                <ul className="admin-order-detail">{detail.notifications.map((n) => <li key={n.id}>{n.event_type.replace(/_/g, " ")} · {n.channel} · {n.delivery_status}{n.error_message ? ` (${n.error_message})` : ""}</li>)}</ul>
              )}
            </section>

            <div className="admin-form-actions">
              <button type="button" className="admin-secondary" onClick={() => setShowInvoice((v) => !v)}>{showInvoice ? "Hide invoice" : "View invoice"}</button>
              {showInvoice && <button type="button" className="admin-primary" onClick={() => window.print()}>Print / save PDF</button>}
            </div>
            {showInvoice && <div className="admin-invoice-print"><Invoice order={order} store={settings.store} tax={settings.tax} /></div>}
          </div>
        )}
      </div>
    </div>
  );
}
