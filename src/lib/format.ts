const inrWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Formats an integer amount of paise as Indian rupees (₹1,299 / ₹1,299.50). */
export function formatINR(paise: number): string {
  if (!Number.isFinite(paise)) return "₹0";
  const rounded = Math.round(paise);
  return (rounded % 100 === 0 ? inrWhole : inrPaise).format(rounded / 100);
}

export function discountPercent(pricePaise: number, compareAtPaise: number | null | undefined): number {
  if (!compareAtPaise || compareAtPaise <= pricePaise || compareAtPaise <= 0) return 0;
  return Math.round(((compareAtPaise - pricePaise) / compareAtPaise) * 100);
}

export function formatDate(value: string | Date, withTime = false): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Kolkata",
  });
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  new: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
};

export function orderStatusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS_LABELS[status] ?? status;
}
