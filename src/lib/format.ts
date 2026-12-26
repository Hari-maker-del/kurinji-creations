const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const rupeesExact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });

export const money = (paise: number | null | undefined) => {
  const p = Number(paise ?? 0);
  return (p % 100 === 0 ? rupees : rupeesExact).format(p / 100);
};
export const percentOff = (price: number, mrp: number) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);

const zone = "Asia/Kolkata";
export const day = (value: string | Date) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: zone });
export const shortDay = (value: string | Date) => new Date(value).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: zone });
export const dayTime = (value: string | Date) => new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: zone });

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

const labels: Record<string, string> = {
  pending: "Awaiting payment", new: "Awaiting payment", confirmed: "Confirmed", processing: "Being prepared", packed: "Packed", ready_for_dispatch: "Ready to dispatch",
  shipped: "Shipped", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled",
  awaiting_payment: "Awaiting payment", requested: "Requested", approved: "Approved", rejected: "Not approved", received: "Received", completed: "Completed", return_requested: "Return requested", return_approved: "Return approved", return_picked_up: "Return picked up", returned: "Return received",
  refund_processing: "Refund in progress", refunded: "Refunded", replaced: "Replaced", delivery_failed: "Delivery attempt failed",
  paid: "Paid", cod_due: "Pay on delivery", failed: "Payment failed", partially_refunded: "Partly refunded",
};
export const statusLabel = (s: string) => labels[s] ?? s.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());

export type Tone = "good" | "wait" | "bad" | "plain";
export const statusTone = (s: string): Tone =>
  ["delivered", "paid", "approved", "active", "published", "processed", "completed", "resolved", "replaced"].includes(s) ? "good"
  : ["cancelled", "failed", "rejected", "suspended", "delivery_failed", "removed"].includes(s) ? "bad"
  : ["pending", "new", "awaiting_payment", "cod_due", "return_requested", "refund_processing", "requested", "held", "open", "processing_refund"].includes(s) ? "wait" : "plain";
